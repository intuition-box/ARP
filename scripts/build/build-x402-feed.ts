/** Build the x402 outcomes feed from testnet 13579 (task 89, ADR `0159`), or with `--mainnet` from 1155 (ADR `0237`). Holds no key; reads only.
 *
 *      bun run scripts/build/build-x402-feed.ts [--out apps/web/public/feeds/x402-outcomes.json]
 *      bun run scripts/build/build-x402-feed.ts --test [--out apps/web/public/feeds/x402-outcomes-test.json]
 *      bun run scripts/build/build-x402-feed.ts --mainnet [--out apps/web/public/feeds/x402-outcomes-1155.json]
 *
 *  `--test` builds the test feed (task 118): the same code and schema, `"test": true` first, reading Base
 *  Sepolia `eip155:84532` only. Neither keeps a loopback or private endpoint: since 2026-11-11 the demo
 *  seller is hosted (`https://seller.arp.intuition.box`), so the test feed holds what a reader can call. The main feed never reads a test network
 *  (`x402FeedNetworks` throws when the environment adds one), and the test feed reads nothing else.
 *
 *  Reads every line that names an x402 payment, `(outcome, paid with, "eip155:<chain>/tx/<hash>")`, on
 *  Intuition testnet 13579 (on 1155 with `--mainnet`), and keeps a record only when the payment checks on its own chain now: the
 *  transaction exists and succeeded, and it holds one transfer of an accepted asset (USDC on Base)
 *  from the wallet that wrote the line or from that agent's ERC-8004 `agentWallet`. Base is read at
 *  `https://mainnet.base.org` unless `ARP_X402_RPC_8453` names another RPC. `ARP_X402_NETWORKS` adds a
 *  network and its asset, with `ARP_X402_RPC_<chain id>` to read it (ADR `0160`); Base Sepolia is
 *  read by `--test` alone, at `https://sepolia.base.org` unless `ARP_X402_RPC_84532` names another RPC.
 *
 *  `ARP_SPONSOR` names ARP's sponsoring service, whose `GET /line-request` holds the request each x402
 *  line was signed with (task 121, ADR `0188`); the feed carries it as `signed_request`, and says in
 *  `signed_requests_from` where it read it. Unset, no request is read and every `signed_by_payer` is false, and a buyer's
 *  line, which only its request stands behind, is left out (ADR `0215`). With `--mainnet`, where every line is a buyer's,
 *  it defaults to 1155's `arp.sponsorUrl`, or `https://sponsor-mainnet.arp.intuition.box` while that is null. A request signed for another chain is read as none.
 *  A version 5 request names the terms its payer paid against (task 122, ADR `0189`): the transfer is
 *  checked against them, and the service's `payee_check` beside the request becomes the record's; without
 *  one, every record is `unchecked` and counted apart in `by_endpoint`.
 *
 *  Only the lines ARP's sponsoring service verified (task 154, ADR `0206`): a payment level counts when its creator is
 *  the service's address, now or before 2026-11-09, as `data/deployments/13579.json` records them (with `--mainnet`,
 *  `data/deployments/1155.json`'s sponsor, the only one). The service appends
 *  each such record as it writes the line and serves the feed at `GET /feeds/x402-outcomes.json`; this script is the
 *  manual way to rebuild it from the chain, and gives the same records (`packages/protocol/test/x402-feed-verified.test.ts`).
 *
 *  And the refused attempts (task 158, ADR `0210`): every `(failed, because, payment-refused)` level the service created,
 *  listed apart in `refused_records` with `payment: null` and counted in `refused`. The request each was signed with is
 *  read at `GET /line-request?line=<the level's id>`. The test feed lists only those that name its own network.
 *
 *  And where each endpoint's payers got their money (task 167, ADR `0218`): the funding of every counted payment on the
 *  feed's `by_payee` network, read from its USDC `Transfer` logs one hop back, 30 days before each payer's first payment,
 *  at `https://base-rpc.publicnode.com` (`https://base-sepolia-rpc.publicnode.com` with `--test`) unless
 *  `ARP_X402_LOGS_RPC_<chain id>` names another. `ARP_X402_FUNDING=off` reads none. A failed read writes `funding: null`
 *  with the reason on every summary; the records are kept.
 *
 *  And what each endpoint offers to be paid through, by recipient (task 170, ADR `0219`): one unpaid `GET` of each
 *  endpoint the feed keys, https only, no redirect followed, its `402`'s offers kept with their schemes, beside what the
 *  counted records paid each recipient. `ARP_X402_OFFERS=off` reads none. An endpoint that does not answer with a `402`
 *  gets `offers: null` and the reason; the records are kept.
 *
 *  And, per endpoint, how many of its payers are on the wallet list its seller publishes as its own (task 171), from
 *  `data/catalogue/x402-declared-wallets.json`, ARP's dated copy: no seller's server is asked here.
 *
 *  Base Sepolia's public RPCs (`https://sepolia.base.org`, `https://base-sepolia-rpc.publicnode.com`) answered
 *  "pruned history unavailable … earliest available 59500000" on 2026-12-18, so the test feed's payments of 2026-11
 *  are read with `ARP_X402_RPC_84532` and `ARP_X402_LOGS_RPC_84532` set to an RPC that keeps them, such as
 *  `https://base-sepolia.gateway.tenderly.co`.
 *
 *  The file is a dated snapshot (ADR `0154`): rerun it to refresh. It refuses to write when a paying
 *  chain or the named sponsoring service does not answer, so a record never loses a field to an outage.
 */
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";

import {createGraphqlTransport, defaultFetch} from "../../packages/graphql/src/index.ts";
import {createPublicClient, getAddress, http, parseAbi, stringToHex, type Address, type Hex} from "viem";

import mainnetDeployment from "../../data/deployments/1155.json";
import testnetDeployment from "../../data/deployments/13579.json";
import {BECAUSE_LABEL, HAS_OUTCOME_LABEL, PAYMENT_REFUSED} from "../../packages/protocol/src/declare/usage-context.ts";
import {multiVaultReads} from "../../packages/protocol/src/declare/multivault.ts";
import {INTUITION_USES_TERM_ID, isContractRevert} from "../../packages/protocol/src/index.ts";
import {x402FeedNetworks} from "../../packages/protocol/src/arp/x402-networks.ts";
import {buildX402Feed} from "../../packages/protocol/src/x402-feed.ts";
import {x402FundingFrom} from "../../packages/protocol/src/x402-funding.ts";
import {readX402Offers, type X402OffersReading} from "../../packages/protocol/src/x402-offers.ts";
import {declaredWalletLists} from "../../packages/protocol/src/x402-declared.ts";
import declaredWallets from "../../data/catalogue/x402-declared-wallets.json";
import {x402SchemedOffersOf} from "../../packages/protocol/src/x402-terms.ts";
import {PAID_WITH_LABEL, x402Reading} from "../../packages/protocol/src/x402-payment.ts";

const test = process.argv.includes("--test");
/** ADR `0237`: the lines on mainnet 1155 instead, where ARP holds no registry and the sponsor has one address. */
const mainnet = process.argv.includes("--mainnet");
if (mainnet && test) {
    console.error("--mainnet reads Base, not Base Sepolia: it takes no --test");
    process.exit(1);
}
const at = process.argv.indexOf("--out");
const out = at === -1 ? `apps/web/public/feeds/x402-outcomes${test ? "-test" : mainnet ? "-1155" : ""}.json` : (process.argv[at + 1] ?? "");
if (out === "") {
    console.error("--out takes a path");
    process.exit(1);
}

/** The two records differ in shape: 1155 holds no registry, and its `in context of` sits under `lines`. */
const deployment = mainnet
    ? {
          chain: mainnetDeployment.chain,
          intuition: mainnetDeployment.intuition,
          identityRegistry: null,
          inContextOf: mainnetDeployment.arp.lines.inContextOf,
          payers: [mainnetDeployment.arp.sponsor],
          verifiers: [mainnetDeployment.arp.sponsor],
      }
    : {
          chain: testnetDeployment.chain,
          intuition: testnetDeployment.intuition,
          identityRegistry: testnetDeployment.arp.identityRegistry,
          inContextOf: testnetDeployment.arp.endpointBinding.inContextOf,
          payers: [testnetDeployment.arp.deployer, testnetDeployment.arp.sponsor],
          // Its address now and its address before 2026-11-09 (ADR `0149`).
          verifiers: [testnetDeployment.arp.sponsor, testnetDeployment.arp.sponsorV1],
      };
const chainId = deployment.chain.chainId;
const reads = multiVaultReads({address: deployment.intuition.multiVault as Hex, chainId, rpcUrl: deployment.chain.rpcUrl}); // an address in this repo's record
const [paidWith, hasOutcome, because, refusedReason] = await Promise.all(
    [PAID_WITH_LABEL, HAS_OUTCOME_LABEL, BECAUSE_LABEL, PAYMENT_REFUSED].map((label) => reads.atomId(stringToHex(label))),
);

// ARP's registry on 13579 is the only one whose agents this build reads keys for. A label is anyone's
// to write, so the feed uses an agentWallet only when the line's writer holds that agent (x402-feed.ts).
const registry = createPublicClient({transport: http(deployment.chain.rpcUrl)});
const registryAbi = parseAbi(["function ownerOf(uint256) view returns (address)", "function getAgentWallet(uint256) view returns (address)"]);
const ZERO = "0x0000000000000000000000000000000000000000";
/** A revert is the registry's "none"; anything else is an outage, and stops the build. */
const noneOnRevert = (error: unknown): null => {
    if (isContractRevert(error)) return null;
    throw error;
};
const AGENT_LABEL = new RegExp(`^Agent ${chainId}:([0-9]{1,20})$`);
async function agentKeys(identity: {atomId: string; label: string | null}): Promise<{owner: Address; agentWallet: Address | null} | null> {
    const match = identity.label === null ? null : AGENT_LABEL.exec(identity.label);
    if (match === null || deployment.identityRegistry === null) return null;
    const address = getAddress(deployment.identityRegistry);
    const id = BigInt(match[1] as string); // matched digits
    const owner = await registry.readContract({address, abi: registryAbi, functionName: "ownerOf", args: [id]}).catch(noneOnRevert);
    if (owner === null) return null;
    const wallet = await registry.readContract({address, abi: registryAbi, functionName: "getAgentWallet", args: [id]}).catch(noneOnRevert);
    return {owner, agentWallet: wallet === null || wallet === ZERO ? null : wallet};
}

/**
 * ADR `0237`: on 1155 every line is a buyer's, kept on its signed request alone, so without the service's requests the
 * feed would keep none. `--mainnet` reads the service 1155's record names (`arp.sponsorUrl`, task 199) unless
 * `ARP_SPONSOR` names another; while that field is null, the host `apps/web/DEPLOY.md` gives the mainnet instance.
 */
const MAINNET_SPONSOR = mainnetDeployment.arp.sponsorUrl ?? "https://sponsor-mainnet.arp.intuition.box";
const sponsor = (process.env["ARP_SPONSOR"] ?? (mainnet ? MAINNET_SPONSOR : "")).trim().replace(/\/+$/, "");
const signedRequests =
    sponsor === ""
        ? undefined
        : {
              source: `${sponsor}/line-request`,
              async read(payment: string): Promise<unknown> {
                  const response = await fetch(`${sponsor}/line-request?payment=${encodeURIComponent(payment)}`, {signal: AbortSignal.timeout(20_000)});
                  if (response.status === 404) return null;
                  if (!response.ok) throw new Error(`${sponsor}/line-request answered ${response.status}`);
                  return response.json();
              },
              async readRefused(lineId: string): Promise<unknown> {
                  const response = await fetch(`${sponsor}/line-request?line=${encodeURIComponent(lineId)}`, {signal: AbortSignal.timeout(20_000)});
                  if (response.status === 404) return null;
                  if (!response.ok) throw new Error(`${sponsor}/line-request answered ${response.status}`);
                  return response.json();
              },
          };

const reading = x402Reading(x402FeedNetworks(test ? "test" : "main", process.env), process.env);
const payeeNetwork = test ? "eip155:84532" : "eip155:8453";
const funding = x402FundingFrom(payeeNetwork, reading.policy.get(payeeNetwork)?.assets, process.env);
/**
 * ADR `0219`: one unpaid `GET` of each endpoint the feed keys, its `402`'s offers kept and nothing else. No redirect is
 * followed, and only an https URL is asked: the feed keeps no loopback or private endpoint in the first place.
 */
async function offersOf(endpoint: string): Promise<X402OffersReading | null> {
    if (!endpoint.startsWith("https://")) throw new Error("not asked: not an https URL");
    const response = await fetch(endpoint, {redirect: "manual", headers: {accept: "application/json, */*"}, signal: AbortSignal.timeout(15_000)});
    const offers = x402SchemedOffersOf(response.status, (name) => response.headers.get(name), await response.text());
    return offers === null ? null : {at: Math.floor(Date.now() / 1000), offers};
}
const offers = process.env["ARP_X402_OFFERS"]?.trim() === "off" ? null : (endpoints: readonly string[]) => readX402Offers(endpoints, offersOf);

const feed = await buildX402Feed({
    transport: createGraphqlTransport({url: deployment.chain.graphqlUrl, fetch: defaultFetch(), timeoutMs: 20_000}),
    trace: {chain: `eip155:${chainId}`, graphql: deployment.chain.graphqlUrl},
    predicates: {paidWith, hasOutcome, because, inContextOf: deployment.inContextOf as Hex, uses: INTUITION_USES_TERM_ID},
    payers: deployment.payers,
    policy: reading.policy,
    readsFor: reading.readsFor,
    agentKeys,
    ...(signedRequests === undefined ? {} : {signedRequests}),
    // ADR `0237`: each chain's service keeps its own ledger, so a request signed for the other chain is not this line's.
    requestChainId: chainId,
    // ADR `0206`: only the lines ARP's sponsoring service verified, which are the payment levels it created, from
    // this repo's deployment record.
    verifiers: deployment.verifiers,
    // ADR `0208`: `by_payee` counts one network. Base in the main feed; Base Sepolia, the test feed's only one, there.
    ...(test ? {payeeNetwork} : {}),
    // ADR `0218`: where the payers' money came from, read on the same network, display only.
    ...(funding === null ? {} : {funding}),
    // ADR `0219`: what each endpoint's 402 offers to be paid through, by recipient, display only.
    ...(offers === null ? {} : {offers}),
    // Task 171: the wallets each seller publishes as its own, from ARP's dated copy.
    declared: declaredWalletLists(declaredWallets),
    // ADR `0210`: the refused attempts, apart. One with no terms names no network, so only the main feed lists it.
    refusedReason,
    ...(test ? {listRefusedWithoutTerms: false} : {}),
    generatedAt: new Date().toISOString(),
});

mkdirSync(dirname(out), {recursive: true});
writeFileSync(out, `${JSON.stringify(test ? {test: true, ...feed} : feed, null, 2)}\n`);
const signedByPayer = feed.records.filter((record) => record.signed_by_payer).length;
const unread = Object.values(feed.by_endpoint).find((summary) => summary.funding === null && summary.records > 0)?.funding_unread ?? null;
console.log(`${feed.records.length} records (${signedByPayer} signed by the payer), ${feed.refused_records.length} refused, ${feed.skipped.count} skipped, truncated ${feed.truncated}: ${out}`);
console.log(`funding ${unread === null ? "read" : `not read: ${unread}`}; coverage ${JSON.stringify(feed.coverage)}`);
const offersUnread = Object.entries(feed.by_endpoint).filter(([, summary]) => summary.offers === null).map(([at, summary]) => `${at}: ${summary.offers_unread}`);
console.log(`offers read for ${Object.keys(feed.by_endpoint).length - offersUnread.length} of ${Object.keys(feed.by_endpoint).length} endpoints${offersUnread.length === 0 ? "" : `; not read: ${offersUnread.join("; ")}`}`);
