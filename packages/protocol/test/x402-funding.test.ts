import {createServer, type Server} from "node:http";
import type {AddressInfo} from "node:net";

import {getAddress, type Address, type Hex} from "viem";
import {afterAll, beforeAll, describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {assembleX402Feed, FUNDING_NOT_READ, x402Coverage, type X402FeedRecord} from "../src/x402-feed.js";
import {
    FUNDING_LOOKBACK_SECONDS,
    fundingSummary,
    isRail,
    RAIL_MIN_DESTINATIONS,
    readFundingInputs,
    readX402Funding,
    x402FundingFrom,
    x402FundingReads,
    type FundingPayment,
    type FundingTransfer,
    type PayerTransfers,
    type X402FundingReads,
} from "../src/x402-funding.js";
import {x402Policy} from "../src/x402-payment.js";

/** Task 167, ADR `0218`: where the payers' money came from, by the rules given on dev.to, from recorded-shape logs. */
const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const BASE = "eip155:8453";
const at = (n: number) => getAddress(`0x${n.toString(16).padStart(40, "0")}`);
const PAYEE = at(0xaa);
const T0 = 1_765_000_000;

let tx = 0;
const hash = () => `0x${(tx += 1).toString(16).padStart(64, "0")}` as Hex;

/** A transfer at a time; its block follows from 2 s per block, as on Base. */
function transfer(
    from: Address,
    to: Address,
    value: bigint,
    when: number,
    logIndex = 0,
): FundingTransfer {
    return {
        from,
        to,
        value,
        block: BigInt(Math.floor((when - T0) / 2) + 1_000_000),
        logIndex,
        tx: hash(),
        at: when,
    };
}
function payment(
    payer: Address,
    amount: bigint,
    when: number,
    payTo: Address = PAYEE,
): FundingPayment {
    const moved = transfer(payer, payTo, amount, when, 5);
    return {
        payer,
        payTo,
        amount,
        block: moved.block,
        logIndex: moved.logIndex,
        tx: moved.tx,
        at: when,
    };
}
const summary = (
    payments: FundingPayment[],
    transfers: Map<string, PayerTransfers>,
    rails: string[] = [],
    payees: Address[] = [PAYEE],
) =>
    fundingSummary({
        network: BASE,
        asset: USDC,
        payments,
        payees,
        transfers,
        rails: new Set(rails.map((one) => one.toLowerCase())),
    });
const key = (address: Address) => address.toLowerCase();

describe("fundingSummary (task 167, ADR 0218)", () => {
    it("Felix's shape: 21 payers, 14 seeded by the payee, nearly all the volume theirs", () => {
        const payments: FundingPayment[] = [];
        const transfers = new Map<string, PayerTransfers>();
        for (let i = 1; i <= 21; i += 1) {
            const payer = at(0x1000 + i);
            const seeded = i <= 14;
            const funder = seeded ? PAYEE : at(0x2000 + i);
            transfers.set(key(payer), {
                inflows: [transfer(funder, payer, 5_000_000n, T0 - 600)],
                outflows: [],
            });
            // The seeded wallets carry the volume: 100 payments each against 1.
            for (let k = 0; k < (seeded ? 100 : 1); k += 1)
                payments.push(payment(payer, 1000n, T0 + k * 10));
        }
        const funding = summary(payments, transfers);
        expect(funding).toMatchObject({
            payers: 21,
            payee_funded_payers: 14,
            funders: 8,
            rail_funded_payers: 0,
            hops: 1,
            lookback_days: 30,
        });
        expect(funding.volume).toBe(String(1407n * 1000n));
        expect(funding.payee_funded_volume).toBe(String(1400n * 1000n));
        expect(funding.payee_funded_volume_share).toBe(0.995);
        // Every payer was funded 10 minutes before it paid, with the same amount.
        expect(funding.funded_within_60_min).toBe(21);
        expect(funding.repeated_funding_amounts).toBe(21);
        expect(funding.top_funders[0]).toEqual({
            address: PAYEE,
            payers: 14,
            payee: true,
            rail: false,
        });
        expect(funding.top_funders).toHaveLength(5);
    });

    it("the top-up case: a later inflow from elsewhere does not change an earlier payment", () => {
        const payer = at(0x10);
        const elsewhere = at(0x20);
        const transfers = new Map([
            [
                key(payer),
                {
                    inflows: [
                        transfer(PAYEE, payer, 10n, T0),
                        transfer(elsewhere, payer, 90n, T0 + 200),
                    ],
                    outflows: [],
                },
            ],
        ]);
        const first = summary([payment(payer, 5n, T0 + 100)], transfers);
        expect(first.payee_funded_volume).toBe("5");
        const both = summary(
            [payment(payer, 5n, T0 + 100), payment(payer, 5n, T0 + 300)],
            transfers,
        );
        // 5 at 10/10, then 5 at 10/100: 5 + 0.5, the half lost to integer division.
        expect(both.payee_funded_volume).toBe("5");
        expect(both.volume).toBe("10");
        expect(both.payee_funded_volume_share).toBe(0.5);
        // The payer's majority funder at its first payment was the payee, whatever came later.
        expect(both.payee_funded_payers).toBe(1);
    });

    it("counts a refund to the funder after the first payment, never a settlement or an earlier transfer", () => {
        const refunder = at(0x11);
        const early = at(0x12);
        const funder = at(0x30);
        const pays = [payment(refunder, 10n, T0), payment(early, 10n, T0)];
        const transfers = new Map<string, PayerTransfers>([
            [
                key(refunder),
                {
                    inflows: [transfer(funder, refunder, 100n, T0 - 100)],
                    outflows: [transfer(refunder, funder, 90n, T0 + 100, 1)],
                },
            ],
            [
                key(early),
                {
                    inflows: [transfer(funder, early, 100n, T0 - 100)],
                    // Before its first payment, and the settlement itself: neither is a refund.
                    outflows: [
                        transfer(early, funder, 1n, T0 - 50),
                        {...transfer(early, PAYEE, 10n, T0), tx: (pays[1] as FundingPayment).tx},
                    ],
                },
            ],
        ]);
        expect(summary(pays, transfers).refunds).toBe(1);
    });

    it("states synchrony as facts: funded within the hour, and amounts another payer received exactly", () => {
        const [a, b, c] = [at(0x41), at(0x42), at(0x43)];
        const transfers = new Map<string, PayerTransfers>([
            [key(a), {inflows: [transfer(at(0x51), a, 1_000_000n, T0 - 1800)], outflows: []}],
            [key(b), {inflows: [transfer(at(0x52), b, 1_000_000n, T0 - 7200)], outflows: []}],
            [key(c), {inflows: [transfer(at(0x53), c, 2_000_000n, T0 - 60)], outflows: []}],
        ]);
        const funding = summary(
            [payment(a, 1n, T0), payment(b, 1n, T0), payment(c, 1n, T0)],
            transfers,
        );
        expect(funding.funded_within_60_min).toBe(2);
        expect(funding.repeated_funding_amounts).toBe(2);
    });

    it("never clusters through a rail, and a payee is a payee even when it fans out", () => {
        const rail = at(0x60);
        const [a, b, c] = [at(0x61), at(0x62), at(0x63)];
        const transfers = new Map<string, PayerTransfers>([
            [key(a), {inflows: [transfer(rail, a, 10n, T0 - 10)], outflows: []}],
            [key(b), {inflows: [transfer(rail, b, 10n, T0 - 10)], outflows: []}],
            [key(c), {inflows: [transfer(PAYEE, c, 10n, T0 - 10)], outflows: []}],
        ]);
        const funding = summary(
            [payment(a, 1n, T0), payment(b, 1n, T0), payment(c, 1n, T0)],
            transfers,
            [rail, PAYEE],
        );
        expect(funding).toMatchObject({rail_funded_payers: 2, funders: 1, payee_funded_payers: 1});
        expect(funding.top_funders).toEqual([
            {address: rail, payers: 2, payee: false, rail: true},
            {address: PAYEE, payers: 1, payee: true, rail: false},
        ]);
    });

    it("counts a payer with no inflow in the look-back apart, and ignores its own transfers and older inflows", () => {
        const [a, b] = [at(0x71), at(0x72)];
        const transfers = new Map<string, PayerTransfers>([
            [
                key(a),
                {
                    inflows: [
                        transfer(PAYEE, a, 10n, T0 - FUNDING_LOOKBACK_SECONDS - 1),
                        transfer(a, a, 10n, T0 - 5),
                    ],
                    outflows: [],
                },
            ],
        ]);
        const funding = summary([payment(a, 4n, T0), payment(b, 6n, T0)], transfers);
        expect(funding).toMatchObject({
            payers: 2,
            payers_without_inflow: 2,
            funders: 0,
            volume_without_inflow: "10",
            payee_funded_volume: "0",
        });
        expect(funding.top_funders).toEqual([]);
    });

    it("labels a payer by the larger total, a tie to the lower address, and has no share with nothing paid", () => {
        const payer = at(0x81);
        const [low, high] = [at(0x01), at(0x02)];
        const transfers = new Map([
            [
                key(payer),
                {
                    inflows: [
                        transfer(high, payer, 5n, T0 - 20),
                        transfer(low, payer, 5n, T0 - 10),
                    ],
                    outflows: [],
                },
            ],
        ]);
        expect(summary([payment(payer, 1n, T0)], transfers).top_funders[0]?.address).toBe(low);
        expect(summary([], new Map()).payee_funded_volume_share).toBeNull();
    });

    it("calls a rail from the constant", () => {
        expect(isRail(RAIL_MIN_DESTINATIONS)).toBe(true);
        expect(isRail(RAIL_MIN_DESTINATIONS - 1)).toBe(false);
    });
});

/** A chain in memory: receipts by hash, and transfers filtered as `eth_getLogs` would, with the ranges asked. */
function chain(
    transfers: Omit<FundingTransfer, "at">[],
    receipts: Record<
        string,
        {
            blockNumber: bigint;
            logs: {address: Address; topics: Hex[]; data: Hex; logIndex: number}[];
        }
    >,
) {
    const ranges: [bigint, bigint][] = [];
    const reads: X402FundingReads = {
        getBlockNumber: async () => 2_000_000n,
        async getTransactionReceipt({hash: wanted}) {
            const receipt = receipts[wanted];
            if (receipt === undefined) throw new Error(`no receipt ${wanted}`);
            return receipt;
        },
        async getTransfers({from, to, fromBlock, toBlock}) {
            ranges.push([fromBlock, toBlock]);
            return transfers.filter(
                (one) =>
                    one.block >= fromBlock &&
                    one.block <= toBlock &&
                    (from === undefined || key(one.from) === key(from)) &&
                    (to === undefined || key(one.to) === key(to)),
            );
        },
    };
    return {reads, ranges};
}
const topic = (address: Address) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}` as Hex;
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef" as Hex;
const amountWord = (value: bigint) => `0x${value.toString(16).padStart(64, "0")}` as Hex;

function feedRecord(over: Partial<X402FeedRecord>): X402FeedRecord {
    return {
        endpoint: null,
        endpoint_canonical: "https://a.example/x402",
        outcome: "worked",
        reason: null,
        domain: null,
        settlement_tx: hash(),
        network: BASE,
        payer: at(0x101),
        pay_to: PAYEE,
        amount: "1000",
        asset: USDC,
        paid_at: new Date(T0 * 1000).toISOString(),
        writer: at(0x101),
        backed_by: "position",
        line_id: hash(),
        written_at: "2026-12-01T00:00:00.000Z",
        signed_request: null,
        signed_by_payer: false,
        price: "1000",
        payee_check: "probe",
        payee_checked_at: "2026-11-30T00:00:00.000Z",
        ...over,
    };
}
const receiptOf = (record: X402FeedRecord, block: bigint) => ({
    blockNumber: block,
    logs: [
        {
            address: USDC,
            topics: [TRANSFER, topic(record.payer), topic(at(0xdead))],
            data: amountWord(BigInt(record.amount)),
            logIndex: 1,
        },
        {
            address: USDC,
            topics: [TRANSFER, topic(record.payer), topic(record.pay_to)],
            data: amountWord(BigInt(record.amount)),
            logIndex: 3,
        },
    ],
});

describe("readFundingInputs and readX402Funding (task 167, ADR 0218)", () => {
    const PAY_BLOCK = 1_900_000n;
    const payerA = at(0x101);
    const payerB = at(0x102);
    const seeder = at(0x201);
    const exchange = at(0x301);
    const a = feedRecord({payer: payerA});
    const b = feedRecord({payer: payerB, endpoint_canonical: "https://b.example/x402"});
    const fanOut = Array.from({length: RAIL_MIN_DESTINATIONS}, (_, i) => ({
        from: exchange,
        to: at(0x5000 + i),
        value: 1n,
        block: PAY_BLOCK - 20n,
        logIndex: i,
        tx: hash(),
    }));
    const onChain = [
        {from: seeder, to: payerA, value: 2000n, block: PAY_BLOCK - 10n, logIndex: 0, tx: hash()},
        {from: exchange, to: payerB, value: 2000n, block: PAY_BLOCK - 10n, logIndex: 1, tx: hash()},
        ...fanOut,
    ];
    const receipts = {
        [a.settlement_tx]: receiptOf(a, PAY_BLOCK),
        [b.settlement_tx]: receiptOf(b, PAY_BLOCK),
    };

    it("reads each payer from the look-back to the head in spans, and finds the rail by its fan-out", async () => {
        const {reads, ranges} = chain(onChain, receipts);
        const inputs = await readFundingInputs({
            network: BASE,
            asset: USDC,
            records: [a, b],
            payees: [PAYEE],
            reads,
            head: 2_000_000n,
            span: 400_000n,
        });
        expect(inputs.payments.map((one) => one.logIndex)).toEqual([3, 3]);
        expect([...inputs.rails]).toEqual([key(exchange)]);
        // 30 days of 2 s blocks before the payment, to the head, by 400,000 blocks.
        expect(ranges[0]).toEqual([PAY_BLOCK - 1_296_000n, PAY_BLOCK - 1_296_000n + 399_999n]);
        expect(ranges.every(([low, high]) => high - low < 400_000n)).toBe(true);
        expect(inputs.transfers.get(key(payerA))?.inflows[0]?.at).toBe(T0 - 20);
    });

    it("sums by endpoint and by payee, over the counted payments of one network and asset", async () => {
        const {reads} = chain(onChain, receipts);
        const unchecked = feedRecord({payee_check: "unchecked"});
        const elsewhere = feedRecord({network: "eip155:84532"});
        const read = await readX402Funding({
            records: [a, b, unchecked, elsewhere],
            network: BASE,
            asset: USDC,
            reads,
            span: 2_000_000n,
        });
        expect(read.unread).toBeNull();
        expect(Object.keys(read.byEndpoint)).toEqual([
            "https://a.example/x402",
            "https://b.example/x402",
        ]);
        expect(read.byEndpoint["https://b.example/x402"]).toMatchObject({
            payers: 1,
            rail_funded_payers: 1,
            funders: 0,
        });
        expect(read.byPayee[PAYEE]).toMatchObject({
            payers: 2,
            funders: 1,
            rail_funded_payers: 1,
            funded_within_60_min: 2,
            repeated_funding_amounts: 2,
        });
    });

    it("gives no figure and the reason when a read fails, and nothing to read when nothing is counted", async () => {
        const {reads} = chain(onChain, {});
        const failed = await readX402Funding({records: [a], network: BASE, asset: USDC, reads});
        expect(failed.unread).toMatch(/^eip155:8453 could not be read: no receipt/);
        expect(failed.byEndpoint).toEqual({});
        const none = await readX402Funding({
            records: [feedRecord({payee_check: "unchecked"})],
            network: BASE,
            asset: USDC,
            reads,
        });
        expect(none).toEqual({byEndpoint: {}, byPayee: {}, unread: null});
    });

    it("refuses a network with no known block time, and a payment whose transfer is not in its receipt", async () => {
        const {reads} = chain(onChain, receipts);
        await expect(
            readFundingInputs({
                network: "eip155:1",
                asset: USDC,
                records: [a],
                payees: [PAYEE],
                reads,
                head: 1n,
                span: 1n,
            }),
        ).rejects.toThrow("no block time is known for eip155:1");
        const wrong = feedRecord({amount: "7"});
        const {reads: other} = chain([], {[wrong.settlement_tx]: receiptOf(a, PAY_BLOCK)});
        await expect(
            readFundingInputs({
                network: BASE,
                asset: USDC,
                records: [wrong],
                payees: [PAYEE],
                reads: other,
                head: PAY_BLOCK,
                span: 10n,
            }),
        ).rejects.toThrow(/^no transfer from/);
    });
});

describe("the feed carries funding and coverage (task 167, ADR 0218)", () => {
    const policy = x402Policy(X402_DEFAULT_NETWORKS);
    const base = {
        generatedAt: "2026-12-15T00:00:00.000Z",
        trace: {chain: "eip155:13579", graphql: "https://x"},
        policy,
        signedRequestsFrom: null,
        verifiedBy: null,
    };

    it("attaches the read's figures, says why one is missing, and counts what is below the wallet floor", () => {
        const three = [at(0x1), at(0x2), at(0x3)].map((payer) =>
            feedRecord({payer, endpoint_canonical: "https://three.example"}),
        );
        const one = feedRecord({endpoint_canonical: "https://one.example", pay_to: at(0xbb)});
        const figures = summary([], new Map());
        const feed = assembleX402Feed({
            ...base,
            records: [...three, one],
            funding: {byEndpoint: {"https://three.example": figures}, byPayee: {}, unread: null},
        });
        expect(feed.by_endpoint["https://three.example"]).toMatchObject({
            funding: figures,
            funding_unread: null,
        });
        expect(feed.by_endpoint["https://one.example"]).toMatchObject({
            funding: null,
            funding_unread: "no payment on eip155:8453 whose payee a reading named",
        });
        expect(feed.coverage).toEqual({
            wallets_to_move: 3,
            endpoints: 2,
            endpoints_too_few_wallets: 1,
            payees: 2,
            payees_too_few_wallets: 1,
            records: 4,
            records_too_few_wallets: 1,
            volume: [{network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", volume: "4000", volume_too_few_wallets: "1000"}],
        });
    });

    it("splits paid calls and money on both sides of the floor, leaves unchecked payments out, and never adds two assets (task 172)", () => {
        const three = [at(0x1), at(0x2), at(0x3)].map((payer) => feedRecord({payer, endpoint_canonical: "https://three.example", amount: "100"}));
        const below = [
            feedRecord({payer: at(0x4), endpoint_canonical: "https://one.example", amount: "7"}),
            feedRecord({payer: at(0x4), endpoint_canonical: "https://one.example", amount: "5", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", network: "eip155:84532"}),
        ];
        const unchecked = feedRecord({payer: at(0x5), endpoint_canonical: "https://one.example", amount: "999", payee_check: "unchecked"});
        const coverage = x402Coverage([...three, ...below, unchecked], "eip155:8453", ["https://three.example", "https://one.example"], []);
        expect(coverage.records).toBe(5);
        expect(coverage.records_too_few_wallets).toBe(2);
        expect(coverage.volume).toEqual([
            {network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", volume: "307", volume_too_few_wallets: "7"},
            {network: "eip155:84532", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", volume: "5", volume_too_few_wallets: "5"},
        ]);
        expect(x402Coverage([], "eip155:8453", [], [])).toMatchObject({records: 0, records_too_few_wallets: 0, volume: []});
    });

    it("writes funding null with the reason on a failed read, and not read without one", () => {
        const record = feedRecord({});
        const failed = assembleX402Feed({
            ...base,
            records: [record],
            funding: {byEndpoint: {}, byPayee: {}, unread: "eip155:8453 could not be read: down"},
        });
        expect(failed.by_payee[PAYEE]).toMatchObject({
            funding: null,
            funding_unread: "eip155:8453 could not be read: down",
        });
        expect(failed.records).toHaveLength(1);
        const plain = assembleX402Feed({...base, records: [record]});
        expect(plain.by_endpoint[record.endpoint_canonical]).toMatchObject({
            funding: null,
            funding_unread: FUNDING_NOT_READ,
        });
    });

    it("does not count a buyer-side failure or an unchecked payment toward the floor, and outcomes do not add up", () => {
        const worked = [at(0x1), at(0x2)].map((payer) => feedRecord({payer}));
        const failed = feedRecord({payer: at(0x3), outcome: "failed", reason: "no-delivery"});
        const buyer = feedRecord({payer: at(0x4), outcome: "failed", reason: "timed-out"});
        const unchecked = feedRecord({payer: at(0x5), payee_check: "unchecked"});
        const feed = assembleX402Feed({...base, records: [...worked, failed, buyer, unchecked]});
        expect(feed.coverage.endpoints_too_few_wallets).toBe(1);
    });
});

describe("x402FundingReads (task 167, ADR 0218)", () => {
    let server: Server;
    let url = "";
    const log = {
        address: USDC,
        topics: [TRANSFER, topic(at(0x1)), topic(at(0x2))],
        data: amountWord(5n),
        blockNumber: "0x10",
        logIndex: "0x2",
        transactionHash: `0x${"ab".repeat(32)}`,
        transactionIndex: "0x0",
        blockHash: `0x${"cd".repeat(32)}`,
        removed: false,
    };
    beforeAll(async () => {
        server = createServer((request, response) => {
            let body = "";
            request.on("data", (chunk: Buffer) => (body += chunk.toString()));
            request.on("end", () => {
                const call = JSON.parse(body) as {id: number; method: string};
                const result =
                    call.method === "eth_blockNumber"
                        ? "0x20"
                        : call.method === "eth_getLogs"
                          ? [log]
                          : null;
                response.setHeader("content-type", "application/json");
                response.end(JSON.stringify({jsonrpc: "2.0", id: call.id, result}));
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; // listening on a TCP port
    });
    afterAll(() => server.close());

    it("reads the head and decodes transfer logs, with nothing that can sign", async () => {
        const reads = x402FundingReads(url);
        expect(await reads.getBlockNumber()).toBe(32n);
        expect(
            await reads.getTransfers({asset: USDC, to: at(0x2), fromBlock: 0n, toBlock: 32n}),
        ).toEqual([
            {
                from: at(0x1),
                to: at(0x2),
                value: 5n,
                block: 16n,
                logIndex: 2,
                tx: `0x${"ab".repeat(32)}`,
            },
        ]);
        expect(
            await reads.getTransfers({asset: USDC, from: at(0x1), fromBlock: 0n, toBlock: 32n}),
        ).toHaveLength(1);
    });
});

describe("x402FundingFrom (task 167, ADR 0218)", () => {
    const fake: X402FundingReads = {
        getBlockNumber: async () => 1n,
        getTransactionReceipt: async () => ({blockNumber: 1n, logs: []}),
        getTransfers: async () => [],
    };

    it("takes the RPC and span from the environment, the default otherwise, and can be turned off", async () => {
        const seen: string[] = [];
        const readsOf = (rpcUrl: string) => {
            seen.push(rpcUrl);
            return fake;
        };
        const read = x402FundingFrom(BASE, [USDC], {ARP_X402_LOGS_SPAN_8453: "1000"}, readsOf);
        expect(seen).toEqual(["https://base-rpc.publicnode.com"]);
        expect(await read?.([])).toEqual({byEndpoint: {}, byPayee: {}, unread: null});
        x402FundingFrom(
            BASE,
            [USDC],
            {ARP_X402_LOGS_RPC_8453: "https://rpc.example", ARP_X402_LOGS_SPAN_8453: "x"},
            readsOf,
        );
        expect(seen[1]).toBe("https://rpc.example");
        expect(x402FundingFrom(BASE, [USDC], {ARP_X402_FUNDING: "off"}, readsOf)).toBeNull();
        expect(x402FundingFrom("eip155:1", [USDC], {}, readsOf)).toBeNull();
        expect(x402FundingFrom(BASE, undefined, {}, readsOf)).toBeNull();
        expect(x402FundingFrom(BASE, [USDC], {})).not.toBeNull();
    });
});
