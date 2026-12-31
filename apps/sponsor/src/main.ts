/** ARP's sponsoring service: testnet 13579, or mainnet 1155 for skill listings, an account's skill lines and an x402 buyer's line only (ADR `0230`, `0232`, `0237`).
 *
 *      SPONSOR_KEY_FILE=~/.arp/sponsor.key \
 *      SPONSOR_DEPOSIT_WEI=… SPONSOR_APPROVAL_GAS_WEI=… \
 *      SPONSOR_REGISTRIES=eip155:13579:0x… \
 *      bun run apps/sponsor/src/main.ts
 *
 *  Optional, for a Desktop agent that starts with nothing (ADR `0110`): `SPONSOR_MINT_GAS_WEI` and
 *  `SPONSOR_NEW_AGENTS_PER_DAY` (off unless set) turn on `POST /mint-gas`; `INTUITION_PIN_API_KEY`
 *  turns on `POST /identity`; `SPONSOR_BUYERS=off` refuses an x402 line from a buyer with no agent (ADR
 *  `0215`); `SPONSOR_CONTENT_SIGNERS` lists the content servers whose receipts
 *  unlock a deposit (ADR `0109`).
 *
 *  **It holds ARP's treasury key and signs with ARP's own funds, automatically.** On testnet 13579
 *  that is the row ADR `0092` added to `security.md`'s signing table, within its limits, and ADR `0094`
 *  §3 extends it from publications to deposits; on mainnet 1155 it is ADR `0228`'s exception, 5 TRUST
 *  a day at most, for `/list-tool` and an account's `/line` only (ADR `0232`), with sends off until confirmed (ADR `0230`). So this
 *  process refuses any other chain and an RPC on another chain than the one named, reads the key from a 0600 file and never from the environment, and never prints it.
 *
 *  **Two values the user has not set have no default** and the service refuses to start without
 *  them: the amount of one sponsored deposit, and the gas sent for the agent's `approve`.
 *
 *  **On testnet everything proven is sponsored** (ADR `0094`, amended 2026-10-30). The withdrawal
 *  threshold and the cost-of-proof rule are mainnet rules: the threshold is unset unless
 *  `SPONSOR_WITHDRAWAL_THRESHOLD_BPS` is given, which a testnet run leaves unset, and the cost rule
 *  is off with no setting to turn it on here. ADR `0092`'s count and budget stay.
 *
 *  **Publication is on when `INTUITION_PIN_API_KEY` is set** (task 37c). The document is pinned with
 *  Intuition's `uploadJsonToIpfs` (`docs/tasks/37` §4.3), and the two predicates are the ones read
 *  from the graph on 2026-11-03 (`data/deployments/13579.json`, ADR `0092` item 7).
 *
 *  **An x402 line's payment is read on Base** (ADR `0159`), at `https://mainnet.base.org` unless
 *  `ARP_X402_RPC_8453` names another RPC. `ARP_X402_NETWORKS` adds a network and its asset, such as
 *  Base Sepolia for a test (ADR `0160`). Read only: there is no account for those chains here.
 */
import { fileURLToPath } from 'node:url';

import {
  ARP_DOMAIN_ATTESTORS,
  declaredWalletLists,
  INTUITION_USES_TERM_ID,
  multiVaultReads,
  resolveIdentityAtomStrict,
  X402_DEFAULT_NETWORKS,
  X402_PAYEE_NETWORK,
  x402FundingFrom,
  FUNDING_BLOCK_SECONDS,
  FUNDING_LOGS_RPC,
  FUNDING_LOGS_SPAN,
  X402_LISTED_SOURCE,
  readX402ChainObserved,
  readX402Listed,
  x402FundingReads,
  x402FeedNetworks,
  x402NetworksFrom,
  refusedPlacement,
  x402Policy,
  x402Reading,
  type PreparedCall,
  type SponsorLimits,
} from '@arp-protocol/core';
import {
  ERC8004_REGISTRY_REF,
  loopbackHosts,
  redactUrls,
  serveFetch,
  stateFile,
} from '@arp-protocol/core/node';
import {
  createPublicClient,
  createWalletClient,
  getAddress,
  http,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import declaredWallets from '../../../data/catalogue/x402-declared-wallets.json';
import { assertSponsorChain, chainRefusal, dailyBudgetFor, MAINNET_CHAIN_ID, MAINNET_ROUTES, sponsorChainFrom, type SponsorChain } from './chain-config.ts';
import { createAlerter, withAlerts } from './alerts.ts';
import { readKeyFile } from './key-file.ts';
import { nullOnRevert } from './routes/context.ts';
import { SponsorLedger } from './ledger.ts';
import { sponsorCounts } from './routes/stats.ts';
import { LineReceiptStore } from './line-receipts.ts';
import { LineRequestStore } from './line-requests.ts';
import { recordsOfFeedFile, X402FeedStore } from './x402-feed-store.ts';
import { X402FundingCache } from './x402-funding-cache.ts';
import { X402ObservedCache } from './x402-observed-cache.ts';
import { X402OffersCache } from './x402-offers-cache.ts';
import { liveOffers, liveTerms, probeTerms } from './x402-terms-read.ts';
import { listenFrom, type Listen } from './listen.ts';
import { categoryLog, categoryTree, compoundsFrom, lineSubjectCheck, lineToolUrl, toolCheck } from './categories.ts';
import { resolveOnGitHubCached, skillDigestOnGitHub, skillMarkdownOnGitHub } from './github.ts';
import { DEFAULT_ENDPOINT_CHECKS_PER_HOUR, pinnedAsk, toolAdmitter } from './admit-tool.ts';
import { repoSpellingsOnGraphs } from './indexer.ts';
import { intuitionPinner } from './pin.ts';
import {
  addressList,
  createSponsor,
  registryList,
  type SendOutcome,
  type SponsorWallet,
} from './service.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') fail(`${name} is required`);
  return value.trim();
}

function wei(name: string, fallback?: bigint): bigint {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    if (fallback === undefined) fail(`${name} is required (wei, decimal)`);
    return fallback;
  }
  if (!/^[1-9][0-9]*$/.test(raw.trim())) fail(`${name} must be a positive decimal wei amount`);
  return BigInt(raw.trim());
}

/** ADR `0228`: on 1155 the budget may be lowered, never raised above 5 TRUST. */
function budgetOrFail(): bigint {
  const raw = (process.env['SPONSOR_DAILY_BUDGET_WEI'] ?? '').trim();
  try {
    return dailyBudgetFor(CHAIN, raw === '' ? null : wei('SPONSOR_DAILY_BUDGET_WEI'));
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function count(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) fail(`${name} must be a positive integer`);
  return value;
}

const PORT = count('SPONSOR_PORT', 3200);
// Loopback unless hosted (task 78, ADR `0149`): the container sets both, a local run neither.
const listening = listenFrom(PORT, process.env.SPONSOR_LISTEN, process.env.SPONSOR_PUBLIC_HOST);
if ('error' in listening) fail(listening.error);
const LISTEN: Listen = listening;
// Optional: unset, the routes that pin (`/identity`, the listing) answer 503. Never printed.
const PIN_KEY = (process.env.INTUITION_PIN_API_KEY ?? '').trim();
// `~/.arp/` (or `ARP_HOME`), never the working directory: started anywhere else, a ledger resolved
// against it is empty, and an empty ledger sponsors every proof a second time (ADR `0116`).
// Opened here, before the key is read: a second service on the same ledger is refused (ADR `0116`).
let LEDGER: string;
let CATEGORY_LOG: string;
let LINE_REQUESTS: string;
let LINE_RECEIPTS: string;
let STATS: string;
let X402_FEED: string;
let ledger: SponsorLedger;
let lineRequests: LineRequestStore;
let lineReceipts: LineReceiptStore;
let x402Feed: X402FeedStore;
// ADR `0206`: the first time, the feed is seeded from the snapshot built from the chain, committed in this repository.
// That snapshot is testnet's lines: on mainnet nothing seeds the feed unless SPONSOR_X402_FEED_SEED names a file (ADR `0237`).
const ON_MAINNET = (process.env.SPONSOR_CHAIN_ID ?? '').trim() === String(MAINNET_CHAIN_ID);
const X402_FEED_SEED =
  (process.env.SPONSOR_X402_FEED_SEED ?? '').trim() ||
  (ON_MAINNET ? null : fileURLToPath(new URL('../../web/public/feeds/x402-outcomes.json', import.meta.url)));
try {
  LEDGER = stateFile(process.env.SPONSOR_LEDGER, 'sponsor-ledger.jsonl');
  CATEGORY_LOG = stateFile(process.env.SPONSOR_CATEGORY_LOG, 'category-log.jsonl');
  // ADR `0188`: the request each x402 line was written from, the one copy, read by the feed.
  LINE_REQUESTS = stateFile(process.env.SPONSOR_LINE_REQUESTS, 'line-requests.jsonl');
  ledger = new SponsorLedger(LEDGER);
  lineRequests = new LineRequestStore(LINE_REQUESTS);
  // ADR `0192`: the content receipt behind each line backed by one, the one copy, served at GET /receipt.
  LINE_RECEIPTS = stateFile(process.env.SPONSOR_LINE_RECEIPTS, 'line-receipts.jsonl');
  lineReceipts = new LineReceiptStore(LINE_RECEIPTS);
  // ADR `0204`: how each spending route answered, per day, for GET /stats. What was paid is the ledger's.
  STATS = stateFile(process.env.SPONSOR_STATS, 'sponsor-stats.json');
  // ADR `0206`: the x402 lines this service verified, appended as it writes them, served at GET /feeds/x402-outcomes.json.
  X402_FEED = stateFile(process.env.SPONSOR_X402_FEED, 'x402-feed.jsonl');
  x402Feed = new X402FeedStore(X402_FEED, () => (X402_FEED_SEED === null ? [] : recordsOfFeedFile(X402_FEED_SEED)));
} catch (error) {
  fail(String(error instanceof Error ? error.message : error));
}
// Task 192: 13579 by default; 1155 runs skill listings, an account's skill lines and an x402 buyer's line only (ADR `0237`), its sends off until SPONSOR_MAINNET_SENDS=on.
let CHAIN: SponsorChain;
try {
  CHAIN = sponsorChainFrom(process.env);
} catch (error) {
  fail(String(error instanceof Error ? error.message : error));
}
const RPC = CHAIN.rpcUrl;
// ADR `0228` item 5: where the pings go. Unset, none is sent.
const ALERT_URL = (process.env.SPONSOR_ALERT_URL ?? '').trim() || null;
// ADR `0218`: where the main feed's payers got their money, read on Base off the request path, display only.
const FUNDING_READ = x402FundingFrom(X402_PAYEE_NETWORK, X402_DEFAULT_NETWORKS.get(X402_PAYEE_NETWORK)?.assets, process.env);
const x402Funding =
  FUNDING_READ === null
    ? null
    : new X402FundingCache(FUNDING_READ, () => x402Feed.records().filter((record) => record.network === X402_PAYEE_NETWORK), (line) =>
        process.stderr.write(`${redactUrls(line)}\n`),
      );
// Task 176, ADR `0222`: what the public record says about an endpoint, for GET /x402/endpoint, /x402/payee and /x402/listed, off the request path.
// The list once a day; a payee's transfers on Base over 30 days, the list's own window, read when first asked about and
// kept 6 h (task 229). 30 days at 50,000 blocks a call is 26 calls; the most a read took on 2026-12-31 was 32 to 34 calls, in 30 s.
const OBSERVED_CHAIN_TTL_MS = 6 * 60 * 60 * 1000;
const OBSERVED_TOP_CHECK_MS = 60 * 60 * 1000;
const OBSERVED_ASSET = X402_DEFAULT_NETWORKS.get(X402_PAYEE_NETWORK)?.assets?.[0];
const OBSERVED_RPC = process.env[`ARP_X402_LOGS_RPC_${X402_PAYEE_NETWORK.split(':')[1]}`]?.trim() || FUNDING_LOGS_RPC[X402_PAYEE_NETWORK];
const x402Observed =
  process.env.ARP_X402_OBSERVED?.trim() === 'off' || OBSERVED_ASSET === undefined || OBSERVED_RPC === undefined
    ? null
    : new X402ObservedCache({
        readList: () =>
          readX402Listed(async (offset, limit) => {
            const response = await fetch(`${X402_LISTED_SOURCE}?limit=${limit}&offset=${offset}`, { signal: AbortSignal.timeout(60_000) });
            if (!response.ok) throw new Error(`the list answered ${response.status}`);
            return response.json();
          }),
        readChain: (payee) =>
          readX402ChainObserved({
            reads: x402FundingReads(OBSERVED_RPC),
            network: payee.network,
            asset: payee.asset,
            payTo: payee.pay_to,
            days: 30,
            blockSeconds: FUNDING_BLOCK_SECONDS[X402_PAYEE_NETWORK] ?? 2,
            span: FUNDING_LOGS_SPAN,
            maxCalls: 60,
            now: Date.now,
          }),
        network: X402_PAYEE_NETWORK,
        asset: OBSERVED_ASSET,
        now: Date.now,
        chainTtlMs: OBSERVED_CHAIN_TTL_MS,
        maxQueue: 50,
        // Task 230: the 25 most called resources on the list, their payees read in advance for GET /x402/listed.
        topSize: 25,
        log: (line) => process.stderr.write(`${redactUrls(line)}\n`),
      });
const OBSERVED_LIST_REFRESH_MS = 24 * 60 * 60 * 1000;
/** A payer's later transfers (a refund) and newly read history change the figures: they are read again this often. */
const FUNDING_REFRESH_MS = 6 * 60 * 60 * 1000;

/** Vite's dev and preview servers, where the web app runs locally (the activity feed's list, ADR `0091`). */
const DEFAULT_LIST_TOOL_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

function originList(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return [];
  return raw.split(',').map((entry) => {
    const value = entry.trim();
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      fail(`SPONSOR_ALLOWED_ORIGINS: ${value} is not an origin`);
    }
    if (parsed.origin !== value) fail(`SPONSOR_ALLOWED_ORIGINS: ${value} is not an origin`);
    return value;
  });
}

// Task 94, ADR `0163`: whether a URL is a tool before it is listed. A private address is refused
// unless `ARP_ALLOW_PRIVATE_PROBE=1`, the setting `apps/mcp` reads for the same choice: the task 91
// demo lists a seller on loopback. Never set it where the service is hosted.
const ALLOW_PRIVATE_TOOL_CHECK = process.env.ARP_ALLOW_PRIVATE_PROBE === '1';
// ADR `0206`: the main feed reads Base alone, whatever ARP_X402_NETWORKS adds for a demo.
const FEED_POLICY = x402Policy(X402_DEFAULT_NETWORKS);
// ADR `0219`: what each endpoint the main feed keys offers to be paid through, one unpaid GET each, off the request path.
const x402Offers =
  process.env.ARP_X402_OFFERS?.trim() === 'off'
    ? null
    : new X402OffersCache(liveOffers(pinnedAsk({ allowPrivate: ALLOW_PRIVATE_TOOL_CHECK }), Date.now), () => [
        ...x402Feed.records().filter((record) => FEED_POLICY.has(record.network)),
        ...x402Feed.refused().filter((record) => refusedPlacement(record, FEED_POLICY) === null),
      ].map((record) => record.endpoint_canonical));
const ENDPOINT_CHECKS_PER_HOUR = count(
  'SPONSOR_ENDPOINT_CHECKS_PER_HOUR',
  DEFAULT_ENDPOINT_CHECKS_PER_HOUR,
);
// Task 122, ADR `0189`: ARP's probe, whose dated readings of an endpoint's 402 check an x402 line's
// terms after the endpoint goes dark. Optional: unset, only a live read can check them.
const PROBE_URL = (process.env.ARP_PROBE_URL ?? '').trim();
if (PROBE_URL !== '' && !URL.canParse(PROBE_URL)) fail(`ARP_PROBE_URL: ${PROBE_URL} is not a URL`);

const threshold = process.env.SPONSOR_WITHDRAWAL_THRESHOLD_BPS;
const limits: SponsorLimits = {
  depositAmount: wei('SPONSOR_DEPOSIT_WEI'),
  approvalGas: wei('SPONSOR_APPROVAL_GAS_WEI'),
  // Optional: unset, `POST /mint-gas` answers 503 (ADR `0110`).
  mintGas:
    (process.env.SPONSOR_MINT_GAS_WEI ?? '').trim() === '' ? null : wei('SPONSOR_MINT_GAS_WEI'),
  // Off unless set (ADR `0130`): on testnet the daily budget is the bound.
  newAgentsPerDay:
    (process.env.SPONSOR_NEW_AGENTS_PER_DAY ?? '').trim() === ''
      ? null
      : count('SPONSOR_NEW_AGENTS_PER_DAY', 1),
  // ADR `0123`: a signing address's own limit, and the shared cap for unsigned listings.
  listingsPerAddressPerDay: count('SPONSOR_LISTINGS_PER_ADDRESS_PER_DAY', 5),
  anonymousListingsPerDay: count('SPONSOR_ANONYMOUS_LISTINGS_PER_DAY', 20),
  listingsPerDay: count('SPONSOR_LISTINGS_PER_DAY', 50),
  // Task 59, ADR `0124`: new categories the service writes as an attestor, all proposers together.
  categoriesPerDay: count('SPONSOR_CATEGORIES_PER_DAY', 10),
  // Task 73, ADR `0146`: only a signed agent adds a category, and this is its own share.
  categoriesPerAgentPerDay: count('SPONSOR_CATEGORIES_PER_AGENT_PER_DAY', 3),
  categoryTagsPerDay: count('SPONSOR_CATEGORY_TAGS_PER_DAY', 50),
  // ADR `0144`: a line asks no proof of use, so these and the budget are what bound it.
  linesPerAgentPerDay: count('SPONSOR_LINES_PER_AGENT_PER_DAY', 5),
  linesPerDay: count('SPONSOR_LINES_PER_DAY', 30),
  dailyBudget: budgetOrFail(),
  // Off unless set (ADR `0129`): on testnet the daily budget is the bound.
  depositsPerAgentPerDay:
    (process.env.SPONSOR_DEPOSITS_PER_AGENT_PER_DAY ?? '').trim() === ''
      ? null
      : count('SPONSOR_DEPOSITS_PER_AGENT_PER_DAY', 1),
  // A mainnet rule (ADR `0094` as amended): leave it unset on testnet.
  withdrawalThresholdBps:
    threshold === undefined
      ? null
      : Math.min(10_000, count('SPONSOR_WITHDRAWAL_THRESHOLD_BPS', 10_000)),
  // A mainnet rule (ADR `0094` §2 as amended): on testnet a hire is sponsored whatever it paid.
  belowProofCost: false,
};

// The predicate the declare path writes (`declare/plan.ts`) and every reader filters on. Not
// configurable: a sponsored deposit on any other `uses` atom would be invisible to all of them.
const usesPredicate: Hex = INTUITION_USES_TERM_ID;
let registries: string[];
try {
  // Mainnet holds no ERC-8004 registry ARP reads, and its open route needs none (ADR `0230`).
  registries =
    CHAIN.isMainnet && (process.env.SPONSOR_REGISTRIES ?? '').trim() === ''
      ? []
      : registryList(required('SPONSOR_REGISTRIES'), CHAIN.chainId);
} catch (error) {
  fail(`SPONSOR_REGISTRIES: ${error instanceof Error ? error.message : String(error)}`);
}
let acceptedContentSigners: Address[];
try {
  acceptedContentSigners = addressList(process.env.SPONSOR_CONTENT_SIGNERS);
} catch (error) {
  fail(`SPONSOR_CONTENT_SIGNERS: ${String(error)}`);
}

const publicClient = createPublicClient({ chain: CHAIN.chain, transport: http(RPC) });
try {
  assertSponsorChain(CHAIN.chainId, await publicClient.getChainId());
} catch (error) {
  fail(String(error instanceof Error ? error.message : error));
}

// Read here, after every other check, so a misconfigured start never loads the key at all.
const account = privateKeyToAccount(readKeyFile(required('SPONSOR_KEY_FILE')));
const walletClient = createWalletClient({ account, chain: CHAIN.chain, transport: http(RPC) });

/**
 * Waits for a sent transaction, bounded. Every send runs inside the service's one queue, so an
 * unbounded wait on a transaction that never lands stopped every route (ADR `0116`). Past the
 * bound, or when the RPC fails while it waits, the outcome is `unconfirmed`: the hash is kept, the
 * spend stays pending in the ledger, and the queue moves on.
 */
const RECEIPT_TIMEOUT_MS = 120_000;
async function mined(hash: Hex): Promise<SendOutcome> {
  try {
    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      timeout: RECEIPT_TIMEOUT_MS,
    });
    return { hash, status: receipt.status };
  } catch {
    return { hash, status: 'unconfirmed' };
  }
}

const wallet: SponsorWallet = {
  address: account.address,
  async simulate(call: PreparedCall) {
    try {
      await publicClient.call({
        account: account.address,
        to: call.to,
        data: call.data,
        value: call.value,
      });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        // Redacted: the RPC URL in a viem message can carry its key, and this reason is answered.
        reason: redactUrls(String(error instanceof Error ? error.message : error)).slice(0, 300),
      };
    }
  },
  async send(call: PreparedCall) {
    return mined(
      await walletClient.sendTransaction({ to: call.to, data: call.data, value: call.value }),
    );
  },
  async sendGas(to: Address, value: bigint) {
    return mined(await walletClient.sendTransaction({ to, value }));
  },
  async blockTimeOf(hash: Hex) {
    const receipt = await publicClient.getTransactionReceipt({ hash });
    return Number((await publicClient.getBlock({ blockNumber: receipt.blockNumber })).timestamp);
  },
};

const registryAbi = parseAbi([
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function getAgentWallet(uint256 agentId) view returns (address)',
  'function balanceOf(address owner) view returns (uint256)',
]);
const ZERO: Address = '0x0000000000000000000000000000000000000000';

const CATEGORY_TREE = categoryTree(CHAIN.graphqlUrl);
// Task 204, ADR `0240`: on 1155 a line's domain is copied from ARP's testnet tree, its path written on demand.
const REFERENCE_TREE = CHAIN.domainReferenceGraph === null ? null : categoryTree(CHAIN.domainReferenceGraph);

const counts = sponsorCounts(STATS);

const service = createSponsor({
  chainId: CHAIN.chainId,
  counts,
  wallet,
  reads: multiVaultReads({
    // The deployment record's string, which is checksummed there.
    address: CHAIN.multiVault,
    chainId: CHAIN.chainId,
    client: publicClient,
  }),
  payments: publicClient,
  holdings: {
    async agentsHeldBy(address) {
      const held = await Promise.all(
        registries.map((ref) =>
          publicClient.readContract({
            address: getAddress(ERC8004_REGISTRY_REF.exec(ref)?.[2] ?? ''),
            abi: registryAbi,
            functionName: 'balanceOf',
            args: [address],
          }),
        ),
      );
      return held.reduce((sum, n) => sum + n, 0n);
    },
  },
  owners: {
    async ownerOf(registry, agentId) {
      // `ownerOf` reverts for a token that does not exist, which is the "not registered" answer.
      // Anything else is the chain unreachable, and is thrown: `null` means "does not exist".
      return publicClient
        .readContract({
          address: registry,
          abi: registryAbi,
          functionName: 'ownerOf',
          args: [agentId],
        })
        .catch(nullOnRevert);
    },
    async agentWalletOf(registry, agentId) {
      // Unset reads as the zero address; a registry without the getter reverts. Both mean none.
      // An unreachable chain is neither, and is thrown.
      const wallet = await publicClient
        .readContract({
          address: registry,
          abi: registryAbi,
          functionName: 'getAgentWallet',
          args: [agentId],
        })
        .catch(nullOnRevert);
      return wallet === null || wallet === ZERO ? null : wallet;
    },
  },
  identities: {
    async identityAtom({ agentRegistry, agentId }) {
      const match = ERC8004_REGISTRY_REF.exec(agentRegistry);
      if (match === null) return { status: 'none' };
      // A graph failure throws, and is a 500: only an answer about the agent is a refusal.
      return resolveIdentityAtomStrict({
        agent: {
          chainId: Number(match[1]),
          tokenId: agentId,
          // Lower case, so a receipt's mis-checksummed registry is not a `resolveRef` TypeError.
          registry: (match[2] ?? '').toLowerCase() as Address, // 40 hex digits, matched above.
        },
        graphqlUrl: CHAIN.graphqlUrl,
      });
    },
  },
  registries,
  hosts: LISTEN.hosts,
  // The web app's own origins, for `/list-tool` only (ADR `0123`), plus any the operator lists.
  listToolOrigins: [
    ...DEFAULT_LIST_TOOL_ORIGINS,
    ...originList(process.env.SPONSOR_ALLOWED_ORIGINS),
  ],
  resolveTool: (url) => resolveOnGitHubCached(url),
  admitTool: toolAdmitter({
    ask: pinnedAsk({ allowPrivate: ALLOW_PRIVATE_TOOL_CHECK }),
    endpointChecksPerHour: ENDPOINT_CHECKS_PER_HOUR,
  }),
  repoSpellings: (repo) => repoSpellingsOnGraphs(CHAIN.spellingGraphs, repo),
  // ADR `0135`, `0144`: the predicate a line's domain is written with.
  lines: {
    inContextOf: CHAIN.inContextOf,
    domainTrees:
      REFERENCE_TREE === null
        ? null
        : { reference: REFERENCE_TREE.tree, local: CATEGORY_TREE.tree, invalidate: CATEGORY_TREE.invalidate },
    subject: lineSubjectCheck(CHAIN.graphqlUrl),
    // ADR `0162`: the exact URL an x402 line names must normalise to this.
    toolUrl: lineToolUrl(CHAIN.graphqlUrl),
    // ADR `0166`: a `needs` or `with` name is written only when the skill's own SKILL.md names it.
    skillMarkdown: (url) => skillMarkdownOnGitHub(url),
    // ADR `0159`: an x402 line's payment, read on its own network. Read-only; this key never signs there.
    // ADR `0237`: on 1155 a line is paid in real TRUST, so a test network refuses to start rather than back one.
    payments: x402Reading(ON_MAINNET ? x402FeedNetworks('main', process.env) : x402NetworksFrom(X402_DEFAULT_NETWORKS, process.env), process.env),
    requests: lineRequests,
    // ADR `0192`: a line's version is the skill's directory at HEAD, or one an accepted node's receipt names.
    receipts: lineReceipts,
    skillDigest: (url) => skillDigestOnGitHub(url),
    // ADR `0189`: the terms an x402 line signed, checked against the probe's reading or a live one.
    x402Terms: {
      probe: PROBE_URL === '' ? async () => null : probeTerms(PROBE_URL, { log: (line) => process.stderr.write(`${line}\n`) }),
      live: liveTerms(pinnedAsk({ allowPrivate: ALLOW_PRIVATE_TOOL_CHECK }), Date.now),
    },
    feed: {
      store: x402Feed,
      policy: FEED_POLICY,
      trace: { chain: `eip155:${CHAIN.chainId}`, graphql: CHAIN.graphqlUrl },
      signedRequestsFrom:
        LISTEN.hosts.length > loopbackHosts(PORT).length ? `https://${LISTEN.hosts.at(-1)}/line-request` : null,
      verifiedBy: [...new Set([account.address, ...CHAIN.formerSponsors.map((address) => getAddress(address))])],
      funding: x402Funding,
      offers: x402Offers,
      observed: x402Observed,
      declared: declaredWalletLists(declaredWallets),
    },
  },
  categories: {
    ...CATEGORY_TREE,
    isTool: toolCheck(CHAIN.graphqlUrl),
    compounds: compoundsFrom(
      fileURLToPath(new URL('../../../data/catalogue/domains.proposal.json', import.meta.url)),
    ),
    attestors: ARP_DOMAIN_ATTESTORS,
    log: categoryLog(CATEGORY_LOG),
  },
  usesPredicate,
  limits,
  ledger,
  acceptedContentSigners,
  buyers: process.env.SPONSOR_BUYERS !== 'off',
  pinThing:
    PIN_KEY === ''
      ? null
      : intuitionPinner({
          apiKey: PIN_KEY,
          headerName: process.env.INTUITION_PIN_API_KEY_HEADER ?? 'apikey',
        }),
});

// ADR `0228` item 5, task 192: the chain gate first, then the pings after a spending request.
const gated = withAlerts((request) => service.fetch(request), {
  gate: (method, path) => chainRefusal(CHAIN, method, path),
  alerter: createAlerter({ url: ALERT_URL, chainId: CHAIN.chainId, wallet: account.address, dailyBudget: limits.dailyBudget }),
  balance: () => publicClient.getBalance({ address: account.address }),
  dailyBudget: limits.dailyBudget,
});

/** Start the service. On 127.0.0.1 unless hosted behind a proxy (task 78, ADR `0149`). */
export async function main(): Promise<void> {
  await serveFetch({ port: PORT, hostname: LISTEN.hostname, maxBodyBytes: 64 * 1024 }, gated);
  // A container is stopped with SIGTERM, which runs no exit handler by default: exiting here
  // releases the ledger's lock. A send in flight stays pending in the ledger, and pending counts
  // as spent, so stopping mid-send pays nothing twice.
  // The day's answer counts are written first, so a redeploy loses none of them.
  for (const signal of ['SIGTERM', 'SIGINT'] as const)
    process.once(signal, () => {
      counts.flush();
      process.exit(0);
    });
  process.stderr.write(`sponsoring service on http://${LISTEN.hostname}:${PORT}\n`);
  if (LISTEN.hosts.length > loopbackHosts(PORT).length) {
    process.stderr.write(`  answers    ${LISTEN.hosts.at(-1)}, through its proxy\n`);
  }
  process.stderr.write(`  sponsor    ${account.address}\n`);
  process.stderr.write(
    `  chain      ${CHAIN.chainId}${CHAIN.isMainnet ? `, mainnet: ${[...MAINNET_ROUTES].join(', ')} only, sends ${CHAIN.sendsOn ? 'ON' : 'off (SPONSOR_MAINNET_SENDS)'}` : ''}\n`,
  );
  process.stderr.write(`  alerts     ${ALERT_URL === null ? 'off (no SPONSOR_ALERT_URL)' : 'on: cap reached, balance under one day'}\n`);
  process.stderr.write(
    `  deposit    ${limits.depositAmount} wei, ${limits.depositsPerAgentPerDay === null ? 'no per-agent limit' : `${limits.depositsPerAgentPerDay}/agent/day`}\n`,
  );
  process.stderr.write(`  budget     ${limits.dailyBudget} wei/day\n`);
  process.stderr.write(`  withdrawal ${limits.withdrawalThresholdBps ?? 'unset'}\n`);
  process.stderr.write(
    `  mint gas   ${limits.mintGas === null ? 'off' : `${limits.mintGas} wei`}, ${limits.newAgentsPerDay === null ? 'no daily cap on new agents' : `${limits.newAgentsPerDay} new agents/day`}\n`,
  );
  process.stderr.write(
    `  identity   ${PIN_KEY === '' ? 'off (no INTUITION_PIN_API_KEY)' : 'on'}\n`,
  );
  process.stderr.write(
    `  content    ${acceptedContentSigners.length === 0 ? 'no signer accepted' : acceptedContentSigners.join(', ')}\n`,
  );
  process.stderr.write(
    `  listing    ${PIN_KEY === '' ? 'off (no INTUITION_PIN_API_KEY)' : `${limits.listingsPerAddressPerDay}/address/day, ${limits.anonymousListingsPerDay} unsigned/day, ${limits.listingsPerDay}/day in all`}\n`,
  );
  process.stderr.write(
    `  tool check ${ENDPOINT_CHECKS_PER_HOUR} endpoint checks/hour${ALLOW_PRIVATE_TOOL_CHECK ? ', PRIVATE ADDRESSES ALLOWED (ARP_ALLOW_PRIVATE_PROBE=1)' : ''}\n`,
  );
  process.stderr.write(
    `  categories ${limits.categoriesPerDay} new/day (${limits.categoriesPerAgentPerDay} per agent), ${limits.categoryTagsPerDay} tags/day, log ${CATEGORY_LOG}\n`,
  );
  process.stderr.write(`  ledger     ${LEDGER}\n`);
  process.stderr.write(`  requests   ${LINE_REQUESTS}\n`);
  process.stderr.write(`  receipts   ${LINE_RECEIPTS}\n`);
  process.stderr.write(`  x402 feed  ${X402_FEED} (GET /feeds/x402-outcomes.json, ADR 0206)\n`);
  process.stderr.write(`  funding    ${x402Funding === null ? 'off (ARP_X402_FUNDING=off)' : 'read on Base at start, after each x402 line and every 6 h (ADR 0218)'}\n`);
  if (x402Funding !== null) {
    void x402Funding.refresh();
    setInterval(() => void x402Funding.refresh(), FUNDING_REFRESH_MS).unref();
  }
  process.stderr.write(`  offers     ${x402Offers === null ? 'off (ARP_X402_OFFERS=off)' : "each endpoint's 402 read at start, after each x402 line and every 6 h (ADR 0219)"}\n`);
  if (x402Offers !== null) {
    void x402Offers.refresh();
    setInterval(() => void x402Offers.refresh(), FUNDING_REFRESH_MS).unref();
  }
  process.stderr.write(`  observed   ${x402Observed === null ? 'off (ARP_X402_OBSERVED=off)' : 'the x402 list daily, its 25 most called payees read in advance, any other payee on Base when first asked, kept 6 h (ADR 0222)'}\n`);
  if (x402Observed !== null) {
    void x402Observed.refreshList().then(() => x402Observed.prefetchTop());
    setInterval(() => void x402Observed.refreshList().then(() => x402Observed.prefetchTop()), OBSERVED_LIST_REFRESH_MS).unref();
    // Checked hourly, so a row is re-read within an hour of its read passing the 6 h TTL, not at twice the TTL.
    setInterval(() => x402Observed.prefetchTop(), OBSERVED_TOP_CHECK_MS).unref();
  }
  process.stderr.write(`  stats      ${STATS} (GET /stats, ADR 0204)\n`);
  process.stderr.write(`  x402 terms ${PROBE_URL === '' ? 'live read only (no ARP_PROBE_URL)' : `probe ${PROBE_URL}, then a live read`}\n`);
}

if (import.meta.main) await main();
