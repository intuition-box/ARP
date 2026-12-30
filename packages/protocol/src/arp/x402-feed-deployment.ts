/**
 * Which of ARP's deployments an x402 feed reads, and what each contributes (task 222, ADR `0249`). Moved from
 * `scripts/build/build-x402-feed.ts`. It names the chains, so it sits in `src/arp/` (`rules/portability.md`). The
 * records themselves are `data/deployments/<chainId>.json`, passed in: this package imports no data file.
 */

/** The three feeds: testnet 13579's main and test feeds (task 118), and mainnet 1155's (ADR `0237`). */
export type X402FeedKind = "main" | "test" | "mainnet";

type ChainRecord = {chainId: number; rpcUrl: string; graphqlUrl: string};

/** The fields of `data/deployments/13579.json` a feed reads. */
export type TestnetDeploymentRecord = {
    chain: ChainRecord;
    intuition: {multiVault: string};
    arp: {identityRegistry: string; endpointBinding: {inContextOf: string}; deployer: string; sponsor: string; sponsorV1: string};
};

/** The fields of `data/deployments/1155.json` a feed reads. */
export type MainnetDeploymentRecord = {
    chain: ChainRecord;
    intuition: {multiVault: string};
    arp: {lines: {inContextOf: string}; sponsor: string; sponsorUrl?: string | null};
};

/** What one feed reads. */
export type X402FeedDeployment = {
    chain: ChainRecord;
    multiVault: string;
    /** ARP's registry, whose agents the feed reads keys for; `null` on 1155, which holds none. */
    identityRegistry: string | null;
    inContextOf: string;
    /** ARP's own payers: a payment from one of them is ARP's, not a buyer's. */
    payers: string[];
    /** The creators whose payment levels count: the sponsoring service's addresses (ADR `0206`). */
    verifiers: string[];
    /** The sponsoring service a feed reads signed requests from when `ARP_SPONSOR` names none: 1155's alone. */
    defaultSponsorUrl: string;
    /** The network the payees are read on: funding reads it for every feed, `buildX402Feed` is given it for the test feed only (ADR `0208`). */
    payeeNetwork: "eip155:8453" | "eip155:84532";
};

/** The two records differ in shape: 1155 holds no registry, and its `in context of` sits under `lines`. */
export function x402FeedDeployment(
    kind: X402FeedKind,
    records: {testnet: TestnetDeploymentRecord; mainnet: MainnetDeploymentRecord},
): X402FeedDeployment {
    if (kind === "mainnet") {
        const record = records.mainnet;
        return {
            chain: record.chain,
            multiVault: record.intuition.multiVault,
            identityRegistry: null,
            inContextOf: record.arp.lines.inContextOf,
            payers: [record.arp.sponsor],
            verifiers: [record.arp.sponsor],
            defaultSponsorUrl: record.arp.sponsorUrl ?? "",
            payeeNetwork: "eip155:8453",
        };
    }
    const record = records.testnet;
    return {
        chain: record.chain,
        multiVault: record.intuition.multiVault,
        identityRegistry: record.arp.identityRegistry,
        inContextOf: record.arp.endpointBinding.inContextOf,
        payers: [record.arp.deployer, record.arp.sponsor],
        // Its address now and its address before 2026-11-09 (ADR `0149`).
        verifiers: [record.arp.sponsor, record.arp.sponsorV1],
        defaultSponsorUrl: "",
        payeeNetwork: kind === "test" ? "eip155:84532" : "eip155:8453",
    };
}

/** Where each feed is served from, under the site's `public/`. */
export function x402FeedPath(kind: X402FeedKind): string {
    return `apps/web/public/feeds/x402-outcomes${kind === "test" ? "-test" : kind === "mainnet" ? "-1155" : ""}.json`;
}
