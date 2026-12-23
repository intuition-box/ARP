import {renderHook, screen, waitFor} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {hookProviders} from "../hooks/__tests__/hook-providers";
import {useX402Feed} from "../hooks/use-x402-feed";
import {x402FeedPathFor, X402_FEED_PATH, X402_MAINNET_FEED_PATH} from "../services/x402-endpoint";
import {renderWithProviders} from "../test/render";

import {X402Watch} from "../components/onboarding/X402Steps";
import {SourceCard} from "../components/x402/X402Parts";

import mainnetSnapshot from "../../public/feeds/x402-outcomes-1155.json";

import {X402EndpointPage} from "./X402EndpointPage";

/** The committed mainnet snapshot, built from 1155 by `build-x402-feed.ts --mainnet`. */
const MAINNET_SNAPSHOT: unknown = mainnetSnapshot;

afterEach(() => {
    vi.unstubAllGlobals();
});

function serving(body: unknown) {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(body), {status: 200}));
    vi.stubGlobal("fetch", fetchSpy);
    return fetchSpy;
}

describe("the x402 feed on each chain (ADR 0237)", () => {
    it("has its own address per chain", () => {
        expect(x402FeedPathFor(13579)).toBe(X402_FEED_PATH);
        expect(x402FeedPathFor(1155)).toBe(X402_MAINNET_FEED_PATH);
    });

    it("reads mainnet's feed on mainnet, keyed by its chain", async () => {
        const fetchSpy = serving(MAINNET_SNAPSHOT);
        const {client, wrapper} = hookProviders({isMainnet: true});
        const {result} = renderHook(() => useX402Feed(), {wrapper});
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(fetchSpy).toHaveBeenCalledWith(X402_MAINNET_FEED_PATH, expect.anything());
        expect(client.getQueryCache().find({queryKey: ["x402-feed", 1155]})).toBeDefined();
    });

    it("lists no endpoint on mainnet from its own empty feed", async () => {
        serving(MAINNET_SNAPSHOT);
        renderWithProviders(<X402EndpointPage />, {mainnet: true, route: {path: "/x402", at: "/x402"}});
        expect(await screen.findByRole("heading", {name: "No endpoint yet"})).toBeTruthy();
    });

    it("links the chain's own feed as a record's source", () => {
        renderWithProviders(<SourceCard generatedAt="2026-12-23T00:00:00Z" verifiedBy={null} />, {mainnet: true});
        expect(screen.getByRole("link", {name: "x402 outcomes feed"}).getAttribute("href")).toBe(X402_MAINNET_FEED_PATH);
    });

    it("the try-it step says its line is on testnet instead of reading mainnet's feed forever", () => {
        const fetchSpy = vi.fn();
        vi.stubGlobal("fetch", fetchSpy);
        renderWithProviders(<X402Watch address="0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9" />, {mainnet: true});
        expect(screen.getByText("This line is written on testnet. Switch to testnet to see this payment.")).toBeTruthy();
        expect(screen.queryByText("reading the feed…")).toBeNull();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("traces the committed mainnet snapshot to 1155", () => {
        expect(MAINNET_SNAPSHOT).toMatchObject({trace: {chain: "eip155:1155"}, records: []});
    });
});
