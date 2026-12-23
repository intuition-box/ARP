import {renderHook, screen} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {hookProviders} from "../hooks/__tests__/hook-providers";
import {useX402Feed} from "../hooks/use-x402-feed";
import {x402FeedPathFor, X402_FEED_PATH} from "../services/x402-endpoint";
import {renderWithProviders} from "../test/render";

import {X402Watch} from "../components/onboarding/X402Steps";

import {X402EndpointPage} from "./X402EndpointPage";

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("the x402 feed on mainnet (ADR 0235)", () => {
    it("is served for testnet and for no other chain", () => {
        expect(x402FeedPathFor(13579)).toBe(X402_FEED_PATH);
        expect(x402FeedPathFor(1155)).toBeNull();
    });

    it("is not asked for on mainnet, and says so", () => {
        const fetchSpy = vi.fn();
        vi.stubGlobal("fetch", fetchSpy);
        const {result} = renderHook(() => useX402Feed(), {wrapper: hookProviders({isMainnet: true}).wrapper});
        expect(result.current.onChain).toBe(false);
        expect(result.current.fetchStatus).toBe("idle");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("keys the testnet feed by its chain", () => {
        vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
        const {client, wrapper} = hookProviders();
        renderHook(() => useX402Feed(), {wrapper});
        expect(client.getQueryCache().find({queryKey: ["x402-feed", 13579]})).toBeDefined();
    });

    it.each([
        ["the list", "/x402"],
        ["an endpoint", "/x402?u=https%3A%2F%2Fapi.example.com%2Fx"],
        ["a payee", "/x402?payee=0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9"],
    ])("%s page says mainnet has no feed rather than showing testnet's", (_name, at) => {
        vi.stubGlobal("fetch", vi.fn());
        renderWithProviders(<X402EndpointPage />, {mainnet: true, route: {path: "/x402", at}});
        expect(screen.getByRole("heading", {name: "No x402 feed on mainnet yet"})).toBeTruthy();
    });

    it("the try-it step says there is no feed on mainnet instead of reading forever", () => {
        vi.stubGlobal("fetch", vi.fn());
        renderWithProviders(<X402Watch address="0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9" />, {mainnet: true});
        expect(screen.getByText("No x402 feed on mainnet yet. Switch to testnet to see this payment.")).toBeTruthy();
        expect(screen.queryByText("reading the feed…")).toBeNull();
    });
});
