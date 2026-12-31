import {getAddress, type Address} from "viem";
import {describe, expect, it} from "vitest";

import {assembleX402Feed} from "../src/x402-feed.js";
import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {x402Policy} from "../src/x402-payment.js";

import {
    CHAIN_TOO_BUSY,
    readX402ChainObserved,
    readX402Listed,
    summariseTransfers,
    X402_FEED_OBSERVED_ENDPOINTS,
    X402_FEED_OBSERVED_NOTE,
    x402FeedObserved,
    x402ListedByPayee,
    x402ListedIndex,
    x402ListedUrlsByPayee,
    type X402ChainObserved,
} from "../src/x402-observed.js";

const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const at = (n: number) => getAddress(`0x${n.toString(16).padStart(40, "0")}`);
const item = (resource: unknown, calls: unknown, payers: unknown, accepts: unknown[] = [], lastUpdated?: string) => ({
    resource,
    accepts,
    quality: {l30DaysTotalCalls: calls, l30DaysUniquePayers: payers},
    ...(lastUpdated === undefined ? {} : {lastUpdated}),
});
const base = (payTo: string) => ({network: "eip155:8453", asset: USDC.toLowerCase(), payTo});

describe("x402ListedIndex", () => {
    it("keys each resource by the feed's canonical URL, values removed, and keeps the list's figures as it states them", () => {
        const index = x402ListedIndex([
            item("https://api.example.com/v1/data?key=secret", 120, 7, [base(at(1).toLowerCase()), base(at(1))], "2026-12-22T06:00:00.000Z"),
        ]);
        expect(index).toEqual({
            "https://api.example.com/v1/data?key=": {
                calls_30d: 120,
                payers_30d: 7,
                updated_at: "2026-12-22T06:00:00.000Z",
                payees: [{network: "eip155:8453", asset: USDC, pay_to: at(1)}],
            },
        });
    });

    it("sums two resources the feed keys as one, and keeps the latest update and every payee", () => {
        const index = x402ListedIndex([
            item("https://api.example.com/v1/data?a=1", 10, 2, [base(at(1))], "2026-12-20T00:00:00.000Z"),
            item("https://api.example.com/v1/data?a=2", 5, 1, [base(at(2)), base(at(1))], "2026-12-21T00:00:00.000Z"),
            item("https://api.example.com/v1/data?a=3", 1, 1, [], "2026-12-19T00:00:00.000Z"),
            item("https://api.example.com/v1/data?a=4", 1, 1),
        ]);
        expect(index["https://api.example.com/v1/data?a="]).toEqual({
            calls_30d: 17,
            payers_30d: 5,
            updated_at: "2026-12-21T00:00:00.000Z",
            payees: [
                {network: "eip155:8453", asset: USDC, pay_to: at(1)},
                {network: "eip155:8453", asset: USDC, pay_to: at(2)},
            ],
        });
    });

    it("drops what it cannot read, and reads a figure that is not a count as zero", () => {
        const index = x402ListedIndex([
            null,
            "text",
            item(42, 1, 1),
            item("ftp://example.com/file", 1, 1),
            {resource: "https://b.example.com/x", quality: null, accepts: "none"},
            item("https://c.example.com/x", -3, "many", [null, {network: "eip155:8453"}, base("not an address")]),
            item("https://c.example.com/y", 2.7, 1, [], undefined),
        ]);
        expect(index).toEqual({
            "https://b.example.com/x": {calls_30d: 0, payers_30d: 0, updated_at: null, payees: []},
            "https://c.example.com/x": {calls_30d: 0, payers_30d: 0, updated_at: null, payees: []},
            "https://c.example.com/y": {calls_30d: 2, payers_30d: 1, updated_at: null, payees: []},
        });
    });
});

describe("readX402Listed", () => {
    it("reads page after page until the total, and stops on an empty page", async () => {
        const asked: number[] = [];
        const pages = [
            {items: [item("https://a.example.com/1", 1, 1), item("https://a.example.com/2", 2, 2)], pagination: {total: 5}},
            {items: [item("https://a.example.com/3", 3, 3), item("https://a.example.com/4", 4, 4)], pagination: {total: 5}},
            {items: [item("https://a.example.com/5", 5, 5)], pagination: {total: 5}},
        ];
        const index = await readX402Listed(async (offset, limit) => {
            asked.push(offset);
            return pages[offset / limit];
        }, 2);
        expect(asked).toEqual([0, 2, 4]);
        expect(Object.keys(index)).toHaveLength(5);

        const empty = await readX402Listed(async () => ({items: []}), 2);
        expect(empty).toEqual({});
        const odd = await readX402Listed(async () => null, 2);
        expect(odd).toEqual({});
    });

    it("stops at the page cap, and a page that fails fails the read", async () => {
        let calls = 0;
        await readX402Listed(async () => {
            calls += 1;
            return {items: [item(`https://a.example.com/${calls}`, 1, 1)], pagination: {total: 1_000}};
        }, 1, 3);
        expect(calls).toBe(3);
        await expect(readX402Listed(async () => Promise.reject(new Error("503")))).rejects.toThrow("503");
    });
});

describe("summariseTransfers", () => {
    it("counts transfers, distinct payers, payers who came back, the largest share and the volume", () => {
        expect(summariseTransfers([
            {from: at(1), value: 10n},
            {from: at(1), value: 10n},
            {from: at(1), value: 10n},
            {from: at(2), value: 5n},
        ])).toEqual({transfers: 4, distinct_payers: 2, payers_more_than_once: 1, largest_payer_share: 0.75, volume: "35"});
        expect(summariseTransfers([])).toEqual({transfers: 0, distinct_payers: 0, payers_more_than_once: 0, largest_payer_share: null, volume: "0"});
    });
});

describe("readX402ChainObserved", () => {
    const args = (getTransfers: (range: {fromBlock: bigint; toBlock: bigint}) => Promise<{from: Address; value: bigint}[]>, over: Partial<{maxCalls: number; head: bigint}> = {}) => ({
        reads: {
            getBlockNumber: async () => over.head ?? 1_000n,
            getTransfers: async (range: {asset: Address; to?: Address; fromBlock: bigint; toBlock: bigint}) =>
                (await getTransfers(range)).map((one) => ({...one, to: at(9), block: range.fromBlock, logIndex: 0, tx: `0x${"0".repeat(64)}` as const})),
        },
        network: "eip155:8453",
        asset: USDC,
        payTo: at(9),
        days: 1,
        blockSeconds: 86.4,
        span: 400n,
        maxCalls: over.maxCalls ?? 50,
        now: () => Date.parse("2026-12-22T16:00:00.000Z"),
    });

    it("reads the window span by span and gives the payee's figures", async () => {
        const ranges: string[] = [];
        const read = await readX402ChainObserved(args(async ({fromBlock, toBlock}) => {
            ranges.push(`${fromBlock}-${toBlock}`);
            return fromBlock === 0n ? [] : [{from: at(1), value: 3n}, {from: at(2), value: 4n}];
        }));
        expect(ranges).toEqual(["0-399", "400-799", "800-1000"]);
        expect(read).toEqual({
            network: "eip155:8453",
            asset: USDC,
            pay_to: at(9),
            window_days: 1,
            from_block: "0",
            to_block: "1000",
            transfers: 4,
            distinct_payers: 2,
            payers_more_than_once: 2,
            largest_payer_share: 0.5,
            volume: "14",
            read_at: "2026-12-22T16:00:00.000Z",
        });
    });

    it("halves a range that holds too many results, and throws any other refusal, or one block still refused", async () => {
        const read = await readX402ChainObserved(args(async ({fromBlock, toBlock}) => {
            if (toBlock - fromBlock > 200n) throw new Error("query exceeds max results 20000");
            return [{from: at(1), value: 1n}];
        }, {head: 5_000n}));
        expect(read).toMatchObject({from_block: "4000", to_block: "5000", transfers: 5});

        await expect(readX402ChainObserved(args(async () => Promise.reject(new Error("query exceeds max results 20000"))))).rejects.toThrow("exceeds");
        let calls = 0;
        await expect(readX402ChainObserved(args(async () => {
            calls += 1;
            throw new Error("429 Too Many Requests");
        }))).rejects.toThrow("429");
        expect(calls).toBe(1);
    });

    it("reads up to the head it is given, so payees read in turn share one window", async () => {
        let asked = false;
        const read = await readX402ChainObserved({
            ...args(async () => []),
            reads: {getBlockNumber: async () => { asked = true; return 9n; }, getTransfers: async () => []},
            head: 1_000n,
        });
        expect(read).toMatchObject({from_block: "0", to_block: "1000", transfers: 0});
        expect(asked).toBe(false);
    });

    it("gives up past its cap on calls rather than serving a part", async () => {
        const read = await readX402ChainObserved(args(async ({fromBlock, toBlock}) => {
            if (toBlock > fromBlock) throw new Error("query exceeds max results 20000");
            return [];
        }, {maxCalls: 5}));
        expect(read).toEqual({unread: CHAIN_TOO_BUSY});
    });
});

describe("x402ListedByPayee (task 178)", () => {
    it("counts the resources that name a payee and sums their calls, on one network and asset, never their payers", () => {
        const index = x402ListedIndex([
            item("https://a.example.com/one", 10, 9, [base(at(1))], "2026-12-20T00:00:00.000Z"),
            item("https://a.example.com/two", 5, 9, [base(at(1)), base(at(2))], "2026-12-21T00:00:00.000Z"),
            item("https://a.example.com/three", 7, 9, [base(at(2))]),
            item("https://a.example.com/sol", 100, 9, [{network: "solana:mainnet", asset: USDC, payTo: at(1)}]),
        ]);
        const byPayee = x402ListedByPayee(index, "eip155:8453", USDC);
        expect(byPayee.get(at(1))).toEqual({resources: 2, calls_30d: 15, updated_at: "2026-12-21T00:00:00.000Z"});
        expect(byPayee.get(at(2))).toEqual({resources: 2, calls_30d: 12, updated_at: "2026-12-21T00:00:00.000Z"});
        expect(byPayee.size).toBe(2);
    });

    it("counts a resource once when it names the payee twice, and keeps the first update when a later one has none", () => {
        const index = {
            "https://a.example.com/x": {calls_30d: 3, payers_30d: 1, updated_at: "2026-12-22T00:00:00.000Z", payees: [{network: "eip155:8453", asset: USDC, pay_to: at(1)}, {network: "eip155:8453", asset: USDC, pay_to: at(1)}]},
            "https://a.example.com/y": {calls_30d: 4, payers_30d: 1, updated_at: null, payees: [{network: "eip155:8453", asset: USDC, pay_to: at(1)}]},
        };
        expect(x402ListedByPayee(index, "eip155:8453", USDC).get(at(1))).toEqual({resources: 2, calls_30d: 7, updated_at: "2026-12-22T00:00:00.000Z"});
    });
});

describe("x402FeedObserved (task 231)", () => {
    const BASE_USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
    const A = getAddress("0x00000000000000000000000000000000000000a1");
    const B = getAddress("0x00000000000000000000000000000000000000b2");
    const read = (pay_to: Address, over: Partial<X402ChainObserved> = {}): X402ChainObserved => ({
        network: "eip155:8453",
        asset: BASE_USDC,
        pay_to,
        window_days: 30,
        from_block: "1",
        to_block: "2",
        transfers: 3,
        distinct_payers: 2,
        payers_more_than_once: 1,
        largest_payer_share: 0.5,
        volume: "60000",
        read_at: "2026-12-31T09:00:00.000Z",
        ...over,
    });

    it("keys the reads on its network and asset by payee, in address order, with the list's URLs and no figure of the list's", () => {
        const urls = x402ListedUrlsByPayee(
            {
                "https://b.example/x": {calls_30d: 9, payers_30d: 9, updated_at: null, payees: [{network: "eip155:8453", asset: BASE_USDC, pay_to: A}]},
                "https://a.example/x": {calls_30d: 5, payers_30d: 5, updated_at: null, payees: [{network: "eip155:8453", asset: BASE_USDC, pay_to: A}, {network: "eip155:8453", asset: BASE_USDC, pay_to: A}]},
                "https://c.example/x": {calls_30d: 1, payers_30d: 1, updated_at: null, payees: [{network: "solana", asset: BASE_USDC, pay_to: B}]},
            },
            "eip155:8453",
            BASE_USDC,
        );
        expect(urls.get(A)).toEqual(["https://b.example/x", "https://a.example/x"]);
        expect(urls.has(B)).toBe(false);
        const block = x402FeedObserved("eip155:8453", BASE_USDC, [read(B), read(A), read(A, {network: "eip155:137", pay_to: B})], urls);
        expect(block.note).toBe(X402_FEED_OBSERVED_NOTE);
        expect(Object.keys(block.payees)).toEqual([A, B]);
        expect(block.payees[A]).toEqual({
            window_days: 30,
            from_block: "1",
            to_block: "2",
            transfers: 3,
            distinct_payers: 2,
            payers_more_than_once: 1,
            largest_payer_share: 0.5,
            volume: "60000",
            read_at: "2026-12-31T09:00:00.000Z",
            endpoints: ["https://a.example/x", "https://b.example/x"],
            endpoints_named: 2,
        });
        expect(block.payees[B]).toMatchObject({endpoints: [], endpoints_named: 0});
        expect(JSON.stringify(block)).not.toContain("calls_30d");
    });

    it("names at most 20 endpoints, and counts them all", () => {
        const many = Array.from({length: 25}, (_, n) => `https://e${String(n).padStart(2, "0")}.example/x`);
        const block = x402FeedObserved("eip155:8453", BASE_USDC, [read(A)], new Map([[A, many]]));
        expect(block.payees[A]?.endpoints).toHaveLength(X402_FEED_OBSERVED_ENDPOINTS);
        expect(block.payees[A]?.endpoints_named).toBe(25);
    });
});

describe("the feed's observed block (task 231)", () => {
    const base = {
        records: [],
        generatedAt: "2026-12-31T00:00:00.000Z",
        trace: {chain: "eip155:1155", graphql: "https://mainnet.intuition.sh/v1/graphql"},
        policy: x402Policy(X402_DEFAULT_NETWORKS),
        signedRequestsFrom: null,
        verifiedBy: null,
    };

    it("is carried as given, the schema unchanged, and absent when none is given", () => {
        const observed = x402FeedObserved("eip155:8453", getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"), [], new Map());
        const feed = assembleX402Feed({...base, observed});
        expect(feed.schema).toBe("arp.x402-outcomes/7");
        expect(feed.observed).toEqual(observed);
        expect("observed" in assembleX402Feed(base)).toBe(false);
    });
});
