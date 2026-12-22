import {screen, within} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {renderWithProviders} from "../test/render";
import {x402AddressHref, x402PayeeOf, x402PayeePath, x402PayeesOf, x402PayeeView} from "../services/x402-endpoint";

import {X402EndpointPage} from "./X402EndpointPage";

const PAYEE = "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea";
const A = "https://api.onesource.io/api/chain/block-number";
const B = "https://api.onesource.io/api/chain/gas";
const TX = `0x${"ba".repeat(32)}`;
const record = (over: Record<string, unknown> = {}) => ({
    endpoint: A,
    endpoint_canonical: A,
    outcome: "worked",
    reason: null,
    domain: null,
    settlement_tx: TX,
    network: "eip155:8453",
    payer: "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42",
    pay_to: PAYEE,
    amount: "1000",
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    paid_at: "2026-12-04T10:14:10.000Z",
    writer: "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42",
    line_id: `0x${"56".repeat(32)}`,
    written_at: "2026-12-04T10:25:22.000Z",
    payee_check: "probe",
    payee_checked_at: "2026-12-03T10:20:00.000Z",
    ...over,
});
const FEED = {
    schema: "arp.x402-outcomes/6",
    generated_at: "2026-12-05T09:00:00.000Z",
    records: [
        record(),
        // Paid in lower case, on B, a failure: one payee all the same.
        record({endpoint_canonical: B, pay_to: PAYEE.toLowerCase(), outcome: "failed", reason: "no-delivery", settlement_tx: `0x${"cc".repeat(32)}`, line_id: `0x${"57".repeat(32)}`, paid_at: "2026-12-05T08:00:00.000Z", payee_check: "unchecked", payee_checked_at: null}),
        // Another payee, and the same payee on another network: neither is this page's.
        record({pay_to: "0x000000000000000000000000000000000000dEaD", line_id: `0x${"58".repeat(32)}`}),
        record({network: "eip155:84532", line_id: `0x${"59".repeat(32)}`}),
    ],
    by_endpoint: {
        [A]: {records: 3, worked: 3, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0},
        [B]: {records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 1},
    },
    by_payee_network: "eip155:8453",
    by_payee: {[PAYEE]: {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 1, endpoints: [A]}},
    verified_by: ["0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9"],
};

function serve(body: unknown, status = 200) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), {status})));
}

afterEach(() => vi.unstubAllGlobals());

const at = (query: string) => renderWithProviders(<X402EndpointPage />, {route: {path: "/x402", at: `/x402${query}`}});

describe("the payee view, /x402?payee= (task 156, ADR 0208)", () => {
    it("shows the payee's counts, its endpoints and the records paid to it on its network, each with its transaction, line and payee check", async () => {
        serve(FEED);
        at(`?payee=${PAYEE.toLowerCase()}`);
        expect(await screen.findByRole("heading", {name: PAYEE})).toBeTruthy();
        // The address as the feed keys it, checksummed, whatever case it was given in.
        expect(screen.getByText(PAYEE)).toBeTruthy();
        const records = await screen.findByRole("region", {name: "Latest records"});
        const rows = within(records).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        expect(rows[0]?.textContent).toContain("failed · no-delivery");
        expect(rows[0]?.textContent).toContain("payee not checked");
        expect(rows[1]?.textContent).toContain("payee checked by the probe's reading, 3 Dec 2026");
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: `Payment transaction ${TX}`}).getAttribute("href")).toBe(`https://basescan.org/tx/${TX}`);
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: /The line/}).getAttribute("href")).toBe(`/check/wallet/${record().writer}`);
        expect(within(rows[0] as HTMLElement).getByRole("link", {name: `The endpoint ${B}`}).getAttribute("href")).toBe(`/x402?u=${encodeURIComponent(B)}`);
        // Only the endpoints whose reading named this payee, with the endpoint's own counts.
        const endpoints = screen.getByRole("region", {name: "Endpoints"});
        const listed = within(endpoints).getAllByRole("listitem");
        expect(listed).toHaveLength(1);
        expect(within(listed[0] as HTMLElement).getByRole("link", {name: A}).getAttribute("href")).toBe(`/x402?u=${encodeURIComponent(A)}`);
        expect(listed[0]?.textContent).toContain("3 records · 3 worked · 0 failed");
        const before = screen.getByRole("region", {name: "Before you pay"});
        expect(before.textContent).toContain("1 paid call");
        expect(before.textContent).toContain("1 payee not checked");
        expect(screen.getByText(/on Base/)).toBeTruthy();
        expect(screen.getByRole("link", {name: `The address ${PAYEE} on the block explorer`}).getAttribute("href")).toBe(`https://basescan.org/address/${PAYEE}`);
        expect(screen.getByRole("link", {name: "What a record does not prove"}).getAttribute("href")).toBe("/docs/x402-feed#what-a-record-does-not-prove");
    });

    it("says an address the feed holds nothing for has no record yet, and how one appears", async () => {
        serve(FEED);
        at(`?payee=0x${"12".repeat(20)}`);
        expect(await screen.findByRole("heading", {name: "No record yet"})).toBeTruthy();
        expect(screen.getByRole("link", {name: /Pay an endpoint/}).getAttribute("href")).toBe("/start/x402");
        expect(screen.getByRole("region", {name: "Before you pay"}).textContent).toContain("no paid call written through ARP yet");
        expect(screen.queryByRole("region", {name: "Endpoints"})).toBeNull();
    });

    it("says what it takes when the value is not an address, and reads no feed", () => {
        const fetcher = vi.fn();
        vi.stubGlobal("fetch", fetcher);
        at("?payee=0x1234");
        expect(screen.getByText(/names no address/)).toBeTruthy();
        expect(screen.getByText("0x1234")).toBeTruthy();
        expect(fetcher).not.toHaveBeenCalled();
        at("?payee=");
        expect(screen.getByText("none named")).toBeTruthy();
    });

    it("says a feed that could not be read is not a no", async () => {
        serve({}, 503);
        at(`?payee=${PAYEE}`);
        expect(await screen.findByText(/could not be read/, {}, {timeout: 4000})).toBeTruthy();
    });
});

describe("refused attempts on the payee page (task 158, ADR 0210)", () => {
    const refused = (over: Record<string, unknown> = {}) => ({
        endpoint: A,
        endpoint_canonical: A,
        outcome: "failed",
        reason: "payment-refused",
        domain: null,
        payment: null,
        network: "eip155:8453",
        pay_to: PAYEE,
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        price: "1000",
        terms_at: "2026-12-05T07:59:00.000Z",
        writer: "0x00000000000000000000000000000000000000Aa",
        line_id: `0x${"71".repeat(32)}`,
        written_at: "2026-12-05T08:30:00.000Z",
        payee_check: "live",
        payee_checked_at: "2026-12-05T08:29:00.000Z",
        ...over,
    });

    it("lists only those whose payee a reading of the 402 named, on the payee's network, as by_payee counts them", async () => {
        serve({
            ...FEED,
            schema: "arp.x402-outcomes/7",
            refused_records: [
                refused(),
                refused({line_id: `0x${"72".repeat(32)}`, payee_check: "unchecked", payee_checked_at: null}),
                refused({line_id: `0x${"73".repeat(32)}`, network: "eip155:84532"}),
                refused({line_id: `0x${"74".repeat(32)}`, network: null, pay_to: null, asset: null, price: null, terms_at: null}),
            ],
            by_payee: {[PAYEE]: {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 1, refused: 1, endpoints: [A]}},
        });
        at(`?payee=${PAYEE}`);
        const section = await screen.findByRole("region", {name: "Refused attempts"});
        const rows = within(section).getAllByRole("listitem");
        expect(rows).toHaveLength(1);
        expect(rows[0]?.textContent).toContain("no payment");
        expect(within(rows[0] as HTMLElement).getByRole("link", {name: `The endpoint ${A}`}).getAttribute("href")).toBe(`/x402?u=${encodeURIComponent(A)}`);
        expect(screen.getByRole("region", {name: "Before you pay"}).textContent).toContain("1 refused, no payment");
        expect(within(screen.getByRole("region", {name: "Latest records"})).getAllByRole("listitem")).toHaveLength(2);
    });
});

describe("x402-endpoint service, by payee", () => {
    it("keys, links and selects as the feed does", () => {
        expect(x402PayeeOf(PAYEE.toLowerCase())).toBe(PAYEE);
        expect(x402PayeeOf(` ${PAYEE} `)).toBe(PAYEE);
        expect(x402PayeeOf("0x1234")).toBeNull();
        expect(x402PayeeOf(null)).toBeNull();
        expect(x402PayeePath(PAYEE)).toBe(`/x402?payee=${PAYEE}`);
        expect(x402AddressHref("eip155:84532", PAYEE)).toBe(`https://sepolia.basescan.org/address/${PAYEE}`);
        expect(x402AddressHref("eip155:1", PAYEE)).toBeNull();
        expect(x402PayeesOf(FEED)).toEqual({network: "eip155:8453", payees: new Set([PAYEE])});
        // A schema 5 feed has no by_payee: Base, and no payee to link.
        expect(x402PayeesOf({records: []})).toEqual({network: "eip155:8453", payees: new Set()});
        expect(x402PayeesOf(null)).toEqual({network: "eip155:8453", payees: new Set()});
        const old = x402PayeeView({...FEED, by_payee: undefined, by_payee_network: undefined}, PAYEE);
        expect(old.counts).toBeNull();
        expect(old.endpoints).toEqual([]);
        expect(old.records).toHaveLength(2);
        expect(x402PayeeView({...FEED, by_payee: {[PAYEE]: {records: 1, endpoints: "no"}}}, PAYEE).endpoints).toEqual([]);
        expect(() => x402PayeeView({records: "no"}, PAYEE)).toThrow("not an x402 outcomes feed");
    });
});

describe("the public record on the payee page (task 178)", () => {
    it("shows the resources the list names the payee for, their calls, no payer figure from the list, and the chain", async () => {
        const observed = {
            note: "n",
            listed: {source: "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources", read_at: "2026-12-22T15:00:00.000Z", payee: {resources: 3, calls_30d: 900, updated_at: null}},
            chain: {network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", pay_to: PAYEE, window_days: 7, from_block: "1", to_block: "2", transfers: 218, distinct_payers: 32, payers_more_than_once: 26, largest_payer_share: 0.064, volume: "1273000", read_at: "2026-12-22T15:05:00.000Z"},
        };
        const fetcher = vi.fn(async (input: RequestInfo | URL) =>
            String(input).startsWith("/x402/payee") ? new Response(JSON.stringify({payee: PAYEE, observed})) : new Response(JSON.stringify(FEED)),
        );
        vi.stubGlobal("fetch", fetcher);
        at(`?payee=${PAYEE}`);
        const card = await screen.findByRole("region", {name: "On the public record"});
        await within(card).findByText("900");
        expect(fetcher).toHaveBeenCalledWith(`/x402/payee?address=${PAYEE}`, {headers: {accept: "application/json"}});
        expect(card.textContent).toContain("resources?3");
        const listPart = card.textContent?.split("On Base")[0] ?? "";
        expect(listPart).not.toContain("paying wallets");
        expect(card.textContent).toContain("payments?218");
        expect(within(card).getByRole("button", {name: "What the public record is"})).toBeTruthy();
    });
});
