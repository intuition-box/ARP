import {getAddress, type Hex} from "viem";
import {describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {assembleX402Feed, type X402FeedRecord} from "../src/x402-feed.js";
import {OFFERS_NO_402, OFFERS_NOT_READ, readX402Offers, withOffers, x402EndpointOffers, type X402OffersReading} from "../src/x402-offers.js";
import {x402Policy} from "../src/x402-payment.js";
import {x402OffersOf, x402OffersOfRequired, x402SchemedOffersOf, x402SchemedOffersOfRequired} from "../src/x402-terms.js";

/** Task 170, ADR `0219`: under each endpoint, one entry per network, asset and recipient — Felix's (rail, payee). */
const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const PAYEE = getAddress(`0x${"aa".repeat(20)}`);
const SECOND = getAddress(`0x${"bb".repeat(20)}`);
const OLD = getAddress(`0x${"cc".repeat(20)}`);
const A = "https://a.example/x402";
const B = "https://b.example/x402";
const AT = 1_765_000_000;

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
        payer: getAddress(`0x${n.toString(16).padStart(40, "0")}`),
        pay_to: PAYEE,
        amount: "1000",
        asset: USDC,
        paid_at: "2026-12-01T00:00:00.000Z",
        writer: getAddress(`0x${n.toString(16).padStart(40, "0")}`),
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

const offer = (over: Partial<X402OffersReading["offers"][number]> = {}) => ({
    network: "eip155:8453",
    asset: USDC,
    payTo: PAYEE,
    amount: "1000",
    scheme: "exact",
    ...over,
});

describe("x402SchemedOffersOf, the offers with their scheme", () => {
    const header = (value: string | null) => (name: string) => (name === "payment-required" ? value : null);
    const required = {
        x402Version: 2,
        accepts: [
            {scheme: "exact", network: "eip155:8453", asset: USDC, payTo: PAYEE, amount: "1000"},
            {scheme: "batch-settlement", network: "eip155:8453", asset: USDC, payTo: PAYEE, amount: "1000"},
            {scheme: "Not A Scheme!", network: "eip155:8453", asset: USDC, payTo: SECOND, amount: "5"},
        ],
    };

    it("keeps the scheme the endpoint named, and null for one it cannot read", () => {
        expect(x402SchemedOffersOf(402, header(btoa(JSON.stringify(required))), "")?.map((one) => one.scheme)).toEqual([
            "exact",
            "batch-settlement",
            null,
        ]);
        expect(x402SchemedOffersOf(200, header(null), "")).toBeNull();
        expect(x402SchemedOffersOfRequired("nope")).toBeNull();
    });

    it("leaves the terms check's offers as they were, without a scheme", () => {
        expect(x402OffersOf(402, header(null), JSON.stringify(required))?.[0]).toEqual({network: "eip155:8453", asset: USDC, payTo: PAYEE, amount: "1000"});
        expect(x402OffersOfRequired(required)?.[1]).toEqual({network: "eip155:8453", asset: USDC, payTo: PAYEE, amount: "1000"});
        expect(x402OffersOfRequired(null)).toBeNull();
    });
});

describe("x402EndpointOffers (task 170, ADR 0219)", () => {
    it("merges offers that differ only by scheme, keeps the lowest price, and counts the endpoint's records paid there", () => {
        const records = [record(), record(), record({payer: getAddress(`0x${"01".repeat(20)}`)}), record({payer: getAddress(`0x${"01".repeat(20)}`)})];
        const reading = {at: AT, offers: [offer({scheme: "exact"}), offer({scheme: "batch-settlement", amount: "900"}), offer({scheme: null})]};
        expect(x402EndpointOffers(A, records, reading)).toEqual([
            {
                network: "eip155:8453",
                asset: USDC,
                recipient: PAYEE,
                schemes: ["batch-settlement", "exact"],
                price: "900",
                offered: true,
                keyed: true,
                payers: 3,
                volume: "4000",
            },
        ]);
    });

    it("marks an offered recipient no record in the feed paid as unkeyed, and keys one another endpoint's records paid", () => {
        const records = [record(), record({endpoint_canonical: B, pay_to: SECOND})];
        const reading = {at: AT, offers: [offer(), offer({payTo: SECOND}), offer({network: "eip155:84532", payTo: PAYEE})]};
        const entries = x402EndpointOffers(A, records, reading);
        expect(entries.map(({network, recipient, keyed, payers}) => ({network, recipient, keyed, payers}))).toEqual([
            {network: "eip155:8453", recipient: PAYEE, keyed: true, payers: 1},
            {network: "eip155:8453", recipient: SECOND, keyed: true, payers: 0},
            {network: "eip155:84532", recipient: PAYEE, keyed: false, payers: 0},
        ]);
    });

    it("lists a recipient the records paid and the reading no longer names, as not offered", () => {
        const entries = x402EndpointOffers(A, [record({pay_to: OLD})], {at: AT, offers: [offer()]});
        expect(entries.map(({recipient, offered, schemes, price, volume}) => ({recipient, offered, schemes, price, volume}))).toEqual([
            {recipient: PAYEE, offered: true, schemes: ["exact"], price: "1000", volume: "0"},
            {recipient: OLD, offered: false, schemes: [], price: null, volume: "1000"},
        ]);
    });

    it("counts no unchecked record, and none with an amount that is not a number", () => {
        const records = [record({payee_check: "unchecked"}), record({amount: "x"})];
        const [entry] = x402EndpointOffers(A, records, {at: AT, offers: [offer()]});
        expect(entry).toMatchObject({keyed: true, payers: 0, volume: "0"});
        expect(x402EndpointOffers(A, [record({payee_check: "unchecked"})], {at: AT, offers: [offer()]})[0]?.keyed).toBe(false);
    });
});

describe("withOffers and readX402Offers", () => {
    it("says why there is no entry, never guessing one from the records", () => {
        expect(withOffers(A, [record()], null)).toEqual({offers: null, offers_read_at: null, offers_unread: OFFERS_NOT_READ});
        expect(withOffers(A, [record()], {byEndpoint: {}, missing: "being read"}).offers_unread).toBe("being read");
        expect(withOffers(A, [record()], {byEndpoint: {[A]: {unread: OFFERS_NO_402}}})).toEqual({offers: null, offers_read_at: null, offers_unread: OFFERS_NO_402});
        const read = withOffers(A, [record()], {byEndpoint: {[A]: {at: AT, offers: [offer()]}}});
        expect(read.offers_read_at).toBe(new Date(AT * 1000).toISOString());
        expect(read.offers).toHaveLength(1);
    });

    it("reads every endpoint once, in order, and gives each a reason when it fails", async () => {
        const asked: string[] = [];
        const read = await readX402Offers([B, A, B, "https://c.example/x402"], async (endpoint) => {
            asked.push(endpoint);
            if (endpoint === B) return null;
            if (endpoint === A) return {at: AT, offers: [offer()]};
            throw new Error("connection refused");
        });
        expect(asked).toEqual([A, B, "https://c.example/x402"]);
        expect(read.byEndpoint[B]).toEqual({unread: OFFERS_NO_402});
        expect(read.byEndpoint["https://c.example/x402"]).toEqual({unread: "connection refused"});
        const thrown = await readX402Offers([A], () => Promise.reject("plain"));
        expect(thrown.byEndpoint[A]).toEqual({unread: "plain"});
    });

    it("puts offers on by_endpoint only, and not read when the build gave none", () => {
        const base = {
            records: [record()],
            generatedAt: "2026-12-18T00:00:00.000Z",
            trace: {chain: "eip155:13579", graphql: "https://x.example"},
            policy: x402Policy(X402_DEFAULT_NETWORKS),
            signedRequestsFrom: null,
            verifiedBy: null,
        };
        const plain = assembleX402Feed(base);
        expect(plain.schema).toBe("arp.x402-outcomes/7");
        expect(plain.by_endpoint[A]?.offers_unread).toBe(OFFERS_NOT_READ);
        expect(plain.by_payee[PAYEE]).not.toHaveProperty("offers");
        const read = assembleX402Feed({...base, offers: {byEndpoint: {[A]: {at: AT, offers: [offer()]}}}});
        expect(read.by_endpoint[A]?.offers?.[0]).toMatchObject({recipient: PAYEE, keyed: true, payers: 1, volume: "1000"});
    });
});
