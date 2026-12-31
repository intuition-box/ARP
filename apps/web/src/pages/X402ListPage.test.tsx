import {fireEvent, screen, within} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {x402ListedPending, x402ListedTopView} from "../services/x402-listed";
import {renderWithProviders} from "../test/render";

import {X402EndpointPage} from "./X402EndpointPage";

const LISTED = {
    note: "…",
    network: "eip155:8453",
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    listed: {source: "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources", read_at: "2026-12-31T08:00:00.000Z"},
    endpoints: [
        {
            url: "https://www.api-xpay.com/x402/quote",
            calls_30d: 93741,
            payers_30d: 427,
            updated_at: null,
            pay_to: "0x589a2314a2E05F45e40C4823Da3Ba58D421dB3d8",
            chain: {
                network: "eip155:8453",
                asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                pay_to: "0x589a2314a2E05F45e40C4823Da3Ba58D421dB3d8",
                window_days: 30,
                from_block: "1",
                to_block: "2",
                transfers: 108359,
                distinct_payers: 37,
                payers_more_than_once: 30,
                largest_payer_share: 0.4,
                volume: "1000",
                read_at: "2026-12-31T08:43:39.653Z",
            },
        },
        {url: "https://second.example/x402", calls_30d: 500, payers_30d: 5, updated_at: null, pay_to: "0x0000000000000000000000000000000000000001", chain: null, chain_unread: "being read"},
        {url: "https://third.example/x402", calls_30d: 400, payers_30d: 4, updated_at: null, pay_to: "0x0000000000000000000000000000000000000002", chain: null, chain_unread: "the chain could not be read"},
        {url: 42},
    ],
};
const EMPTY_FEED = {schema: "arp.x402-outcomes/1", generated_at: "2026-12-31T00:00:00Z", records: [], by_endpoint: {}, by_payee: {}};

afterEach(() => {
    vi.unstubAllGlobals();
});

function serving(listed: unknown, status = 200) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) =>
            String(input).startsWith("/x402/listed") ? new Response(JSON.stringify(listed), {status}) : new Response(JSON.stringify(EMPTY_FEED), {status: 200}),
        ),
    );
}

describe("x402ListedTopView", () => {
    it("keeps the rows of the shape, and drops one that is not", () => {
        const view = x402ListedTopView(LISTED);
        if ("unread" in view) throw new Error("read");
        expect(view.rows.map((row) => row.canonical)).toEqual(["https://www.api-xpay.com/x402/quote", "https://second.example/x402", "https://third.example/x402"]);
        expect(view.rows[1]?.chain).toEqual({unread: "being read"});
        expect(x402ListedPending(view)).toBe(true);
    });

    it("says why when the list is not read", () => {
        expect(x402ListedTopView({listed: null, listed_unread: "being read"})).toEqual({unread: "being read"});
        expect(x402ListedTopView(null)).toEqual({unread: "not read"});
        expect(x402ListedPending({unread: "being read"})).toBe(true);
        expect(x402ListedPending({unread: "the list could not be read"})).toBe(false);
        expect(x402ListedPending(null)).toBe(false);
    });
});

describe("the /x402 list (task 230)", () => {
    it("shows the list's most called endpoints beside their payments on the chain, each linked to its page", async () => {
        serving(LISTED);
        renderWithProviders(<X402EndpointPage />, {mainnet: true, route: {path: "/x402", at: "/x402"}});
        const table = await screen.findByRole("table", {name: "Most called on Coinbase’s x402 list"});
        const rows = within(table).getAllByRole("row");
        const [, first, second] = rows;
        if (first === undefined || second === undefined) throw new Error("two rows");
        expect(within(first).getByText("93,741")).toBeTruthy();
        expect(within(first).getByText("108,359")).toBeTruthy();
        expect(within(first).getByText("37")).toBeTruthy();
        expect(within(first).getByRole("link").getAttribute("href")).toBe(`/x402?u=${encodeURIComponent("https://www.api-xpay.com/x402/quote")}`);
        expect(within(second).getByText("being read")).toBeTruthy();
        expect(within(table).getByText("not read · the chain could not be read")).toBeTruthy();
        expect(screen.getByText("30 days · list read 31 Dec 2026", {exact: false})).toBeTruthy();
        expect(screen.getByRole("heading", {name: "No endpoint yet"})).toBeTruthy();
    });

    it("says the list is not read, with why", async () => {
        serving({listed: null, listed_unread: "the list could not be read"});
        renderWithProviders(<X402EndpointPage />, {mainnet: true, route: {path: "/x402", at: "/x402"}});
        expect(await screen.findByText("not read · the list could not be read")).toBeTruthy();
    });

    it("opens the page of an endpoint pasted in the field, and refuses what is not a URL", async () => {
        serving(LISTED);
        renderWithProviders(<X402EndpointPage />, {mainnet: true, route: {path: "/x402", at: "/x402"}});
        const field = screen.getByLabelText("Check an endpoint");
        fireEvent.change(field, {target: {value: "not a url"}});
        fireEvent.click(screen.getByRole("button", {name: "Check"}));
        expect(await screen.findByText("Not an http or https URL.")).toBeTruthy();
        fireEvent.change(field, {target: {value: "https://www.api-xpay.com/x402/quote"}});
        fireEvent.click(screen.getByRole("button", {name: "Check"}));
        expect(await screen.findByRole("heading", {level: 1, name: /quote/})).toBeTruthy();
    });
});
