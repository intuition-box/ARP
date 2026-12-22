import {getAddress, type Hex} from "viem";
import {describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {x402EndpointCanonical, x402EndpointRead, X402_ENDPOINT_READ_SCHEMA} from "../src/x402-endpoint-read.js";
import {assembleX402Feed, X402_FEED_SCHEMA, type X402FeedRecord} from "../src/x402-feed.js";
import {x402Policy} from "../src/x402-payment.js";

const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const at = (n: number) => getAddress(`0x${n.toString(16).padStart(40, "0")}`);
let tx = 0;
const hash = () => `0x${(tx += 1).toString(16).padStart(64, "0")}` as Hex;

function record(over: Partial<X402FeedRecord>): X402FeedRecord {
    return {
        endpoint: null,
        endpoint_canonical: "https://three.example/x402",
        outcome: "worked",
        reason: null,
        domain: null,
        settlement_tx: hash(),
        network: "eip155:8453",
        payer: at(0x101),
        pay_to: at(0xaa),
        amount: "1000",
        asset: USDC,
        paid_at: "2026-12-01T00:00:00.000Z",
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

const three = [at(0x1), at(0x2), at(0x3)].map((payer) => record({payer}));
const one = record({endpoint_canonical: "https://one.example/x402", pay_to: at(0xbb), payer: at(0x4)});
const feed = assembleX402Feed({
    records: [...three, one],
    refused: [],
    generatedAt: "2026-12-22T00:00:00.000Z",
    trace: {chain: "eip155:13579", graphql: "https://x"},
    policy: x402Policy(X402_DEFAULT_NETWORKS),
    signedRequestsFrom: null,
    verifiedBy: [at(0x5)],
});

describe("one endpoint's read of the x402 feed (task 173)", () => {
    it("keys a URL as the feed does: values removed, normalised, nothing for a URL without that form", () => {
        expect(x402EndpointCanonical("https://Three.example/x402?city=Paris")).toBe(x402EndpointCanonical("https://three.example/x402?city="));
        expect(x402EndpointCanonical("https://three.example/x402")).toBe("https://three.example/x402");
        expect(x402EndpointCanonical("ftp://three.example")).toBeNull();
        expect(x402EndpointCanonical("https://u:p@three.example")).toBeNull();
        expect(x402EndpointCanonical("  ")).toBeNull();
    });

    it("returns the feed's own summary and payees, and the floor as coverage counts it", () => {
        const read = x402EndpointRead(feed, "https://three.example/x402", "/feeds/x402-outcomes.json");
        expect(read).toMatchObject({
            schema: X402_ENDPOINT_READ_SCHEMA,
            generated_at: "2026-12-22T00:00:00.000Z",
            feed: {path: "/feeds/x402-outcomes.json", schema: X402_FEED_SCHEMA},
            wallets_to_move: 3,
            too_few_wallets: false,
            by_payee_network: "eip155:8453",
            verified_by: [at(0x5)],
        });
        expect(read.summary).toEqual(feed.by_endpoint["https://three.example/x402"]);
        expect(Object.keys(read.payees)).toEqual([at(0xaa)]);
        expect(read.payees[at(0xaa)]).toEqual(feed.by_payee[at(0xaa)]);
    });

    it("marks an endpoint below the floor, and holds no summary for one the feed has never seen", () => {
        expect(x402EndpointRead(feed, "https://one.example/x402", "/f").too_few_wallets).toBe(true);
        const unseen = x402EndpointRead(feed, "https://never.example/x402", "/f");
        expect(unseen).toMatchObject({summary: null, payees: {}, too_few_wallets: true});
    });
});
