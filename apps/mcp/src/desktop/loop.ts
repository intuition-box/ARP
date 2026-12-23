/**
 * The loop an outside user walks in Claude Desktop, with nothing to sign and nothing to pay
 * (`docs/tasks/50`), and in Claude Code (`docs/tasks/55`). `ARP_TOOLS=desktop` or `sponsored` loads this
 * file, and so does `arp line` (ADR `0144`).
 *
 *   arp_get_skill     the skill's files through ARP's content server, with a receipt naming this
 *                     agent as the caller
 *   arp_declare_used  the first time: gas, `register()`, the identity, the approval. Every time: a
 *                     deposit on `(this agent, uses, the skill)`, paid by ARP's sponsoring service,
 *                     with the receipt as its proof
 *
 * A receipt attests that the skill was served to this agent, never that it was used (ADR `0109`).
 * State is kept in `~/.arp/`, next to the key: `agent.json` (the agent's id and identity atom) and
 * `receipts.jsonl` (one line per skill served).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { installFiles, installPrompt, recordInstall, SAFE_SKILL_NAME, type GateAnswer, type ReviewContext } from './skill-gate.js';

import {
  decodeEventLog,
  encodeFunctionData,
  getAddress,
  keccak256,
  stringToBytes,
  type Address,
  type Hex,
} from 'viem';

import {
  bundleMatchesReceipt,
  contentReceiptHash,
  contentRequestTypedData,
  contentsFileOf,
  contentsLines,
  encodeApproveDeposit,
  INTUITION_USES_TERM_ID,
  isVersionDigest,
  multiVaultDeclareAbi,
  paymentAtomLabel,
  readSkillContents,
  receiptMatchesContent,
  redactEndpointUrl,
  signCategoryRequest,
  signLineRequest,
  signListToolRequest,
  signMintGasRequest,
  signSponsorRequest,
  skillRefFromUrl,
  sponsorProofDigest,
  verifyContentReceipt,
  type BundleFile,
  type SignedContentReceipt,
  type SkillPrompt,
  type UsageOutcome,
  type UsageReason,
  type X402PaymentRef,
  isWithdrawnUrl,
  withdrawnNotice,
  withdrawnSet,
  auditsSentence,
  readSkillAudits,
  type SkillAuditRead,
} from '@arp-protocol/core';

import withdrawnSources from '../../../../data/catalogue/withdrawn-sources.json';

import { DESKTOP_CHAIN_ID, type AgentSender } from './agent-key.js';

/** `register()` and the event that carries the new id: all this needs of the ERC-8004 registry. */
const registryAbi = [
  { type: 'function', name: 'register', stateMutability: 'nonpayable', inputs: [], outputs: [{ name: 'agentId', type: 'uint256' }] },
  {
    type: 'event',
    name: 'Registered',
    inputs: [
      { name: 'agentId', type: 'uint256', indexed: true },
      { name: 'agentURI', type: 'string', indexed: false },
      { name: 'to', type: 'address', indexed: true },
    ],
  },
] as const;

export type LoopConfig = {
  /** ARP's content server, which signs a receipt for every skill it serves. */
  contentUrl: string;
  /**
   * The chain a receipt is asked for: testnet 13579 when absent, or mainnet 1155 (task 197, ADR `0234`). Only the
   * content request and the line are signed for it; an agent is minted and approved on 13579 alone.
   */
  chainId?: number;
  /** ARP's sponsoring service. */
  sponsorUrl: string;
  /** ARP's ERC-8004 registry on 13579. */
  registry: Address;
  /** Intuition's MultiVault on 13579, from this repo's deployment record, never from the sponsor. */
  multiVault: Address;
  /** `~/.arp`. */
  stateDir: string;
  /** Where to install a fetched skill so the runtime can invoke it, or nothing. */
  skillsDir?: string;
  /**
   * The project's receipts file, which the hook reads to name the atom of a skill it sees invoked
   * (`apps/hook/src/hook.ts`, `fetchedRefs`). Written with `skillsDir`, never without.
   */
  projectReceipts?: string;
  /**
   * Shows the install question to the person and returns their answer. Absent, it is the same as a
   * client that cannot ask: nothing is installed (task 61, deliverable D).
   */
  ask?: (prompt: SkillPrompt) => Promise<GateAnswer>;
  /** The commit's date and third-party figures for the question, by skill URL. */
  reviewContext?: (url: string) => ReviewContext;
  /** How long to wait for the indexer to see a new identity, in ms. */
  indexerWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
  fetch?: typeof fetch;
  /**
   * Set, skills.sh's security audits of the skill are read within this many ms, shown in the install question and
   * returned (task 193, ADR `0231`). Unset, skills.sh is not asked.
   */
  auditsMs?: number;
};

type AgentState = { agentId: string; identityAtom?: Hex };

export type ServedSkill = {
  atom: Hex;
  url: string;
  name: string;
  text: string;
  /**
   * What the files served contain, as the lines the person reads before it is installed (task 96):
   * from the whole directory where it is installed, from SKILL.md alone in Chat.
   */
  contains: string[];
  files?: number;
  /** Where the person accepted it into. */
  installedAt?: string;
  /** Not installed: what the client answered instead of an accept. */
  notInstalled?: Exclude<GateAnswer, 'accepted'>;
  /** skills.sh's security audits of it, when they were asked for. */
  audits?: SkillAuditRead;
};

type ReceiptLine = { atom: Hex; url: string; skill: string | null; receipt: SignedContentReceipt };

export const registryRef = (config: LoopConfig) => `eip155:${DESKTOP_CHAIN_ID}:${getAddress(config.registry)}`;

async function json(response: Response): Promise<Record<string, unknown>> {
  // Every route of both services answers JSON, an error included.
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

/**
 * Every call to the content server and the sponsor is bounded (ADR `0116`): a tool call that waits
 * forever on a service that never answers is a hung session. The sponsor's routes wait for a
 * transaction to be mined, up to two minutes, so the bound is above that.
 */
const SERVICE_TIMEOUT_MS = 150_000;

type Service = { name: string; url: string; setting: string };
const sponsoring = (config: Pick<LoopConfig, 'sponsorUrl'>): Service => ({
  name: "ARP's sponsoring service",
  url: config.sponsorUrl,
  setting: 'ARP_SPONSOR',
});
const content = (config: LoopConfig): Service => ({
  name: "ARP's content server",
  url: config.contentUrl,
  setting: 'ARP_CONTENT',
});

/** A service that is down names itself and its setting, because the error reaches a person through an agent. */
async function reach(config: Pick<LoopConfig, 'fetch'>, service: Service, url: string, init: RequestInit): Promise<Response> {
  try {
    return await (config.fetch ?? fetch)(url, init);
  } catch (error) {
    const unreachable =
      error instanceof TypeError ||
      (error instanceof Error && /fetch failed|ECONNREFUSED|Unable to connect|TimeoutError/.test(`${error.name} ${error.message}`));
    if (!unreachable) throw error;
    throw new Error(
      `${service.name} did not answer at ${service.url}. Is it running? Its address is set by ${service.setting}. (${error.message})`,
      { cause: error },
    );
  }
}

async function post(config: Pick<LoopConfig, 'sponsorUrl' | 'fetch'>, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await reach(config, sponsoring(config), `${config.sponsorUrl}${path}`, {
    method: 'POST',
    signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body, (_, value: unknown) => (typeof value === 'bigint' ? value.toString() : value)),
  });
  return { status: response.status, body: await json(response) };
}

function readAgent(config: LoopConfig): AgentState | null {
  const file = join(config.stateDir, 'agent.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as AgentState) : null; // written by `writeAgent` only
}

function writeAgent(config: LoopConfig, state: AgentState): void {
  mkdirSync(config.stateDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(config.stateDir, 'agent.json'), `${JSON.stringify(state)}\n`, { mode: 0o600 });
}

/** The latest receipt for `atom` signed for `chainId`: one for the other chain backs nothing here (task 197). */
export function receiptFor(config: Pick<LoopConfig, 'stateDir'>, atom: Hex, chainId: number = DESKTOP_CHAIN_ID): ReceiptLine | null {
  const file = join(config.stateDir, 'receipts.jsonl');
  if (!existsSync(file)) return null;
  const lines = readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as ReceiptLine); // written by `getSkill` only
  return lines.reverse().find((line) => line.atom.toLowerCase() === atom.toLowerCase() && line.receipt.chainId === chainId) ?? null;
}

/**
 * The latest receipt this machine holds for `atom` over `digest`, served to `agent` (task 127, ADR `0192`): what
 * backs a line on that version. A receipt over other files, or for another key, backs nothing here.
 */
function receiptOver(config: Pick<LoopConfig, 'stateDir'>, atom: Hex, digest: string, agent: Address, chainId: number): SignedContentReceipt | null {
  const file = join(config.stateDir, 'receipts.jsonl');
  if (!existsSync(file)) return null;
  const rows = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
  for (const row of rows.reverse()) {
    let line: ReceiptLine;
    try {
      line = JSON.parse(row) as ReceiptLine; // written by `getSkill` only
    } catch {
      continue;
    }
    const { receipt } = line.receipt;
    if (line.receipt.chainId !== chainId) continue;
    if (receipt.atom.toLowerCase() !== atom.toLowerCase() || receipt.digest.toLowerCase() !== digest.toLowerCase()) continue;
    if (receipt.to?.toLowerCase() === agent.toLowerCase()) return line.receipt;
  }
  return null;
}

const WITHDRAWN = withdrawnSet(withdrawnSources.sources);

/** The skill's files, served to this agent with a receipt that names it, verified before it is kept. */
export async function getSkill(config: LoopConfig, agent: AgentSender, atom: Hex): Promise<ServedSkill> {
  const nonce = keccak256(stringToBytes(`${atom}-${Date.now()}`));
  const chainId = config.chainId ?? DESKTOP_CHAIN_ID;
  const signature = await agent.account.signTypedData(contentRequestTypedData(atom, nonce, chainId));
  // Where the skill is installed, the runtime can run its scripts, so it gets the whole directory
  // (task 57). Claude Desktop's Chat runs nothing, and gets SKILL.md alone.
  const bundle = config.skillsDir !== undefined;
  const response = await reach(
    config,
    content(config),
    `${config.contentUrl}/content/${atom}?nonce=${nonce}&by=${agent.address}&sig=${signature}${bundle ? '&bundle=1' : ''}${chainId === DESKTOP_CHAIN_ID ? '' : `&chain=${chainId}`}`,
    { signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS) },
  );
  if (!response.ok) {
    const body = await json(response);
    throw new Error(`the content server answered ${response.status}: ${String(body['error'] ?? '')} ${String(body['reason'] ?? '')}`.trim());
  }
  const header = response.headers.get('x-arp-receipt');
  const raw = bundle ? null : new Uint8Array(await response.arrayBuffer());
  const files: BundleFile[] = bundle
    ? (((await response.json()) as { files?: { path: string; base64: string }[] }).files ?? []).map((file) => ({
        path: file.path,
        bytes: new Uint8Array(Buffer.from(file.base64, 'base64')),
      })) // the content server's bundle body; every file is checked against the receipt below
    : [{ path: 'SKILL.md', bytes: raw ?? new Uint8Array() }];
  if (header === null) throw new Error('the content server sent no receipt');
  const signed = JSON.parse(header) as SignedContentReceipt; // checked by the verifications below
  // A withdrawn source is not handed over, kept or installed (task 189, ADR `0227`).
  if (isWithdrawnUrl(signed.receipt.url, WITHDRAWN)) throw new Error(withdrawnNotice(signed.receipt.url, withdrawnSources));
  const verdict = await verifyContentReceipt(signed);
  if (verdict.status !== 'valid') throw new Error(`the receipt does not verify (${verdict.status})`);
  const matches = bundle ? bundleMatchesReceipt(signed.receipt, files) : receiptMatchesContent(signed.receipt, raw ?? new Uint8Array());
  if (!matches) throw new Error('the files do not match the receipt');
  if (signed.receipt.to?.toLowerCase() !== agent.address.toLowerCase()) throw new Error('the receipt names another caller');
  if (signed.chainId !== chainId) throw new Error(`the receipt is for chain ${signed.chainId}, not ${chainId}`);
  const skillMd = files.find((file) => file.path === 'SKILL.md');
  if (skillMd === undefined) throw new Error('the skill came without its SKILL.md');

  const ref = skillRefFromUrl(signed.receipt.url);
  const audits =
    config.auditsMs === undefined || ref === null
      ? undefined
      : await readSkillAudits(ref.repo, ref.skill, { timeoutMs: config.auditsMs, ...(config.fetch === undefined ? {} : { fetch: config.fetch }) });
  mkdirSync(config.stateDir, { recursive: true, mode: 0o700 });
  const line: ReceiptLine = { atom: signed.receipt.atom, url: signed.receipt.url, skill: ref?.skill ?? null, receipt: signed };
  appendFileSync(join(config.stateDir, 'receipts.jsonl'), `${JSON.stringify(line)}\n`);
  const contains = contentsLines(readSkillContents(files.map((file) => contentsFileOf(file.path, file.bytes))));
  const served = {
    atom: signed.receipt.atom,
    url: signed.receipt.url,
    name: ref?.skill ?? signed.receipt.url,
    text: new TextDecoder().decode(skillMd.bytes),
    contains,
    ...(audits === undefined ? {} : { audits }),
  };
  if (config.skillsDir === undefined || ref === null || !SAFE_SKILL_NAME.test(ref.skill)) return served;

  // The question is always asked (task 61): an absent `ask` is the same as nobody to ask.
  const asked = installPrompt(
    signed,
    files,
    join(config.skillsDir, ref.skill),
    config.reviewContext?.(signed.receipt.url) ?? { committedAt: null, thirdParty: [] },
  );
  // The audits, in the dialog itself, where the person reads them before saying yes.
  const prompt =
    audits === undefined ? asked : { ...asked, message: `${asked.message}\n\n${auditsSentence(audits, `${ref.repo}/${ref.skill}`)}` };
  const answer = config.ask === undefined ? 'unavailable' : await config.ask(prompt);
  // Nothing written, nothing kept: a refusal is not parked for later (user decision 2026-11-03).
  if (answer !== 'accepted') return { ...served, notInstalled: answer, files: files.length };
  const installedAt = installFiles(config.skillsDir, ref.skill, files);
  if (config.projectReceipts !== undefined) recordInstall(config.projectReceipts, ref.skill, signed);
  return { ...served, installedAt, files: files.length };
}

/** This key's agent id: read from `~/.arp`, or minted with gas the sponsor sends once. */
export async function ensureAgent(config: LoopConfig, agent: AgentSender): Promise<AgentState> {
  if ((config.chainId ?? DESKTOP_CHAIN_ID) !== DESKTOP_CHAIN_ID) throw new Error(`no agent is minted on chain ${config.chainId}: a line there is about this key's account`);
  const known = readAgent(config);
  if (known !== null) return known;
  // Signed by this key: the sponsor sends mint gas only to the address that asked for it (ADR `0116`).
  const request = await signMintGasRequest(
    {
      address: agent.address,
      nonce: keccak256(stringToBytes(`mint-gas-${agent.address}-${Date.now()}`)),
      expiresAt: Math.floor(Date.now() / 1000) + 600,
    },
    DESKTOP_CHAIN_ID,
    agent.account,
  );
  const gas = await post(config, '/mint-gas', { request });
  if (gas.status !== 200) throw new Error(`no gas to register (${gas.status}): ${String(gas.body['error'] ?? '')}`);
  const register = { to: config.registry, data: encodeFunctionData({ abi: registryAbi, functionName: 'register' }) };
  const receipt = await agent.send({ ...register, value: 0n, chainId: DESKTOP_CHAIN_ID }, [register]);
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== config.registry.toLowerCase()) continue;
    try {
      const event = decodeEventLog({ abi: registryAbi, topics: log.topics, data: log.data });
      if (event.eventName === 'Registered' && event.args.to.toLowerCase() === agent.address.toLowerCase()) {
        const state = { agentId: event.args.agentId.toString() };
        writeAgent(config, state);
        return state;
      }
    } catch {
      // The registry's ERC-721 `Transfer` is in the same receipt, and this ABI does not decode it.
      continue;
    }
  }
  throw new Error(`register() in ${receipt.transactionHash} emitted no Registered event for this agent`);
}

/** The agent's identity atom, created by the sponsor the first time. */
async function ensureIdentity(config: LoopConfig, state: AgentState): Promise<Hex> {
  if (state.identityAtom !== undefined) return state.identityAtom;
  const made = await post(config, '/identity', { agentRegistry: registryRef(config), agentId: state.agentId });
  if (made.status !== 200 || typeof made.body['identityAtom'] !== 'string') {
    throw new Error(`the identity could not be created (${made.status}): ${String(made.body['error'] ?? '')}`);
  }
  state.identityAtom = made.body['identityAtom'] as Hex; // a string, checked on the line above
  writeAgent(config, state);
  return state.identityAtom;
}

/** The one approval this key signs, built here: the sponsor's answer to /gas does not choose it. */
export async function sponsorApproval(config: LoopConfig) {
  const info = await json(
    await reach(config, sponsoring(config), config.sponsorUrl, { signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS) }),
  );
  // The record's address, not the sponsor's: a wrong sponsor endpoint must not redirect the approval.
  const multiVault = getAddress(config.multiVault);
  if (String(info['multiVault']).toLowerCase() !== multiVault.toLowerCase()) {
    throw new Error(`the sponsor names MultiVault ${String(info['multiVault'])}, not ${multiVault}`);
  }
  return { to: multiVault, data: encodeApproveDeposit(getAddress(String(info['sponsor']))) };
}

/** The sponsor sends the gas, and this key sends the approval it planned. */
async function approveSponsor(config: LoopConfig, agent: AgentSender, ref: object, approval: { to: Address; data: Hex }) {
  const gas = await post(config, '/gas', ref);
  if (gas.status !== 200) throw new Error(`no gas for the approval (${gas.status}): ${String(gas.body['error'] ?? '')}`);
  const next = gas.body['next'] as { to: Address; data: Hex; value: string | number }; // the sponsor's PreparedCall
  await agent.send({ to: next.to, data: next.data, value: BigInt(next.value), chainId: DESKTOP_CHAIN_ID }, [approval]);
}

/** The terms an x402 payment was made against, as `arp line --pay-to --asset --price --terms-at` takes them. */
export type LineTerms = { payTo: string; asset: string; price: string; receivedAt: number };

export type LineInput = {
  toolUrl: string;
  domain?: string;
  outcome: UsageOutcome;
  reason?: UsageReason;
  /** A `domain` the tree lacks: the existing category it goes under, and why none fits (task 75, ADR `0146`). */
  newDomain?: { parent: string; why: string };
  /**
   * The x402 payment this outcome refers to (task 89, ADR `0159`): its CAIP-2 network and settlement transaction.
   * With it, `toolUrl` is also signed as the exact URL paid (task 93, ADR `0162`), with its values removed
   * before anything is signed or listed (task 119, ADR `0186`).
   */
  payment?: X402PaymentRef;
  /**
   * With `payment`, and required by it: the terms the endpoint's `402` gave and the payer paid against
   * (`PaymentRequirements`' `payTo`, `asset` and `amount`), and when they were received, unix seconds (task
   * 122, ADR `0189`). Signed into the request; the sponsor checks the transfer and the endpoint against them.
   */
  terms?: LineTerms;
  /**
   * In place of `terms`, for a paid call whose `402` was not seen (task 154, ADR `0206`): the terms are the payment's
   * one transfer, received at this time, unix seconds. `writeLineChecked` resolves it before anything is signed.
   */
  termsFromPaymentAt?: number;
  /**
   * A refused x402 payment (task 158, ADR `0210`): the line says `failed` because `payment-refused`, `toolUrl` is signed
   * as the exact URL called, values removed, and no payment is named. `terms` are the `402`'s it was refused against,
   * with their network, when they were seen.
   */
  refusal?: { terms?: LineTerms & { network: string } };
  /**
   * `needs` on a missing-program or missing-key failure, `with` on a worked line: a program's or an environment
   * variable's name, never its value (task 97, ADR `0166`). The sponsor writes it only when the skill's
   * SKILL.md names it, and refuses the line otherwise.
   */
  need?: string;
  /**
   * The skill's directory digest where it ran (`bundleManifest`, ADR `0185`): the line is then about that version,
   * `(agent, uses, (skill, version, sha256:<digest>))` (task 127, ADR `0192`), and backed by a receipt this machine
   * holds over the same digest, when it holds one. A digest the sponsor does not find published is dropped, and
   * the line written without a version: a local edit writes none.
   */
  version?: string;
};
/**
 * `toolUrl` is the spelling it was listed under, which can differ from the one asked: GitHub's own wins. `version`
 * is the digest the line was written on, `null` when it names none; `backed` says a receipt backs it. `agentId` is
 * the agent's token id on ARP's registry: its page lists the line (`linePageUrl`, task 147).
 */
export type WrittenLine = {
  /** The agent's id on 13579; on mainnet 1155, the account the line is about, `caip10:eip155:1155:0x…` (ADR `0232`). */
  agentId: string;
  /** Where the line can be read, when it is not the site's agent page: Intuition's portal on mainnet. */
  page?: string;
  /** A domain the line was asked with and written without: the service did not place it (ADR `0240`). */
  domainDropped?: string;
  toolUrl: string;
  termId: Hex;
  levels: Hex[];
  created: boolean;
  transactions: Hex[];
  version: string | null;
  backed: boolean;
};

/**
 * Writes one form B line about a tool through ARP's sponsoring service (ADR `0144`): the tool is listed if it
 * has no atom, and the agent is registered and approved the first time. This key signs requests, `register()`
 * and the approval, and nothing that sends value.
 */
export async function writeLine(config: LoopConfig, agent: AgentSender, asked: LineInput): Promise<WrittenLine> {
  // An endpoint's values never reach a signature, the tool atom or the payment level (ADR `0186`). A skill's
  // URL is not an endpoint: its `?skill=` value is the skill's name, and stays.
  const input = asked.payment === undefined && asked.refusal === undefined ? asked : { ...asked, toolUrl: redactEndpointUrl(asked.toolUrl) };
  if (input.payment !== undefined && input.terms === undefined) throw new Error('a line with a payment names the terms it paid against');
  const terms = input.payment === undefined ? null : (input.terms ?? null);
  // A refused payment's payee names its network, CAIP-10, since no payment does (ADR `0210`).
  const refusedTerms = input.refusal?.terms ?? null;
  const signedTerms =
    terms ?? (refusedTerms === null ? null : { ...refusedTerms, payTo: `${refusedTerms.network}:${refusedTerms.payTo}` });
  const state = await ensureAgent(config, agent);
  const ref = { agentRegistry: registryRef(config), agentId: state.agentId };
  await ensureIdentity(config, state);
  const approval = await sponsorApproval(config);
  const expiresAt = () => Math.floor(Date.now() / 1000) + 600;

  const listing = await signListToolRequest(
    { address: agent.address, url: input.toolUrl, nonce: keccak256(stringToBytes(`list-${input.toolUrl}-${Date.now()}`)), expiresAt: expiresAt() },
    DESKTOP_CHAIN_ID,
    agent.account,
  );
  const listed = await post(config, '/list-tool', { url: input.toolUrl, request: listing });
  if (listed.status !== 200 || typeof listed.body['atomId'] !== 'string') {
    // `rule` is stable (`not-a-tool`, `unreachable`, `private-address`, `limit`…; task 94, ADR `0163`); `error` says why.
    const rule = typeof listed.body['rule'] === 'string' ? `, ${listed.body['rule']}` : '';
    throw new Error(`the sponsor would not list ${input.toolUrl} (${listed.status}${rule}): ${String(listed.body['error'] ?? '')}`);
  }
  const tool = listed.body['atomId'] as Hex; // a string, checked on the line above

  // A new domain is added by this agent's signed request before the line names it (ADR `0146`).
  if (input.newDomain !== undefined && input.domain !== undefined) {
    const category = await signCategoryRequest(
      {
        agent: agent.address,
        ...ref,
        label: input.domain,
        parent: input.newDomain.parent,
        subject: tool,
        reason: input.newDomain.why,
        nonce: keccak256(stringToBytes(`category-${tool}-${input.domain}-${Date.now()}`)),
        expiresAt: expiresAt(),
      },
      DESKTOP_CHAIN_ID,
      agent.account,
    );
    const filed = await post(config, '/propose-category', { request: category });
    if (filed.status !== 200) {
      throw new Error(`the domain "${input.domain}" could not be added (${filed.status}): ${String(filed.body['error'] ?? '')}`);
    }
  }

  const wait = config.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const deadline = Date.now() + (config.indexerWaitMs ?? 120_000);
  let approved = false;
  // ADR `0192`: a version only for a skill's directory, never beside a payment, and its receipt when one is held.
  let version = input.payment === undefined && input.refusal === undefined && input.version !== undefined && isVersionDigest(input.version) ? input.version : '';
  let withReceipt = true;
  const backing = () => (version === '' || !withReceipt ? null : receiptOver(config, tool, version, agent.address, DESKTOP_CHAIN_ID));
  for (;;) {
    const receipt = backing();
    const request = await signLineRequest(
      {
        agent: agent.address,
        ...ref,
        tool,
        domain: input.domain ?? '',
        outcome: input.outcome,
        reason: input.reason ?? '',
        payment: input.payment === undefined ? '' : paymentAtomLabel(input.payment),
        endpoint: input.payment === undefined && input.refusal === undefined ? '' : input.toolUrl,
        need: input.need ?? '',
        payTo: signedTerms?.payTo ?? '',
        asset: signedTerms?.asset ?? '',
        price: signedTerms?.price ?? '',
        termsAt: signedTerms?.receivedAt ?? 0,
        version,
        evidence: receipt === null ? '' : contentReceiptHash(receipt.receipt, receipt.chainId),
        nonce: keccak256(stringToBytes(`line-${tool}-${Date.now()}`)),
        expiresAt: expiresAt(),
      },
      DESKTOP_CHAIN_ID,
      agent.account,
    );
    const answer = await post(config, '/line', receipt === null ? { request } : { request, receipt });
    if (answer.status === 200) {
      return {
        agentId: state.agentId,
        toolUrl: String(listed.body['url']),
        termId: answer.body['termId'] as Hex, // the service's own answer
        levels: answer.body['levels'] as Hex[], // the service's own answer
        created: answer.body['created'] === true,
        transactions: answer.body['transactions'] as Hex[], // the service's own answer
        version: version === '' ? null : version,
        backed: receipt !== null,
      };
    }
    // Not a published version: the files here differ from the skill's (ADR `0185`), so the line names none.
    if (answer.status === 422 && answer.body['rule'] === 'version' && version !== '') {
      version = '';
      continue;
    }
    // A receipt this sponsor does not accept backs nothing there; the line stands without it.
    if (answer.status === 422 && answer.body['rule'] === 'evidence' && receipt !== null) {
      withReceipt = false;
      continue;
    }
    const error = String(answer.body['error'] ?? '');
    const notIndexedYet =
      (answer.status === 403 && /no identity atom on the graph/.test(error)) ||
      (answer.status === 422 && answer.body['retry'] === true) ||
      (answer.status === 503 && answer.body['retry'] === true) ||
      // A domain filed a moment ago reaches the index after a few blocks.
      (answer.status === 422 && answer.body['rule'] === 'unknown_domain' && input.newDomain !== undefined);
    if (notIndexedYet && Date.now() < deadline) {
      await wait(5_000);
      continue;
    }
    if (answer.status === 409 && answer.body['approve'] !== undefined && !approved) {
      await approveSponsor(config, agent, ref, approval);
      approved = true;
      continue;
    }
    throw new Error(`the sponsor refused the line (${answer.status}): ${error}`);
  }
}

/** What a line on mainnet needs: the 1155 sponsoring service and nothing of an agent (ADR `0232`). */
export type AccountLineConfig = Pick<LoopConfig, 'sponsorUrl' | 'fetch' | 'sleep' | 'indexerWaitMs'> & {
  chainId: number;
  /** `~/.arp`, where `arp_get_skill` keeps its receipts: one for this chain over the line's version backs it (task 197). */
  stateDir?: string;
};

/**
 * Writes one line on mainnet 1155 (task 195, ADR `0233`): about this key's own account, `caip10:eip155:1155:<address>`,
 * with no agent, no identity and no approval. The key signs two requests, the listing's and the line's, and nothing
 * on chain; ARP's sponsoring service pays and holds the line's positions. A paid x402 line is a buyer's (ADR `0214`,
 * `0215`, `0243`): its request names the payment, the URL paid and the terms, and the line is about the payer's
 * `caip10:` account on the network it paid on. No refused payment and no new domain. A domain is sent, and the service writes its path from ARP's testnet tree on demand (task 204, ADR
 * `0240`); one it does not place, or a service older than that, refuses it, and the line is written without it, said so.
 */
export async function writeAccountLine(
  config: AccountLineConfig,
  agent: AgentSender,
  asked: LineInput,
  /** The atom `arp_get_skill` served. Listed under another id (a repository GitHub now redirects), no receipt backs it. */
  servedAtom?: Hex,
): Promise<WrittenLine & { listedAs?: Hex }> {
  // ADR `0243`: a paid line is a buyer's, about the payer's account; a refused payment names an agent, which 1155 has not.
  if (asked.refusal !== undefined) throw new Error('a refused payment is not written on mainnet yet: 1155 takes no agent line, and without one it does not verify');
  if (asked.newDomain !== undefined) throw new Error('a domain is not filed on mainnet yet: write the line without --parent');
  let paid: { payment: X402PaymentRef; terms: LineTerms; url: string } | null = null;
  if (asked.payment !== undefined) {
    if (asked.terms === undefined) throw new Error('a line with a payment names the terms it paid against');
    // Its values never reach a signature, the tool atom or the payment level (ADR `0186`), as on testnet.
    paid = { payment: asked.payment, terms: asked.terms, url: redactEndpointUrl(asked.toolUrl) };
  }
  const input = paid === null ? asked : { ...asked, toolUrl: paid.url };
  const expiresAt = () => Math.floor(Date.now() / 1000) + 600;
  const listing = await signListToolRequest(
    { address: agent.address, url: input.toolUrl, nonce: keccak256(stringToBytes(`list-${input.toolUrl}-${Date.now()}`)), expiresAt: expiresAt() },
    config.chainId,
    agent.account,
  );
  const listed = await post(config, '/list-tool', { url: input.toolUrl, request: listing });
  if (listed.status !== 200 || typeof listed.body['atomId'] !== 'string') {
    const rule = typeof listed.body['rule'] === 'string' ? `, ${listed.body['rule']}` : '';
    throw new Error(`the sponsor would not list ${input.toolUrl} (${listed.status}${rule}): ${String(listed.body['error'] ?? '')}`);
  }
  const tool = listed.body['atomId'] as Hex; // a string, checked on the line above
  const wait = config.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const deadline = Date.now() + (config.indexerWaitMs ?? 120_000);
  // The receipt is about the atom served; a line about another atom names neither its version nor its receipt.
  const elsewhere = servedAtom !== undefined && servedAtom.toLowerCase() !== tool.toLowerCase();
  // ADR `0192`: a version only for a skill's directory, never beside a payment.
  let version = paid === null && !elsewhere && input.version !== undefined && isVersionDigest(input.version) ? input.version : '';
  let withReceipt = true;
  let domain = input.domain ?? '';
  const stateDir = config.stateDir;
  for (;;) {
    // A free receipt from ARP's content server, for 1155, backs the line on 1155 as one does on 13579 (ADR `0234`).
    const receipt = version === '' || !withReceipt || stateDir === undefined ? null : receiptOver({ stateDir }, tool, version, agent.address, config.chainId);
    const request = await signLineRequest(
      {
        agent: agent.address,
        agentRegistry: '',
        agentId: '',
        tool,
        domain,
        outcome: input.outcome,
        reason: input.reason ?? '',
        payment: paid === null ? '' : paymentAtomLabel(paid.payment),
        endpoint: paid === null ? '' : paid.url,
        need: input.need ?? '',
        payTo: paid?.terms.payTo ?? '',
        asset: paid?.terms.asset ?? '',
        price: paid?.terms.price ?? '',
        termsAt: paid?.terms.receivedAt ?? 0,
        version,
        evidence: receipt === null ? '' : contentReceiptHash(receipt.receipt, receipt.chainId),
        nonce: keccak256(stringToBytes(`line-${tool}-${Date.now()}`)),
        expiresAt: expiresAt(),
      },
      config.chainId,
      agent.account,
    );
    const answer = await post(config, '/line', receipt === null ? { request } : { request, receipt });
    if (answer.status === 200) {
      const subject = answer.body['subject'] as { label?: unknown } | undefined; // the service's own answer
      const termId = answer.body['termId'] as Hex; // the service's own answer
      return {
        agentId: typeof subject?.label === 'string' ? subject.label : `caip10:eip155:${config.chainId}:${agent.address}`,
        page: `https://portal.intuition.systems/explore/triple/${termId}`,
        toolUrl: String(listed.body['url']),
        termId,
        levels: answer.body['levels'] as Hex[], // the service's own answer
        created: answer.body['created'] === true,
        transactions: answer.body['transactions'] as Hex[], // the service's own answer
        version: version === '' ? null : version,
        backed: receipt !== null,
        ...(input.domain === undefined || input.domain === '' || domain !== '' ? {} : { domainDropped: input.domain }),
        ...(elsewhere ? { listedAs: tool } : {}),
      };
    }
    if (answer.status === 422 && answer.body['rule'] === 'version' && version !== '') {
      version = '';
      continue;
    }
    if (answer.status === 422 && answer.body['rule'] === 'unknown_domain' && domain !== '') {
      domain = '';
      continue;
    }
    if (answer.status === 422 && answer.body['rule'] === 'evidence' && receipt !== null) {
      withReceipt = false;
      continue;
    }
    const retry = (answer.status === 422 || answer.status === 503) && answer.body['retry'] === true;
    if (retry && Date.now() < deadline) {
      await wait(5_000);
      continue;
    }
    throw new Error(`the sponsor refused the line (${answer.status}): ${String(answer.body['error'] ?? '')}`);
  }
}

export type Declared = { skill: string; created: boolean; sent: Hex };

/**
 * Declares that this agent used the skill at `atom`, and has ARP's sponsor support the declaration
 * in the agent's name. The skill must have been served through {@link getSkill}: its receipt is the
 * proof the sponsor asks for.
 */
export async function declareUsed(config: LoopConfig, agent: AgentSender, atom: Hex): Promise<Declared> {
  const served = receiptFor(config, atom, config.chainId ?? DESKTOP_CHAIN_ID);
  if (served === null) throw new Error('this skill was not fetched through ARP; call arp_get_skill first');
  const state = await ensureAgent(config, agent);
  const ref = { agentRegistry: registryRef(config), agentId: state.agentId };

  const identityAtom = await ensureIdentity(config, state);

  const multiVault = getAddress(config.multiVault);
  const approval = await sponsorApproval(config);
  const termId = await agent.client.readContract({
    address: multiVault,
    abi: multiVaultDeclareAbi,
    functionName: 'calculateTripleId',
    args: [identityAtom, INTUITION_USES_TERM_ID, served.atom],
  });
  const proof = { kind: 'content' as const, receipt: served.receipt };
  const triple = { subjectId: identityAtom, predicateId: INTUITION_USES_TERM_ID, objectId: served.atom };

  const wait = config.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const deadline = Date.now() + (config.indexerWaitMs ?? 120_000);
  let approved = false;
  for (;;) {
    const request = await signSponsorRequest(
      {
        version: 1,
        agent: agent.address,
        agentRegistry: ref.agentRegistry,
        agentId: ref.agentId,
        termId,
        proof: sponsorProofDigest(proof),
        nonce: keccak256(stringToBytes(`${termId}-${Date.now()}`)),
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      },
      DESKTOP_CHAIN_ID,
      agent.account,
    );
    const answer = await post(config, '/deposit', { request, proof, triple });
    if (answer.status === 200) {
      return { skill: served.skill ?? served.url, created: typeof answer.body['created'] === 'string', sent: answer.body['sent'] as Hex }; // the sponsor's 200 carries `sent`
    }
    const error = String(answer.body['error'] ?? '');
    // A new identity takes the indexer a moment to see.
    if (answer.status === 403 && /no identity atom on the graph/.test(error) && Date.now() < deadline) {
      await wait(5_000);
      continue;
    }
    // Not approved yet: the sponsor sends the gas, and this key sends the approval it planned.
    if (answer.status === 409 && answer.body['approve'] !== undefined && !approved) {
      await approveSponsor(config, agent, ref, approval);
      approved = true;
      continue;
    }
    throw new Error(`the sponsor refused (${answer.status}): ${error}`);
  }
}
