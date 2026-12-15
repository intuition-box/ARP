import {getAddress, type Hex} from "viem";
import {describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {assembleX402Feed, x402EndpointSummaries, x402PayeeSummaries, X402_PAYEE_NETWORK, type X402FeedRecord} from "../src/x402-feed.js";
import {x402Policy} from "../src/x402-payment.js";

/** Task 156, ADR `0208`: `by_payee` counts the records by the address they paid, by `by_endpoint`'s rules. */
const PAYEE = getAddress(`0x${"aa".repeat(20)}`);
const OTHER_PAYEE = getAddress(`0x${"bb".repeat(20)}`);
const A = "https://a.example/x402";
const B = "https://b.example/x402";

let n = 0;
function record(over: Partial<X402FeedRecord> = {}): X402FeedRecord {
    n += 1;
    return {
        endpoint: null,
        endpoint_canonical: A,
        outcome: "worked",
        reason: null,
        domain: null,
        settlement_tx: `0x${n.toString(16).padStart(64, "0")}` as Hex,
        network: "eip155:8453",
        payer: getAddress(`0x${"01".repeat(20)}`),
        pay_to: PAYEE,
        amount: "1000",
        asset: getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"),
        paid_at: "2026-12-01T00:00:00.000Z",
        writer: getAddress(`0x${"01".repeat(20)}`),
        backed_by: "position",
        line_id: `0x${(1000 + n).toString(16).padStart(64, "0")}` as Hex,
        written_at: `2026-12-01T00:00:${String(n % 60).padStart(2, "0")}.000Z`,
        signed_request: null,
        signed_by_payer: false,
        price: "1000",
        payee_check: "probe",
        payee_checked_at: "2026-11-30T00:00:00.000Z",
        ...over,
    };
}

describe("by_payee (task 156, ADR 0208)", () => {
    it("counts by the rules of by_endpoint, keyed by the checksummed address, with the endpoints whose reading named it", () => {
        const records = [
            record(),
            record({endpoint_canonical: B, outcome: "failed", reason: "no-delivery", payer: getAddress(`0x${"02".repeat(20)}`)}),
            record({endpoint_canonical: B, outcome: "failed", reason: "timed-out"}),
            // Unchecked: counted apart, and its endpoint is not listed under this payee.
            record({endpoint_canonical: "https://c.example/x402", payee_check: "unchecked", payee_checked_at: null}),
            // Written in lower case: one key all the same.
            record({pay_to: PAYEE.toLowerCase() as Hex}),
            record({pay_to: OTHER_PAYEE}),
        ];
        const byPayee = x402PayeeSummaries(records, X402_PAYEE_NETWORK);
        expect(Object.keys(byPayee)).toEqual([PAYEE, OTHER_PAYEE]);
        expect(byPayee[PAYEE]).toEqual({records: 4, worked: 2, failed: 1, no_delivery: 1, buyer_side: 1, payers: 2, unchecked: 1, refused: 0, funding: null, funding_unread: "not read by this build", endpoints: [A, B]});
        expect(byPayee[OTHER_PAYEE]).toEqual({records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0, refused: 0, funding: null, funding_unread: "not read by this build", endpoints: [A]});
        // The two aggregates add up to the same totals.
        const total = (summaries: Record<string, {records: number; unchecked: number}>) =>
            Object.values(summaries).reduce((sum, s) => sum + s.records + s.unchecked, 0);
        expect(total(byPayee)).toBe(total(x402EndpointSummaries(records)));
    });

    it("never adds a payment on another network under the address", () => {
        const records = [record(), record({network: "eip155:84532"})];
        expect(x402PayeeSummaries(records, X402_PAYEE_NETWORK)[PAYEE]?.records).toBe(1);
        expect(x402PayeeSummaries(records, "eip155:84532")[PAYEE]?.records).toBe(1);
    });

    it("is in the assembled feed, Base unless the feed names its own network", () => {
        const base = {records: [record()], generatedAt: "2026-12-05T00:00:00.000Z", trace: {chain: "eip155:13579", graphql: "g"}, policy: x402Policy(X402_DEFAULT_NETWORKS), signedRequestsFrom: null, verifiedBy: null};
        const feed = assembleX402Feed(base);
        expect(feed.schema).toBe("arp.x402-outcomes/7");
        expect(feed.by_payee_network).toBe("eip155:8453");
        expect(Object.keys(feed.by_payee)).toEqual([PAYEE]);
        const test = assembleX402Feed({...base, payeeNetwork: "eip155:84532"});
        expect(test.by_payee_network).toBe("eip155:84532");
        expect(test.by_payee).toEqual({});
    });
});
