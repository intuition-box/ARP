import {screen, within} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {renderWithProviders} from "../test/render";
import {x402Amount, x402CanonicalOf, x402EndpointParts, x402EndpointPath, x402EndpointsOf, x402EndpointView} from "../services/x402-endpoint";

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
        const before = screen.getByRole("region", {name: "Before you pay"});
        expect(before.textContent).toContain("2 paid calls · 1 worked · 1 failed, 1 with no delivery · 1 paying wallet · 1 payee not checked");
        expect(screen.getByRole("link", {name: "What a record does not prove"}).getAttribute("href")).toBe("/docs/x402-feed#what-a-record-does-not-prove");
        expect(screen.getByRole("region", {name: "Source"}).textContent).toContain("verified by 0x7793…7ec9");
    });

    it("lists what the endpoint offers to be paid through, by recipient, and marks an unkeyed one (task 170, ADR 0219)", async () => {
        const PAYEE = "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea";
        const OTHER = "0x19B8e99079A5558ff4460357b0a78e14a7F600B7";
        const offers = [
            {network: "eip155:8453", asset: record().asset, recipient: PAYEE, schemes: ["batch-settlement", "exact"], price: "1000", offered: true, keyed: true, payers: 1, volume: "1000"},
            {network: "eip155:8453", asset: record().asset, recipient: OTHER, schemes: ["exact"], price: "2000", offered: true, keyed: false, payers: 0, volume: "0"},
            {network: "eip155:8453", asset: record().asset, recipient: "0x000000000000000000000000000000000000dEaD", schemes: [], price: null, offered: false, keyed: true, payers: 1, volume: "5000"},
            {network: "eip155:8453", recipient: "broken"},
        ];
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], offers, offers_read_at: "2026-12-18T11:11:52.000Z", offers_unread: null}}});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "Paid through"});
        const rows = within(card).getAllByRole("listitem");
        expect(rows).toHaveLength(3);
        expect(rows[0]?.textContent).toContain("Base · batch-settlement · exact · 0.001 USDC");
        expect(rows[0]?.textContent).toContain("1 payer · 0.001 USDC");
        expect(rows[0]?.textContent).not.toContain("unkeyed");
        expect(within(rows[0] as HTMLElement).getByRole("link", {name: `Everything paid to ${PAYEE}`}).getAttribute("href")).toBe(`/x402?payee=${PAYEE}`);
        expect(rows[1]?.textContent).toContain("unkeyed");
        expect(rows[1]?.textContent).toContain("0 payers · 0 USDC");
        expect(within(rows[1] as HTMLElement).getByRole("link", {name: `The address ${OTHER} on the block explorer`}).getAttribute("href")).toBe(`https://basescan.org/address/${OTHER}`);
        expect(rows[2]?.textContent).toContain("not offered now");
        expect(card.textContent).toContain("read 18 Dec 2026");
        expect(card.textContent).not.toMatch(/fraud|fake|wash|scam/i);
        // Task 179: Before you pay quotes the first offer's price and payee, and says how many others there are.
        const before = screen.getByRole("region", {name: "Before you pay"});
        expect(before.textContent).toContain("0.001 USDC on Base · 1 more offer");
        expect(within(before).getByRole("link", {name: `Everything paid to ${PAYEE}`})).toBeTruthy();
        // The payee's check is the one a record paying that recipient carried.
        expect(before.textContent).toContain("checked by a live read, 4 Dec 2026");
    });

    it("says a recipient no checked record paid is not checked, whatever another payee's check says (task 179)", async () => {
        const OTHER = "0x19B8e99079A5558ff4460357b0a78e14a7F600B7";
        const offers = [{network: "eip155:8453", asset: record().asset, recipient: OTHER, schemes: ["exact"], price: "2000", offered: true, keyed: false, payers: 0, volume: "0"}];
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], offers, offers_read_at: "2026-12-18T11:11:52.000Z", offers_unread: null}}});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        await screen.findByRole("region", {name: "Paid through"});
        const before = screen.getByRole("region", {name: "Before you pay"});
        expect(before.textContent).toContain("0.002 USDC on Base");
        expect(before.textContent).toContain("0x19B8…00B7 ↗ · not checked");
        expect(before.textContent).toContain("2 paid calls through ARP, 1 worked");
        expect(screen.getByRole("heading", {level: 1}).textContent).toBe("/api/chain/block-number");
    });

    it("says why the offers were not read, says when none is an EVM offer, and shows nothing for a feed before them", async () => {
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], offers: null, offers_read_at: null, offers_unread: "the endpoint did not answer with a 402"}}});
        const first = at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect((await screen.findByRole("region", {name: "Paid through"})).textContent).toContain("not read · the endpoint did not answer with a 402");
        expect(screen.getByRole("region", {name: "Before you pay"}).textContent).toContain("Pricethe endpoint did not answer with a 402");
        first.unmount();
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], offers: [], offers_read_at: null, offers_unread: null}}});
        const second = at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "Paid through"});
        expect(card.textContent).toContain("no EVM offer");
        expect(card.textContent).not.toContain("read ");
        expect(screen.getByRole("region", {name: "Before you pay"}).textContent).toContain("Priceno EVM offer");
        second.unmount();
        serve(FEED);
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        await screen.findByRole("region", {name: "Latest records"});
        expect(screen.queryByRole("region", {name: "Paid through"})).toBeNull();
    });

    it("shows how many payers are on the seller's own wallet list, by label, with its source and date (task 171)", async () => {
        const declared = {
            seller: "APIbase",
            source: "https://apibase.pro/policy/test-wallets.json",
            version: "2026-11-18.2",
            read_at: "2026-12-18",
            wallets: 20,
            payers: 4,
            payers_declared: 3,
            volume: "4000",
            volume_declared: "3000",
            payers_by_label: {"team-shop": 1, "mcp-heartbeat": 2},
        };
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], declared}}});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "The seller's own wallets"});
        const text = card.textContent ?? "";
        expect(text).toContain("payers on the list3 of 4");
        expect(text).toContain("volume from the list75 %");
        expect(text.indexOf("mcp-heartbeat")).toBeLessThan(text.indexOf("team-shop"));
        expect(text).toContain("wallets listed20");
        expect(text).toContain("read 18 Dec 2026");
        expect(within(card).getByRole("link", {name: "APIbase's list of its own wallets"}).getAttribute("href")).toBe(declared.source);
        expect(text).not.toMatch(/fraud|fake|wash|scam/i);
    });

    it("shows no seller's-list card when the feed knows no list, or the list is not whole", async () => {
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], declared: null}}});
        const first = at(`?u=${encodeURIComponent(ENDPOINT)}`);
        await screen.findByRole("region", {name: "Latest records"});
        expect(screen.queryByRole("region", {name: "The seller's own wallets"})).toBeNull();
        first.unmount();
        serve({...FEED, by_endpoint: {[ENDPOINT]: {...FEED.by_endpoint[ENDPOINT], declared: {seller: "X", source: "http://x", read_at: "2026-12-18", volume: "1", volume_declared: "0"}}}});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        await screen.findByRole("region", {name: "Latest records"});
        expect(screen.queryByRole("region", {name: "The seller's own wallets"})).toBeNull();
    });

    it("says there is no record yet, and how one appears", async () => {
        serve({...FEED, records: [], by_endpoint: {}, by_payee: {}, verified_by: undefined});
        at(`?u=${encodeURIComponent("https://nobody.example.com/x")}`);
        expect(await screen.findByRole("heading", {name: "No record yet"})).toBeTruthy();
        expect(screen.getByRole("link", {name: /Pay an endpoint/}).getAttribute("href")).toBe("/start/x402");
        expect(screen.getByRole("region", {name: "Before you pay"}).textContent).toContain("no paid call written through ARP yet");
    });

    it("says a feed that could not be read is not a no, and a missing endpoint is not one", async () => {
        serve({}, 503);
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect(await screen.findByText(/could not be read/, {}, {timeout: 4000})).toBeTruthy();
        expect(screen.getByRole("button", {name: "Try again"})).toBeTruthy();
        vi.unstubAllGlobals();
        serve({nothing: true});
        at("?u=");
        expect(screen.getByText(/names no endpoint/)).toBeTruthy();
    });
});

describe("X402EndpointPage with nothing named: the list (the nav's x402 tab)", () => {
    const OTHER = "https://other.example.com/x";
    const LISTED = {
        ...FEED,
        by_endpoint: {
            [OTHER]: {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0, refused: 2},
            [ENDPOINT]: FEED.by_endpoint[ENDPOINT],
            "https://broken.example.com/": "not a summary",
            "https://root.example.com/": {records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 0},
        },
    };

    it("lists every endpoint the feed summarises, most paid calls first, each linked to its page", async () => {
        serve(LISTED);
        at("");
        const list = await screen.findByRole("list", {name: "x402 endpoints"});
        const rows = within(list).getAllByRole("listitem");
        expect(rows).toHaveLength(3);
        // A root path is titled by its host, printed once.
        expect(rows[2]?.textContent?.match(/root\.example\.com/g)).toHaveLength(1);
        expect(rows[0]?.textContent).toContain("/api/chain/block-number");
        expect(rows[0]?.textContent).toContain("2 paid calls · 1 worked · 1 failed · 1 paying wallet");
        expect(within(rows[0] as HTMLElement).getByRole("link").getAttribute("href")).toBe(x402EndpointPath(ENDPOINT));
        expect(rows[1]?.textContent).toContain("1 paid call · 1 worked · 0 failed · 2 refused · 1 paying wallet");
        expect(screen.getByRole("heading", {level: 1}).textContent).toBe("Endpoints");
    });

    it("sorts equal counts by URL, says how an endpoint appears when there is none, and that an unread feed is not a no", async () => {
        const summary = {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0};
        serve({...FEED, by_endpoint: {"https://b.example.com/y": summary, "https://a.example.com/y": summary, "https://c.example.com/y": summary}});
        at("");
        const rows = within(await screen.findByRole("list", {name: "x402 endpoints"})).getAllByRole("listitem");
        expect(rows.map((row) => row.textContent?.match(/[abc]\.example\.com/)?.[0])).toEqual(["a.example.com", "b.example.com", "c.example.com"]);
        vi.unstubAllGlobals();
        serve({...FEED, by_endpoint: {}});
        at("");
        expect(await screen.findByText("No endpoint yet")).toBeTruthy();
        expect(screen.getAllByRole("link", {name: /Pay an endpoint/}).at(-1)?.getAttribute("href")).toBe("/start/x402");
        vi.unstubAllGlobals();
        serve({nothing: true});
        at("");
        expect(await screen.findAllByText(/could not be read/)).toBeTruthy();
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
        const before = screen.getByRole("region", {name: "Before you pay"});
        expect(before.textContent).toContain("1 failed");
        expect(before.textContent).toContain("2 refused, no payment");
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

describe("X402EndpointPage, the public record (task 177)", () => {
    const PAYEE = "0x7284D41b5b852F2bd4c99bDf95043D84452d299C";
    const LISTED = {source: "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources", read_at: "2026-12-22T15:00:00.000Z", resource: {calls_30d: 1200, payers_30d: 40, updated_at: "2026-12-21T08:00:00.000Z", payees: []}};
    const CHAIN = {network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", pay_to: PAYEE, window_days: 7, from_block: "1", to_block: "2", transfers: 27184, distinct_payers: 249, payers_more_than_once: 120, largest_payer_share: 0.25, volume: "27184000", read_at: "2026-12-22T15:05:00.000Z"};
    function route(observed: unknown, status = 200) {
        vi.stubGlobal(
            "fetch",
            vi.fn(async (input: RequestInfo | URL) =>
                String(input).startsWith("/x402/endpoint")
                    ? new Response(JSON.stringify(observed === undefined ? {summary: null} : {summary: null, observed}), {status})
                    : new Response(JSON.stringify(FEED)),
            ),
        );
    }

    it("shows the list's figures and the chain's apart, each named, with its day", async () => {
        route({note: "n", listed: LISTED, chain: CHAIN});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "On the public record"});
        await within(card).findByText("1200");
        expect(card.textContent).toContain("Coinbase’s x402 list · 30 days");
        expect(card.textContent).toContain("paying wallets?40");
        expect(card.textContent).toContain("updated 21 Dec 2026 · read 22 Dec 2026");
        expect(card.textContent).toContain("On Base · 7 days");
        expect(card.textContent).toContain("payments?27184");
        expect(card.textContent).toContain("came back?120");
        expect(card.textContent).toContain("largest payer?25 %");
        expect(card.textContent).toContain("volume?27.184 USDC");
        expect(within(card).getByRole("link", {name: `The payee ${PAYEE} on the block explorer`}).getAttribute("href")).toBe(`https://basescan.org/address/${PAYEE}`);
    });

    it("says why a part is not read", async () => {
        route({note: "n", listed: null, listed_unread: "not on the list", chain: null, chain_unread: "no payee"});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "On the public record"});
        await within(card).findByText(/not on the list/);
        expect(card.textContent).toContain("The x402 list · 30 days");
        expect(card.textContent).not.toContain("Coinbase");
        expect(card.textContent).toContain("not read · no payee");
    });

    it("names a list read at another address by its host, and an unreadable address plainly", async () => {
        route({note: "n", listed: {...LISTED, source: "https://list.example.org/x402"}, chain: CHAIN});
        const first = at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect((await screen.findByText(/list\.example\.org · 30 days/)).tagName).toBe("H3");
        first.unmount();
        route({note: "n", listed: {...LISTED, source: "not an address"}, chain: CHAIN});
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        expect((await screen.findByText("The x402 list · 30 days")).tagName).toBe("H3");
    });

    it("says the service did not answer, and shows nothing for a service with no public record", async () => {
        route({}, 503);
        const first = at(`?u=${encodeURIComponent(ENDPOINT)}`);
        const card = await screen.findByRole("region", {name: "On the public record"});
        await within(card).findByText("not read · the service did not answer", {}, {timeout: 3000});
        first.unmount();
        route(undefined);
        at(`?u=${encodeURIComponent(ENDPOINT)}`);
        await screen.findByRole("region", {name: "Latest records"});
        await vi.waitFor(() => expect(screen.queryByRole("region", {name: "On the public record"})).toBeNull());
    });
});

describe("x402EndpointParts (task 179)", () => {
    it("takes the path and query as the title, the host apart, and the host when there is no path", () => {
        expect(x402EndpointParts("https://api.onesource.io/api/chain/block-number")).toEqual({host: "api.onesource.io", path: "/api/chain/block-number"});
        expect(x402EndpointParts("https://a.example.com/x?key=")).toEqual({host: "a.example.com", path: "/x?key="});
        expect(x402EndpointParts("https://a.example.com/")).toEqual({host: "a.example.com", path: "a.example.com"});
        expect(x402EndpointParts("not a url")).toEqual({host: "not a url", path: "not a url"});
    });
});
