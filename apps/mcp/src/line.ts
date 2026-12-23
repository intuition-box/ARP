/**
 * Writing one line from this machine: `arp line`, and what `arp share` calls (ADR `0144`). Kept out of the
 * MCP server's tools on purpose: the plugin's server stays read-only and holds no key, and this holds it for
 * the length of one call. (A server that holds an agent key runs the search package only as the bundled copy,
 * `handlers/pulse.ts`, `canSearch`, ADR `0201`.)
 */
import {
  chainIdOfNetwork,
  isCategoryIn,
  isExactEndpointUrl,
  isTransactionAbsent,
  isUsageOutcome,
  isUsageReason,
  needShapeProblem,
  PAYMENT_REFUSED,
  normaliseCategoryLabel,
  PAID_REASONS,
  readDomainTree,
  redactEndpointUrl,
  resolveDomain,
  skillRefFromUrl,
  type DomainResolution,
  USAGE_REASONS,
  transfersIn,
  X402_DEFAULT_NETWORKS,
  x402FeedNetworks,
  x402NetworksFrom,
  x402Reading,
  suggestedOutcome,
  type X402Answer,
  type X402CallRow,
  type X402NetworkTable,
  type X402NetworkPolicy,
  type X402Transfer,
  type X402TransferReads,
} from '@arp-protocol/core';
import { arpHome, skillDirectoryDigest } from '@arp-protocol/core/node';
import type { Hex } from 'viem';

import { RECORD_SPONSOR_URL, chainId, domainWalk } from './config.js';
import { domainWords } from './domain-words.js';
import { agentKeyPath, loadOrCreateAgentKey, type AgentSender } from './desktop/agent-key.js';
import { agentFor, loopConfig } from './desktop/handlers.js';
import { sponsorApproval, writeAccountLine, writeLine, type LineInput, type LineTerms, type LoopConfig, type WrittenLine } from './desktop/loop.js';

/** Base by default, plus what `ARP_X402_NETWORKS` adds (task 91, ADR `0160`). Throws on a malformed setting. */
export function lineNetworks(env: Readonly<Record<string, string | undefined>> = process.env): X402NetworkTable {
  return x402NetworksFrom(X402_DEFAULT_NETWORKS, env);
}

/** A command line's strings as a line, or what is wrong with them. Closed words only. */
export function lineFromArgs(args: {
  toolUrl: string;
  outcome: string;
  domain: string | undefined;
  reason: string | undefined;
  /** With `why`, adds `domain` to the tree under this category if it is not there (ADR `0146`). */
  parent?: string | undefined;
  why?: string | undefined;
  /** With `network`, the x402 settlement this outcome refers to (task 89, ADR `0159`). */
  paymentTx?: string | undefined;
  network?: string | undefined;
  /**
   * With `paymentTx`, all four: the `payTo`, `asset` and `amount` of the x402 `PaymentRequirements` that was
   * paid, and when that `402` was received, unix seconds or ISO 8601 (task 122, ADR `0189`).
   */
  payTo?: string | undefined;
  asset?: string | undefined;
  price?: string | undefined;
  termsAt?: string | undefined;
  /** With a missing-program or missing-key failure: the program or variable's name that was missing (ADR `0166`). */
  needs?: string | undefined;
  /** With a worked outcome: the program or variable's name the agent had to add (ADR `0166`). */
  with?: string | undefined;
  /**
   * The directory the skill ran from: its digest is the line's version (task 127, ADR `0192`). Only for a skill's
   * URL, never with a payment.
   */
  skillDir?: string | undefined;
}, env: Readonly<Record<string, string | undefined>> = process.env): LineInput | Error {
  if ((args.parent === undefined) !== (args.why === undefined)) return new Error('--parent and --why go together');
  // ADR `0210`: a refused payment names no payment, and `--network` then goes with the terms it was refused against.
  const refused = args.reason === PAYMENT_REFUSED;
  if (refused && args.paymentTx !== undefined) return new Error('--reason payment-refused names no payment: nothing settled');
  if (!refused && (args.paymentTx === undefined) !== (args.network === undefined)) return new Error('--payment-tx and --network go together');
  if (args.network !== undefined && chainIdOfNetwork(args.network) === null) {
    return new Error('--network is a CAIP-2 EVM network, such as eip155:8453 for Base');
  }
  // A payment is read on its network, so only one this build reads; a refused attempt is read nowhere (ADR `0210`).
  if (args.network !== undefined && !refused) {
    let networks: X402NetworkTable;
    try {
      networks = lineNetworks(env);
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error));
    }
    if (!networks.has(args.network)) return new Error(`--network must be one of ${[...networks.keys()].join(', ')}`);
  }
  if (args.paymentTx !== undefined && !/^0x[0-9a-fA-F]{64}$/.test(args.paymentTx)) return new Error('--payment-tx is a 32-byte transaction hash');
  const terms = termsFromArgs(args);
  if (terms instanceof Error) return terms;
  // `no-delivery` and `proof-only` are about a paid call; `timed-out` may name a payment or not (ADR `0205`).
  if (args.reason !== undefined && isUsageReason(args.reason) && PAID_REASONS.has(args.reason) && args.paymentTx === undefined) {
    return new Error(`--reason ${args.reason} is about a paid call: it takes --payment-tx and --network`);
  }
  // The line names the URL as it was called, beside the tool's canonical atom (ADR `0162`), with its values
  // removed before anything is signed (ADR `0186`): `?city=paris` is written `?city=`.
  let toolUrl = args.toolUrl;
  if (args.paymentTx !== undefined || refused) {
    if (!isExactEndpointUrl(args.toolUrl)) {
      return new Error(
        refused
          ? 'with --reason payment-refused, --tool is the exact URL you called, scheme included'
          : 'with --payment-tx, --tool is the exact URL you paid, scheme included, as you called it',
      );
    }
    try {
      toolUrl = redactEndpointUrl(args.toolUrl);
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error));
    }
  }
  if (args.parent !== undefined && args.domain === undefined) return new Error('--parent and --why add a --domain');
  if (args.why !== undefined && args.why.trim() === '') return new Error('--why says why no category fits');
  if (!isUsageOutcome(args.outcome)) return new Error('--outcome must be worked or failed');
  if (args.reason !== undefined && !isUsageReason(args.reason)) {
    return new Error(`--reason must be one of ${USAGE_REASONS.join(', ')}`);
  }
  if (args.reason !== undefined && args.outcome !== 'failed') return new Error('a reason only follows --outcome failed');
  if (args.needs !== undefined && args.outcome !== 'failed') return new Error('--needs follows --outcome failed; a worked line takes --with');
  if (args.with !== undefined && args.outcome !== 'worked') return new Error('--with follows --outcome worked; a failure takes --needs');
  const need = args.needs ?? args.with;
  if (need !== undefined) {
    const problem = needShapeProblem({ need, outcome: args.outcome, reason: args.reason ?? '' });
    if (problem !== null) return new Error(problem);
    if (args.paymentTx !== undefined || refused) return new Error("--needs and --with name a skill's word; an x402 endpoint has no SKILL.md");
  }
  let version: string | null = null;
  if (args.skillDir !== undefined) {
    if (args.paymentTx !== undefined || refused) return new Error("--skill-dir names a skill's files; an x402 endpoint has none");
    if (skillRefFromUrl(toolUrl) === null) return new Error('--skill-dir follows a skill URL, https://github.com/<owner>/<repo>?skill=<name>');
    version = skillDirectoryDigest(args.skillDir);
    if (version === null) return new Error(`--skill-dir ${args.skillDir} is not a directory this can read, or holds more than 300 files`);
  }
  return {
    toolUrl,
    outcome: args.outcome,
    ...(args.domain === undefined ? {} : { domain: args.domain }),
    ...(args.reason === undefined ? {} : { reason: args.reason }),
    ...(args.parent === undefined || args.why === undefined
      ? {}
      : { newDomain: { parent: args.parent, why: args.why.trim() } }),
    ...(args.paymentTx === undefined || args.network === undefined
      ? {}
      : { payment: { network: args.network, txHash: args.paymentTx.toLowerCase() as Hex } }), // checked above
    ...(terms === null || refused ? {} : { terms }),
    ...(refused ? { refusal: terms === null || args.network === undefined ? {} : { terms: { ...terms, network: args.network } } } : {}),
    ...(need === undefined ? {} : { need }),
    ...(version === null ? {} : { version }),
  };
}

const TERMS_FLAGS = ['--pay-to', '--asset', '--price', '--terms-at'] as const;

/**
 * The four terms flags: all of them with a payment, none without (ADR `0189`). With `--reason payment-refused`, all four
 * and `--network`, or none (ADR `0210`).
 */
function termsFromArgs(args: {
  paymentTx?: string | undefined;
  network?: string | undefined;
  reason?: string | undefined;
  payTo?: string | undefined;
  asset?: string | undefined;
  price?: string | undefined;
  termsAt?: string | undefined;
}): LineTerms | null | Error {
  const given = [args.payTo, args.asset, args.price, args.termsAt];
  if (args.reason === PAYMENT_REFUSED && args.paymentTx === undefined) {
    if (given.every((value) => value === undefined) && args.network === undefined) return null;
    if (given.some((value) => value === undefined) || args.network === undefined) {
      return new Error(`with --reason payment-refused, name the terms it was refused against with all of --network ${TERMS_FLAGS.join(' ')}, or none`);
    }
  } else if (args.paymentTx === undefined) {
    return given.every((value) => value === undefined) ? null : new Error(`${TERMS_FLAGS.join(', ')} follow --payment-tx`);
  } else if (given.some((value) => value === undefined)) {
    return new Error(`with --payment-tx, name the terms the 402 gave and you paid against: ${TERMS_FLAGS.join(' ')}`);
  }
  const { payTo, asset, price, termsAt } = args as Required<typeof args>; // each checked defined above
  if (!/^0x[0-9a-fA-F]{40}$/.test(payTo)) return new Error("--pay-to is the 402's payTo address");
  if (!/^0x[0-9a-fA-F]{40}$/.test(asset)) return new Error("--asset is the 402's asset address");
  if (!/^[1-9][0-9]{0,77}$/.test(price)) return new Error("--price is the 402's amount, a positive integer in the asset's smallest unit");
  const receivedAt = /^[0-9]+$/.test(termsAt) ? Number(termsAt) : Math.floor(Date.parse(termsAt) / 1000);
  if (!Number.isSafeInteger(receivedAt) || receivedAt <= 0) return new Error('--terms-at is when the 402 was received: unix seconds or ISO 8601');
  if (receivedAt > Math.floor(Date.now() / 1000) + 300) return new Error('--terms-at is in the future');
  return { payTo, asset, price, receivedAt };
}

/**
 * The terms of a paid call whose `402` the hook did not see (task 154, ADR `0206`): the payment's one transfer, its
 * payee, asset and amount, received when the call started. Two transfers are not chosen between. The sponsoring
 * service still checks them against the endpoint's own `402`, by the probe's reading or a live one (ADR `0189`).
 */
function termsFromPayment(payment: ReadPayment, receivedAt: number): LineTerms {
  const [only, ...more] = payment.transfers;
  if (only === undefined || more.length > 0) {
    throw new Error(`${payment.txHash} holds ${payment.transfers.length} transfers: name the terms with --pay-to, --asset, --price and --terms-at`);
  }
  return { payTo: only.payTo, asset: only.asset, price: only.amount, receivedAt };
}

/**
 * A line about a paid call this machine kept (`~/.arp/x402-calls.jsonl`, task 154, ADR `0206`), every field filled
 * from the hook's row: the URL paid with its values removed, the network and transaction, the `402`'s terms when the
 * hook saw them, and otherwise the payment's own, from when the call started. The outcome is the given one, else the
 * model's answer, else what the hook saw. `toolUrl` stands in for a call that named no URL.
 */
export function x402LineInput(
  row: X402CallRow,
  given: { outcome?: string | undefined; reason?: string | undefined; toolUrl?: string | undefined; domain?: string | undefined },
  answer: Pick<X402Answer, 'answer' | 'reason'> | null,
  env: Readonly<Record<string, string | undefined>> = process.env,
): LineInput | Error {
  if (row.outcome === 'payment_refused') return refusedLineInput(row, given, answer, env);
  if (row.settlement === null) return new Error('this call settled no payment');
  const toolUrl = given.toolUrl ?? row.endpoint;
  if (toolUrl === null) return new Error('the call named no URL: add --tool <the exact URL you paid>');
  const word = answer === null || answer.answer === 'no' ? suggestedOutcome(row.outcome) : { outcome: answer.answer, reason: answer.reason };
  const outcome = given.outcome ?? word.outcome;
  const reason = given.outcome !== undefined ? given.reason : (given.reason ?? word.reason ?? undefined);
  const startedAt = row.startedAt ?? Math.floor(Date.parse(row.at) / 1000);
  const input = lineFromArgs(
    {
      toolUrl,
      outcome,
      domain: given.domain,
      reason,
      paymentTx: row.settlement.transaction,
      network: row.settlement.network,
      ...(row.terms === null
        ? { payTo: '0x0000000000000000000000000000000000000000', asset: '0x0000000000000000000000000000000000000000', price: '1', termsAt: String(startedAt) }
        : { payTo: row.terms.payTo, asset: row.terms.asset, price: row.terms.price, termsAt: String(row.terms.termsAt) }),
    },
    env,
  );
  if (input instanceof Error || row.terms !== null) return input;
  // No `402` seen: the placeholder above only passed the shape check; the terms are the payment's own, read before signing.
  const { terms: _placeholder, ...rest } = input;
  return { ...rest, termsFromPaymentAt: startedAt };
}

/**
 * A line about a refused payment this machine kept (task 158, ADR `0210`): `failed` because `payment-refused`, the URL
 * called with its values removed, the `402`'s terms with their network when the hook saw them, and no payment. Another
 * outcome or reason is refused: the call settled nothing, so nothing else can be said of it here.
 */
function refusedLineInput(
  row: X402CallRow,
  given: { outcome?: string | undefined; reason?: string | undefined; toolUrl?: string | undefined; domain?: string | undefined },
  answer: Pick<X402Answer, 'answer' | 'reason'> | null,
  env: Readonly<Record<string, string | undefined>>,
): LineInput | Error {
  if ((given.outcome !== undefined && given.outcome !== 'failed') || (given.reason !== undefined && given.reason !== PAYMENT_REFUSED)) {
    return new Error('this call\'s payment was refused: its line is --outcome failed --reason payment-refused, and nothing else');
  }
  if (answer?.answer === 'no') return new Error('the person declined this line');
  const toolUrl = given.toolUrl ?? row.endpoint;
  if (toolUrl === null) return new Error('the call named no URL: add --tool <the exact URL you called>');
  const terms = row.terms?.network === undefined ? null : row.terms;
  return lineFromArgs(
    {
      toolUrl,
      outcome: 'failed',
      domain: given.domain,
      reason: PAYMENT_REFUSED,
      ...(terms === null
        ? {}
        : { network: terms.network, payTo: terms.payTo, asset: terms.asset, price: terms.price, termsAt: String(terms.termsAt) }),
    },
    env,
  );
}

/** Whether a transfer the payment holds matches the terms: their payee, their asset, at least their price. */
function matchesTerms(payment: ReadPayment, terms: LineTerms): boolean {
  return payment.transfers.some(
    (transfer) =>
      transfer.payTo.toLowerCase() === terms.payTo.toLowerCase() &&
      transfer.asset.toLowerCase() === terms.asset.toLowerCase() &&
      BigInt(transfer.amount) >= BigInt(terms.price),
  );
}

/**
 * A buyer's line is the payer's own (ADR `0243`): one transfer from `address` that pays the signed terms, as the 1155
 * service requires of the signer. `null` when it holds one, else why not.
 */
export function buyerPaymentProblem(payment: ReadPayment, terms: LineTerms | undefined, address: string): string | null {
  const own = payment.transfers.filter((transfer) => transfer.payer.toLowerCase() === address.toLowerCase());
  if (own.length === 0) return `on mainnet a paid line is the payer's own: no transfer in ${payment.txHash} is from this key's address ${address}`;
  if (terms !== undefined && !matchesTerms({ ...payment, transfers: own }, terms)) {
    return `no transfer from ${address} in ${payment.txHash} pays ${terms.payTo} at least ${terms.price} of ${terms.asset}`;
  }
  return null;
}

/** What the payment's transaction holds, read before anything is signed. Amounts are decimal strings, so it prints as JSON. */
export type ReadPayment = {
  network: string;
  txHash: Hex;
  transfers: (Omit<X402Transfer, 'amount'> & { amount: string })[];
};

/**
 * Read an x402 line's payment on its own network, read-only, before any key is loaded: the transaction
 * exists, succeeded, and moves an accepted asset. Which transfer is the agent's is the sponsor's check,
 * since it knows the agent's holder and `agentWallet`. Throws with the reason otherwise.
 */
export async function readLinePayment(
  input: LineInput,
  reading: { policy: X402NetworkPolicy; readsFor(network: string): X402TransferReads },
): Promise<ReadPayment | null> {
  if (input.payment === undefined) return null;
  const { network, txHash } = input.payment;
  const assets = reading.policy.get(network)?.assets ?? [];
  const reads = reading.readsFor(network);
  let receipt;
  try {
    receipt = await reads.getTransactionReceipt({ hash: txHash });
  } catch (error) {
    if (isTransactionAbsent(error)) throw new Error(`transaction ${txHash} not found on ${network}`);
    throw new Error(`${network} could not be read: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  }
  if (receipt.status !== 'success') throw new Error(`the payment ${txHash} reverted on ${network}`);
  const transfers = transfersIn(receipt.logs, assets);
  if (transfers.length === 0) throw new Error(`${txHash} on ${network} moves no accepted asset (${assets.join(', ')})`);
  return { network, txHash, transfers: transfers.map((transfer) => ({ ...transfer, amount: transfer.amount.toString() })) };
}

export type LineSteps = {
  config: LoopConfig;
  isCategory: (label: string) => Promise<boolean>;
  /** A word people use ("slides") to the node it names, or the closest nodes (task 84). Optional in tests. */
  resolve?: (word: string) => Promise<DomainResolution>;
  /** Called last, so a refused line leaves no key behind (`~/.arp/agent-key`, audit 2026-11-09). */
  agent: () => AgentSender;
  write?: typeof writeLine;
  /** Reads an x402 line's payment network. Absent, a line with a payment is refused before any key. */
  payments?: { policy: X402NetworkPolicy; readsFor(network: string): X402TransferReads };
};

/**
 * The payment's checks, which need no key: the exact URL, the transaction on its own network, and a transfer that
 * pays the terms signed. Shared by both chains, so a paid line on 1155 is checked as one on 13579 is (ADR `0243`).
 */
export async function checkedPayment(
  payments: LineSteps['payments'],
  input: LineInput,
): Promise<{ line: LineInput; payment: ReadPayment | null }> {
  if (input.payment === undefined) return { line: input, payment: null };
  if (!isExactEndpointUrl(input.toolUrl)) throw new Error(`${input.toolUrl} is not the exact http(s) URL that was paid`);
  if (payments === undefined) throw new Error('this build reads no payment network');
  const payment = await readLinePayment(input, payments);
  let line = input;
  if (input.terms === undefined && input.termsFromPaymentAt !== undefined && payment !== null) {
    line = { ...input, terms: termsFromPayment(payment, input.termsFromPaymentAt) };
  }
  if (line.terms === undefined) throw new Error('a line with a payment names the terms it paid against');
  if (payment !== null && !matchesTerms(payment, line.terms)) {
    throw new Error(
      `no transfer in ${input.payment.txHash} pays ${line.terms.payTo} at least ${line.terms.price} of ${line.terms.asset}: check --pay-to, --asset and --price`,
    );
  }
  const { termsFromPaymentAt: _derived, ...signed } = line;
  return { line: signed, payment };
}

/** The checks that need no key come first: the payment, the domain, then whether the sponsor answers. */
export async function writeLineChecked(
  steps: LineSteps,
  input: LineInput,
): Promise<WrittenLine & { payment?: ReadPayment }> {
  let { line, payment } = await checkedPayment(steps.payments, input);
  if (input.refusal !== undefined && !isExactEndpointUrl(input.toolUrl)) throw new Error(`${input.toolUrl} is not the exact http(s) URL that was called`);
  if (line.domain !== undefined) {
    // The sponsor's normalisation, so the word checked, filed and written is one word.
    const domain = normaliseCategoryLabel(line.domain);
    const resolved = (await steps.isCategory(domain)) ? null : await steps.resolve?.(domain);
    if (resolved === null || resolved?.status === 'node') {
      // Already in the tree, by its name or a word for it: nothing to add, whatever --parent said.
      const { newDomain: _unused, ...rest } = line;
      line = { ...rest, domain: resolved?.status === 'node' ? resolved.label : domain };
    } else if (line.newDomain === undefined) {
      const closest = resolved?.status === 'unknown' && resolved.suggestions.length > 0 ? ` Closest: ${resolved.suggestions.join(', ')}.` : '';
      throw new Error(`"${line.domain}" is not a category under tool.${closest} Pick one, or add it with --parent <category> --why <reason>`);
    } else {
      const parent = normaliseCategoryLabel(line.newDomain.parent);
      if (!(await steps.isCategory(parent))) throw new Error(`--parent "${line.newDomain.parent}" is not a category under tool`);
      line = { ...line, domain, newDomain: { parent, why: line.newDomain.why } };
    }
  }
  await sponsorApproval(steps.config);
  const written = await (steps.write ?? writeLine)(steps.config, steps.agent(), line);
  return payment === null ? written : { ...written, payment };
}

/**
 * On testnet 13579 as the agent ARP minted (ADR `0135`, `0144`); on mainnet 1155 about this key's own account, through
 * the 1155 sponsoring service named by `ARP_SPONSOR` (task 195, ADR `0233`). An x402 payment is read on its own
 * network, never signed there.
 */
export async function writeLineHere(input: LineInput): Promise<WrittenLine & { payment?: ReadPayment }> {
  if (chainId === 1155) {
    const sponsorUrl = (process.env['ARP_SPONSOR'] ?? '').trim() || (RECORD_SPONSOR_URL ?? '');
    if (sponsorUrl === '') throw new Error('a line on mainnet goes through the 1155 sponsoring service: set ARP_SPONSOR to its URL');
    // ADR `0243`: a paid line on 1155 is a buyer's, about the payer's own account; checked before any key is loaded.
    const { line, payment } = await checkedPayment(
      // Mainnet's service reads no test network (ADR `0237`), so a payment on one is refused here, before it is asked.
      input.payment === undefined ? undefined : x402Reading(x402FeedNetworks('main', process.env), process.env),
      input,
    );
    const agent = agentFor();
    const problem = payment === null ? null : buyerPaymentProblem(payment, line.terms, agent.address);
    if (problem !== null) throw new Error(problem);
    const written = await writeAccountLine({ sponsorUrl, chainId, stateDir: arpHome() }, agent, line);
    return payment === null ? written : { ...written, payment };
  }
  if (chainId !== 13579) throw new Error('a line is written on testnet 13579 or mainnet 1155');
  return writeLineChecked(
    {
      config: loopConfig(),
      isCategory: async (label) => isCategoryIn(await readDomainTree(domainWalk()))(label),
      resolve: async (word) => resolveDomain(word, domainWords(await readDomainTree(domainWalk()))),
      agent: agentFor,
      payments: x402Reading(lineNetworks(), process.env),
    },
    input,
  );
}

/**
 * `arp address`: the address of this machine's agent key, the one that writes its lines (task 154). An x402 payment
 * from it is accepted as the line writer's own. Created on first use like every other use of the key; the key itself
 * is never printed.
 */
export function agentAddressHere(path: string = agentKeyPath()): string {
  return loadOrCreateAgentKey(path).address;
}
