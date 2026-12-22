import {describe, expect, it, vi} from "vitest";

import {fetchX402Observed, OBSERVED_BEING_READ, X402_OBSERVED_PATH, X402_PAYEE_OBSERVED_PATH, x402ObservedPending, x402ObservedView} from "../x402-observed";

const PAYEE = "0x7284D41b5b852F2bd4c99bDf95043D84452d299C";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const LISTED = {
    source: "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources",
    read_at: "2026-12-22T15:00:00.000Z",
    resource: {calls_30d: 1200, payers_30d: 40, updated_at: "2026-12-21T08:00:00.000Z", payees: []},
};
const CHAIN = {
    network: "eip155:8453",
    asset: USDC,
    pay_to: PAYEE,
    window_days: 7,
    from_block: "1",
    to_block: "2",
    transfers: 27184,
    distinct_payers: 249,
    payers_more_than_once: 120,
    largest_payer_share: 0.25,
    volume: "27184000",
    read_at: "2026-12-22T15:05:00.000Z",
};

describe("x402ObservedView (task 177)", () => {
    it("renames the service's figures without recomputing any", () => {
        const view = x402ObservedView({summary: null, observed: {note: "n", listed: LISTED, chain: CHAIN}});
        expect(view).toEqual({
            listed: {source: LISTED.source, readAt: LISTED.read_at, calls30d: 1200, payers30d: 40, resources: null, updatedAt: "2026-12-21T08:00:00.000Z"},
            chain: {
                network: "eip155:8453",
                asset: USDC,
                payTo: PAYEE,
                windowDays: 7,
                transfers: 27184,
                distinctPayers: 249,
                payersMoreThanOnce: 120,
                largestPayerShare: 0.25,
                volume: "27184000",
                readAt: CHAIN.read_at,
            },
        });
    });

    it("is null when the answer carries no observed part", () => {
        expect(x402ObservedView({summary: null})).toBeNull();
        expect(x402ObservedView(null)).toBeNull();
        expect(x402ObservedView({observed: []})).toBeNull();
    });

    it("says why a part is unread, and calls a part not of the shape unread rather than guessing", () => {
        const view = x402ObservedView({observed: {listed: null, listed_unread: "not on the list", chain: {...CHAIN, volume: "1.5"}}});
        expect(view?.listed).toEqual({unread: "not on the list"});
        expect(view?.chain).toEqual({unread: "not read"});
        const negative = x402ObservedView({observed: {listed: {...LISTED, resource: {...LISTED.resource, calls_30d: -1}}, chain: {...CHAIN, largest_payer_share: "a lot"}}});
        expect(negative?.listed).toEqual({unread: "not read"});
        expect(negative?.chain).toEqual({unread: "not read"});
    });

    it("keeps a chain read with no transfer, whose largest share is null, and a list entry with no update time", () => {
        const view = x402ObservedView({observed: {listed: {...LISTED, resource: {calls_30d: 0, payers_30d: 0}}, chain: {...CHAIN, transfers: 0, largest_payer_share: null, volume: "0"}}});
        expect(view?.listed).toMatchObject({calls30d: 0, updatedAt: null});
        expect(view?.chain).toMatchObject({transfers: 0, largestPayerShare: null});
    });

    it("is pending only while a part is being read for the first time", () => {
        expect(x402ObservedPending(null)).toBe(false);
        expect(x402ObservedPending({listed: {unread: OBSERVED_BEING_READ}, chain: {unread: "no payee"}})).toBe(true);
        expect(x402ObservedPending({listed: {unread: "not on the list"}, chain: {unread: OBSERVED_BEING_READ}})).toBe(true);
        expect(x402ObservedPending(x402ObservedView({observed: {listed: LISTED, chain: CHAIN}}))).toBe(false);
    });
});

describe("fetchX402Observed", () => {
    it("asks this site for the endpoint, encoded, and reads the answer", async () => {
        const fetcher = vi.fn(async () => new Response(JSON.stringify({observed: {listed: LISTED, chain: CHAIN}})));
        const view = await fetchX402Observed({kind: "endpoint", canonical: "https://a.example.com/x?key="}, fetcher);
        expect(fetcher).toHaveBeenCalledWith(`${X402_OBSERVED_PATH}?u=${encodeURIComponent("https://a.example.com/x?key=")}`, {headers: {accept: "application/json"}});
        expect(view?.chain).toMatchObject({transfers: 27184});
    });

    it("throws on a failed read", async () => {
        await expect(fetchX402Observed({kind: "endpoint", canonical: "https://a.example.com/x"}, async () => new Response("{}", {status: 503}))).rejects.toThrow("503");
    });
});

describe("a payee's read (task 178)", () => {
    const PAYEE_LISTED = {source: LISTED.source, read_at: LISTED.read_at, payee: {resources: 3, calls_30d: 900, updated_at: null}};

    it("reads how many resources name the payee and their calls, with no payer figure", () => {
        expect(x402ObservedView({payee: PAYEE, observed: {listed: PAYEE_LISTED, chain: CHAIN}})?.listed).toEqual({
            source: LISTED.source,
            readAt: LISTED.read_at,
            calls30d: 900,
            payers30d: null,
            resources: 3,
            updatedAt: null,
        });
        expect(x402ObservedView({observed: {listed: {...PAYEE_LISTED, payee: {calls_30d: 1}}, listed_unread: "x"}})?.listed).toEqual({unread: "x"});
    });

    it("asks this site for the payee by its address", async () => {
        const fetcher = vi.fn(async () => new Response(JSON.stringify({observed: {listed: PAYEE_LISTED, chain: CHAIN}})));
        await fetchX402Observed({kind: "payee", address: PAYEE}, fetcher);
        expect(fetcher).toHaveBeenCalledWith(`${X402_PAYEE_OBSERVED_PATH}?address=${PAYEE}`, {headers: {accept: "application/json"}});
    });
});
