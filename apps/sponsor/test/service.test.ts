import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, test } from 'bun:test';
import { INTUITION_IS_A_SUB_DOMAIN_OF, toolAtomUri as pinToolUri } from '@arp-protocol/core';
import {
  hireDigest,
  signContentReceipt,
  signHireReceipt,
  signMintGasRequest,
  signSponsorRequest,
  sponsorProofDigest,
  sponsorRequestTypedData,
  planCategory,
  planToolListing,
  multiVaultDeclareAbi,
  signCategoryRequest,
  lineRequestTypedData,
  signLineRequest,
  signListToolRequest,
  contentReceiptHash,
  INTUITION_VERSION_TERM_ID,
  thingUri,
  TRANSFER_TOPIC,
  X402_DEFAULT_NETWORKS,
  x402Policy,
  type X402Funding,
  type X402TermsReading,
  type DeclaredWalletList,
  type X402TransferReads,
  type MultiVaultReads,
  type PreparedCall,
  type SponsorLimits,
  type AgentIdentityAtom,
  type SponsorProof,
  type StrictIdentityAtom,
} from '@arp-protocol/core';
import {
  decodeFunctionData,
  getAddress,
  keccak256,
  parseAbi,
  stringToBytes,
  stringToHex,
  verifyTypedData,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import { lineSubjectCheck } from '../src/categories.ts';
import { assertSponsorChain, KeyFileError, readKeyFile } from '../src/key-file.ts';
import { SponsorLedger } from '../src/ledger.ts';
import { LineReceiptStore } from '../src/line-receipts.ts';
import { LineRequestStore } from '../src/line-requests.ts';
import { recordsOfFeedFile, X402FeedStore } from '../src/x402-feed-store.ts';
import { FUNDING_BEING_READ, X402FundingCache } from '../src/x402-funding-cache.ts';
import { NOT_A_PAYEE, OBSERVED_BEING_READ, X402ObservedCache } from '../src/x402-observed-cache.ts';
import { X402OffersCache } from '../src/x402-offers-cache.ts';
import { nullOnRevert } from '../src/routes/context.ts';
import { countOutcome, sponsorCounts } from '../src/routes/stats.ts';
import {
  addressList,
  createSponsor,
  registryList,
  type SponsorWallet,
} from '../src/service.ts';

// Fixed test keys, generated for nothing and holding nothing. No real key is read by any test.
const AGENT_KEY = `0x${'11'.repeat(32)}` as const;
const AGENT = privateKeyToAccount(AGENT_KEY);
const CALLEE = privateKeyToAccount(`0x${'22'.repeat(32)}`);
const NODE = privateKeyToAccount(`0x${'33'.repeat(32)}`);
const SPONSOR_ACCOUNT = privateKeyToAccount(`0x${'44'.repeat(32)}`);
const SPONSOR = SPONSOR_ACCOUNT.address;
const STRANGER = privateKeyToAccount(`0x${'55'.repeat(32)}`);

const CHAIN = 13579;
const MULTIVAULT: Address = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91';
const REGISTRY_ADDRESS: Address = '0xC165A2ADc0000000000000000000000000000001';
const REGISTRY = `eip155:${CHAIN}:${REGISTRY_ADDRESS}`;
const USES: Hex = `0x${'0a'.repeat(32)}`;
const SUBJECT: Hex = `0x${'5b'.repeat(32)}`;
const OBJECT: Hex = `0x${'0b'.repeat(32)}`;
const TERM: Hex = `0x${'7e'.repeat(32)}`;
const PAYMENT: Hex = `0x${'ab'.repeat(32)}`;
const MILLI = 10n ** 15n;
const NOW = 20_000 * 86_400_000 + 3_600_000;

const LIMITS: SponsorLimits = {
  depositAmount: MILLI,
  approvalGas: MILLI / 10n,
  mintGas: MILLI / 10n,
  newAgentsPerDay: 2,
  listingsPerAddressPerDay: 2,
  anonymousListingsPerDay: 2,
  categoriesPerDay: 2,
  categoriesPerAgentPerDay: 1,
  categoryTagsPerDay: 2,
  listingsPerDay: 4,
  linesPerAgentPerDay: 2,
  linesPerDay: 3,
  dailyBudget: 10n ** 18n,
  depositsPerAgentPerDay: 2,
  withdrawalThresholdBps: null,
  belowProofCost: false,
};

const depositAbi = parseAbi([
  'function deposit(address receiver, bytes32 termId, uint256 curveId, uint256 minShares)',
]);

type World = {
  sent: PreparedCall[];
  gas: { to: Address; value: bigint }[];
  shares: Map<string, bigint>;
  terms: Set<string>;
  simulateOk: boolean;
  pinned: string[];
  /** The wallet broadcasts, then throws while the receipt is awaited: `main.ts`'s `mined`. */
  sendThrows: boolean;
  /** Every `sharesOf` after the first send throws: the RPC failing once the deposit is out. */
  sharesThrowAfterSend: boolean;
  /** Sends that come back reverted. */
  revert: boolean;
  /** Sends broadcast whose receipt did not come within the wait. */
  unconfirmed: boolean;
};

function world(): World {
  return {
    sent: [],
    gas: [],
    shares: new Map(),
    terms: new Set([TERM.toLowerCase()]),
    simulateOk: true,
    pinned: [],
    sendThrows: false,
    sharesThrowAfterSend: false,
    revert: false,
    unconfirmed: false,
  };
}

function fakeWallet(w: World): SponsorWallet {
  let n = 0;
  const hash = () => `0x${(++n).toString(16).padStart(64, '0')}` as Hex;
  return {
    address: SPONSOR,
    simulate: async () =>
      w.simulateOk ? { ok: true } : { ok: false, reason: 'MultiVault_SenderNotApproved()' },
    send: async (call) => {
      w.sent.push(call);
      if (call.kind === 'deposit') {
        const { args } = decodeFunctionData({ abi: depositAbi, data: call.data });
        const key = `${args[0].toLowerCase()}:${args[1].toLowerCase()}`;
        w.shares.set(key, (w.shares.get(key) ?? 0n) + 1_000n);
      } else if (call.kind === 'create-triple') {
        w.terms.add(TERM.toLowerCase());
      } else {
        w.terms.add(`created:${w.sent.length}`);
      }
      if (w.sendThrows) throw new Error('timed out waiting for the receipt');
      return {
        hash: hash(),
        status: w.unconfirmed ? 'unconfirmed' : w.revert ? 'reverted' : 'success',
      };
    },
    sendGas: async (to, value) => {
      w.gas.push({ to, value });
      if (w.sendThrows) throw new Error('timed out waiting for the receipt');
      return {
        hash: hash(),
        status: w.unconfirmed ? 'unconfirmed' : w.revert ? 'reverted' : 'success',
      };
    },
  };
}

function fakeReads(w: World, chainId = CHAIN): MultiVaultReads {
  return {
    address: MULTIVAULT,
    chainId,
    termExists: async (id: Hex) => w.terms.has(id.toLowerCase()),
    tripleId: async (s: Hex, p: Hex, o: Hex) =>
      s === SUBJECT && p === USES && o === OBJECT
        ? TERM
        : keccak256(`0x${s.slice(2)}${p.slice(2)}${o.slice(2)}`),
    atomId: async (data: Hex) => keccak256(data),
    defaultCurveId: async () => 1n,
    minDeposit: async () => MILLI,
    atomCost: async () => MILLI,
    tripleCost: async () => MILLI,
    previewDeposit: async () => ({ shares: 1_000n, assetsAfterFees: MILLI }),
    previewAtomCreate: async () => ({ shares: 1n, assetsAfterFixedFees: 1n, assetsAfterFees: 1n }),
    previewTripleCreate: async () => ({
      shares: 1n,
      assetsAfterFixedFees: 1n,
      assetsAfterFees: 1n,
    }),
    sharesOf: async (account: Address, termId: Hex) => {
      if (w.sharesThrowAfterSend && w.sent.length > 0) throw new Error('rpc unavailable');
      return w.shares.get(`${account.toLowerCase()}:${termId.toLowerCase()}`) ?? 0n;
    },
  } as unknown as MultiVaultReads; // Every member the service reaches is above; the rest are never called.
}

const payments = (value = 5n * MILLI) => ({
  getTransaction: async ({ hash }: { hash: Hex }) => {
    if (hash !== PAYMENT) throw new Error('not found');
    return { from: AGENT.address, to: CALLEE.address, value };
  },
  getTransactionReceipt: async () => ({ status: 'success' as const }),
});

const owners = (
  held: Record<string, Address> = { '7': AGENT.address, '8': CALLEE.address },
  wallets: Record<string, Address> = {},
) => ({
  ownerOf: async (registry: Address, agentId: bigint) =>
    registry.toLowerCase() === REGISTRY_ADDRESS.toLowerCase()
      ? (held[agentId.toString()] ?? null)
      : null,
  agentWalletOf: async (registry: Address, agentId: bigint) =>
    registry.toLowerCase() === REGISTRY_ADDRESS.toLowerCase()
      ? (wallets[agentId.toString()] ?? null)
      : null,
});

/** Agent 7 (the requester) is `SUBJECT` on the graph, agent 8 (the one hired) is `OBJECT`. */
const identities = (atoms: Record<string, Hex> = { '7': SUBJECT, '8': OBJECT }) => ({
  identityAtom: async ({
    agentRegistry,
    agentId,
  }: {
    agentRegistry: string;
    agentId: string;
  }): Promise<StrictIdentityAtom> => {
    const atom = agentRegistry === REGISTRY ? atoms[agentId] : undefined;
    // The fixture's atoms stand for what `asAgentIdentityAtom` would have returned for them.
    return atom === undefined
      ? { status: 'none' }
      : { status: 'found', atom: atom as AgentIdentityAtom };
  },
});

function sponsor(w: World, over: Partial<Parameters<typeof createSponsor>[0]> = {}) {
  return createSponsor({
    chainId: CHAIN,
    wallet: fakeWallet(w),
    reads: fakeReads(w),
    payments: payments(),
    holdings: { agentsHeldBy: async (address: Address) => (address === AGENT.address ? 1n : 0n) },
    owners: owners(),
    identities: identities(),
    registries: [REGISTRY],
    usesPredicate: USES,
    limits: LIMITS,
    ledger: new SponsorLedger(null),
    acceptedContentSigners: [NODE.address],
    hosts: ['sponsor'],
    now: () => NOW,
    ...over,
  });
}

/** A `ReceiptEnforcer` deployment: a receipt signed for it is not one signed for the service. */
const ENFORCER: Address = getAddress('0x00000000000000000000000000000000000e4f04');

async function hireProof(
  paid = 5n * MILLI,
  by = CALLEE,
  agentId = '8',
  verifier: Address = SPONSOR,
): Promise<SponsorProof> {
  const receipt = await signHireReceipt(
    {
      version: 2,
      agentRegistry: REGISTRY,
      agentId,
      requester: AGENT.address,
      payment: PAYMENT,
      paid: paid.toString(),
      requestHash: hireDigest({ q: 1 }),
      resultHash: hireDigest({ a: 1 }),
      issuedAt: Math.floor(NOW / 1000) - 60,
      termId: TERM,
      expiresAt: Math.floor(NOW / 1000) + 3_600,
    },
    { chainId: CHAIN, verifyingContract: verifier },
    { address: by.address, signTypedData: (data) => by.signTypedData(data) },
  );
  // Through JSON, as the service receives it: bigints become strings and nothing else changes.
  return JSON.parse(JSON.stringify({ kind: 'hire', receipt })) as SponsorProof;
}

async function depositBody(
  proof: SponsorProof,
  signer = AGENT,
  over: Record<string, unknown> = {},
  agent: Address = AGENT.address,
  chain = CHAIN,
) {
  const request = {
    version: 1,
    agent,
    agentRegistry: REGISTRY,
    agentId: '7',
    termId: TERM,
    proof: sponsorProofDigest(proof),
    nonce: keccak256(stringToBytes(Math.random().toString())),
    expiresAt: Math.floor(NOW / 1000) + 600,
  };
  const signed = await signSponsorRequest(request, chain, {
    signTypedData: (data: ReturnType<typeof sponsorRequestTypedData>) => signer.signTypedData(data),
  });
  return {
    request: signed,
    proof,
    triple: { subjectId: SUBJECT, predicateId: USES, objectId: OBJECT },
    ...over,
  };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://sponsor${path}`, {
    method: 'POST',
    headers: { host: 'sponsor', 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

async function call(service: ReturnType<typeof createSponsor>, path: string, body: unknown) {
  const response = await service.fetch(post(path, body));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe('GET /', () => {
  test('prints the limits, an unset withdrawal threshold and the approve call', async () => {
    const response = await sponsor(world()).fetch(
      new Request('http://sponsor/', { headers: { host: 'sponsor' } }),
    );
    // The info route's shape, as `service.ts` builds it.
    const info = (await response.json()) as {
      chainId: number;
      sponsor: string;
      receiptVerifier: string;
      limits: Record<string, unknown>;
      approve: { kind: string };
    };
    expect(info.chainId).toBe(CHAIN);
    expect(info.sponsor).toBe(SPONSOR);
    expect(info.receiptVerifier).toBe(SPONSOR);
    expect(info.limits.withdrawalThresholdBps).toBe('unset');
    expect(info.limits.belowProofCost).toBe(false);
    expect(info.limits.pendingSends).toBe(0);
    expect(info.limits.depositsPerAgentPerDay).toBe(2);
    expect(info.limits.dailyBudgetWei).toBe((10n ** 18n).toString());
    expect(info.approve.kind).toBe('approve');
  });
});

describe('POST /deposit', () => {
  /** `(SUBJECT, uses, SUBJECT)` is the term the request signs, so the check under test is reached. */
  const selfTriple = (w: World): MultiVaultReads => ({
    ...fakeReads(w),
    tripleId: async (s: Hex, p: Hex, o: Hex) =>
      s === SUBJECT && p === USES && o === SUBJECT ? TERM : keccak256(`0x${s.slice(2)}`),
  });

  test('refuses, and sends nothing, a hire receipt signed for the enforcer rather than this service', async () => {
    const w = world();
    const res = await call(
      sponsor(w),
      '/deposit',
      await depositBody(await hireProof(5n * MILLI, CALLEE, '8', ENFORCER)),
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/is for verifier/);
    expect(w.sent).toHaveLength(0);
  });

  test("refuses a hire of the requester's own agent through its agentWallet", async () => {
    // Agent 7 is the requester, held by AGENT, and CALLEE is its agentWallet. The holder pays the
    // wallet, the wallet signs a receipt naming agent 7: two keys, one agent.
    const w = world();
    const service = sponsor(w, {
      owners: owners({ '7': AGENT.address }, { '7': CALLEE.address }),
      reads: selfTriple(w),
    });
    const res = await call(
      service,
      '/deposit',
      await depositBody(await hireProof(5n * MILLI, CALLEE, '7'), AGENT, {
        triple: { subjectId: SUBJECT, predicateId: USES, objectId: SUBJECT },
      }),
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/the requester itself/);
    expect(w.sent).toHaveLength(0);
  });

  test.each([
    ['the requester', '7'],
    ['the hired agent', '8'],
  ])('refuses, and sends nothing, when two atoms claim %s through `same as`', async (_l, id) => {
    const w = world();
    const base = identities();
    const service = sponsor(w, {
      identities: {
        identityAtom: async (agent) =>
          agent.agentId === id
            ? { status: 'ambiguous', reason: `more than one atom claims this identity: ${OBJECT}` }
            : base.identityAtom(agent),
      },
    });
    const res = await call(service, '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/more than one atom/);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a triple whose subject and object are one atom, even for two agent ids', async () => {
    const w = world();
    const service = sponsor(w, {
      identities: identities({ '7': SUBJECT, '8': SUBJECT }),
      reads: selfTriple(w),
    });
    const res = await call(
      service,
      '/deposit',
      await depositBody(await hireProof(), AGENT, {
        triple: { subjectId: SUBJECT, predicateId: USES, objectId: SUBJECT },
      }),
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/using itself/);
    expect(w.sent).toHaveLength(0);
  });

  test('deposits with the agent as receiver, once per proof', async () => {
    const w = world();
    const service = sponsor(w);
    const proof = await hireProof();
    const first = await call(service, '/deposit', await depositBody(proof));
    expect(first.status).toBe(200);
    expect(first.body.receiver).toBe(AGENT.address);
    expect(first.body.shares).toBe('1000');
    expect(w.sent).toHaveLength(1);
    const { args } = decodeFunctionData({ abi: depositAbi, data: w.sent[0]!.data });
    expect(args[0]).toBe(AGENT.address);
    expect(args[1]).toBe(TERM);
    expect(w.sent[0]!.to).toBe(MULTIVAULT);
    expect(w.sent[0]!.value).toBe(MILLI);

    const again = await call(service, '/deposit', await depositBody(proof));
    expect(again.status).toBe(409);
    expect(w.sent).toHaveLength(1);
  });

  test('two concurrent requests with one proof send one deposit', async () => {
    const w = world();
    const service = sponsor(w);
    const proof = await hireProof();
    const [a, b] = await Promise.all([
      call(service, '/deposit', await depositBody(proof)),
      call(service, '/deposit', await depositBody(proof)),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(w.sent).toHaveLength(1);
  });

  test('refuses the third deposit of the day and hands back the call the agent can send itself', async () => {
    const w = world();
    const ledger = new SponsorLedger(null);
    for (const key of ['a', 'b']) {
      ledger.append({
        kind: 'deposit',
        subject: AGENT.address,
        value: MILLI,
        at: NOW - 1,
        key,
        termId: TERM,
        curveId: 1n,
        shares: 0n,
      });
    }
    const res = await call(
      sponsor(w, { ledger }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(res.status).toBe(429);
    expect((res.body.selfDeposit as { kind: string }).kind).toBe('deposit');
    expect(w.sent).toHaveLength(0);
  });

  test('refuses past a withdrawal threshold once one is set', async () => {
    const w = world();
    const ledger = new SponsorLedger(null);
    ledger.append({
      kind: 'deposit',
      subject: AGENT.address,
      value: MILLI,
      at: NOW - 3 * 86_400_000,
      key: 'old',
      termId: TERM,
      curveId: 1n,
      shares: 1_000n,
    });
    // The agent holds none of the 1,000 sponsored shares: it withdrew them all.
    const service = sponsor(w, { ledger, limits: { ...LIMITS, withdrawalThresholdBps: 5_000 } });
    const res = await call(service, '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(429);
    expect(String(res.body.error)).toMatch(/withdrawn/);
    const unset = await call(
      sponsor(world(), { ledger }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(unset.status).toBe(200);
  });

  test('answers 409 with the approve call when the deposit does not simulate', async () => {
    const w = world();
    w.simulateOk = false;
    const res = await call(sponsor(w), '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(409);
    expect((res.body.approve as { kind: string }).kind).toBe('approve');
    expect(w.sent).toHaveLength(0);
  });

  test('on testnet sponsors a hire that cost no more than the sponsored amount', async () => {
    const w = world();
    const proof = await hireProof(1n);
    const res = await call(
      sponsor(w, { payments: payments(1n) }),
      '/deposit',
      await depositBody(proof),
    );
    expect(res.status).toBe(200);
    expect(w.sent).toHaveLength(1);
  });

  test('with the mainnet cost rule on, refuses a proof that cost no more than the amount', async () => {
    const w = world();
    const proof = await hireProof(MILLI);
    const res = await call(
      sponsor(w, { payments: payments(MILLI), limits: { ...LIMITS, belowProofCost: true } }),
      '/deposit',
      await depositBody(proof),
    );
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/not more than/);
    expect(w.sent).toHaveLength(0);
  });

  test("refuses an agent held by the sponsor's own key, before it reads the proof", async () => {
    const w = world();
    const service = sponsor(w, { owners: owners({ '7': SPONSOR, '8': CALLEE.address }) });
    const res = await call(
      service,
      '/deposit',
      await depositBody(await hireProof(), SPONSOR_ACCOUNT, {}, SPONSOR),
    );
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/sponsoring service itself/);
    expect(w.sent).toHaveLength(0);
  });

  async function contentProof(chain = CHAIN, signer = NODE, to: Address = AGENT.address) {
    const receipt = await signContentReceipt(
      {
        atom: OBJECT,
        url: 'https://github.com/a/b?skill=c',
        path: 'skills/c/SKILL.md',
        digest: `0x${'00'.repeat(32)}`,
        to,
        servedAt: 1_793_000_000,
        nonce: keccak256(stringToBytes(Math.random().toString())),
      },
      chain,
      { address: signer.address, signTypedData: (data) => signer.signTypedData(data) },
    );
    return { kind: 'content', receipt } as SponsorProof; // Built from the content receipt just signed.
  }

  test('on testnet sponsors a content receipt from an accepted signer, once', async () => {
    const w = world();
    const service = sponsor(w);
    const proof = await contentProof();
    const first = await call(service, '/deposit', await depositBody(proof));
    expect(first.status).toBe(200);
    expect(first.body.receiver).toBe(AGENT.address);
    expect(w.sent).toHaveLength(1);
    const again = await call(service, '/deposit', await depositBody(proof));
    expect(again.status).toBe(409);
    expect(w.sent).toHaveLength(1);
  });

  test('refuses a content receipt signed by a key it does not accept, or about another caller', async () => {
    const w = world();
    const unknown = await call(
      sponsor(w),
      '/deposit',
      await depositBody(await contentProof(CHAIN, STRANGER)),
    );
    expect(unknown.status).toBe(403);
    expect(String(unknown.body.error)).toMatch(/unknown-signer/);
    const other = await call(
      sponsor(w),
      '/deposit',
      await depositBody(await contentProof(CHAIN, NODE, CALLEE.address)),
    );
    expect(other.status).toBe(403);
    expect(String(other.body.error)).toMatch(/other-caller/);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a content receipt on any chain but 13579', async () => {
    const w = world();
    const res = await call(
      sponsor(w, { chainId: 1155, reads: fakeReads(w, 1155) }),
      '/deposit',
      await depositBody(await contentProof(1155), AGENT, {}, AGENT.address, 1155),
    );
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/no price yet/);
    expect(w.sent).toHaveLength(0);
  });

  test('with the mainnet cost rule on, refuses a content receipt, which has no price', async () => {
    const w = world();
    const res = await call(
      sponsor(w, { limits: { ...LIMITS, belowProofCost: true } }),
      '/deposit',
      await depositBody(await contentProof()),
    );
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/has no price/);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a request someone else signed', async () => {
    const res = await call(
      sponsor(world()),
      '/deposit',
      await depositBody(await hireProof(), STRANGER),
    );
    expect(res.status).toBe(401);
  });

  test('refuses a proof swapped after signing', async () => {
    const body = await depositBody(await hireProof());
    const res = await call(sponsor(world()), '/deposit', {
      ...body,
      proof: await hireProof(6n * MILLI),
    });
    expect(res.status).toBe(400);
    expect(String(res.body.error)).toMatch(/not the proof the request signed/);
  });

  test('refuses an agent that is not registered, or not in an accepted registry', async () => {
    const res = await call(
      sponsor(world(), { owners: owners({}) }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(res.status).toBe(403);
    const other = await call(
      sponsor(world(), { registries: [] }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(other.status).toBe(403);
    const heldByOther = await call(
      sponsor(world(), { owners: owners({ '7': CALLEE.address }) }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(heldByOther.status).toBe(403);
  });

  test('refuses a triple that is not the term, or not a uses triple', async () => {
    const proof = await hireProof();
    const wrong = await call(
      sponsor(world()),
      '/deposit',
      await depositBody(proof, AGENT, {
        triple: { subjectId: SUBJECT, predicateId: USES, objectId: SUBJECT },
      }),
    );
    expect(wrong.status).toBe(400);
    const notUses = await call(
      sponsor(world()),
      '/deposit',
      await depositBody(proof, AGENT, {
        triple: { subjectId: SUBJECT, predicateId: OBJECT, objectId: OBJECT },
      }),
    );
    expect(notUses.status).toBe(400);
  });

  test("sponsors only the proof's edge: (requester identity, uses, hired agent identity)", async () => {
    const proof = await hireProof();
    // The term id check runs first, so each of these names a triple the fake reads accept.
    const otherSubject: Hex = `0x${'5c'.repeat(32)}`;
    const reads = (w: World, s: Hex, o: Hex): MultiVaultReads => ({
      ...fakeReads(w),
      tripleId: async (a: Hex, p: Hex, b: Hex) =>
        a === s && p === USES && b === o ? TERM : SUBJECT,
    });
    const wrongSubject = world();
    const a = await call(
      sponsor(wrongSubject, { reads: reads(wrongSubject, otherSubject, OBJECT) }),
      '/deposit',
      await depositBody(proof, AGENT, {
        triple: { subjectId: otherSubject, predicateId: USES, objectId: OBJECT },
      }),
    );
    expect(a.status).toBe(400);
    expect(String(a.body.error)).toMatch(/subject is not agent 7/);
    expect(wrongSubject.sent).toHaveLength(0);

    const wrongObject = world();
    const b = await call(
      sponsor(wrongObject, { reads: reads(wrongObject, SUBJECT, otherSubject) }),
      '/deposit',
      await depositBody(proof, AGENT, {
        triple: { subjectId: SUBJECT, predicateId: USES, objectId: otherSubject },
      }),
    );
    expect(b.status).toBe(400);
    expect(String(b.body.error)).toMatch(/not the object the triple names/);
    expect(wrongObject.sent).toHaveLength(0);
  });

  test('refuses when either agent has no identity atom on the graph', async () => {
    const noRequester = world();
    const a = await call(
      sponsor(noRequester, { identities: identities({ '8': OBJECT }) }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(a.status).toBe(403);
    expect(String(a.body.error)).toMatch(/agent 7 has no identity atom/);
    const noCallee = world();
    const b = await call(
      sponsor(noCallee, { identities: identities({ '7': SUBJECT }) }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(b.status).toBe(403);
    expect(String(b.body.error)).toMatch(/hired has no identity atom/);
    expect([...noRequester.sent, ...noCallee.sent]).toHaveLength(0);
  });

  test('refuses a hire receipt whose signer is not the registered agent it names', async () => {
    // Agent 8 is held by CALLEE; a receipt signed by NODE for agent 8, paid to NODE, is not agent 8's.
    const w = world();
    const toNode = {
      getTransaction: async () => ({ from: AGENT.address, to: NODE.address, value: 5n * MILLI }),
      getTransactionReceipt: async () => ({ status: 'success' as const }),
    };
    const res = await call(
      sponsor(w, { payments: toNode }),
      '/deposit',
      await depositBody(await hireProof(5n * MILLI, NODE)),
    );
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/neither the holder nor the agentWallet/);
    // The same receipt is the agent's once NODE is agent 8's agentWallet.
    const ok = await call(
      sponsor(world(), {
        payments: toNode,
        owners: owners(undefined, { '8': NODE.address }),
      }),
      '/deposit',
      await depositBody(await hireProof(5n * MILLI, NODE)),
    );
    expect(ok.status).toBe(200);
    // And an agent id that is not registered at all.
    const unregistered = await call(
      sponsor(world()),
      '/deposit',
      await depositBody(await hireProof(5n * MILLI, CALLEE, '99')),
    );
    expect(unregistered.status).toBe(403);
    expect(String(unregistered.body.error)).toMatch(/not registered/);
  });

  test('a read that fails after the deposit landed still spends the proof', async () => {
    const w = world();
    w.sharesThrowAfterSend = true;
    const ledger = new SponsorLedger(null);
    const service = sponsor(w, { ledger });
    const proof = await hireProof();
    const first = await call(service, '/deposit', await depositBody(proof));
    expect(first.status).toBe(200);
    expect(first.body.shares).toBeNull();
    expect(ledger.records).toHaveLength(1);
    expect(ledger.pending()).toHaveLength(0);
    w.sharesThrowAfterSend = false;
    const again = await call(service, '/deposit', await depositBody(proof));
    expect(again.status).toBe(409);
    expect(w.sent).toHaveLength(1);
  });

  test('a send that throws after broadcast leaves the proof spent and the spend pending', async () => {
    const w = world();
    w.sendThrows = true;
    const ledger = new SponsorLedger(null);
    const service = sponsor(w, { ledger });
    const proof = await hireProof();
    const first = await call(service, '/deposit', await depositBody(proof));
    expect(first.status).toBe(500);
    expect(ledger.pending()).toHaveLength(1);
    expect(ledger.records[0]?.value).toBe(MILLI);
    w.sendThrows = false;
    const again = await call(service, '/deposit', await depositBody(proof));
    expect(again.status).toBe(409);
    expect(w.sent).toHaveLength(1);
  });

  test('a reverted deposit spends nothing, so the proof can be retried', async () => {
    const w = world();
    w.revert = true;
    const ledger = new SponsorLedger(null);
    const service = sponsor(w, { ledger });
    const proof = await hireProof();
    expect((await call(service, '/deposit', await depositBody(proof))).status).toBe(502);
    expect(ledger.records).toHaveLength(0);
    w.revert = false;
    expect((await call(service, '/deposit', await depositBody(proof))).status).toBe(200);
    expect(w.sent).toHaveLength(2);
  });

  test('never sends a call for another chain than its own', async () => {
    const w = world();
    const res = await call(
      sponsor(w, { reads: fakeReads(w, 1155) }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(res.status).toBe(500);
    expect(w.sent).toHaveLength(0);
  });
});

describe('POST /gas', () => {
  test('sends the approval gas to a registered agent once, ever', async () => {
    const w = world();
    const service = sponsor(w);
    const first = await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' });
    expect(first.status).toBe(200);
    expect(w.gas).toEqual([{ to: AGENT.address, value: MILLI / 10n }]);
    expect((first.body.next as { kind: string }).kind).toBe('approve');
    const second = await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' });
    expect(second.status).toBe(429);
    expect(w.gas).toHaveLength(1);
  });

  test('a gas transfer that throws after broadcast is not sent a second time', async () => {
    const w = world();
    w.sendThrows = true;
    const service = sponsor(w);
    expect((await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' })).status).toBe(
      500,
    );
    w.sendThrows = false;
    const again = await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' });
    expect(again.status).toBe(429);
    expect(w.gas).toHaveLength(1);
  });

  test('a reverted gas transfer can be retried', async () => {
    const w = world();
    w.revert = true;
    const service = sponsor(w);
    expect((await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' })).status).toBe(
      502,
    );
    w.revert = false;
    expect((await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' })).status).toBe(
      200,
    );
    expect(w.gas).toHaveLength(2);
  });

  test("sends no gas to an agent held by the sponsor's own key", async () => {
    const w = world();
    const service = sponsor(w, { owners: owners({ '7': SPONSOR }) });
    const res = await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' });
    expect(res.status).toBe(403);
    expect(String(res.body.error)).toMatch(/sponsoring service itself/);
    expect(w.gas).toHaveLength(0);
  });

  test('sends nothing to an unregistered agent', async () => {
    const w = world();
    const res = await call(sponsor(w), '/gas', { agentRegistry: REGISTRY, agentId: '99' });
    expect(res.status).toBe(403);
    expect((await call(sponsor(w), '/gas', { agentRegistry: REGISTRY })).status).toBe(400);
    expect(w.gas).toHaveLength(0);
  });
});

describe('the ledger', () => {
  let dir: string | null = null;
  afterEach(() => {
    if (dir !== null) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  test('survives a restart, bigints included, and skips a torn last line', () => {
    dir = mkdtempSync(join(tmpdir(), 'sponsor-ledger-'));
    const path = join(dir, 'ledger.jsonl');
    const first = new SponsorLedger(path);
    first.append({
      kind: 'deposit',
      subject: AGENT.address,
      value: MILLI,
      at: NOW,
      key: 'k',
      termId: TERM,
      curveId: 1n,
      shares: 7n,
    });
    writeFileSync(path, '{"kind":"dep', { flag: 'a' });
    first.close();
    const second = new SponsorLedger(path);
    expect(second.records).toEqual([
      {
        kind: 'deposit',
        subject: AGENT.address,
        value: MILLI,
        at: NOW,
        key: 'k',
        termId: TERM,
        curveId: 1n,
        shares: 7n,
      },
    ]);
    expect(second.has('deposit', 'k')).toBe(true);
    expect(second.has('gas', 'k')).toBe(false);
  });

  test('refuses a second service on the same ledger file until the first closes it', () => {
    dir = mkdtempSync(join(tmpdir(), 'sponsor-ledger-'));
    const path = join(dir, 'ledger.jsonl');
    const first = new SponsorLedger(path);
    expect(() => new SponsorLedger(path)).toThrow(/held by process/);
    first.close();
    new SponsorLedger(path).close();
  });

  test("decides the day's limits from today's slice and the subject's own history alone", () => {
    const ledger = new SponsorLedger(null);
    const row = { kind: 'gas' as const, value: 1n };
    ledger.append({ ...row, subject: AGENT.address, at: NOW - 3 * 86_400_000, key: 'old' });
    ledger.append({ ...row, subject: CALLEE.address, at: NOW - 3 * 86_400_000, key: 'other' });
    ledger.append({ ...row, subject: CALLEE.address, at: NOW, key: 'today' });
    expect(ledger.relevant(NOW, [AGENT.address]).map((r) => r.key)).toEqual(['today', 'old']);
    expect(ledger.relevant(NOW).map((r) => r.key)).toEqual(['today']);
  });

  test('reloads a pending reservation as spent, and a settlement onto its row', () => {
    dir = mkdtempSync(join(tmpdir(), 'sponsor-ledger-'));
    const path = join(dir, 'ledger.jsonl');
    const first = new SponsorLedger(path);
    const row = { kind: 'deposit' as const, subject: AGENT.address, value: MILLI, at: NOW };
    first.reserve({ ...row, key: 'lost', termId: TERM, curveId: 1n });
    first.reserve({ ...row, key: 'landed', termId: TERM, curveId: 1n });
    first.settle('deposit', 'landed', { status: 'success', hash: PAYMENT, shares: 9n });
    first.reserve({ ...row, key: 'reverted' });
    first.settle('deposit', 'reverted', { status: 'reverted', hash: PAYMENT });
    expect(() => first.reserve({ ...row, key: 'lost' })).toThrow(/already reserved/);
    expect(() => first.settle('deposit', 'nope', { status: 'reverted', hash: PAYMENT })).toThrow(
      /no pending/,
    );

    first.close();
    const second = new SponsorLedger(path);
    expect(second.has('deposit', 'lost')).toBe(true);
    expect(second.has('deposit', 'landed')).toBe(true);
    expect(second.has('deposit', 'reverted')).toBe(false);
    expect(second.pending().map((r) => r.key)).toEqual(['lost']);
    expect(second.records.map((r) => [r.key, r.shares])).toEqual([
      ['lost', undefined],
      ['landed', 9n],
    ]);
    // A reverted reservation frees its key for a new one.
    second.reserve({ ...row, key: 'reverted' });
    expect(second.has('deposit', 'reverted')).toBe(true);
  });
});

describe('the key file and the chain', () => {
  let dir: string | null = null;
  afterEach(() => {
    if (dir !== null) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  test('reads a 0600 file and refuses one anybody else can read', () => {
    dir = mkdtempSync(join(tmpdir(), 'sponsor-key-'));
    const path = join(dir, 'key');
    // A fixed test value, not a key anyone holds.
    writeFileSync(path, `${'11'.repeat(32)}\n`);
    chmodSync(path, 0o644);
    expect(() => readKeyFile(path)).toThrow(KeyFileError);
    chmodSync(path, 0o600);
    expect(readKeyFile(path)).toBe(AGENT_KEY);
    writeFileSync(path, 'not a key');
    chmodSync(path, 0o600);
    expect(() => readKeyFile(path)).toThrow(/32-byte/);
  });

  test('refuses an RPC on another chain than the one configured', () => {
    expect(() => assertSponsorChain(13579, 13579)).not.toThrow();
    expect(() => assertSponsorChain(13579, 1155)).toThrow(/configured for chain 13579; the RPC is on chain 1155/);
  });

  test('parses the registry list and refuses it whole on one bad or foreign entry', () => {
    expect(registryList(` ${REGISTRY} `, CHAIN)).toEqual([REGISTRY]);
    expect(() => registryList(`${REGISTRY},0xabc`, CHAIN)).toThrow(/0xabc/);
    expect(() => registryList(`eip155:1155:${REGISTRY_ADDRESS}`, CHAIN)).toThrow(/not on chain/);
    expect(() => registryList(' , ', CHAIN)).toThrow(/no registry/);
  });

  test('parses an address list and refuses it whole on one bad entry', () => {
    expect(addressList(undefined)).toEqual([]);
    expect(addressList(` ${NODE.address.toLowerCase()} `)).toEqual([NODE.address]);
    expect(() => addressList(`${NODE.address},nope`)).toThrow(/nope/);
  });
});

describe('a first declaration: the uses triple is created, then the deposit', () => {
  function fresh(): World {
    const w = world();
    w.terms = new Set([SUBJECT.toLowerCase(), OBJECT.toLowerCase()]);
    return w;
  }

  test('creates nothing when the triple would be born with zero shares', async () => {
    const w = fresh();
    const reads = {
      ...fakeReads(w),
      previewTripleCreate: async () => ({
        shares: 0n,
        assetsAfterFixedFees: 0n,
        assetsAfterFees: 0n,
      }),
    } as MultiVaultReads; // The fake's members, with the one preview the test is about replaced.
    const res = await call(sponsor(w, { reads }), '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(400);
    expect(String(res.body.error)).toMatch(/would buy 0 shares/);
    expect(w.sent).toHaveLength(0);
  });

  test("creates the missing triple, then deposits the agent's position on it", async () => {
    const w = fresh();
    const res = await call(sponsor(w), '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(200);
    expect(w.sent.map((c) => c.kind)).toEqual(['create-triple', 'deposit']);
    expect(w.sent[0]!.to).toBe(MULTIVAULT);
    expect(w.sent[0]!.value).toBe(2n * MILLI);
    expect(res.body.created).toBeDefined();
    expect(res.body.receiver).toBe(AGENT.address);
  });

  test('creates no triple past depositsPerAgentPerDay creations for one agent, deposits or not', async () => {
    const w = fresh();
    const ledger = new SponsorLedger(null);
    for (const n of ['1', '2']) {
      ledger.append({
        kind: 'create',
        subject: AGENT.address,
        value: MILLI,
        at: NOW,
        key: `create:${n}`,
      });
    }
    const res = await call(
      sponsor(w, { ledger }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(res.status).toBe(429);
    expect(String(res.body.error)).toMatch(/triple creations a day/);
    expect(w.sent).toHaveLength(0);
  });

  test('creates nothing when an atom of the triple is missing', async () => {
    const w = world();
    w.terms = new Set([SUBJECT.toLowerCase()]);
    const res = await call(sponsor(w), '/deposit', await depositBody(await hireProof()));
    expect(res.status).toBe(400);
    expect(w.sent).toHaveLength(0);
  });

  test('creates nothing when the deposit itself would be refused by the budget', async () => {
    const w = fresh();
    const res = await call(
      sponsor(w, { limits: { ...LIMITS, dailyBudget: 2n * MILLI } }),
      '/deposit',
      await depositBody(await hireProof()),
    );
    expect(res.status).toBe(429);
    expect(w.sent).toHaveLength(0);
  });
});

describe('POST /mint-gas', () => {
  const HOLDER = privateKeyToAccount(`0x${'66'.repeat(32)}`);
  const ADDRESS = HOLDER.address;
  let n = 0;
  /** A request signed by `signer`, as `apps/mcp`'s loop sends it. */
  async function minted(
    signer: { address: Address; signTypedData: typeof AGENT.signTypedData },
    over: { address?: Address; chain?: number } = {},
  ) {
    const request = await signMintGasRequest(
      {
        address: over.address ?? signer.address,
        nonce: keccak256(stringToBytes(`mint-${(n += 1)}`)),
        expiresAt: Math.floor(NOW / 1000) + 600,
      },
      over.chain ?? CHAIN,
      signer,
    );
    return { request };
  }

  test('sends the mint gas to an unregistered address once, ever', async () => {
    const w = world();
    const service = sponsor(w);
    const first = await call(service, '/mint-gas', await minted(HOLDER));
    expect(first.status).toBe(200);
    expect(w.gas).toEqual([{ to: ADDRESS, value: MILLI / 10n }]);
    const second = await call(service, '/mint-gas', await minted(HOLDER));
    expect(second.status).toBe(429);
    expect(w.gas).toHaveLength(1);
  });

  test('refuses a bare address, and a request one address signs for another', async () => {
    const w = world();
    const bare = await call(sponsor(w), '/mint-gas', { address: ADDRESS });
    expect(bare.status).toBe(400);
    const forged = await call(
      sponsor(w),
      '/mint-gas',
      await minted(STRANGER, { address: ADDRESS }),
    );
    expect(forged.status).toBe(401);
    const otherChain = await call(sponsor(w), '/mint-gas', await minted(HOLDER, { chain: 1155 }));
    expect(otherChain.status).toBe(400);
    expect(w.gas).toHaveLength(0);
  });

  test('spends a signed request once; a reverted send gave its value back and may retry', async () => {
    const w = world();
    w.revert = true;
    const service = sponsor(w);
    const body = await minted(HOLDER);
    expect((await call(service, '/mint-gas', body)).status).toBe(502);
    w.revert = false;
    expect((await call(service, '/mint-gas', body)).status).toBe(200);
    expect((await call(service, '/mint-gas', body)).status).toBe(409);
    expect(w.gas).toHaveLength(2);
  });

  test('stops at the daily cap of new agents, whoever asks', async () => {
    const w = world();
    const service = sponsor(w);
    for (const k of ['67', '68']) {
      const signer = privateKeyToAccount(`0x${k.repeat(32)}`);
      expect((await call(service, '/mint-gas', await minted(signer))).status).toBe(200);
    }
    const third = await call(service, '/mint-gas', await minted(HOLDER));
    expect(third.status).toBe(429);
    expect(String(third.body.error)).toMatch(/new agents a day/);
    expect(w.gas).toHaveLength(2);
  });

  test('sends nothing to an address that already holds an agent', async () => {
    const w = world();
    const held = await call(sponsor(w), '/mint-gas', await minted(AGENT));
    expect(held.status).toBe(403);
    expect(w.gas).toHaveLength(0);
  });

  test('answers 503 when it is off, and sends nothing to itself', async () => {
    const w = world();
    const off = await call(
      sponsor(w, { limits: { ...LIMITS, mintGas: null } }),
      '/mint-gas',
      await minted(HOLDER),
    );
    expect(off.status).toBe(503);
    const self = await call(sponsor(w), '/mint-gas', await minted(SPONSOR_ACCOUNT));
    expect(self.status).toBe(403);
    expect(w.gas).toHaveLength(0);
  });
});

describe('POST /identity', () => {
  const pinned = async (thing: Parameters<typeof thingUri>[0]) => thingUri(thing);

  test('pins both documents even when every term exists, and sends nothing', async () => {
    const w = world();
    const pins: string[] = [];
    const reads = { ...fakeReads(w), termExists: async () => true } as MultiVaultReads; // Every term exists.
    const res = await call(
      sponsor(w, {
        reads,
        pinThing: async (thing) => {
          pins.push(thing.name);
          return thingUri(thing);
        },
      }),
      '/identity',
      { agentRegistry: REGISTRY, agentId: '7' },
    );
    expect(res.status).toBe(200);
    expect(res.body.sent).toEqual([]);
    expect(pins).toHaveLength(2);
    expect(w.sent).toHaveLength(0);
  });

  test('pins both documents, then creates the two atoms and three triples, all to the MultiVault', async () => {
    const w = world();
    const res = await call(sponsor(w, { pinThing: pinned }), '/identity', {
      agentRegistry: REGISTRY,
      agentId: '7',
    });
    expect(res.status).toBe(200);
    expect(w.sent.map((c) => c.kind)).toEqual([
      'create-atom',
      'create-atom',
      'create-triple',
      'create-triple',
      'create-triple',
    ]);
    expect(w.sent.every((c) => c.to === MULTIVAULT)).toBe(true);
    expect(res.body.identityAtom).toBeDefined();
  });

  test('sends nothing when a pin does not return the uri the atom derives from', async () => {
    const w = world();
    const res = await call(sponsor(w, { pinThing: async () => 'ipfs://bafywrong' }), '/identity', {
      agentRegistry: REGISTRY,
      agentId: '7',
    });
    expect(res.status).toBe(502);
    expect(w.sent).toHaveLength(0);
  });

  test('stops at the daily cap of new identities, and refuses an unregistered agent', async () => {
    const w = world();
    let pins = 0;
    const service = sponsor(w, {
      pinThing: async (thing) => {
        pins += 1;
        return pinned(thing);
      },
      owners: owners({ '7': AGENT.address, '8': CALLEE.address, '9': STRANGER.address }),
    });
    for (const agentId of ['7', '8']) {
      expect((await call(service, '/identity', { agentRegistry: REGISTRY, agentId })).status).toBe(
        200,
      );
    }
    expect(pins).toBe(4);
    const third = await call(service, '/identity', { agentRegistry: REGISTRY, agentId: '9' });
    expect(third.status).toBe(429);
    // Refused before anything was pinned for it.
    expect(pins).toBe(4);
    const unknown = await call(service, '/identity', { agentRegistry: REGISTRY, agentId: '10' });
    expect(unknown.status).toBe(403);
  });

  test('answers 503 without a pinning key', async () => {
    const w = world();
    const res = await call(sponsor(w), '/identity', { agentRegistry: REGISTRY, agentId: '7' });
    expect(res.status).toBe(503);
    expect(w.sent).toHaveLength(0);
  });

  test('answers 400 when the identity cannot be planned for the agent', async () => {
    const w = world();
    const reads = {
      ...fakeReads(w),
      atomId: async () => {
        throw new Error('no atom id for this agent');
      },
    } as MultiVaultReads; // Every other member is the fixture's.
    const res = await call(sponsor(w, { reads, pinThing: pinned }), '/identity', {
      agentRegistry: REGISTRY,
      agentId: '7',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('no atom id for this agent');
    expect(w.sent).toHaveLength(0);
  });

  test('sends nothing when the pinning service fails', async () => {
    const w = world();
    const failing = async (): Promise<string> => {
      throw new Error('pinning service down');
    };
    const res = await call(sponsor(w, { pinThing: failing }), '/identity', {
      agentRegistry: REGISTRY,
      agentId: '7',
    });
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/returned null/);
    expect(w.sent).toHaveLength(0);
  });

  test('stops at a reverted send, which is not counted as spent', async () => {
    const w = world();
    w.revert = true;
    const ledger = new SponsorLedger(null);
    const res = await call(sponsor(w, { pinThing: pinned, ledger }), '/identity', {
      agentRegistry: REGISTRY,
      agentId: '7',
    });
    expect(res.status).toBe(502);
    expect(String(res.body.error)).toMatch(/reverted/);
    expect(res.body.sent).toEqual([]);
    expect(w.sent).toHaveLength(1);
    expect(ledger.pending()).toHaveLength(0);
    expect(ledger.relevant(NOW)).toHaveLength(0);
  });
});

describe('a request from somewhere other than this machine', () => {
  const ADDRESS = privateKeyToAccount(`0x${'66'.repeat(32)}`).address;

  test('a text/plain POST, which any web page can send, spends nothing', async () => {
    const w = world();
    const response = await sponsor(w).fetch(
      post('/mint-gas', { address: ADDRESS }, { 'content-type': 'text/plain;charset=UTF-8' }),
    );
    expect(response.status).toBe(415);
    expect(w.gas).toHaveLength(0);
  });

  test('a rebinding Host and a foreign Origin are refused before the route runs', async () => {
    const w = world();
    const service = sponsor(w);
    const rebound = await service.fetch(
      post('/gas', { agentRegistry: REGISTRY, agentId: '7' }, { host: 'attacker.example:3200' }),
    );
    expect(rebound.status).toBe(403);
    const page = await service.fetch(
      post(
        '/gas',
        { agentRegistry: REGISTRY, agentId: '7' },
        { origin: 'https://attacker.example' },
      ),
    );
    expect(page.status).toBe(403);
    expect(w.gas).toHaveLength(0);
  });
});

describe('a send whose receipt does not come in time', () => {
  test('answers 504, keeps the spend pending with its hash, and frees the queue', async () => {
    const w = world();
    w.unconfirmed = true;
    const ledger = new SponsorLedger(null);
    const service = sponsor(w, { ledger });
    const res = await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' });
    expect(res.status).toBe(504);
    const key = `gas:${AGENT.address.toLowerCase()}`;
    expect(ledger.pending().map((r) => r.key)).toEqual([key]);
    expect(ledger.hashOf('gas', key)).toBe(res.body.pending as Hex);
    // Still spent: the agent does not get its gas a second time while the first may land.
    w.unconfirmed = false;
    expect((await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '7' })).status).toBe(
      429,
    );
    // And the queue moved on: another agent's request is served.
    expect((await call(service, '/gas', { agentRegistry: REGISTRY, agentId: '8' })).status).toBe(
      200,
    );
  });

  test('the hash of a pending send survives a restart', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sponsor-ledger-'));
    try {
      const path = join(dir, 'ledger.jsonl');
      const first = new SponsorLedger(path);
      first.reserve({ kind: 'gas', subject: AGENT.address, value: 1n, at: NOW, key: 'g' });
      first.noteSent('gas', 'g', PAYMENT);
      first.close();
      const second = new SponsorLedger(path);
      expect(second.pending().map((r) => r.key)).toEqual(['g']);
      expect(second.hashOf('gas', 'g')).toBe(PAYMENT);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a chain that cannot be read', () => {
  const outage = (): never => {
    throw new Error('HTTP request failed. URL: https://rpc.example/v2/SECRETKEY');
  };

  test("the requester's owner unreadable is a 503 with a retry hint, not a refusal", async () => {
    const w = world();
    const service = sponsor(w, {
      owners: { ownerOf: async () => outage(), agentWalletOf: async () => null },
    });
    const response = await service.fetch(post('/deposit', await depositBody(await hireProof())));
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ retry: true });
    expect(text).not.toContain('SECRETKEY');
    expect(w.sent).toHaveLength(0);
  });

  test('the same on /gas, which also asks who holds the agent', async () => {
    const w = world();
    const service = sponsor(w, {
      owners: { ownerOf: async () => outage(), agentWalletOf: async () => null },
    });
    const gas = await service.fetch(post('/gas', { agentRegistry: REGISTRY, agentId: '7' }));
    expect(gas.status).toBe(503);
    expect(gas.headers.get('retry-after')).toBe('5');
    expect(w.sent).toHaveLength(0);
  });

  test('a proof the chain could not be read for is a 503, not a 403', async () => {
    // A receipt signed by NODE for agent 8 (held by CALLEE) makes the check ask agent 8's wallet.
    const w = world();
    const toNode = {
      getTransaction: async () => ({ from: AGENT.address, to: NODE.address, value: 5n * MILLI }),
      getTransactionReceipt: async () => ({ status: 'success' as const }),
    };
    const held = owners();
    const service = sponsor(w, {
      payments: toNode,
      owners: { ownerOf: held.ownerOf, agentWalletOf: async () => outage() },
    });
    const response = await service.fetch(
      post('/deposit', await depositBody(await hireProof(5n * MILLI, NODE))),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.retry).toBe(true);
    expect(String(body.error)).toMatch(/could not be read/);
    expect(w.sent).toHaveLength(0);
  });

  test('a registry read that reverts is "none", and every other failure is rethrown', () => {
    expect(nullOnRevert(new Error('execution reverted'))).toBeNull();
    const down = new Error('fetch failed');
    expect(() => nullOnRevert(down)).toThrow(down);
  });
});

describe('a request that fails inside a route', () => {
  test('answers a generic 500 and logs the detail with the RPC URL cut to its host', async () => {
    const w = world();
    const lines: string[] = [];
    const service = sponsor(w, {
      log: (line) => lines.push(line),
      owners: {
        ownerOf: async () => AGENT.address,
        agentWalletOf: async () => null,
      },
      holdings: {
        agentsHeldBy: async () => {
          throw new Error('HTTP request failed. URL: https://rpc.example/v2/SECRETKEY');
        },
      },
    });
    const body = await signMintGasRequest(
      {
        address: STRANGER.address,
        nonce: keccak256(stringToBytes('fail')),
        expiresAt: Math.floor(NOW / 1000) + 60,
      },
      CHAIN,
      STRANGER,
    );
    const response = await service.fetch(post('/mint-gas', { request: body }));
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).not.toContain('SECRETKEY');
    expect(text).not.toContain('rpc.example');
    expect(lines.join('\n')).toContain('https://rpc.example/…');
    expect(lines.join('\n')).not.toContain('SECRETKEY');
  });
});

describe('POST /list-tool', () => {
  const TOOL = 'https://example.com/mcp';
  const SKILL = 'https://github.com/a/b?skill=c';
  const pinned: string[] = [];
  const admitted: string[] = [];
  const listing = (w: World, over: Partial<Parameters<typeof createSponsor>[0]> = {}) =>
    sponsor(w, {
      pinThing: async (thing) => {
        pinned.push(thing.url);
        return thingUri(thing);
      },
      resolveTool: async () => ({ ok: true }),
      // A form with no type (ADR `0192`), so a listing here is one atom; the typed forms are tested apart.
      admitTool: async (url) => {
        admitted.push(url);
        return { ok: true, form: 'a2a-card' };
      },
      listToolOrigins: ['http://localhost:5173'],
      ...over,
    });
  const signedFor = async (url: string, signer = AGENT) =>
    signListToolRequest(
      {
        address: signer.address,
        url,
        nonce: keccak256(stringToBytes(Math.random().toString())),
        expiresAt: Math.floor(NOW / 1000) + 600,
      },
      CHAIN,
      { signTypedData: (data) => signer.signTypedData(data) },
    );

  afterEach(() => {
    pinned.length = 0;
    admitted.length = 0;
  });

  test('says what the URL was listed as', async () => {
    const res = await call(listing(world()), '/list-tool', { url: TOOL });
    expect(res.status).toBe(200);
    expect(res.body.form).toBe('a2a-card');
    expect(admitted).toEqual([TOOL]);
  });

  test('refuses what is not a tool, with its rule, before pinning or sending', async () => {
    for (const rule of ['not-a-tool', 'unreachable', 'private-address'] as const) {
      const w = world();
      const res = await call(
        listing(w, { admitTool: async () => ({ ok: false, rule, reason: `because ${rule}` }) }),
        '/list-tool',
        { url: TOOL },
      );
      expect(res.status).toBe(422);
      expect(res.body.rule).toBe(rule);
      expect(res.body.error).toBe(`because ${rule}`);
      expect(pinned).toHaveLength(0);
      expect(w.sent).toHaveLength(0);
    }
  });

  test('refuses a URL that carries a value, before it is checked, pinned or sent (task 123, ADR 0190)', async () => {
    const KEY = 'sk_live_51Hq9d2eZvKYlo2C8xY7Qw3';
    let resolved = false;
    for (const [url, listable] of [
      [`${TOOL}?api_key=${KEY}`, `${TOOL}?api_key=`],
      [`https://example.com/mcp/${KEY}`, 'https://example.com/mcp/:id'],
      [`https://example.com/u/alice@example.com/mcp`, 'https://example.com/u/:id/mcp'],
    ] as const) {
      const w = world();
      const service = listing(w, {
        resolveTool: async () => ((resolved = true), { ok: true }),
      });
      const res = await call(service, '/list-tool', { url });
      expect(res.status, url).toBe(422);
      expect(res.body.rule, url).toBe('endpoint-private');
      expect(res.body.listable, url).toBe(listable);
      expect(JSON.stringify(res.body.listable)).not.toContain(KEY);
      const signed = await call(service, '/list-tool', { url, request: await signedFor(url) });
      expect(signed.body.rule, url).toBe('endpoint-private');
      expect(pinned).toHaveLength(0);
      expect(admitted).toHaveLength(0);
      expect(w.sent).toHaveLength(0);
    }
    expect(resolved).toBe(false);
    // The form it names is accepted, and a skill's `?skill=` and a GitHub URL's other parameters, which
    // `canonicalToolUrl` drops before anything is written, still list.
    for (const url of [`${TOOL}?api_key=`, SKILL, 'https://github.com/a/b?skill=c&token=abc123def456']) {
      const res = await call(listing(world()), '/list-tool', { url });
      expect(res.status, url).toBe(200);
      expect(String(res.body.url)).not.toContain('token');
    }
  });

  test('a refusal does not count against the limits', async () => {
    const w = world();
    const ledger = new SponsorLedger(null);
    const refusing = listing(w, {
      ledger,
      admitTool: async () => ({ ok: false, rule: 'not-a-tool', reason: 'no' }),
    });
    for (const n of ['1', '2', '3']) {
      expect((await call(refusing, '/list-tool', { url: `${TOOL}${n}` })).status).toBe(422);
    }
    expect(ledger.records).toHaveLength(0);
    // The anonymous cap in these tests is 2: nothing above was counted.
    const accepting = listing(w, { ledger });
    expect((await call(accepting, '/list-tool', { url: `${TOOL}8` })).status).toBe(200);
    expect((await call(accepting, '/list-tool', { url: `${TOOL}9` })).status).toBe(200);
  });

  test('answers 503 with retry when it cannot tell whether the URL is a tool', async () => {
    const w = world();
    const res = await call(
      listing(w, {
        admitTool: async () => {
          throw new Error('GitHub answered HTTP 403');
        },
      }),
      '/list-tool',
      { url: TOOL },
    );
    expect(res.status).toBe(503);
    expect(res.body.retry).toBe(true);
    expect(w.sent).toHaveLength(0);
  });

  test('does not ask whether a URL already listed is a tool: the gate is on listing', async () => {
    const w = world();
    const plan = await planToolListing({ url: TOOL, reads: fakeReads(w) });
    w.terms.add(plan.atomId.toLowerCase());
    const res = await call(
      listing(w, { admitTool: async () => ({ ok: false, rule: 'not-a-tool', reason: 'no' }) }),
      '/list-tool',
      { url: TOOL },
    );
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(false);
    expect(res.body.form).toBeUndefined();
  });

  test("asks with the URL as it would be listed, and GitHub's own spelling", async () => {
    const asked: [string, string | undefined][] = [];
    await call(
      listing(world(), {
        resolveTool: async () => ({ ok: true, fullName: 'Acme/Tool' }),
        admitTool: async (url, fullName) => {
          asked.push([url, fullName]);
          return { ok: true, form: 'mcp-registry' };
        },
      }),
      '/list-tool',
      { url: 'https://github.com/acme/tool/tree/main' },
    );
    expect(asked).toEqual([['https://github.com/Acme/Tool', 'Acme/Tool']]);
  });

  test('lists a tool URL unsigned: pins its Thing, creates its atom on the MultiVault', async () => {
    const w = world();
    const res = await call(listing(w), '/list-tool', { url: TOOL });
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(true);
    expect(w.sent.map((c) => c.kind)).toEqual(['create-atom']);
    expect(w.sent[0]!.to).toBe(MULTIVAULT);
    expect(w.sent[0]!.value).toBe(2n * MILLI);
    expect(pinned).toEqual([TOOL]);
    expect(res.body.repositoryAtomId).toBeUndefined();
  });

  test('lists a skill with its repository and the source triple', async () => {
    const w = world();
    const res = await call(listing(w), '/list-tool', { url: SKILL });
    expect(res.status).toBe(200);
    // The atoms, `(skill, source, repository)`, and `(skill, has type, Skill)` (ADR `0192`).
    expect(w.sent.map((c) => c.kind)).toEqual(['create-atom', 'create-triple', 'create-triple']);
    expect(w.sent[0]!.value).toBe(4n * MILLI);
    expect(pinned).toEqual([SKILL, 'https://github.com/a/b']);
    expect(res.body.repositoryAtomId).toBeDefined();
    expect(res.body.sourceTriple).toBeDefined();
  });

  test('types an MCP endpoint, and gives a listed skill its type without asking again (task 127, ADR 0192)', async () => {
    const w = world();
    const mcp = await call(listing(w, { admitTool: async () => ({ ok: true, form: 'mcp-endpoint' }) }), '/list-tool', { url: TOOL });
    expect(mcp.status).toBe(200);
    const typed = w.sent.at(-1);
    expect(typed?.kind).toBe('create-triple');
    const args = decodeFunctionData({ abi: multiVaultDeclareAbi, data: typed!.data }).args;
    expect((args?.[2] as Hex[])[0]).toBe('0xb52bb294a1cbf67a3fccc6bc8423e0758a11acfeb60caf6a0465ffca9ec3ae79');

    const v = world();
    const plan = await planToolListing({ url: SKILL, reads: fakeReads(v) });
    for (const id of [plan.atomId, plan.repository!.atomId, plan.repository!.sourceTripleId]) v.terms.add(id.toLowerCase());
    const asked: string[] = [];
    const again = await call(
      listing(v, {
        admitTool: async (url) => {
          asked.push(url);
          return { ok: false, rule: 'not-a-tool', reason: 'no' };
        },
      }),
      '/list-tool',
      { url: SKILL },
    );
    expect(again.status).toBe(200);
    expect(asked).toEqual([]);
    expect(v.sent.map((c) => c.kind)).toEqual(['create-triple']);

    // Somebody else's atom with no repository behind it: what would be created is admitted first (ADR 0163).
    const u = world();
    u.terms.add(plan.atomId.toLowerCase());
    const refused = await call(
      listing(u, {
        admitTool: async (url) => {
          asked.push(url);
          return { ok: false, rule: 'not-a-tool', reason: 'no' };
        },
      }),
      '/list-tool',
      { url: SKILL },
    );
    expect(refused.status).toBe(422);
    expect(asked).toHaveLength(1);
    expect(u.sent).toHaveLength(0);
  });

  test('answers created: false, and spends nothing, when the tool is already listed', async () => {
    const w = world();
    const plan = await planToolListing({ url: TOOL, reads: fakeReads(w) });
    w.terms.add(plan.atomId.toLowerCase());
    const res = await call(listing(w), '/list-tool', { url: TOOL });
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(false);
    expect(res.body.transactions).toEqual([]);
    expect(pinned).toHaveLength(0);
    expect(w.sent).toHaveLength(0);
  });

  test("lists a skill under GitHub's spelling, whatever path, query or case was pasted", async () => {
    const w = world();
    const canonical = await planToolListing({
      url: 'https://github.com/Wieedze/ARP?skill=arp',
      reads: fakeReads(w),
    });
    for (const id of [
      canonical.atomId,
      canonical.repository!.atomId,
      canonical.repository!.sourceTripleId,
      canonical.type!.tripleId,
    ])
      w.terms.add(id.toLowerCase());
    const service = listing(w, {
      resolveTool: async () => ({ ok: true, fullName: 'Wieedze/ARP' }),
    });
    for (const url of [
      'https://github.com/wieedze/arp?skill=arp',
      'https://github.com/Wieedze/ARP/tree/main?skill=arp',
      'https://github.com/Wieedze/ARP?skill=arp&ref=x',
      'https://github.com:8080/Wieedze/ARP.git?skill=arp',
    ]) {
      const res = await call(service, '/list-tool', { url });
      expect(res.status).toBe(200);
      expect(res.body.created).toBe(false);
      expect(res.body.atomId).toBe(canonical.atomId);
    }
    expect(w.sent).toHaveLength(0);
  });

  test("reuses a seeded repository's spelling when GitHub spells it in another case", async () => {
    const w = world();
    const seeded = await planToolListing({
      url: 'https://github.com/leonxlnx/taste-skill?skill=design-taste-frontend',
      reads: fakeReads(w),
    });
    for (const id of [seeded.atomId, seeded.repository!.atomId, seeded.repository!.sourceTripleId, seeded.type!.tripleId])
      w.terms.add(id.toLowerCase());
    const service = listing(w, {
      resolveTool: async () => ({ ok: true, fullName: 'Leonxlnx/taste-skill' }),
      repoSpellings: async () => [
        { spelling: 'LEONXLNX/taste-skill', termId: `0x${'99'.repeat(32)}` },
        { spelling: 'leonxlnx/taste-skill', termId: seeded.repository!.atomId },
      ],
    });
    for (const url of [
      'https://github.com/leonxlnx/taste-skill?skill=design-taste-frontend',
      'https://github.com/Leonxlnx/taste-skill?skill=design-taste-frontend',
    ]) {
      const res = await call(service, '/list-tool', { url });
      expect(res.status).toBe(200);
      expect(res.body.created).toBe(false);
      expect(res.body.atomId).toBe(seeded.atomId);
    }
    expect(w.sent).toHaveLength(0);
  });

  test('answers 503 when the indexer cannot be asked for existing spellings', async () => {
    const w = world();
    const res = await call(
      listing(w, {
        repoSpellings: async () => {
          throw new Error('the indexer answered HTTP 502');
        },
      }),
      '/list-tool',
      { url: SKILL },
    );
    expect(res.status).toBe(503);
    expect(w.sent).toHaveLength(0);
  });

  test('stops all listings at the daily total, however many keys sign them', async () => {
    const w = world();
    const service = listing(w, { limits: { ...LIMITS, anonymousListingsPerDay: 10 } });
    for (const n of ['1', '2', '3', '4']) {
      const signer = privateKeyToAccount(`0x${n.repeat(64)}`);
      const url = `${TOOL}${n}`;
      expect(
        (await call(service, '/list-tool', { url, request: await signedFor(url, signer) })).status,
      ).toBe(200);
    }
    const fifth = await call(service, '/list-tool', { url: `${TOOL}5` });
    expect(fifth.status).toBe(429);
    expect(String(fifth.body.error)).toMatch(/in all/);
    expect(w.sent).toHaveLength(4);
  });

  test('refuses a URL longer than any tool URL', async () => {
    const res = await call(listing(world()), '/list-tool', { url: `${TOOL}/${'a'.repeat(2_100)}` });
    expect(res.status).toBe(400);
    expect(res.body.rule).toBe('url');
  });

  test('stops unsigned listings at the anonymous cap; a signed one uses its own limit', async () => {
    const w = world();
    const service = listing(w);
    for (const n of ['1', '2']) {
      expect((await call(service, '/list-tool', { url: `${TOOL}${n}` })).status).toBe(200);
    }
    const third = await call(service, '/list-tool', { url: `${TOOL}3` });
    expect(third.status).toBe(429);
    expect(third.body.rule).toBe('limit');
    const signed = await call(service, '/list-tool', {
      url: `${TOOL}3`,
      request: await signedFor(`${TOOL}3`),
    });
    expect(signed.status).toBe(200);
    expect(w.sent).toHaveLength(3);
  });

  test('refuses a signature over another URL, and a signed request used twice', async () => {
    const w = world();
    const service = listing(w);
    const other = await call(service, '/list-tool', { url: TOOL, request: await signedFor(SKILL) });
    expect(other.status).toBe(400);
    expect(other.body.rule).toBe('signature');
    const request = await signedFor(TOOL);
    expect((await call(service, '/list-tool', { url: TOOL, request })).status).toBe(200);
    const again = await call(service, '/list-tool', { url: TOOL, request });
    expect(again.status).toBe(409);
    expect(w.sent).toHaveLength(1);
  });

  test('refuses a URL that does not exist, or is not a tool, before pinning or sending', async () => {
    const w = world();
    const missing = await call(
      listing(w, { resolveTool: async () => ({ ok: false, reason: 'no such repository' }) }),
      '/list-tool',
      { url: SKILL },
    );
    expect(missing.status).toBe(422);
    expect(missing.body.rule).toBe('resolves');
    const notTool = await call(listing(w), '/list-tool', { url: 'not a url' });
    expect(notTool.status).toBe(400);
    expect(notTool.body.rule).toBe('url');
    expect(pinned).toHaveLength(0);
    expect(w.sent).toHaveLength(0);
  });

  test('answers 503 when the URL cannot be checked, and when listing is not configured', async () => {
    const w = world();
    const down = await call(
      listing(w, {
        resolveTool: async () => {
          throw new Error('GitHub answered HTTP 403');
        },
      }),
      '/list-tool',
      { url: SKILL },
    );
    expect(down.status).toBe(503);
    expect(down.body.retry).toBe(true);
    const off = await call(sponsor(w), '/list-tool', { url: TOOL });
    expect(off.status).toBe(503);
    expect(w.sent).toHaveLength(0);
  });

  test('answers the web app from its origin on this route alone', async () => {
    const w = world();
    const service = listing(w);
    const preflight = await service.fetch(
      new Request('http://sponsor/list-tool', {
        method: 'OPTIONS',
        headers: { host: 'sponsor', origin: 'http://localhost:5173' },
      }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const posted = await service.fetch(
      post('/list-tool', { url: TOOL }, { origin: 'http://localhost:5173' }),
    );
    expect(posted.status).toBe(200);
    expect(posted.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const elsewhere = await service.fetch(
      post('/list-tool', { url: TOOL }, { origin: 'https://evil.example' }),
    );
    expect(elsewhere.status).toBe(403);
    const gas = await service.fetch(
      post('/gas', { agentRegistry: REGISTRY, agentId: '7' }, { origin: 'http://localhost:5173' }),
    );
    expect(gas.status).toBe(403);
    expect(w.gas).toHaveLength(0);
  });

  test('sends nothing when the pinning service fails', async () => {
    const w = world();
    const res = await call(
      listing(w, {
        pinThing: async () => {
          throw new Error('pinning service down');
        },
      }),
      '/list-tool',
      { url: TOOL },
    );
    expect(res.status).toBe(502);
    expect(res.body.rule).toBe('pin');
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a request signed for another chain', async () => {
    const request = await signListToolRequest(
      {
        address: AGENT.address,
        url: TOOL,
        nonce: keccak256(stringToBytes('other-chain')),
        expiresAt: Math.floor(NOW / 1000) + 600,
      },
      1,
      { signTypedData: (data) => AGENT.signTypedData(data) },
    );
    const res = await call(listing(world()), '/list-tool', { url: TOOL, request });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('request is for chain 1');
  });

  test('a listing sent and not confirmed is not sent again until the operator reconciles it', async () => {
    const w = world();
    const ledger = new SponsorLedger(null);
    const service = listing(w, { ledger });
    w.unconfirmed = true;
    expect((await call(service, '/list-tool', { url: TOOL })).status).toBe(504);
    w.unconfirmed = false;
    const sentBefore = w.sent.length;
    const again = await call(service, '/list-tool', { url: TOOL });
    expect(again.status).toBe(409);
    expect(again.body.rule).toBe('pending');
    expect(w.sent).toHaveLength(sentBefore);
  });

  test('stops at a reverted send, which is not counted as spent', async () => {
    const w = world();
    w.revert = true;
    const ledger = new SponsorLedger(null);
    const res = await call(listing(w, { ledger }), '/list-tool', { url: TOOL });
    expect(res.status).toBe(502);
    expect(String(res.body.error)).toMatch(/reverted/);
    expect(res.body.transactions).toEqual([]);
    expect(ledger.pending()).toHaveLength(0);
  });
});

describe('POST /propose-category', () => {
  const logged: unknown[] = [];
  const known = new Set(['tool', 'design']);
  const nodes = new Set(['branding']);
  const categories = {
    isCategory: async (label: string) => known.has(label),
    isKnown: async (label: string) => known.has(label) || nodes.has(label),
    isTool: async (id: Hex) => id === OBJECT,
    invalidate: () => {},
    attestors: [SPONSOR],
    compounds: new Map<string, string>(),
    log: (entry: unknown) => {
      logged.push(entry);
    },
  };
  const proposal = (over: Record<string, unknown> = {}) => ({
    label: 'Typography',
    parent: 'design',
    subjectId: OBJECT,
    reason: 'none of the design children is about type',
    ...over,
  });
  const fresh = () => {
    const w = world();
    w.terms = new Set([OBJECT.toLowerCase()]);
    return w;
  };
  let nonce = 0;
  /** The same proposal, signed by the agent `account` holds (ADR `0146`): agent 7 is `AGENT`, 8 is `CALLEE`. */
  const signed = async (over: Record<string, unknown> = {}, account = AGENT, agentId = '7') => {
    const p = proposal(over);
    return {
      request: await signCategoryRequest(
        {
          agent: account.address,
          agentRegistry: REGISTRY,
          agentId,
          label: String(p.label),
          parent: String(p.parent ?? ''),
          subject: p.subjectId as Hex,
          reason: String(p.reason ?? ''),
          nonce: keccak256(stringToBytes(`category-${++nonce}`)),
          expiresAt: Math.floor(NOW / 1000) + 600,
        },
        CHAIN,
        account,
      ),
    };
  };

  afterEach(() => {
    logged.length = 0;
  });

  test('writes the atom, the parent edge and the tag on the MultiVault, and logs the reason', async () => {
    const w = fresh();
    const res = await call(sponsor(w, { categories }), '/propose-category', await signed());
    expect(res.status).toBe(200);
    expect(res.body.label).toBe('typography');
    expect(w.sent.map((c) => c.kind)).toEqual(['create-atom', 'create-triple', 'create-triple']);
    expect(w.sent.every((c) => c.to === MULTIVAULT)).toBe(true);
    expect(w.sent.every((c) => c.value === 2n * MILLI)).toBe(true);
    expect(logged).toEqual([
      expect.objectContaining({
        label: 'typography',
        parent: 'design',
        reason: 'none of the design children is about type',
        agent: AGENT.address,
        transactions: expect.arrayContaining([expect.any(String)]),
      }),
    ]);
  });

  test('tags with an existing category: one tag, no parent, no reason, its own cap', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    const res = await call(service, '/propose-category', { label: 'Design', subjectId: OBJECT });
    expect(res.status).toBe(200);
    expect(res.body.newCategory).toBe(false);
    expect(res.body.parent).toBeNull();
    expect(w.sent.map((c) => c.kind)).toEqual(['create-triple']);
    expect(logged).toEqual([expect.objectContaining({ newCategory: false, parent: null })]);
  });

  test('refuses to tag with the root', async () => {
    const res = await call(sponsor(fresh(), { categories }), '/propose-category', {
      label: 'tool',
      subjectId: OBJECT,
    });
    expect(res.status).toBe(422);
    expect(res.body.rule).toBe('root');
  });

  test('answers the web app from its origin, with a preflight', async () => {
    const service = sponsor(fresh(), { categories, listToolOrigins: ['http://localhost:5173'] });
    const preflight = await service.fetch(
      new Request('http://sponsor/propose-category', {
        method: 'OPTIONS',
        headers: { host: 'sponsor', origin: 'http://localhost:5173' },
      }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const elsewhere = await service.fetch(
      post('/propose-category', proposal(), { origin: 'https://evil.example' }),
    );
    expect(elsewhere.status).toBe(403);
  });

  test('refuses by the rule that refused: a hyphen, a tied node, a parent off the tree, no reason', async () => {
    const service = sponsor(fresh(), { categories });
    const cases: [Record<string, unknown>, string][] = [
      [{ label: 'web-design' }, 'hyphen'],
      [{ label: 'branding' }, 'exists'],
      [{ parent: 'nowhere' }, 'parent'],
      [{ reason: '  ' }, 'reason'],
      [{ subjectId: `0x${'cd'.repeat(32)}` }, 'skill'],
    ];
    for (const [over, rule] of cases) {
      const res = await call(service, '/propose-category', proposal(over));
      expect(res.status).toBe(422);
      expect(res.body.rule).toBe(rule);
    }
    expect(logged).toHaveLength(0);
  });

  test('refuses a label with a # or : and look-alikes, so the cap cannot be split', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    for (const label of ['x#1', 'x:0x1', 'de\u200bsign', 'd\u0435sign', 'a\u001bb']) {
      const res = await call(service, '/propose-category', proposal({ label }));
      expect(res.status).toBe(422);
      expect(res.body.rule).toBe('charset');
    }
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a label already in the tree in any state, and a subject that is not a tool', async () => {
    const service = sponsor(fresh(), { categories });
    const tied = await call(service, '/propose-category', proposal({ label: 'branding' }));
    expect(tied.status).toBe(422);
    expect(tied.body.rule).toBe('exists');
    const notTool = await call(
      sponsor(fresh(), { categories: { ...categories, isTool: async () => false } }),
      '/propose-category',
      proposal(),
    );
    expect(notTool.status).toBe(422);
    expect(notTool.body.rule).toBe('skill');
  });

  test('counts the same label under another parent as another proposal', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    expect((await call(service, '/propose-category', await signed())).status).toBe(200);
    expect(
      (await call(service, '/propose-category', await signed({ parent: 'tool' }, CALLEE, '8')))
        .status,
    ).toBe(200);
    const third = await call(
      service,
      '/propose-category',
      await signed({ parent: 'tool', label: 'icons' }, CALLEE, '8'),
    );
    expect(third.status).toBe(429);
  });

  test('backs an edge that exists with no attestor position instead of skipping it', async () => {
    const w = fresh();
    const planned = await planCategory(
      { label: 'typography', parent: 'design', subjectId: OBJECT, reason: 'r' },
      { reads: fakeReads(w), isCategory: categories.isCategory, compounds: categories.compounds },
    );
    if (planned.status !== 'planned') throw new Error('expected a plan');
    w.terms.add(planned.subDomainTripleId!.toLowerCase());
    const res = await call(sponsor(w, { categories }), '/propose-category', await signed());
    expect(res.status).toBe(200);
    expect(w.sent.map((c) => c.kind)).toEqual(['create-atom', 'create-triple', 'deposit']);
    const { args } = decodeFunctionData({ abi: depositAbi, data: w.sent[2]!.data });
    expect(args[0]).toBe(SPONSOR);
    expect(args[1]).toBe(planned.subDomainTripleId!);
  });

  test('stops at the daily cap of new categories', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    expect((await call(service, '/propose-category', await signed())).status).toBe(200);
    expect(
      (await call(service, '/propose-category', await signed({ label: 'icons' }, CALLEE, '8')))
        .status,
    ).toBe(200);
    const third = await call(
      service,
      '/propose-category',
      await signed({ label: 'colour' }, CALLEE, '8'),
    );
    expect(third.status).toBe(429);
    expect(third.body.rule).toBe('limit');
    expect(w.sent).toHaveLength(6);
  });

  test('refuses a new category without an agent signature, and still tags with an existing one', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    const unsigned = await call(service, '/propose-category', proposal());
    expect(unsigned.status).toBe(403);
    expect(unsigned.body.rule).toBe('agent');
    expect(w.sent).toHaveLength(0);
    expect((await call(service, '/propose-category', { label: 'design', subjectId: OBJECT })).status).toBe(200);
  });

  test('refuses a signer that does not hold the agent it names', async () => {
    const w = fresh();
    const res = await call(
      sponsor(w, { categories }),
      '/propose-category',
      await signed({}, STRANGER, '7'),
    );
    expect(res.status).toBe(403);
    expect(res.body.rule).toBe('agent');
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a tampered request and an expired one', async () => {
    const service = sponsor(fresh(), { categories });
    const body = await signed();
    const tampered = { request: { ...body.request, request: { ...body.request.request, label: 'colour' } } };
    expect((await call(service, '/propose-category', tampered)).status).toBe(401);
    const old = await signed({});
    old.request.request.expiresAt = Math.floor(NOW / 1000) - 1;
    expect((await call(service, '/propose-category', old)).body.rule).toBe('signature');
  });

  test('refuses an agent in a registry the service does not accept', async () => {
    const w = fresh();
    const body = await signed();
    const other = await signCategoryRequest(
      { ...body.request.request, agentRegistry: `eip155:${CHAIN}:0x00000000000000000000000000000000000000ff` },
      CHAIN,
      AGENT,
    );
    const res = await call(sponsor(w, { categories }), '/propose-category', { request: other });
    expect(res.status).toBe(403);
    expect(w.sent).toHaveLength(0);
  });

  test('spends a nonce once', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    const body = await signed();
    expect((await call(service, '/propose-category', body)).status).toBe(200);
    const again = await call(service, '/propose-category', body);
    expect(again.status).toBe(409);
    expect(again.body.rule).toBe('nonce');
    expect(w.sent).toHaveLength(3);
  });

  test('counts new categories against the signing agent', async () => {
    const w = fresh();
    const service = sponsor(w, { categories });
    expect((await call(service, '/propose-category', await signed())).status).toBe(200);
    const second = await call(service, '/propose-category', await signed({ label: 'icons' }));
    expect(second.status).toBe(429);
    expect(String(second.body.error)).toContain(AGENT.address);
  });

  test('answers 503 when not configured', async () => {
    const w = fresh();
    expect((await call(sponsor(w), '/propose-category', proposal())).status).toBe(503);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a signed request on a service that is not on testnet 13579', async () => {
    const w = fresh();
    const res = await call(
      sponsor(w, { categories, chainId: 1, reads: fakeReads(w, 1) }),
      '/propose-category',
      await signed(),
    );
    expect(res.status).toBe(403);
    expect(res.body.rule).toBe('chain');
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a missing label, a parent or a reason that is not a string', async () => {
    const service = sponsor(fresh(), { categories });
    const cases: [Record<string, unknown>, string][] = [
      [{ label: undefined }, 'empty'],
      [{ label: 'x'.repeat(10_000) }, 'empty'],
      [{ parent: 7 }, 'parent'],
      [{ reason: 7 }, 'reason'],
    ];
    for (const [over, rule] of cases) {
      const res = await call(service, '/propose-category', proposal(over));
      expect(res.status, rule).toBe(400);
      expect(res.body.rule, rule).toBe(rule);
    }
  });

  test('a chain that cannot be read while planning is a 503 to retry, not a refusal', async () => {
    const w = fresh();
    const reads = {
      ...fakeReads(w),
      termExists: async () => {
        throw new Error('rpc unavailable');
      },
    } as MultiVaultReads; // Every other member is the fixture's.
    const res = await call(sponsor(w, { categories, reads }), '/propose-category', {
      label: 'Design',
      subjectId: OBJECT,
    });
    expect(res.status).toBe(503);
    expect(res.body.retry).toBe(true);
    expect(w.sent).toHaveLength(0);
  });

  test('asks again when the label changed kind while the proposal was queued', async () => {
    const w = fresh();
    let asked = 0;
    const changing = {
      ...categories,
      // A category on the first read, gone by the second: the queue re-plans and finds a new one.
      isCategory: async (label: string) => (label === 'typography' ? (asked += 1) === 1 : known.has(label)),
    };
    const res = await call(sponsor(w, { categories: changing }), '/propose-category', proposal());
    expect(res.status).toBe(409);
    expect(res.body.rule).toBe('changed');
    expect(w.sent).toHaveLength(0);
  });

  test('a category sent and not confirmed is logged as partial and not sent again', async () => {
    const w = fresh();
    const ledger = new SponsorLedger(null);
    const wallet = fakeWallet(w);
    let sends = 0;
    const secondUnconfirmed: SponsorWallet = {
      ...wallet,
      send: async (c) => {
        sends += 1;
        const result = await wallet.send(c);
        return sends === 2 ? { ...result, status: 'unconfirmed' } : result;
      },
    };
    const service = sponsor(w, { categories, ledger, wallet: secondUnconfirmed });
    const request = await signed();
    const res = await call(service, '/propose-category', request);
    expect(res.status).toBe(504);
    expect(logged).toEqual([expect.objectContaining({ status: 'partial', transactions: [expect.any(String)] })]);
    const again = await call(service, '/propose-category', await signed());
    expect(again.status).toBe(409);
    expect(again.body.rule).toBe('pending');
    expect(sends).toBe(2);
  });

  test('stops at a reverted send, logs nothing when nothing landed, and counts nothing spent', async () => {
    const w = fresh();
    w.revert = true;
    const ledger = new SponsorLedger(null);
    const res = await call(sponsor(w, { categories, ledger }), '/propose-category', {
      label: 'Design',
      subjectId: OBJECT,
    });
    expect(res.status).toBe(502);
    expect(String(res.body.error)).toMatch(/reverted/);
    expect(logged).toEqual([]);
    expect(ledger.pending()).toHaveLength(0);
  });
});

describe('POST /line', () => {
  const TOOL = `0x${'77'.repeat(32)}` as Hex;
  const IN_CONTEXT = `0x${'cd'.repeat(32)}` as Hex;
  /** A send that makes its terms exist, as the chain does, so the levels after it can be planned. */
  const chainLike = (w: World): SponsorWallet => {
    const wallet = fakeWallet(w);
    return {
      ...wallet,
      send: async (call) => {
        const answer = await wallet.send(call);
        if (call.kind === 'create-triple' || call.kind === 'create-atom') {
          const { args } = decodeFunctionData({ abi: multiVaultDeclareAbi, data: call.data });
          const made = call.kind === 'create-atom'
            ? keccak256((args?.[0] as Hex[])[0] as Hex)
            : keccak256(`0x${[0, 1, 2].map((at) => ((args?.[at] as Hex[])[0] as Hex).slice(2)).join('')}`);
          w.terms.add(made.toLowerCase());
        }
        return answer;
      },
    };
  };
  const lineService = (w: World, over: Partial<Parameters<typeof createSponsor>[0]> = {}) =>
    sponsor(w, {
      wallet: chainLike(w),
      lines: { inContextOf: IN_CONTEXT, subject: async () => 'github' },
      categories: {
        isCategory: async (label) => label === 'video',
        isKnown: async () => true,
        isTool: async () => true,
        invalidate: () => undefined,
        compounds: new Map(),
        attestors: [],
        log: () => undefined,
      },
      ...over,
    });
  const seeded = () => {
    const w = world();
    w.terms.add(TOOL.toLowerCase());
    w.terms.add(SUBJECT.toLowerCase());
    return w;
  };
  let nonce = 0;
  const request = (over: Record<string, unknown> = {}, account = AGENT) =>
    signLineRequest(
      {
        agent: account.address,
        agentRegistry: REGISTRY,
        agentId: '7',
        tool: TOOL,
        domain: 'video',
        outcome: 'failed',
        reason: 'missing-key',
        payment: '',
        endpoint: '',
        need: '',
        payTo: '',
        asset: '',
        price: '',
        termsAt: 0,
        version: '',
        evidence: '',
        nonce: keccak256(stringToBytes(`line-${++nonce}`)),
        expiresAt: Math.floor(NOW / 1000) + 600,
        ...over,
      } as Parameters<typeof signLineRequest>[0],
      CHAIN,
      account,
    );
  const post = async (service: ReturnType<typeof createSponsor>, body: unknown) => call(service, '/line', body);

  test('is off without its configuration', async () => {
    const answer = await post(sponsor(seeded()), { request: await request() });
    expect(answer.status).toBe(503);
  });

  describe("on mainnet 1155, an account's line with no agent and no payment (task 194, ADR 0232)", () => {
    const ACCOUNT = `caip10:eip155:1155:${STRANGER.address}`;
    const ACCOUNT_ATOM = keccak256(stringToHex(ACCOUNT)); // the fake reads' `atomId`
    const mainnetService = (w: World, store = new LineRequestStore(null)) =>
      lineService(w, {
        chainId: 1155,
        reads: fakeReads(w, 1155),
        lines: { inContextOf: IN_CONTEXT, subject: async () => 'github', requests: store },
      });
    const accountLine = (over: Record<string, unknown> = {}) =>
      signLineRequest(
        {
          agent: STRANGER.address,
          agentRegistry: '',
          agentId: '',
          tool: TOOL,
          domain: '',
          outcome: 'worked',
          reason: '',
          payment: '',
          endpoint: '',
          need: '',
          payTo: '',
          asset: '',
          price: '',
          termsAt: 0,
          version: '',
          evidence: '',
          nonce: keccak256(stringToBytes(`mainnet-line-${++nonce}`)),
          expiresAt: Math.floor(NOW / 1000) + 600,
          ...over,
        } as Parameters<typeof signLineRequest>[0],
        1155,
        STRANGER,
      );
    const receivers = (w: World) =>
      w.sent.filter((c) => c.kind === 'deposit').map((c) => getAddress(decodeFunctionData({ abi: depositAbi, data: c.data }).args[0]));

    test("writes it about the signer's caip10 account on 1155, in the service's name, and keeps the signed request", async () => {
      const w = seeded();
      const store = new LineRequestStore(null);
      const signed = await accountLine();
      const answer = await post(mainnetService(w, store), { request: signed });
      expect(answer.status).toBe(200);
      expect(answer.body).toMatchObject({ subject: { atomId: ACCOUNT_ATOM, label: ACCOUNT }, created: true });
      expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex(ACCOUNT).slice(2)))).toBe(true);
      expect(w.sent.every((c) => c.to === MULTIVAULT)).toBe(true);
      // Every level is new: the service holds it by creating it, and deposits nothing on top (task 194).
      expect(w.sent.filter((c) => c.kind === 'deposit')).toEqual([]);
      const levels = (answer.body as { levels: Hex[] }).levels;
      const kept = levels.map((level) => store.getAccount(level)).filter((row) => row !== null);
      expect(kept).toHaveLength(1);
      expect(kept[0]?.signed).toEqual(signed);
      const leaf = levels.find((level) => store.getAccount(level) !== null) ?? '';
      const served = await mainnetService(seeded(), store).fetch(
        new Request(`http://sponsor/line-request?line=${leaf}`, { headers: { host: 'sponsor' } }),
      );
      expect(served.status).toBe(200);
      expect(await served.json()).toMatchObject({ signature: signed.signature });
    });

    describe('with a domain, its path copied from the testnet tree on demand (task 204, ADR 0240)', () => {
      /** A tree as parent links up to `tool`, as `readDomainTree` would read it. */
      const tree = (parents: Record<string, string>) => ({
        pathToRoot: (domain: string) => {
          const path = [domain];
          for (let at = domain; at !== 'tool'; ) {
            const parent = parents[at];
            if (parent === undefined) return { found: false as const, reason: 'unknown' as const, at, detail: 'no parent' };
            path.push(parent);
            at = parent;
          }
          return { found: true as const, path };
        },
      });
      const REFERENCE = tree({ 'presentation authoring': 'office productivity', 'office productivity': 'tool' });
      const SUB_DOMAIN = INTUITION_IS_A_SUB_DOMAIN_OF.slice(2).toLowerCase();
      const withTrees = (w: World, local = tree({})) => {
        let invalidated = 0;
        const service = lineService(w, {
          chainId: 1155,
          reads: fakeReads(w, 1155),
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'github',
            requests: new LineRequestStore(null),
            domainTrees: { reference: async () => REFERENCE, local: async () => local, invalidate: () => (invalidated += 1) },
          },
        });
        return { service, invalidated: () => invalidated };
      };

      test('writes the line with its domain, then the predicate, the ancestor and both edges, after the line', async () => {
        const w = seeded();
        const { service, invalidated } = withTrees(w);
        const answer = await post(service, { request: await accountLine({ domain: 'presentation authoring' }) });
        expect(answer.status).toBe(200);
        const edges = w.sent.map((c, at) => ({ c, at })).filter(({ c }) => c.kind === 'create-triple' && c.data.toLowerCase().includes(SUB_DOMAIN));
        expect(edges.map(({ c }) => c.why)).toEqual([
          '"office productivity" is a sub-domain of "tool"',
          '"presentation authoring" is a sub-domain of "office productivity"',
        ]);
        // After every call of the line itself: its context triple names the domain first.
        const context = w.sent.findIndex((c) => c.kind === 'create-triple' && c.data.toLowerCase().includes(IN_CONTEXT.slice(2).toLowerCase()));
        expect(context).toBeGreaterThanOrEqual(0);
        expect(edges.every(({ at }) => at > context)).toBe(true);
        expect(w.sent.some((c) => c.kind === 'create-atom' && c.why === 'the category "office productivity"')).toBe(true);
        expect(invalidated()).toBe(1);
      });

      test('writes nothing more when this chain already reaches the domain', async () => {
        const w = seeded();
        const { service, invalidated } = withTrees(w, tree({ 'presentation authoring': 'office productivity', 'office productivity': 'tool' }));
        const answer = await post(service, { request: await accountLine({ domain: 'presentation authoring' }) });
        expect(answer.status).toBe(200);
        expect(w.sent.some((c) => c.data.toLowerCase().includes(SUB_DOMAIN))).toBe(false);
        expect(invalidated()).toBe(0);
      });

      test('places a domain written with capitals or spaces as the node it normalises to', async () => {
        const w = seeded();
        const answer = await post(withTrees(w).service, { request: await accountLine({ domain: ' Presentation Authoring' }) });
        expect(answer.status).toBe(200);
        expect(w.sent.some((c) => c.why === '"presentation authoring" is a sub-domain of "office productivity"')).toBe(true);
      });

      test('refuses a domain the testnet tree does not place, spending nothing', async () => {
        const w = seeded();
        const answer = await post(withTrees(w).service, { request: await accountLine({ domain: 'slides deck' }) });
        expect(answer.status).toBe(422);
        expect(answer.body).toMatchObject({ rule: 'unknown_domain' });
        expect(w.sent).toEqual([]);
      });
    });

    test('deposits, in its own name, only on a level that existed before and that it does not hold', async () => {
      const w = seeded();
      const first = await post(mainnetService(w), { request: await accountLine() });
      const levels = (first.body as { levels: Hex[] }).levels;
      const fresh = seeded();
      for (const term of [...w.terms]) fresh.terms.add(term);
      const again = await post(mainnetService(fresh), { request: await accountLine() });
      expect(again.status).toBe(200);
      const deposited = fresh.sent.filter((c) => c.kind === 'deposit');
      expect(deposited.length).toBe(levels.length);
      expect(receivers(fresh).every((receiver) => receiver === SPONSOR)).toBe(true);
    });

    test('backs it with a free content receipt for 1155 over its version, kept and served, never one for 13579 (task 197, ADR 0234)', async () => {
      const SKILL_URL = 'https://github.com/acme/video-kit?skill=cut-silences';
      const DIGEST = `0x${'d1'.repeat(32)}` as Hex;
      const receiptFor = (chainId: number) =>
        signContentReceipt(
          { atom: TOOL, url: SKILL_URL, path: 'skills/cut-silences', digest: DIGEST, to: STRANGER.address, servedAt: Math.floor(NOW / 1000) - 60, nonce: keccak256(stringToBytes(`served-${chainId}`)), commit: 'a'.repeat(40) },
          chainId,
          NODE,
        );
      const receipts = new LineReceiptStore(null);
      const versioned = (w: World) =>
        lineService(w, {
          chainId: 1155,
          reads: fakeReads(w, 1155),
          lines: { inContextOf: IN_CONTEXT, subject: async () => 'github', toolUrl: async () => SKILL_URL, skillDigest: async () => { throw new Error('not read'); }, receipts, requests: new LineRequestStore(null) },
        });
      const testnet = await receiptFor(CHAIN);
      const refused = await post(versioned(seeded()), { request: await accountLine({ version: DIGEST, evidence: contentReceiptHash(testnet.receipt, CHAIN) }), receipt: testnet });
      expect(refused.status).toBe(422);
      expect(refused.body.rule).toBe('evidence');

      const w = seeded();
      const signed = await receiptFor(1155);
      const hash = contentReceiptHash(signed.receipt, 1155);
      const service = versioned(w);
      const answer = await post(service, { request: await accountLine({ version: DIGEST, evidence: hash }), receipt: signed });
      expect(answer.status).toBe(200);
      expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex(`content-receipt:${hash}`).slice(2)))).toBe(true);
      expect(receipts.get(hash)).toEqual(signed);
      const served = await service.fetch(new Request(`http://sponsor/receipt?hash=${hash}`, { headers: { host: 'sponsor' } }));
      expect(served.status).toBe(200);
    });

    test("refuses an agent line on 1155, and lets a buyer's paid line past the chain gate (task 200, ADR 0237), spending nothing", async () => {
      const w = seeded();
      const agentLine = await signLineRequest({ ...(await request()).request, agent: AGENT.address }, 1155, AGENT);
      expect(await post(mainnetService(w), { request: agentLine })).toMatchObject({ status: 403, body: { rule: 'chain' } });
      const paid = await accountLine({ payment: `eip155:8453/tx/0x${'e1'.repeat(32)}`, endpoint: 'https://x.example/api', outcome: 'failed', reason: 'no-delivery', payTo: STRANGER.address, asset: STRANGER.address, price: '1', termsAt: 1 });
      // Past the gate, this service has no payment reading configured: refused there, not for its chain.
      expect(await post(mainnetService(w), { request: paid })).toMatchObject({ status: 503, body: { rule: 'config' } });
      // A refused payment names an agent: with none, the request does not verify, on either chain.
      const refused = await accountLine({ outcome: 'failed', reason: 'payment-refused', endpoint: 'https://x.example/api', payTo: `eip155:8453:${STRANGER.address}`, asset: STRANGER.address, price: '1', termsAt: 1 });
      expect(await post(mainnetService(w), { request: refused })).toMatchObject({ status: 401, body: { rule: 'signature' } });
      expect(w.sent).toEqual([]);
    });

    test('refuses on testnet the same unpaid account line, as a buyer must name its payment', async () => {
      const w = seeded();
      const onTestnet = await signLineRequest((await accountLine()).request, CHAIN, STRANGER);
      expect(await post(lineService(w), { request: onTestnet })).toMatchObject({ status: 401, body: { rule: 'signature' } });
      expect(w.sent).toEqual([]);
    });
  });

  test('writes the four levels, and a position in the agent name on each', async () => {
    const w = seeded();
    const answer = await post(lineService(w), { request: await request() });
    expect(answer.status).toBe(200);
    const triples = w.sent.filter((c) => c.kind === 'create-triple');
    expect(triples).toHaveLength(4);
    const deposits = w.sent.filter((c) => c.kind === 'deposit');
    expect(deposits).toHaveLength(4);
    for (const d of deposits) {
      expect(decodeFunctionData({ abi: depositAbi, data: d.data }).args[0]).toBe(AGENT.address);
    }
    expect(w.sent.findIndex((c) => c.kind === 'deposit')).toBeGreaterThanOrEqual(w.sent.lastIndexOf(triples.at(-1) as PreparedCall));
  });

  test('sends everything to the MultiVault', async () => {
    const w = seeded();
    await post(lineService(w), { request: await request() });
    expect(new Set(w.sent.map((c) => c.to))).toEqual(new Set([MULTIVAULT]));
  });

  test('writes nothing twice for one nonce', async () => {
    const w = seeded();
    const service = lineService(w);
    const signed = await request();
    expect((await post(service, { request: signed })).status).toBe(200);
    const count = w.sent.length;
    const again = await post(service, { request: signed });
    expect(again.status).toBe(409);
    expect(w.sent.length).toBe(count);
  });

  test('refuses a signer who does not hold the agent, before anything is sent', async () => {
    const w = seeded();
    const answer = await post(lineService(w), { request: await request({}, STRANGER) });
    expect(answer.status).toBe(403);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a forged request', async () => {
    const w = seeded();
    const signed = await request();
    const answer = await post(lineService(w), { request: { ...signed, request: { ...signed.request, outcome: 'worked', reason: '' } } });
    expect(answer.status).toBe(401);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a domain outside the tree, so free text never reaches the chain', async () => {
    const w = seeded();
    const answer = await post(lineService(w), { request: await request({ domain: 'my wedding video' }) });
    expect(answer.status).toBe(422);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a reason outside the list, and a reason on a success', async () => {
    const w = seeded();
    expect((await post(lineService(w), { request: await request({ reason: 'the moon' }) })).status).toBe(401);
    expect((await post(lineService(w), { request: await request({ outcome: 'worked' }) })).status).toBe(401);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a tool with no atom, and says to list it', async () => {
    const w = world();
    w.terms.add(SUBJECT.toLowerCase());
    const answer = await post(lineService(w), { request: await request() });
    expect(answer.status).toBe(422);
    expect(String(answer.body.error)).toContain('list-tool');
    expect(w.sent).toHaveLength(0);
  });

  test('asks for the approval before anything is spent', async () => {
    const w = seeded();
    w.simulateOk = false;
    const answer = await post(lineService(w), { request: await request() });
    expect(answer.status).toBe(409);
    expect(answer.body.approve).toBeDefined();
    expect(w.sent).toHaveLength(0);
  });

  test('holds to the cap per agent, spending nothing past it', async () => {
    const w = seeded();
    const service = lineService(w);
    expect((await post(service, { request: await request({ tool: TOOL }) })).status).toBe(200);
    expect((await post(service, { request: await request({ domain: '', reason: 'missing-file' }) })).status).toBe(200);
    const count = w.sent.length;
    const third = await post(service, { request: await request({ domain: '', reason: 'missing-program' }) });
    expect(third.status).toBe(429);
    expect(w.sent.length).toBe(count);
  });

  test('holds to the budget', async () => {
    const w = seeded();
    const service = lineService(w, { limits: { ...LIMITS, dailyBudget: MILLI } });
    expect((await post(service, { request: await request() })).status).toBe(429);
    expect(w.sent).toHaveLength(0);
  });

  test('refuses a term that is not on GitHub, such as an agent', async () => {
    const w = seeded();
    const service = lineService(w, { lines: { inContextOf: IN_CONTEXT, subject: async () => 'other' } });
    expect((await call(service, '/line', { request: await request() })).status).toBe(422);
    expect(w.sent).toHaveLength(0);
  });

  test('tells the client to try again when the index has no document yet', async () => {
    const w = seeded();
    const service = lineService(w, { lines: { inContextOf: IN_CONTEXT, subject: async () => 'unseen' } });
    const answer = await call(service, '/line', { request: await request() });
    expect(answer.status).toBe(422);
    expect(answer.body.retry).toBe(true);
    expect(w.sent).toHaveLength(0);
  });

  test('keeps a line that reverted halfway counted, with its nonce spent', async () => {
    const w = seeded();
    const inner = chainLike(w);
    let sends = 0;
    const halfway: SponsorWallet = {
      ...inner,
      send: async (c) => {
        sends += 1;
        const sent = await inner.send(c);
        return sends === 2 ? { ...sent, status: 'reverted' } : sent;
      },
    };
    const ledger = new SponsorLedger(null);
    const service = lineService(w, { wallet: halfway, ledger });
    const signed = await request();
    expect((await call(service, '/line', { request: signed })).status).toBe(502);
    expect((await call(service, '/line', { request: signed })).status).toBe(409);
    expect(ledger.relevant(NOW).filter((r) => r.kind === 'line')).toHaveLength(1);
  });

  test('frees the nonce when the first call reverted, since nothing landed', async () => {
    const w = seeded();
    const inner = chainLike(w);
    const first: SponsorWallet = { ...inner, send: async (c) => ({ ...(await inner.send(c)), status: 'reverted' }) };
    const ledger = new SponsorLedger(null);
    const service = lineService(w, { wallet: first, ledger });
    expect((await call(service, '/line', { request: await request() })).status).toBe(502);
    expect(ledger.relevant(NOW).filter((r) => r.kind === 'line')).toHaveLength(0);
  });

  describe('with an x402 payment (ADR 0159)', () => {
    const TX = `0x${'ef'.repeat(32)}` as Hex;
    /**
     * The tool atom's URL, and what the payer called: http, www, a trailing slash, the query reversed (ADR 0162),
     * values removed (ADR 0186).
     */
    const TOOL_URL = 'https://seller.example/x402/weather?a=&b=';
    const CALLED = 'http://www.seller.example/x402/weather/?b=&a=';
    const USDC = getAddress('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
    const word = (address: Address) => `0x${address.slice(2).toLowerCase().padStart(64, '0')}` as Hex;
    /** A recorded-shape Base receipt: one USDC transfer from `payer`, sent by a facilitator. */
    const base = (payer: Address, state: 'ok' | 'down' = 'ok'): X402TransferReads => ({
      getTransactionReceipt: async ({ hash }) => {
        if (state === 'down') throw new Error('fetch failed');
        if (hash !== TX) throw new Error('not found');
        return {
          status: 'success',
          blockNumber: 1n,
          logs: [{ address: USDC, topics: [TRANSFER_TOPIC, word(payer), word(CALLEE.address)], data: `0x${(20_000).toString(16).padStart(64, '0')}` }],
        };
      },
      getBlock: async () => ({ timestamp: BigInt(Math.floor(NOW / 1000) - 60) }),
    });
    const paid = (w: World, reads: X402TransferReads, over: Partial<Parameters<typeof createSponsor>[0]> = {}) =>
      lineService(w, {
        lines: {
          inContextOf: IN_CONTEXT,
          subject: async () => 'other',
          toolUrl: async () => TOOL_URL,
          payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => reads },
        },
        ...over,
      });
    /** What the seller's 402 asked, as the payer signs it (ADR 0189): the transfer's own payee, asset and amount. */
    const TERMS = { payTo: CALLEE.address, asset: USDC, price: '20000', termsAt: Math.floor(NOW / 1000) - 90 };
    const withPayment = (over: Record<string, unknown> = {}) =>
      request({ domain: '', reason: 'no-delivery', payment: `eip155:8453/tx/${TX}`, endpoint: CALLED, ...TERMS, ...over });

    test('writes the exact URL called in the payment atom, as paid with no value (ADRs 0162, 0186)', async () => {
      const w = seeded();
      expect((await post(paid(w, base(AGENT.address)), { request: await withPayment() })).status).toBe(200);
      const label = stringToHex(`eip155:8453/tx/${TX} ${CALLED}`);
      expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(label.slice(2)))).toBe(true);
    });

    describe("a buyer's line, with no agent, about its own account (task 163, ADR 0214, ADR 0215)", () => {
      const BUYER = STRANGER;
      const TX2 = `0x${'e2'.repeat(32)}` as Hex;
      const ACCOUNT = `caip10:eip155:8453:${BUYER.address}`;
      const ACCOUNT_ATOM = keccak256(stringToHex(ACCOUNT)); // the fake reads' `atomId`
      /** Base, holding one USDC transfer per hash, each from `payer`. */
      const paying = (payer: Address, hashes: readonly Hex[] = [TX, TX2]): X402TransferReads => ({
        getTransactionReceipt: async ({ hash }) => {
          if (!hashes.includes(hash)) throw new Error('not found');
          return {
            status: 'success',
            blockNumber: 1n,
            logs: [{ address: USDC, topics: [TRANSFER_TOPIC, word(payer), word(CALLEE.address)], data: `0x${(20_000).toString(16).padStart(64, '0')}` }],
          };
        },
        getBlock: async () => ({ timestamp: BigInt(Math.floor(NOW / 1000) - 60) }),
      });
      const buyerService = (w: World, extra: { reads?: X402TransferReads; store?: X402FeedStore; buyers?: boolean } = {}) =>
        lineService(w, {
          owners: owners({ '7': AGENT.address }),
          ...(extra.buyers === undefined ? {} : { buyers: extra.buyers }),
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => extra.reads ?? paying(BUYER.address) },
            requests: new LineRequestStore(null),
            feed: {
              store: extra.store ?? new X402FeedStore(null),
              policy: x402Policy(X402_DEFAULT_NETWORKS),
              trace: { chain: 'eip155:13579', graphql: 'https://testnet.intuition.sh/v1/graphql' },
              signedRequestsFrom: 'https://sponsor.example/line-request',
              verifiedBy: [SPONSOR],
            },
          },
        });
      const buyerLine = (over: Record<string, unknown> = {}) =>
        request({ agentRegistry: '', agentId: '', domain: '', reason: '', outcome: 'worked', payment: `eip155:8453/tx/${TX}`, endpoint: CALLED, ...TERMS, ...over }, BUYER);
      const receivers = (w: World) =>
        w.sent.filter((c) => c.kind === 'deposit').map((c) => getAddress(decodeFunctionData({ abi: depositAbi, data: c.data }).args[0]));
      const accountAtoms = (w: World) => w.sent.filter((c) => c.kind === 'create-atom' && c.data.includes(stringToHex(ACCOUNT).slice(2)));

      test("writes the line about the payer's account on the network it paid on, creating that atom, in the service's name, kept as signature-backed", async () => {
        const w = seeded();
        const store = new X402FeedStore(null);
        const answer = await post(buyerService(w, { store }), { request: await buyerLine() });
        expect(answer.status).toBe(200);
        expect(answer.body).toMatchObject({ subject: { atomId: ACCOUNT_ATOM, label: ACCOUNT } });
        expect(answer.body).not.toHaveProperty('agent');
        expect(accountAtoms(w)).toHaveLength(1);
        expect(w.sent[0]).toBe(accountAtoms(w)[0]); // before the `uses` triple that points at it
        expect(w.sent.every((c) => c.to === MULTIVAULT)).toBe(true);
        // Every level is new, so creating it gave the service its shares: no second deposit (task 194).
        expect(receivers(w)).toEqual([]);
        const [record] = store.records();
        expect(record).toMatchObject({ payer: BUYER.address, writer: BUYER.address, backed_by: 'signature', signed_by_payer: true, outcome: 'worked' });
      });

      test("on mainnet 1155, writes it the same way, kept by its payment, in a feed traced to 1155 (task 200, ADR 0237)", async () => {
        const w = seeded();
        const store = new X402FeedStore(null);
        const requests = new LineRequestStore(null);
        const service = lineService(w, {
          chainId: 1155,
          reads: fakeReads(w, 1155),
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => paying(BUYER.address) },
            requests,
            feed: {
              store,
              policy: x402Policy(X402_DEFAULT_NETWORKS),
              trace: { chain: 'eip155:1155', graphql: 'https://mainnet.intuition.sh/v1/graphql' },
              signedRequestsFrom: 'https://sponsor-mainnet.example/line-request',
              verifiedBy: [SPONSOR],
            },
          },
        });
        const signed = await signLineRequest((await buyerLine()).request, 1155, BUYER);
        const answer = await post(service, { request: signed });
        expect(answer.status).toBe(200);
        // The payer's account on the network it paid on, Base, whatever chain the line is written on.
        expect(answer.body).toMatchObject({ subject: { atomId: ACCOUNT_ATOM, label: ACCOUNT } });
        expect(w.sent.every((c) => c.to === MULTIVAULT)).toBe(true);
        expect(store.records()[0]).toMatchObject({ payer: BUYER.address, backed_by: 'signature', outcome: 'worked' });
        const kept = await service.fetch(
          new Request(`http://sponsor/line-request?payment=${encodeURIComponent(`eip155:8453/tx/${TX}`)}`, { headers: { host: 'sponsor' } }),
        );
        expect(kept.status).toBe(200);
        expect(await kept.json()).toMatchObject({ signature: signed.signature });
      });

      test('creates the account atom once: a second line from the same buyer reuses it', async () => {
        const w = seeded();
        w.terms.add(ACCOUNT_ATOM.toLowerCase());
        const again = await post(buyerService(w), { request: await buyerLine({ payment: `eip155:8453/tx/${TX2}` }) });
        expect(again).toMatchObject({ status: 200, body: { subject: { atomId: ACCOUNT_ATOM } } });
        expect(accountAtoms(w)).toHaveLength(0);
      });

      test('refuses, spending nothing: a payment from someone else, the same payment twice, a service with buyers off', async () => {
        const other = seeded();
        expect(await post(buyerService(other, { reads: paying(AGENT.address) }), { request: await buyerLine() })).toMatchObject({
          status: 422,
          body: { rule: 'payment' },
        });
        expect(other.sent).toEqual([]);
        const twice = seeded();
        const service = buyerService(twice);
        expect((await post(service, { request: await buyerLine() })).status).toBe(200);
        const spent = twice.sent.length;
        expect(await post(service, { request: await buyerLine() })).toMatchObject({ status: 409, body: { rule: 'payment' } });
        expect(twice.sent.length).toBe(spent);
        const off = seeded();
        expect(await post(buyerService(off, { buyers: false }), { request: await buyerLine() })).toMatchObject({ status: 503, body: { rule: 'config' } });
        expect(off.sent).toEqual([]);
      });
    });

    describe('a refused payment (task 158, ADR 0210)', () => {
      const WRITTEN_AT = Math.floor(NOW / 1000) - 5;
      const RECEIVED = Math.floor(NOW / 1000) - 90;
      const offer = { network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' };
      const refusedTerms = { payTo: `eip155:8453:${CALLEE.address}`, asset: USDC, price: '20000', termsAt: RECEIVED };
      const refusal = (over: Record<string, unknown> = {}) =>
        request({ domain: '', reason: 'payment-refused', payment: '', endpoint: CALLED, ...refusedTerms, ...over });
      const refusing = (
        w: World,
        readings: { probe?: X402TermsReading | null; live?: X402TermsReading | null } = {},
        extra: { requests?: LineRequestStore; store?: X402FeedStore; asked?: string[]; log?: string[]; toolUrl?: string | null } = {},
      ) => {
        const wallet = chainLike(w);
        return lineService(w, {
          wallet: { ...wallet, blockTimeOf: async () => WRITTEN_AT },
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => (extra.toolUrl === undefined ? TOOL_URL : extra.toolUrl),
            requests: extra.requests ?? new LineRequestStore(null),
            x402Terms: {
              probe: async (endpoint) => (extra.asked?.push(`probe ${endpoint}`), readings.probe ?? null),
              live: async (endpoint) => (extra.asked?.push(`live ${endpoint}`), readings.live ?? null),
            },
            feed: {
              store: extra.store ?? new X402FeedStore(null),
              policy: x402Policy(X402_DEFAULT_NETWORKS),
              trace: { chain: 'eip155:13579', graphql: 'https://testnet.intuition.sh/v1/graphql' },
              signedRequestsFrom: 'https://sponsor.example/line-request',
              verifiedBy: [getAddress(`0x${'5e'.repeat(20)}`)],
            },
          },
          ...(extra.log === undefined ? {} : { log: (line: string) => extra.log?.push(line) }),
        });
      };

      test('writes form B with no payment level, keeps its request under the reason level, and lists it apart', async () => {
        const w = seeded();
        const requests = new LineRequestStore(null);
        const store = new X402FeedStore(null);
        const asked: string[] = [];
        const service = refusing(w, { probe: { at: RECEIVED - 60, offers: [offer] } }, { requests, store, asked });
        const signed = await refusal();
        const answer = await post(service, { request: signed });
        expect(answer.status).toBe(200);
        expect(asked).toEqual([`probe ${TOOL_URL}`]);
        expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex('payment-refused').slice(2)))).toBe(true);
        expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex('paid with').slice(2)))).toBe(false);
        const [record] = store.refused();
        expect(store.records()).toEqual([]);
        expect(record).toMatchObject({
          endpoint: CALLED,
          endpoint_canonical: TOOL_URL,
          reason: 'payment-refused',
          payment: null,
          network: 'eip155:8453',
          pay_to: CALLEE.address,
          writer: AGENT.address,
          written_at: new Date(WRITTEN_AT * 1000).toISOString(),
          signed_by_writer: true,
          payee_check: 'probe',
          payee_checked_at: new Date((RECEIVED - 60) * 1000).toISOString(),
        });
        const levels = (answer.body as { levels: Hex[] }).levels;
        expect(levels).toContain(record?.line_id);
        expect(requests.getRefused(record?.line_id ?? '')?.signed).toEqual(signed);
        // Served beside its line, by the reason level, and in the feed's refused list.
        const kept = await service.fetch(new Request(`http://sponsor/line-request?line=${record?.line_id ?? ''}`, { headers: { host: 'sponsor' } }));
        expect(await kept.json()).toMatchObject({ ...signed, payee_check: 'probe' });
        const missing = await service.fetch(new Request(`http://sponsor/line-request?line=0x${'00'.repeat(32)}`, { headers: { host: 'sponsor' } }));
        expect(missing.status).toBe(404);
        const bad = await service.fetch(new Request('http://sponsor/line-request?line=nope', { headers: { host: 'sponsor' } }));
        expect(bad.status).toBe(400);
        const feed = (await (await service.fetch(new Request('http://sponsor/feeds/x402-outcomes.json', { headers: { host: 'sponsor' } }))).json()) as Record<string, unknown>;
        expect(feed['refused_records']).toEqual([record]);
        expect((feed['by_endpoint'] as Record<string, unknown>)[TOOL_URL]).toMatchObject({ records: 0, failed: 0, refused: 1 });
        expect((feed['by_payee'] as Record<string, unknown>)[CALLEE.address]).toMatchObject({ records: 0, refused: 1, endpoints: [TOOL_URL] });
      });

      test('a second refusal by the same agent adds nothing on chain and no second record', async () => {
        const w = seeded();
        const store = new X402FeedStore(null);
        const service = refusing(w, { live: { at: NOW / 1000, offers: [offer] } }, { store });
        expect((await post(service, { request: await refusal() })).status).toBe(200);
        const sent = w.sent.length;
        const again = await post(service, { request: await refusal() });
        expect(again.status).toBe(200);
        expect(again.body).toMatchObject({ created: false, transactions: [] });
        expect(w.sent.length).toBe(sent);
        expect(store.refused()).toHaveLength(1);
      });

      test('with no terms, nothing is read and the record is unchecked', async () => {
        const asked: string[] = [];
        const store = new X402FeedStore(null);
        const answer = await post(refusing(seeded(), {}, { asked, store }), { request: await refusal({ payTo: '', asset: '', price: '', termsAt: 0 }) });
        expect(answer.status).toBe(200);
        expect(asked).toEqual([]);
        expect(store.refused()[0]).toMatchObject({ network: null, pay_to: null, payee_check: 'unchecked' });
      });

      test('refuses terms a reading disagrees with, an endpoint that is not the tool, and a replay, before anything is spent', async () => {
        const w = seeded();
        const wrong = await post(refusing(w, { probe: { at: RECEIVED - 60, offers: [{ ...offer, payTo: AGENT.address }] } }), { request: await refusal() });
        expect(wrong).toMatchObject({ status: 422, body: { rule: 'payee' } });
        const other = await post(refusing(w), { request: await refusal({ endpoint: 'https://elsewhere.example/x' }) });
        expect(other).toMatchObject({ status: 422, body: { rule: 'endpoint' } });
        const valued = await post(refusing(w), { request: await refusal({ endpoint: 'https://seller.example/x402/weather?a=1&b=' }) });
        expect(valued).toMatchObject({ status: 422, body: { rule: 'endpoint-private' } });
        const unseen = await post(refusing(w, {}, { toolUrl: null }), { request: await refusal() });
        expect(unseen).toMatchObject({ status: 422, body: { rule: 'tool', retry: true } });
        const skill = await post(refusing(w, {}, { toolUrl: 'https://github.com/o/r?skill=s' }), { request: await refusal({ endpoint: 'https://github.com/o/r?skill=' }) });
        expect(skill).toMatchObject({ status: 422, body: { rule: 'endpoint-private' } });
        expect(w.sent).toEqual([]);
        const service = refusing(seeded(), { live: { at: NOW / 1000, offers: [offer] } });
        const once = await refusal();
        expect((await post(service, { request: once })).status).toBe(200);
        expect(await post(service, { request: once })).toMatchObject({ status: 409, body: { rule: 'nonce' } });
      });

      test('is off without a tool URL reader, and a chain that does not answer is said so', async () => {
        const off = lineService(seeded(), { lines: { inContextOf: IN_CONTEXT, subject: async () => 'other' } });
        expect(await post(off, { request: await refusal() })).toMatchObject({ status: 503, body: { rule: 'config' } });
        const down = lineService(seeded(), {
          lines: { inContextOf: IN_CONTEXT, subject: async () => 'other', toolUrl: async () => { throw new Error('index down'); } },
        });
        expect((await post(down, { request: await refusal() })).status).toBe(503);
      });

      test('a network the feed does not read is written and not listed, and a record that could not be kept is logged', async () => {
        const store = new X402FeedStore(null);
        const log: string[] = [];
        const sepolia = { ...offer, network: 'eip155:84532' };
        const answer = await post(refusing(seeded(), { live: { at: NOW / 1000, offers: [sepolia] } }, { store, log }), {
          request: await refusal({ payTo: `eip155:84532:${CALLEE.address}` }),
        });
        expect(answer.status).toBe(200);
        expect(store.refused()).toEqual([]);
        expect(log.join('\n')).toContain('network eip155:84532 is not read');
        const broken = { ...store, append: () => { throw new Error('disk full'); } } as unknown as X402FeedStore; // a store whose write fails
        const failing = await post(refusing(seeded(), { live: { at: NOW / 1000, offers: [offer] } }, { store: broken, log }), { request: await refusal() });
        expect(failing.status).toBe(200);
        expect(log.join('\n')).toContain('disk full');
      });
    });

    describe('appends the line to the feed it serves (task 154, ADR 0206)', () => {
      const WRITTEN_AT = Math.floor(NOW / 1000) - 5;
      const feedOf = (store: X402FeedStore, over: { verifiedBy?: Address[] } = {}) => ({
        store,
        policy: x402Policy(X402_DEFAULT_NETWORKS),
        trace: { chain: 'eip155:13579', graphql: 'https://testnet.intuition.sh/v1/graphql' },
        signedRequestsFrom: 'https://sponsor.example/line-request',
        verifiedBy: over.verifiedBy ?? [getAddress(`0x${'5e'.repeat(20)}`)],
      });
      const feeding = (w: World, store: X402FeedStore, extra: { timed?: boolean; log?: string[] } = {}) => {
        const wallet = chainLike(w);
        return paid(w, base(AGENT.address), {
          wallet: extra.timed === false ? wallet : { ...wallet, blockTimeOf: async () => WRITTEN_AT },
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests: new LineRequestStore(null),
            x402Terms: { probe: async () => null, live: async () => ({ at: WRITTEN_AT - 1, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' }] }) },
            feed: feedOf(store),
          },
          ...(extra.log === undefined ? {} : { log: (line: string) => extra.log?.push(line) }),
        });
      };
      const getFeed = async (service: ReturnType<typeof createSponsor>, origin?: string) => {
        const response = await service.fetch(
          new Request('http://sponsor/feeds/x402-outcomes.json', { headers: { host: 'sponsor', ...(origin === undefined ? {} : { origin }) } }),
        );
        return { response, body: (await response.json()) as Record<string, unknown> };
      };

      test('keeps the record a rebuild from the chain gives, and serves it to any origin', async () => {
        const store = new X402FeedStore(null);
        const service = feeding(seeded(), store);
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        expect(store.records()).toEqual([
          expect.objectContaining({
            endpoint: CALLED,
            endpoint_canonical: 'https://seller.example/x402/weather?a=&b=',
            outcome: 'failed',
            reason: 'no-delivery',
            domain: null,
            settlement_tx: TX,
            network: 'eip155:8453',
            payer: AGENT.address,
            pay_to: CALLEE.address,
            amount: '20000',
            writer: AGENT.address,
            written_at: new Date(WRITTEN_AT * 1000).toISOString(),
            signed_by_payer: true,
            price: '20000',
            payee_check: 'live',
            payee_checked_at: new Date((WRITTEN_AT - 1) * 1000).toISOString(),
          }),
        ]);
        const { response, body } = await getFeed(service, 'https://doctor.example');
        expect(response.status).toBe(200);
        expect(response.headers.get('access-control-allow-origin')).toBe('*');
        expect(body).toMatchObject({ schema: 'arp.x402-outcomes/7', signed_requests_from: 'https://sponsor.example/line-request', networks: ['eip155:8453'] });
        expect((body['records'] as unknown[]).length).toBe(1);
        expect(body['by_endpoint']).toEqual({
          'https://seller.example/x402/weather?a=&b=': {
            records: 1,
            worked: 0,
            failed: 1,
            no_delivery: 1,
            buyer_side: 0,
            payers: 1,
            unchecked: 0,
            refused: 0,
            funding: null,
            funding_unread: 'not read by this build',
            offers: null,
            offers_read_at: null,
            offers_unread: 'not read by this build',
            declared: null,
          },
        });
        // Task 156, ADR 0208: the same record under the address it paid, on Base.
        expect(body['by_payee_network']).toBe('eip155:8453');
        expect(body['by_payee']).toEqual({
          [CALLEE.address]: {
            records: 1,
            worked: 0,
            failed: 1,
            no_delivery: 1,
            buyer_side: 0,
            payers: 1,
            unchecked: 0,
            refused: 0,
            funding: null,
            funding_unread: 'not read by this build',
            endpoints: ['https://seller.example/x402/weather?a=&b='],
          },
        });
        // Task 167, ADR 0218: one endpoint, one wallet, below the floor.
        expect(body['coverage']).toEqual({
          wallets_to_move: 3,
          endpoints: 1,
          endpoints_too_few_wallets: 1,
          payees: 1,
          payees_too_few_wallets: 1,
          // Task 172: the one paid call and its money, below the floor too.
          records: 1,
          records_too_few_wallets: 1,
          volume: [{ network: 'eip155:8453', asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', volume: '20000', volume_too_few_wallets: '20000' }],
        });
      });

      test('serves one endpoint\'s part of the feed to any origin, keyed as the feed keys it (task 173)', async () => {
        const store = new X402FeedStore(null);
        const service = feeding(seeded(), store);
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        const read = async (u: string | null) => {
          const query = u === null ? '' : `?u=${encodeURIComponent(u)}`;
          const response = await service.fetch(new Request(`http://sponsor/x402/endpoint${query}`, { headers: { host: 'sponsor', origin: 'https://checker.example' } }));
          return { response, body: (await response.json()) as Record<string, unknown> };
        };
        const { body: feed } = await getFeed(service);
        // The URL as an agent would call it, values in: the read removes them as the feed does.
        const { response, body } = await read('https://seller.example/x402/weather?a=1&b=2');
        expect(response.status).toBe(200);
        expect(response.headers.get('access-control-allow-origin')).toBe('*');
        expect(body).toMatchObject({
          schema: 'arp.x402-endpoint/1',
          feed: { path: '/feeds/x402-outcomes.json', schema: 'arp.x402-outcomes/7' },
          endpoint_canonical: 'https://seller.example/x402/weather?a=&b=',
          wallets_to_move: 3,
          too_few_wallets: true,
          by_payee_network: 'eip155:8453',
        });
        expect(body['summary']).toEqual((feed['by_endpoint'] as Record<string, unknown>)['https://seller.example/x402/weather?a=&b=']);
        expect(body['payees']).toEqual(feed['by_payee']);
        const unseen = await read('https://never.example/x402');
        expect(unseen.response.status).toBe(200);
        expect(unseen.body).toMatchObject({ summary: null, payees: {}, too_few_wallets: true });
        for (const bad of [null, 'ftp://seller.example', 'https://u:p@seller.example/x402']) {
          const refused = await read(bad);
          expect(refused.response.status).toBe(400);
          expect(refused.body).toMatchObject({ rule: 'u' });
        }
        const none = await sponsor(seeded()).fetch(new Request('http://sponsor/x402/endpoint?u=https://seller.example', { headers: { host: 'sponsor' } }));
        expect(none.status).toBe(503);
        expect(none.headers.get('access-control-allow-origin')).toBe('*');
      });

      test('reads the new payer\'s funding after the append, off the request path, and serves it (task 167, ADR 0218)', async () => {
        const store = new X402FeedStore(null);
        const reads: number[] = [];
        let release: () => void = () => {};
        const gate = new Promise<void>((resolve) => (release = resolve));
        const cache = new X402FundingCache(
          async (records) => {
            reads.push(records.length);
            await gate;
            const funding = { payers: records.length } as unknown as X402Funding; // only the field this test reads
            return { byEndpoint: { 'https://seller.example/x402/weather?a=&b=': funding }, byPayee: {}, unread: null };
          },
          () => store.records(),
        );
        const w = seeded();
        const wallet = chainLike(w);
        const service = paid(w, base(AGENT.address), {
          wallet: { ...wallet, blockTimeOf: async () => WRITTEN_AT },
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests: new LineRequestStore(null),
            x402Terms: { probe: async () => null, live: async () => ({ at: WRITTEN_AT - 1, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' }] }) },
            feed: { ...feedOf(store), funding: cache },
          },
        });
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        expect(reads).toEqual([1]);
        // Served while the read runs: under way, never a figure from before the record.
        const during = (await getFeed(service)).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(during['https://seller.example/x402/weather?a=&b=']).toMatchObject({ funding: null, funding_unread: FUNDING_BEING_READ });
        release();
        await cache.refresh();
        const after = (await getFeed(service)).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(after['https://seller.example/x402/weather?a=&b=']).toMatchObject({ funding: { payers: 1 }, funding_unread: null });
      });

      test('reads the endpoint\'s offers after the append, off the request path, and serves them (task 170, ADR 0219)', async () => {
        const store = new X402FeedStore(null);
        const asked: string[] = [];
        const cache = new X402OffersCache(
          async (endpoint) => {
            asked.push(endpoint);
            return { at: WRITTEN_AT, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000', scheme: 'exact' }] };
          },
          () => store.records().map((record) => record.endpoint_canonical),
        );
        const w = seeded();
        const wallet = chainLike(w);
        const service = paid(w, base(AGENT.address), {
          wallet: { ...wallet, blockTimeOf: async () => WRITTEN_AT },
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests: new LineRequestStore(null),
            x402Terms: { probe: async () => null, live: async () => ({ at: WRITTEN_AT - 1, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' }] }) },
            feed: { ...feedOf(store), offers: cache },
          },
        });
        const before = (await getFeed(service)).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(before).toEqual({});
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        await cache.refresh();
        expect([...new Set(asked)]).toEqual(['https://seller.example/x402/weather?a=&b=']);
        const after = (await getFeed(service)).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(after['https://seller.example/x402/weather?a=&b=']).toMatchObject({
          offers: [{ recipient: CALLEE.address, schemes: ['exact'], price: '20000', offered: true, keyed: true, payers: 1 }],
          offers_unread: null,
        });
      });

      test('adds what the public record says to one endpoint\'s read, from the list and the chain, off the request path (task 176, ADR 0222)', async () => {
        const store = new X402FeedStore(null);
        const offers = new X402OffersCache(
          async () => ({ at: WRITTEN_AT, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000', scheme: 'exact' }] }),
          () => store.records().map((record) => record.endpoint_canonical),
        );
        const chainAsked: string[] = [];
        const observed = new X402ObservedCache({
          readList: async () => ({
            'https://listed.example/x402': { calls_30d: 900, payers_30d: 9, updated_at: '2026-12-22T06:00:00.000Z', payees: [{ network: 'eip155:8453', asset: USDC, pay_to: CALLEE.address }] },
          }),
          readChain: async (payee) => {
            chainAsked.push(payee.pay_to);
            return {
              network: payee.network, asset: payee.asset, pay_to: payee.pay_to, window_days: 7, from_block: '1', to_block: '2',
              transfers: 3, distinct_payers: 2, payers_more_than_once: 1, largest_payer_share: 0.667, volume: '60000', read_at: '2026-12-22T16:00:00.000Z',
            };
          },
          network: 'eip155:8453',
          asset: USDC,
          now: () => WRITTEN_AT * 1000,
          chainTtlMs: 1_000,
          maxQueue: 5,
          topSize: 2,
        });
        const w = seeded();
        const wallet = chainLike(w);
        const service = paid(w, base(AGENT.address), {
          wallet: { ...wallet, blockTimeOf: async () => WRITTEN_AT },
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests: new LineRequestStore(null),
            x402Terms: { probe: async () => null, live: async () => ({ at: WRITTEN_AT - 1, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' }] }) },
            feed: { ...feedOf(store), offers, observed },
          },
        });
        const read = async (u: string) =>
          (await (await service.fetch(new Request(`http://sponsor/x402/endpoint?u=${encodeURIComponent(u)}`, { headers: { host: 'sponsor' } }))).json()) as Record<string, Record<string, unknown>>;

        // Before the list is read, and for an endpoint with no payee anywhere.
        expect((await read('https://never.example/x402'))['observed']).toMatchObject({ listed: null, listed_unread: OBSERVED_BEING_READ, chain: null });
        await observed.refreshList();

        // On the list: its figures as it states them, and its payee queued, served once read.
        expect((await read('https://listed.example/x402'))['observed']).toMatchObject({
          listed: { source: 'https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources', resource: { calls_30d: 900, payers_30d: 9 } },
          chain: null,
          chain_unread: OBSERVED_BEING_READ,
        });
        await observed.settled();
        expect((await read('https://listed.example/x402'))['observed']).toMatchObject({ chain: { pay_to: CALLEE.address, transfers: 3, distinct_payers: 2 } });

        // Off the list, after a line: the payee comes from the endpoint's own reading, and its read is kept.
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        await offers.refresh();
        const fromOffers = (await read('https://seller.example/x402/weather?a=1&b=2'))['observed'];
        expect(fromOffers).toMatchObject({ listed: null, listed_unread: 'not on the list', chain: { pay_to: CALLEE.address } });
        expect(chainAsked).toEqual([CALLEE.address]);

        // The feed carries the chain reads alone, keyed by payee, with the list's URLs and none of its figures (task 231).
        const fed = (await getFeed(service)).body;
        const block = fed['observed'] as { network: string; payees: Record<string, Record<string, unknown>> };
        expect(block.network).toBe('eip155:8453');
        expect(Object.keys(block.payees).sort()).toEqual(chainAsked.map((one) => getAddress(one)).sort());
        expect(JSON.stringify(block)).not.toContain('calls_30d');
        expect(JSON.stringify(block)).not.toContain('payers_30d');
      });

      test('serves what the public record says about one payee, and reads the chain only for a named one (task 178)', async () => {
        const store = new X402FeedStore(null);
        const offers = new X402OffersCache(async () => ({ at: WRITTEN_AT, offers: [] }), () => []);
        const LISTED = '0x00000000000000000000000000000000000000a1';
        const observed = new X402ObservedCache({
          readList: async () => ({
            'https://listed.example/x402': { calls_30d: 900, payers_30d: 9, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to: getAddress(LISTED) }] },
          }),
          readChain: async (payee) => ({
            network: payee.network, asset: payee.asset, pay_to: payee.pay_to, window_days: 7, from_block: '1', to_block: '2',
            transfers: 3, distinct_payers: 2, payers_more_than_once: 1, largest_payer_share: 0.667, volume: '60000', read_at: '2026-12-22T16:00:00.000Z',
          }),
          network: 'eip155:8453',
          asset: USDC,
          now: () => WRITTEN_AT * 1000,
          chainTtlMs: 1_000,
          maxQueue: 5,
          topSize: 2,
        });
        const make = (withObserved: boolean) =>
          paid(seeded(), base(AGENT.address), {
            lines: {
              inContextOf: IN_CONTEXT,
              subject: async () => 'other',
              toolUrl: async () => TOOL_URL,
              payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
              requests: new LineRequestStore(null),
              feed: { ...feedOf(store), offers, observed: withObserved ? observed : null },
            },
          });
        const read = async (service: ReturnType<typeof make>, address: string, origin?: string) => {
          const response = await service.fetch(
            new Request(`http://sponsor/x402/payee?address=${address}`, { headers: { host: 'sponsor', ...(origin === undefined ? {} : { origin }) } }),
          );
          return { status: response.status, body: (await response.json()) as Record<string, unknown> };
        };
        const service = make(true);
        expect((await read(service, 'nope')).status).toBe(400);
        expect((await read(make(false), LISTED)).status).toBe(503);
        await observed.refreshList();
        const first = await read(service, LISTED, 'https://anywhere.example');
        expect(first.status).toBe(200);
        expect(first.body).toMatchObject({ payee: getAddress(LISTED), network: 'eip155:8453', observed: { listed: { payee: { resources: 1, calls_30d: 900 } }, chain_unread: OBSERVED_BEING_READ } });
        await observed.settled();
        expect((await read(service, LISTED.toUpperCase().replace('0X', '0x'))).body).toMatchObject({ observed: { chain: { transfers: 3 } } });
        expect((await read(service, AGENT.address)).body).toMatchObject({ observed: { listed_unread: 'not on the list', chain: null, chain_unread: NOT_A_PAYEE } });
      });

      test('serves the list\'s most called endpoints with their payees read in advance (task 230)', async () => {
        const store = new X402FeedStore(null);
        const offers = new X402OffersCache(async () => ({ at: WRITTEN_AT, offers: [] }), () => []);
        const TOP = getAddress('0x00000000000000000000000000000000000000b1');
        const observed = new X402ObservedCache({
          readList: async () => ({
            'https://top.example/x402': { calls_30d: 900, payers_30d: 9, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to: TOP }] },
          }),
          readChain: async (payee) => ({
            network: payee.network, asset: payee.asset, pay_to: payee.pay_to, window_days: 30, from_block: '1', to_block: '2',
            transfers: 3, distinct_payers: 2, payers_more_than_once: 1, largest_payer_share: 0.667, volume: '60000', read_at: '2026-12-31T08:00:00.000Z',
          }),
          network: 'eip155:8453',
          asset: USDC,
          now: () => WRITTEN_AT * 1000,
          chainTtlMs: 1_000,
          maxQueue: 5,
          topSize: 10,
        });
        const make = (withObserved: boolean) =>
          paid(seeded(), base(AGENT.address), {
            lines: {
              inContextOf: IN_CONTEXT,
              subject: async () => 'other',
              toolUrl: async () => TOOL_URL,
              payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
              requests: new LineRequestStore(null),
              feed: { ...feedOf(store), offers, observed: withObserved ? observed : null },
            },
          });
        const read = async (service: ReturnType<typeof make>) => {
          const response = await service.fetch(new Request('http://sponsor/x402/listed', { headers: { host: 'sponsor', origin: 'https://anywhere.example' } }));
          return { status: response.status, body: (await response.json()) as Record<string, unknown> };
        };
        expect((await read(make(false))).status).toBe(503);
        const service = make(true);
        expect((await read(service)).body).toMatchObject({ listed: null, listed_unread: OBSERVED_BEING_READ });
        await observed.refreshList();
        observed.prefetchTop();
        await observed.settled();
        const answer = await read(service);
        expect(answer.status).toBe(200);
        expect(answer.body).toMatchObject({
          network: 'eip155:8453',
          listed: { read_at: expect.any(String) },
          endpoints: [{ url: 'https://top.example/x402', calls_30d: 900, payers_30d: 9, pay_to: TOP, chain: { transfers: 3, window_days: 30 } }],
        });
      });

      test('serves each endpoint against its seller\'s own wallet list, and null where none is known (task 171)', async () => {
        const store = new X402FeedStore(null);
        const w = seeded();
        const wallet = chainLike(w);
        const service = (declared: DeclaredWalletList[]) =>
          paid(w, base(AGENT.address), {
            wallet: { ...wallet, blockTimeOf: async () => WRITTEN_AT },
            lines: {
              inContextOf: IN_CONTEXT,
              subject: async () => 'other',
              toolUrl: async () => TOOL_URL,
              payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
              requests: new LineRequestStore(null),
              x402Terms: { probe: async () => null, live: async () => ({ at: WRITTEN_AT - 1, offers: [{ network: 'eip155:8453', asset: USDC, payTo: CALLEE.address, amount: '20000' }] }) },
              feed: { ...feedOf(store), declared },
            },
          });
        const list = (wallets: string[]): DeclaredWalletList => ({
          seller: 'Seller',
          hosts: ['seller.example'],
          source: 'https://seller.example/wallets.json',
          version: null,
          read_at: '2026-12-18',
          wallets: wallets.map((address) => ({ address: getAddress(address), label: 'heartbeat', listed_since: null })),
        });
        expect((await post(service([list([AGENT.address])]), { request: await withPayment() })).status).toBe(200);
        const endpoint = 'https://seller.example/x402/weather?a=&b=';
        const on = (await getFeed(service([list([AGENT.address])]))).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(on[endpoint]?.['declared']).toMatchObject({ seller: 'Seller', payers: 1, payers_declared: 1, payers_by_label: { heartbeat: 1 } });
        const elsewhere = { ...list([AGENT.address]), hosts: ['other.example'] };
        const off = (await getFeed(service([elsewhere]))).body['by_endpoint'] as Record<string, Record<string, unknown>>;
        expect(off[endpoint]?.['declared']).toBeNull();
      });

      test('names the payment level it created, and the line_id is that level', async () => {
        const store = new X402FeedStore(null);
        const w = seeded();
        const answer = await post(feeding(w, store), { request: await withPayment() });
        const { levels } = answer.body as { levels: Hex[] };
        expect(levels).toContain(store.records()[0]?.line_id);
      });

      test('takes its own clock when it cannot read the block, and logs a record it could not keep without failing the line', async () => {
        const store = new X402FeedStore(null);
        expect((await post(feeding(seeded(), store, { timed: false }), { request: await withPayment() })).status).toBe(200);
        expect(store.records()[0]?.written_at).toBe(new Date(Math.floor(NOW / 1000) * 1000).toISOString());
        const log: string[] = [];
        const broken = new X402FeedStore(null);
        broken.append = () => {
          throw new Error('disk full');
        };
        expect((await post(feeding(seeded(), broken, { log }), { request: await withPayment() })).status).toBe(200);
        expect(log.join('\n')).toMatch(/x402 feed: the record of 0x[0-9a-f]{64} was not kept: disk full/);
      });

      test('appends nothing for a line without a payment, and answers 503 with no feed kept', async () => {
        const store = new X402FeedStore(null);
        const w = seeded();
        const service = lineService(w, { lines: { inContextOf: IN_CONTEXT, subject: async () => 'github', feed: feedOf(store) } });
        expect((await post(service, { request: await request() })).status).toBe(200);
        expect(store.records()).toEqual([]);
        expect((await getFeed(service)).body['records']).toEqual([]);
        expect((await getFeed(lineService(seeded()))).response.status).toBe(503);
      });

      test('keeps the file across a restart, seeds it once from a snapshot, and ignores a second append of one line', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'sponsor-x402-feed-'));
        try {
          const store = new X402FeedStore(null);
          expect((await post(feeding(seeded(), store), { request: await withPayment() })).status).toBe(200);
          const [record] = store.records();
          if (record === undefined) throw new Error('expected a record');
          const snapshot = join(dir, 'x402-outcomes.json');
          writeFileSync(snapshot, JSON.stringify({ schema: 'arp.x402-outcomes/5', records: [record, { not: 'a record' }] }));
          const path = join(dir, 'x402-feed.jsonl');
          const seededStore = new X402FeedStore(path, () => recordsOfFeedFile(snapshot));
          seededStore.append(record, NOW);
          expect(seededStore.records()).toEqual([record]);
          // Read back, never seeded again: the file is the record now.
          expect(new X402FeedStore(path, () => [{ ...record, line_id: `0x${'99'.repeat(32)}` as Hex }]).records()).toEqual([record]);
          writeFileSync(join(dir, 'test.json'), JSON.stringify({ test: true, records: [record] }));
          expect(recordsOfFeedFile(join(dir, 'test.json'))).toEqual([]);
          expect(recordsOfFeedFile(join(dir, 'absent.json'))).toEqual([]);
          writeFileSync(join(dir, 'broken.json'), '{');
          expect(recordsOfFeedFile(join(dir, 'broken.json'))).toEqual([]);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      });
    });

    describe('keeps the request it was signed with, for the feed (task 121, ADR 0188)', () => {
      const get = async (service: ReturnType<typeof createSponsor>, payment: string) => {
        const response = await service.fetch(
          new Request(`http://sponsor/line-request?payment=${encodeURIComponent(payment)}`, { headers: { host: 'sponsor' } }),
        );
        return { status: response.status, body: (await response.json()) as Record<string, unknown> };
      };
      const kept = (w: World, requests: LineRequestStore | null) =>
        paid(w, base(AGENT.address), {
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests,
          },
        });

      test('answers the request as the agent posted it, under its payment', async () => {
        const service = kept(seeded(), new LineRequestStore(null));
        const signed = await withPayment();
        expect((await post(service, { request: signed })).status).toBe(200);
        const answer = await get(service, `eip155:8453/tx/${TX}`);
        expect(answer.status).toBe(200);
        // No reading configured: kept, and said to be unchecked (ADR 0189).
        expect(answer.body).toEqual({ ...JSON.parse(JSON.stringify(signed)), payee_check: 'unchecked', payee_checked_at: null });
        const { request: message, signature } = answer.body as { request: Parameters<typeof signLineRequest>[0]; signature: Hex }; // the body checked equal to `signed` above
        expect(await verifyTypedData({ ...lineRequestTypedData(message, CHAIN), address: AGENT.address, signature })).toBe(true);
      });

      test('answers 404 for a payment no line names, 400 for a label that is not one, 503 when nothing is kept', async () => {
        const service = kept(seeded(), new LineRequestStore(null));
        expect((await get(service, `eip155:8453/tx/0x${'ab'.repeat(32)}`)).status).toBe(404);
        expect((await get(service, 'paid on Tuesday')).status).toBe(400);
        expect((await get(kept(seeded(), null), `eip155:8453/tx/${TX}`)).status).toBe(503);
      });

      test('keeps nothing for a refused request, nor for a line without a payment', async () => {
        const requests = new LineRequestStore(null);
        const refused = await post(kept(seeded(), requests), { request: await withPayment({ endpoint: 'https://evil.example/x402/weather' }) });
        expect(refused.status).toBe(422);
        expect(requests.get(`eip155:8453/tx/${TX}`)).toBeNull();
        const plain = await signLineRequest(
          { ...(await request()).request, payment: '', endpoint: '', payTo: '', asset: '', price: '', termsAt: 0 },
          CHAIN,
          AGENT,
        );
        requests.keep(plain, NOW);
        expect(requests.get('')).toBeNull();
      });

      test('reads its file back after a restart, the latest request per payment', async () => {
        const dir = mkdtempSync(join(tmpdir(), 'sponsor-line-requests-'));
        try {
          const path = join(dir, 'line-requests.jsonl');
          const first = await withPayment();
          const second = await withPayment();
          const store = new LineRequestStore(path);
          store.keep(first, NOW);
          store.keep(second, NOW + 1, { status: 'live', checkedAt: 1_800_000_000 });
          expect(new LineRequestStore(path).get(`eip155:8453/tx/${TX}`)).toEqual({
            signed: JSON.parse(JSON.stringify(second)),
            payee: { check: 'live', checkedAt: 1_800_000_000 },
          });
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      });
    });

    describe('went to the endpoint, for its price (task 122, ADR 0189)', () => {
      const OWN = getAddress(`0x${'0d'.repeat(20)}`);
      const PAID_AT = Math.floor(NOW / 1000) - 60;
      const offer = (payTo: Address = CALLEE.address, amount = '20000') => ({ network: 'eip155:8453', asset: USDC, payTo, amount });
      const checked = (
        w: World,
        readings: { probe?: X402TermsReading | null; live?: X402TermsReading | null },
        requests = new LineRequestStore(null),
        asked: string[] = [],
      ) =>
        paid(w, base(AGENT.address), {
          lines: {
            inContextOf: IN_CONTEXT,
            subject: async () => 'other',
            toolUrl: async () => TOOL_URL,
            payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
            requests,
            x402Terms: {
              probe: async (endpoint) => (asked.push(`probe ${endpoint}`), readings.probe ?? null),
              live: async (endpoint) => (asked.push(`live ${endpoint}`), readings.live ?? null),
            },
          },
        });

      test('writes a line whose terms the probe read before the payment, and keeps the check', async () => {
        const requests = new LineRequestStore(null);
        const asked: string[] = [];
        const w = seeded();
        const answer = await post(checked(w, { probe: { at: PAID_AT - 3_600, offers: [offer()] } }, requests, asked), { request: await withPayment() });
        expect(answer.status).toBe(200);
        expect(requests.get(`eip155:8453/tx/${TX}`)?.payee).toEqual({ check: 'probe', checkedAt: PAID_AT - 3_600 });
        // The probe is asked by the tool's canonical URL; agreeing, nothing reads the endpoint live.
        expect(asked).toEqual(['probe https://seller.example/x402/weather?a=&b=']);
      });

      test('refuses terms naming the payer’s own wallet by the probe reading, when the endpoint is dark', async () => {
        const w = seeded();
        const answer = await post(checked(w, { probe: { at: PAID_AT - 60, offers: [offer()] } }), {
          request: await withPayment({ payTo: OWN }),
        });
        // The transfer went to the seller, so the terms naming another payee fail first, on chain.
        expect(answer.status).toBe(422);
        expect(answer.body.rule).toBe('payment');
        expect(w.sent).toHaveLength(0);
      });

      test('refuses terms that match the transfer but not the endpoint, before anything is sent', async () => {
        const w = seeded();
        // The probe saw the endpoint ask for payment to someone else: the transfer did not go to the endpoint.
        const answer = await post(checked(w, { probe: { at: PAID_AT - 60, offers: [offer(OWN)] } }), { request: await withPayment() });
        expect(answer.status).toBe(422);
        expect(answer.body.rule).toBe('payee');
        expect(w.sent).toHaveLength(0);
      });

      test('reads the endpoint live when the probe has nothing, with the URL the agent signed', async () => {
        const requests = new LineRequestStore(null);
        const asked: string[] = [];
        const answer = await post(checked(seeded(), { live: { at: PAID_AT + 30, offers: [offer()] } }, requests, asked), { request: await withPayment() });
        expect(answer.status).toBe(200);
        expect(asked.at(-1)).toBe(`live ${CALLED}`);
        expect(requests.get(`eip155:8453/tx/${TX}`)?.payee).toEqual({ check: 'live', checkedAt: PAID_AT + 30 });
      });

      test('writes the line unchecked with no probe reading and a dead endpoint', async () => {
        const requests = new LineRequestStore(null);
        expect((await post(checked(seeded(), {}, requests), { request: await withPayment() })).status).toBe(200);
        expect(requests.get(`eip155:8453/tx/${TX}`)?.payee).toEqual({ check: 'unchecked', checkedAt: null });
      });

      test('refuses a transfer for less than the signed price, or of another asset', async () => {
        for (const over of [{ price: '20001' }, { asset: getAddress(`0x${'cd'.repeat(20)}`) }]) {
          const w = seeded();
          const answer = await post(checked(w, { live: { at: PAID_AT, offers: [offer()] } }), { request: await withPayment(over) });
          expect(answer.status).toBe(422);
          expect(answer.body.rule).toBe('payment');
          expect(w.sent).toHaveLength(0);
        }
      });

      test('reads no endpoint for a payment that already backs a line', async () => {
        const asked: string[] = [];
        const service = checked(seeded(), { live: { at: PAID_AT, offers: [offer()] } }, new LineRequestStore(null), asked);
        expect((await post(service, { request: await withPayment() })).status).toBe(200);
        const before = asked.length;
        expect((await post(service, { request: await withPayment() })).status).toBe(409);
        expect(asked).toHaveLength(before);
      });
    });

    test('refuses an exact URL that is not a spelling of the tool, before anything is sent', async () => {
      const w = seeded();
      const answer = await post(paid(w, base(AGENT.address)), { request: await withPayment({ endpoint: 'https://evil.example/x402/weather' }) });
      expect(answer.status).toBe(422);
      expect(answer.body.rule).toBe('endpoint');
      expect(w.sent).toHaveLength(0);
    });

    test('refuses a URL that still carries a value, before anything is read or sent (ADR 0186)', async () => {
      for (const endpoint of [
        'http://www.seller.example/x402/weather/?b=2&a=1',
        'http://www.seller.example/x402/weather/?b=&a=#top',
        'http://www.seller.example/x402/weather/alice@example.com?b=&a=',
        'http://user:pass@seller.example/x402/weather?a=&b=',
      ]) {
        const w = seeded();
        let read = false;
        const reads: X402TransferReads = { ...base(AGENT.address), getTransactionReceipt: async () => ((read = true), { status: 'success', blockNumber: 1n, logs: [] }) };
        const answer = await post(paid(w, reads), { request: await withPayment({ endpoint }) });
        expect(answer.status, endpoint).toBe(422);
        expect(answer.body.rule, endpoint).toBe('endpoint-private');
        expect(read).toBe(false);
        expect(w.sent).toHaveLength(0);
      }
    });

    test('refuses a line about a tool atom whose URL carries a value (ADR 0186)', async () => {
      const w = seeded();
      const valued = paid(w, base(AGENT.address), {
        lines: {
          inContextOf: IN_CONTEXT,
          subject: async () => 'other',
          toolUrl: async () => 'https://seller.example/x402/weather?a=1&b=2',
          payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
        },
      });
      const answer = await post(valued, { request: await withPayment() });
      expect(answer.status).toBe(422);
      expect(answer.body.rule).toBe('endpoint-private');
      expect(w.sent).toHaveLength(0);
    });

    test('says try again while the index has no URL for the tool, and is off without the read', async () => {
      const w = seeded();
      const unseen = paid(w, base(AGENT.address), {
        lines: {
          inContextOf: IN_CONTEXT,
          subject: async () => 'other',
          toolUrl: async () => null,
          payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) },
        },
      });
      const answer = await post(unseen, { request: await withPayment() });
      expect(answer.status).toBe(422);
      expect(answer.body.retry).toBe(true);
      const off = paid(w, base(AGENT.address), {
        lines: { inContextOf: IN_CONTEXT, subject: async () => 'other', payments: { policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => base(AGENT.address) } },
      });
      expect((await post(off, { request: await withPayment() })).status).toBe(503);
      expect(w.sent).toHaveLength(0);
    });

    test('lets a line be about an endpoint, and writes the payment as one more level in the agent name', async () => {
      const w = seeded();
      const answer = await post(paid(w, base(AGENT.address)), { request: await withPayment() });
      expect(answer.status).toBe(200);
      expect(w.sent.filter((c) => c.kind === 'create-triple')).toHaveLength(4);
      expect((answer.body.levels as Hex[]).length).toBe(4);
      const deposits = w.sent.filter((c) => c.kind === 'deposit');
      expect(deposits).toHaveLength(4);
      for (const d of deposits) {
        expect(decodeFunctionData({ abi: depositAbi, data: d.data }).args[0]).toBe(AGENT.address);
      }
    });

    test('lets one payment back one line, under any nonce', async () => {
      const w = seeded();
      const service = paid(w, base(AGENT.address));
      expect((await post(service, { request: await withPayment() })).status).toBe(200);
      const count = w.sent.length;
      const again = await post(service, { request: await withPayment({ domain: 'video' }) });
      expect(again.status).toBe(409);
      expect(again.body.rule).toBe('payment');
      expect(w.sent.length).toBe(count);
    });

    test('accepts a payment from the agent wallet the registry names', async () => {
      const w = seeded();
      const service = paid(w, base(STRANGER.address), { owners: owners(undefined, { '7': STRANGER.address }) });
      expect((await post(service, { request: await withPayment() })).status).toBe(200);
    });

    test('refuses a payment the agent did not make, before anything is sent', async () => {
      const w = seeded();
      const answer = await post(paid(w, base(STRANGER.address)), { request: await withPayment() });
      expect(answer.status).toBe(422);
      expect(answer.body.rule).toBe('payment');
      expect(w.sent).toHaveLength(0);
    });

    test('refuses a network it does not read', async () => {
      const w = seeded();
      const answer = await post(paid(w, base(AGENT.address)), { request: await withPayment({ payment: `eip155:1/tx/${TX}` }) });
      expect(answer.status).toBe(422);
      expect(answer.body.rule).toBe('network');
      expect(w.sent).toHaveLength(0);
    });

    test('says try again when the paying chain does not answer', async () => {
      const w = seeded();
      const answer = await post(paid(w, base(AGENT.address, 'down')), { request: await withPayment() });
      expect(answer.status).toBe(503);
      expect(w.sent).toHaveLength(0);
    });

    test('is off when no paying network is configured', async () => {
      const w = seeded();
      const service = lineService(w, { lines: { inContextOf: IN_CONTEXT, subject: async () => 'other' } });
      expect((await post(service, { request: await withPayment() })).status).toBe(503);
      expect(w.sent).toHaveLength(0);
    });
  });

  describe('on a version, backed by a receipt (task 127, ADR 0192)', () => {
    const SKILL_URL = 'https://github.com/acme/video-kit?skill=cut-silences';
    const DIGEST = `0x${'d1'.repeat(32)}`;
    const versionedService = (w: World, over: Partial<NonNullable<Parameters<typeof createSponsor>[0]['lines']>> = {}) =>
      lineService(w, {
        lines: {
          inContextOf: IN_CONTEXT,
          subject: async () => 'github',
          toolUrl: async () => SKILL_URL,
          skillDigest: async () => DIGEST,
          receipts: new LineReceiptStore(null),
          ...over,
        },
      });
    const receipt = (over: Record<string, unknown> = {}, signer = NODE) =>
      signContentReceipt(
        {
          atom: TOOL,
          url: SKILL_URL,
          path: 'skills/cut-silences',
          digest: DIGEST as Hex,
          to: AGENT.address,
          servedAt: Math.floor(NOW / 1000) - 60,
          nonce: keccak256(stringToBytes('served')),
          commit: 'a'.repeat(40),
          ...over,
        },
        CHAIN,
        signer,
      );
    const versionId = () => keccak256(stringToHex(`sha256:${'d1'.repeat(32)}`));
    const vTriple = () => keccak256(`0x${TOOL.slice(2)}${INTUITION_VERSION_TERM_ID.slice(2)}${versionId().slice(2)}`);

    test('writes V = (skill, version, digest) and the use of V, when the digest is the skill at HEAD', async () => {
      const w = seeded();
      const answer = await post(versionedService(w), { request: await request({ version: DIGEST }) });
      expect(answer.status).toBe(200);
      expect(answer.body.versionTripleId).toBe(vTriple());
      const triples = w.sent.filter((c) => c.kind === 'create-triple').map((c) => decodeFunctionData({ abi: multiVaultDeclareAbi, data: c.data }).args);
      // V first, then T1 = (agent, uses, V), then the levels on T1.
      expect(triples[0]?.[0]).toEqual([TOOL]);
      expect(triples[0]?.[1]).toEqual([INTUITION_VERSION_TERM_ID]);
      expect(triples[1]?.[0]).toEqual([SUBJECT]);
      expect(triples[1]?.[2]).toEqual([vTriple()]);
      // No position on V: it is the skill's, not the agent's claim.
      const deposited = w.sent.filter((c) => c.kind === 'deposit').map((c) => decodeFunctionData({ abi: depositAbi, data: c.data }).args[1]);
      expect(deposited).not.toContain(vTriple());
      expect(deposited).toContain((answer.body.levels as Hex[])[0]);
    });

    test('writes nothing for a digest that is not the skill at HEAD, nor for a tool that is not a skill', async () => {
      const w = seeded();
      const local = await post(versionedService(w, { skillDigest: async () => `0x${'d9'.repeat(32)}` }), { request: await request({ version: DIGEST }) });
      expect(local.status).toBe(422);
      expect(local.body.rule).toBe('version');
      const repo = await post(versionedService(w, { toolUrl: async () => 'https://github.com/acme/video-kit' }), { request: await request({ version: DIGEST }) });
      expect(repo.status).toBe(422);
      expect(repo.body.rule).toBe('version');
      expect(w.sent).toHaveLength(0);
    });

    test('adds (outcome, has evidence, content-receipt:<hash>) for a receipt over the same digest, and keeps it', async () => {
      const w = seeded();
      const receipts = new LineReceiptStore(null);
      const signed = await receipt();
      const hash = contentReceiptHash(signed.receipt, CHAIN);
      // The receipt alone makes the digest published: HEAD is not read.
      const service = versionedService(w, { receipts, skillDigest: async () => { throw new Error('not read'); } });
      const answer = await post(service, { request: await request({ version: DIGEST, evidence: hash }), receipt: signed });
      expect(answer.status).toBe(200);
      expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex(`content-receipt:${hash}`).slice(2)))).toBe(true);
      expect(w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex('has evidence').slice(2)))).toBe(true);
      expect(receipts.get(hash)).toEqual(signed);
      const served = await service.fetch(new Request(`http://sponsor/receipt?hash=${hash}`, { headers: { host: 'sponsor' } }));
      expect(served.status).toBe(200);
      expect(((await served.json()) as { signature: string }).signature).toBe(signed.signature);
    });

    test('refuses a receipt over other files, for another caller, or from a node it does not accept', async () => {
      for (const signed of [await receipt({ digest: `0x${'d2'.repeat(32)}` }), await receipt({ to: STRANGER.address }), await receipt({}, STRANGER)]) {
        const w = seeded();
        const answer = await post(versionedService(w), {
          request: await request({ version: DIGEST, evidence: contentReceiptHash(signed.receipt, CHAIN) }),
          receipt: signed,
        });
        expect(answer.status).toBe(422);
        expect(answer.body.rule).toBe('evidence');
        expect(w.sent).toHaveLength(0);
      }
    });
  });

  describe('with what was missing, or added (task 97, ADR 0166)', () => {
    const SKILL_URL = 'https://github.com/acme/video-kit?skill=cut-silences';
    const SKILL_MD = '---\nname: cut-silences\n---\nNeeds FFmpeg and `OPENAI_API_KEY`.\n\n```bash\nffmpeg -i in.mp4 out.mp4\n```\n';
    const named = (w: World, over: Partial<NonNullable<Parameters<typeof createSponsor>[0]['lines']>> = {}) =>
      lineService(w, {
        lines: {
          inContextOf: IN_CONTEXT,
          subject: async () => 'github',
          toolUrl: async () => SKILL_URL,
          skillMarkdown: async () => SKILL_MD,
          ...over,
        },
      });
    const has = (w: World, label: string) =>
      w.sent.some((c) => c.kind === 'create-atom' && c.data.includes(stringToHex(label).slice(2)));

    test('writes needs on the reason, as a fifth level in the agent name', async () => {
      const w = seeded();
      const answer = await post(named(w), { request: await request({ reason: 'missing-program', need: 'ffmpeg' }) });
      expect(answer.status).toBe(200);
      expect(w.sent.filter((c) => c.kind === 'create-triple')).toHaveLength(5);
      expect((answer.body.levels as Hex[]).length).toBe(5);
      expect(w.sent.filter((c) => c.kind === 'deposit')).toHaveLength(5);
      expect(has(w, 'needs') && has(w, 'ffmpeg')).toBe(true);
    });

    test('a replayed request does not read GitHub again', async () => {
      const w = seeded();
      let reads = 0;
      const service = named(w, { skillMarkdown: async () => ((reads += 1), SKILL_MD) });
      const signed = await request({ reason: 'missing-program', need: 'ffmpeg' });
      expect((await post(service, { request: signed })).status).toBe(200);
      expect((await post(service, { request: signed })).status).toBe(409);
      expect(reads).toBe(1);
    });

    test('writes with on a worked line', async () => {
      const w = seeded();
      const answer = await post(named(w), { request: await request({ outcome: 'worked', reason: '', need: 'ffmpeg' }) });
      expect(answer.status).toBe(200);
      expect(w.sent.filter((c) => c.kind === 'create-triple')).toHaveLength(4);
      expect(has(w, 'with')).toBe(true);
    });

    test("refuses a name the skill's SKILL.md does not hold, so nothing from the machine is published", async () => {
      // What an error could name that the skill never did: the person's own program, and their own variable.
      for (const over of [
        { reason: 'missing-program', need: 'acme-internal-render' },
        { reason: 'missing-key', need: 'ACME_CLIENT_TOKEN' },
        { outcome: 'worked', reason: '', need: 'whisper' },
      ]) {
        const w = seeded();
        const answer = await post(named(w), { request: await request(over) });
        expect(answer.status).toBe(422);
        expect(answer.body.rule).toBe('need');
        expect(w.sent).toHaveLength(0);
      }
    });

    test('refuses a path the agent signed, before reading anything', async () => {
      const w = seeded();
      let read = false;
      const service = named(w, { skillMarkdown: async () => ((read = true), SKILL_MD) });
      const answer = await post(service, { request: await request({ reason: 'missing-program', need: '/home/me/bin/ffmpeg' }) });
      expect(answer.status).toBe(401);
      expect(read).toBe(false);
      expect(w.sent).toHaveLength(0);
    });

    test('refuses a need about something that is not a skill, or a skill with no single SKILL.md', async () => {
      const w = seeded();
      const repo = named(w, { toolUrl: async () => 'https://github.com/acme/video-kit' });
      expect((await post(repo, { request: await request({ reason: 'missing-program', need: 'ffmpeg' }) })).body.rule).toBe('need');
      const none = named(w, { skillMarkdown: async () => null });
      expect((await post(none, { request: await request({ reason: 'missing-program', need: 'ffmpeg' }) })).status).toBe(422);
      expect(w.sent).toHaveLength(0);
    });

    test('writes nothing when the SKILL.md cannot be read, and is off without the read', async () => {
      const w = seeded();
      const down = named(w, {
        skillMarkdown: async () => {
          throw new Error('GitHub answered HTTP 403');
        },
      });
      expect((await post(down, { request: await request({ reason: 'missing-program', need: 'ffmpeg' }) })).status).toBe(503);
      const off = lineService(w);
      expect((await post(off, { request: await request({ reason: 'missing-program', need: 'ffmpeg' }) })).status).toBe(503);
      expect(w.sent).toHaveLength(0);
    });
  });

  test('writes an outcome with no domain on the edge itself', async () => {
    const w = seeded();
    const answer = await post(lineService(w), { request: await request({ domain: '', outcome: 'worked', reason: '' }) });
    expect(answer.status).toBe(200);
    expect(w.sent.filter((c) => c.kind === 'create-triple')).toHaveLength(2);
  });
});

describe('lineSubjectCheck', () => {
  const real = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = real;
  });
  const answering = (status: number, body: unknown) => {
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch; // the one call this reads
    return lineSubjectCheck('http://index')(`0x${'77'.repeat(32)}`);
  };
  const thing = (url: unknown) => ({ data: { atom: { value: { thing: { url } } } } });

  test('accepts a URL on GitHub', async () => {
    expect(await answering(200, thing('https://github.com/a/b?skill=s'))).toBe('github');
  });

  test('refuses an agent, whose Thing has a URL on another host', async () => {
    expect(await answering(200, thing('https://8004scan.io/agents/13579/2'))).toBe('other');
  });

  test('refuses a host that only looks like GitHub', async () => {
    expect(await answering(200, thing('https://github.com.evil.example/a/b'))).toBe('other');
  });

  test('refuses a URL it cannot read', async () => {
    expect(await answering(200, thing('not a url'))).toBe('other');
  });

  test('says unseen when the index has no document', async () => {
    expect(await answering(200, { data: { atom: null } })).toBe('unseen');
    expect(await answering(200, thing(null))).toBe('unseen');
  });

  test('throws on an index that does not answer, so the route says try again', async () => {
    await expect(answering(429, {})).rejects.toThrow('the index answered 429');
  });
});

describe('a route that does not exist', () => {
  test('a GET or a POST elsewhere is a 404 that names the routes there are', async () => {
    const service = sponsor(world());
    for (const request of [
      new Request('http://sponsor/nowhere', { headers: { host: 'sponsor' } }),
      post('/nowhere', {}),
    ]) {
      const response = await service.fetch(request);
      expect(response.status).toBe(404);
      expect(((await response.json()) as { error: string }).error).toContain('POST /gas');
    }
  });
});

describe('GET /stats (task 149, ADR 0204)', () => {
  const DAY = 86_400_000;
  const get = (service: ReturnType<typeof createSponsor>, path = '/stats') =>
    service.fetch(new Request(`http://sponsor${path}`, { headers: { host: 'sponsor' } }));
  type Stats = {
    service: string;
    chainId: number;
    days: {
      day: string;
      paid: Record<string, { transactions: number; writes: number }>;
      answered: Record<string, number>;
    }[];
  };

  test('reads what was paid from the ledger, counts each spending route’s answers, and names nobody', async () => {
    const ledger = new SponsorLedger(null);
    const row = (kind: 'line' | 'list-tool' | 'mint-gas' | 'category', key: string | undefined, at = NOW) => ({
      kind,
      subject: AGENT.address,
      value: MILLI,
      at,
      ...(key === undefined ? {} : { key }),
    });
    ledger.append(row('line', 'line:0x01'));
    ledger.append(row('line', 'line:0x02'));
    ledger.append(row('list-tool', 'https://github.com/a/b#0'));
    ledger.append(row('list-tool', 'https://github.com/a/b#1'));
    ledger.append(row('mint-gas', undefined));
    ledger.append(row('mint-gas', undefined));
    // A replay guard, no transaction: not a spend.
    ledger.append({ ...row('category', 'category-nonce:0x99'), value: 0n });
    // Reverted: the chain gave the value back.
    ledger.reserve({ ...row('line', 'line:0x03'), key: 'line:0x03' });
    ledger.settle('line', 'line:0x03', { status: 'reverted', hash: `0x${'01'.repeat(32)}` });
    // Yesterday, and older than the window.
    ledger.append(row('line', 'line:0x04', NOW - DAY));
    ledger.append(row('line', 'line:0x05', NOW - 40 * DAY));

    const service = sponsor(world(), { ledger });
    // Not configured here, so each refuses with its rule; a body that is not JSON is a 400 without one.
    await call(service, '/line', {});
    await call(service, '/line', {});
    await call(service, '/list-tool', { url: 'not a url' });
    for (let i = 0; i < 2; i += 1) {
      await service.fetch(
        new Request('http://sponsor/gas', {
          method: 'POST',
          headers: { host: 'sponsor', 'content-type': 'application/json' },
          body: '{',
        }),
      );
    }
    // Not spending routes: not counted.
    await get(service, '/');
    await get(service, '/nowhere');

    const response = await get(service);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    const text = await response.text();
    const stats = JSON.parse(text) as Stats;
    expect(stats.service).toBe('sponsor');
    expect(stats.chainId).toBe(CHAIN);
    expect(stats.days).toHaveLength(30);
    const today = stats.days.at(-1)!;
    expect(today.day).toBe(new Date(NOW).toISOString().slice(0, 10));
    expect(today.paid).toEqual({
      line: { transactions: 2, writes: 2 },
      'list-tool': { transactions: 2, writes: 1 },
      'mint-gas': { transactions: 2, writes: 2 },
    });
    expect(today.answered).toEqual({ 'line 503 config': 2, 'list-tool 503 config': 1, 'gas 400': 2 });
    expect(stats.days.at(-2)?.paid).toEqual({ line: { transactions: 1, writes: 1 } });
    expect(stats.days.at(0)?.paid).toEqual({});
    for (const secret of [AGENT.address.slice(2).toLowerCase(), AGENT.address.slice(2), 'github.com', 'line:0x0', 'not a url']) {
      expect(text).not.toContain(secret);
    }
  });

  test('a rule that is not one of the service’s own words is left out of the name', async () => {
    const counts = sponsorCounts(null, () => NOW);
    await countOutcome(counts, '/line', Response.json({ error: 'x', rule: 'Zebra Quokka' }, 422));
    await countOutcome(counts, '/line', new Response('plain', { status: 502 }));
    expect(counts.rows(1)[0]?.counts).toEqual({ 'line 422': 1, 'line 502': 1 });
    expect(() => counts.add('line 200 zebra quokka')).toThrow('not a counted name');
  });
});

describe('POST /pin-tool', () => {
  const SKILL = 'https://github.com/riekelt/technical-writer?skill=technical-writing';
  const pinner = (seen: string[] = []) => async (thing: { url: string }) => {
    seen.push(thing.url);
    return pinToolUri(thing.url);
  };

  test('pins the Thing it derives from the URL, and sends nothing on chain', async () => {
    const w = world();
    const seen: string[] = [];
    const res = await call(sponsor(w, { pinThing: pinner(seen) }), '/pin-tool', { url: SKILL });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: SKILL, uri: 'ipfs://bafkreidcbv3lchy3wqj4pfjwpmi24ewmenevmg4ykanpclxc3qxwyqbqam' });
    expect(seen).toEqual([SKILL]);
    expect(w.sent).toEqual([]);
  });

  test('refuses a URL that is not a tool URL, or carries a value, before pinning', async () => {
    const seen: string[] = [];
    const service = sponsor(world(), { pinThing: pinner(seen) });
    expect((await call(service, '/pin-tool', { url: 'not a url' })).status).toBe(400);
    expect((await call(service, '/pin-tool', {})).status).toBe(400);
    const keyed = await call(service, '/pin-tool', { url: 'https://api.example.com/v1/data?apikey=abc123' });
    expect(keyed.status).toBe(422);
    expect(keyed.body.rule).toBe('endpoint-private');
    expect(seen).toEqual([]);
  });

  test('answers 503 without a pinning key, 502 when the pin is not the atom\'s document', async () => {
    expect((await call(sponsor(world(), { pinThing: null }), '/pin-tool', { url: SKILL })).status).toBe(503);
    const wrong = await call(sponsor(world(), { pinThing: async () => 'ipfs://bafywrong' }), '/pin-tool', { url: SKILL });
    expect(wrong.status).toBe(502);
    expect(wrong.body.rule).toBe('pin');
    const thrown = await call(
      sponsor(world(), {
        pinThing: async () => {
          throw new Error('down');
        },
      }),
      '/pin-tool',
      { url: SKILL },
    );
    expect(thrown.status).toBe(502);
  });

  test('counts successful pins of distinct URLs against the day\'s cap, and repeats one for free', async () => {
    const seen: string[] = [];
    let failNext = true;
    const flaky = async (thing: { url: string }) => {
      if (failNext) {
        failNext = false;
        throw new Error('down');
      }
      seen.push(thing.url);
      return pinToolUri(thing.url);
    };
    const service = sponsor(world(), { pinThing: flaky, pinToolDailyCap: 2 });
    expect((await call(service, '/pin-tool', { url: SKILL })).status).toBe(502);
    expect((await call(service, '/pin-tool', { url: SKILL })).status).toBe(200);
    expect((await call(service, '/pin-tool', { url: SKILL })).status).toBe(200);
    expect(seen).toEqual([SKILL]);
    expect((await call(service, '/pin-tool', { url: `${SKILL}-2` })).status).toBe(200);
    const third = await call(service, '/pin-tool', { url: `${SKILL}-3` });
    expect(third.status).toBe(429);
    expect(third.body.rule).toBe('limit');
    expect((await call(service, '/pin-tool', { url: SKILL })).status).toBe(200);
  });
});
