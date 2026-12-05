import {screen, within} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {renderWithProviders} from "../test/render";
import {x402Amount, x402CanonicalOf, x402EndpointPath, x402EndpointsOf, x402EndpointView} from "../services/x402-endpoint";

import {X402EndpointPage} from "./X402EndpointPage";

const ENDPOINT = "https://api.onesource.io/api/chain/block-number";
const TX = `0x${"ba".repeat(32)}`;
const record = (over: Record<string, unknown> = {}) => ({
    endpoint: ENDPOINT,
    endpoint_canonical: ENDPOINT,
    outcome: "worked",
    reason: null,
    domain: null,
    settlement_tx: TX,
    network: "eip155:8453",
    payer: "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42",
    pay_to: "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea",
    amount: "1000",
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    paid_at: "2026-12-04T10:14:10.000Z",
    writer: "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42",
    line_id: `0x${"56".repeat(32)}`,
    written_at: "2026-12-04T10:25:22.000Z",
    payee_check: "live",
    payee_checked_at: "2026-12-04T10:20:00.000Z",
    ...over,
});
const FEED = {
    schema: "arp.x402-outcomes/6",
    generated_at: "2026-12-05T09:00:00.000Z",
    records: [
        record(),
        record({outcome: "failed", reason: "no-delivery", settlement_tx: `0x${"cc".repeat(32)}`, line_id: `0x${"57".repeat(32)}`, paid_at: "2026-12-05T08:00:00.000Z", payee_check: "unchecked", payee_checked_at: null, pay_to: "0x000000000000000000000000000000000000dEaD"}),
        record({endpoint_canonical: "https://other.example.com/x", line_id: `0x${"58".repeat(32)}`}),
        {endpoint_canonical: ENDPOINT, outcome: "maybe"},
    ],
    by_endpoint: {[ENDPOINT]: {records: 2, worked: 1, failed: 1, no_delivery: 1, buyer_side: 0, payers: 1, unchecked: 1}},
    by_payee_network: "eip155:8453",
    by_payee: {"0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea": {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 1, endpoints: [ENDPOINT]}},
    verified_by: ["0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9"],
};

function serve(body: unknown, status = 200) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), {status})));
}

afterEach(() => vi.unstubAllGlobals());

const at = (query: string) => renderWithProviders(<X402EndpointPage />, {route: {path: "/x402", at: `/x402${query}`}});

describe("X402EndpointPage (task 154)", () => {
    it("shows the endpoint's counts, its payee check and its latest records, each with its transaction and its line", async () => {
        serve(FEED);
        at(`?u=${encodeURIComponent("https://www.api.onesource.io/api/chain/block-number/")}`);
        const records = await screen.findByRole("region", {name: "Latest records"});
        const rows = within(records).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        // Latest payment first.
        expect(rows[0]?.textContent).toContain("failed · no-delivery");
        expect(rows[1]?.textContent).toContain("0.001 USDC");
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: `Payment transaction ${TX}`}).getAttribute("href")).toBe(`https://basescan.org/tx/${TX}`);
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: /The line/}).getAttribute("href")).toBe(`/check/wallet/${record().writer}`);
        // Task 156: the address the payment went to, linked to everything paid to it.
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: `Everything paid to ${record().pay_to}`}).getAttribute("href")).toBe(`/x402?payee=${record().pay_to}`);
        // A payee the feed does not count stays plain text.
        expect(within(rows[0] as HTMLElement).queryByRole("link", {name: /Everything paid to/})).toBeNull();
        const counts = screen.getByRole("region", {name: "Counts"});
        expect(counts.textContent).toContain("paying wallets1");
        expect(counts.textContent).toContain("payee not checked1");
        expect(screen.getByRole("region", {name: "Payee check"}).textContent).toContain("checked by a live read, 4 Dec 2026");
        expect(screen.getByRole("link", {name: "What a record does not prove"}).getAttribute("href")).toBe("/docs/x402-feed#what-a-record-does-not-prove");
        expect(screen.getByRole("region", {name: "Source"}).textContent).toContain("verified by 0x7793…7ec9");
    });

    it("says there is no record yet, and how one appears", async () => {
        serve({...FEED, records: [], by_endpoint: {}, by_payee: {}, verified_by: undefined});
        at(`?u=${encodeURIComponent("https://nobody.example.com/x")}`);
        expect(await screen.findByRole("heading", {name: "No record yet"})).toBeTruthy();
        expect(screen.getByRole("link", {name: /Pay an endpoint/}).getAttribute("href")).toBe("/start/x402");
        expect(screen.getByRole("region", {name: "Counts"}).textContent).toContain("none in the feed");
        expect(screen.getByRole("region", {name: "Payee check"}).textContent).toContain("not checked");
    });

    it("says a feed that could not be read is not a no, and a missing endpoint is not one", async () => {
        serve({}, 503);
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect(await screen.findByText(/could not be read/, {}, {timeout: 4000})).toBeTruthy();
        expect(screen.getByRole("button", {name: "Try again"})).toBeTruthy();
        vi.unstubAllGlobals();
        serve({nothing: true});
        at("");
        expect(screen.getByText(/names no endpoint/)).toBeTruthy();
    });
});

const refused = (over: Record<string, unknown> = {}) => ({
    endpoint: ENDPOINT,
    endpoint_canonical: ENDPOINT,
    outcome: "failed",
    reason: "payment-refused",
    domain: null,
    payment: null,
    network: "eip155:8453",
    pay_to: "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea",
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    price: "1000",
    terms_at: "2026-12-05T07:59:00.000Z",
    writer: "0x00000000000000000000000000000000000000Aa",
    line_id: `0x${"71".repeat(32)}`,
    written_at: "2026-12-05T08:30:00.000Z",
    payee_check: "probe",
    payee_checked_at: "2026-12-05T07:00:00.000Z",
    ...over,
});

describe("refused attempts on the endpoint page (task 158, ADR 0210)", () => {
    it("counts them apart and lists them after the paid records, each marked as backed by no payment", async () => {
        serve({
            ...FEED,
            schema: "arp.x402-outcomes/7",
            refused_records: [
                refused(),
                refused({network: null, pay_to: null, asset: null, price: null, terms_at: null, line_id: `0x${"72".repeat(32)}`, written_at: "2026-12-05T09:00:00.000Z", payee_check: "unchecked", payee_checked_at: null}),
                refused({endpoint_canonical: "https://other.example.com/x", line_id: `0x${"73".repeat(32)}`}),
                // Not a refused attempt: a payment, or another reason, is not this list's.
                refused({payment: {settlement_tx: TX}, line_id: `0x${"74".repeat(32)}`}),
                refused({reason: "no-delivery", line_id: `0x${"75".repeat(32)}`}),
            ],
            by_endpoint: {[ENDPOINT]: {records: 2, worked: 1, failed: 1, no_delivery: 1, buyer_side: 0, payers: 1, unchecked: 1, refused: 2}},
        });
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const section = await screen.findByRole("region", {name: "Refused attempts"});
        const rows = within(section).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        // Latest written first; no terms seen is said, never guessed.
        expect(rows[0]?.textContent).toContain("no terms seen");
        expect(rows[1]?.textContent).toContain("0.001 USDC asked");
        for (const row of rows) {
            expect(row.textContent).toContain("no payment");
            expect(within(row).queryByRole("link", {name: /Payment transaction/})).toBeNull();
        }
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: /The refused attempt's line/}).getAttribute("href")).toBe(`/check/wallet/${refused().writer}`);
        // Never in the failures: the paid records and their counts are unchanged.
        expect(within(screen.getByRole("region", {name: "Latest records"})).getAllByRole("listitem")).toHaveLength(2);
        const counts = screen.getByRole("region", {name: "Counts"});
        expect(counts.textContent).toContain("failed1");
        expect(counts.textContent).toContain("refused, no payment2");
    });

    it("shows an endpoint with only refused attempts as such, not as no record", async () => {
        serve({...FEED, schema: "arp.x402-outcomes/7", records: [], refused_records: [refused()], by_endpoint: {[ENDPOINT]: {records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 0, refused: 1}}});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect(await screen.findByRole("region", {name: "Refused attempts"})).toBeTruthy();
        expect(screen.queryByRole("heading", {name: "No record yet"})).toBeNull();
        expect(screen.queryByRole("region", {name: "Latest records"})).toBeNull();
    });

    it("reads a feed before schema 7 as holding none", () => {
        const view = x402EndpointView(FEED, ENDPOINT);
        expect(view.refused).toEqual([]);
        expect(view.counts?.refused).toBe(0);
    });
});

describe("x402-endpoint service", () => {
    it("keys, links and prints as the feed does", () => {
        expect(x402CanonicalOf("http://www.API.example.com:443/x/?b=2&a=1")).toBe("https://api.example.com/x?a=1&b=2");
        expect(x402CanonicalOf("mailto:a@b")).toBeNull();
        expect(x402CanonicalOf(null)).toBeNull();
        expect(x402CanonicalOf(" ")).toBeNull();
        expect(x402EndpointPath(ENDPOINT)).toBe(`/x402?u=${encodeURIComponent(ENDPOINT)}`);
        expect([...x402EndpointsOf(FEED)]).toEqual([ENDPOINT]);
        expect(x402EndpointsOf(null).size).toBe(0);
        expect(x402Amount("1000", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913")).toBe("0.001 USDC");
        expect(x402Amount("2000000", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913")).toBe("2 USDC");
        expect(x402Amount("5", "0xabc")).toBe("5 units");
        expect(() => x402EndpointView({records: "no"}, ENDPOINT)).toThrow("not an x402 outcomes feed");
        const odd = x402EndpointView({...FEED, records: [record({network: "eip155:1", settlement_tx: "0x12"}), record({pay_to: 3})], by_endpoint: {[ENDPOINT]: {records: -1}}}, ENDPOINT);
        expect(odd.records).toHaveLength(1);
        expect(odd.records[0]?.txHref).toBeNull();
        expect(odd.counts?.records).toBe(0);
    });
});
