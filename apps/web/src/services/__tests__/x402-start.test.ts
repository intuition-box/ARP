import type {ActivityEvent} from "@arp-protocol/core";
import {describe, expect, it, vi} from "vitest";

import {isStartProfile, START_PATHS} from "../../lib/start-paths";
import {stepsFor} from "../start-steps";
import {balanceOfData, BASE_USDC, isAddress, latestPaidBy, readUsdcBalance, usdcOf} from "../x402-start";

/** Task 154: the x402 path's steps and its two live readings. */

const ADDRESS = "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42";
const paid: ActivityEvent = {source: "session", at: "2026-12-05T10:00:00Z", session: "s", call: "c", kind: "mcp", name: "weather", ref: null, outcome: "paid_worked", ms: 4};

describe("the x402 path's steps", () => {
    it("is a path an address can name, and not a tile on the home page", () => {
        expect(isStartProfile("x402")).toBe(true);
        expect(START_PATHS.map((path) => path.profile)).not.toContain("x402");
    });

    it("ticks the payment when the hook saw a call settle, and nothing it cannot see", () => {
        const done = (events: ActivityEvent[]) =>
            Object.fromEntries(stepsFor("x402", {feed: "live", events}).map((step) => [step.id, step.done]));
        expect(done([])).toEqual({"x402-install": true, "x402-fund": null, "x402-pay": false, "x402-yes": null, "x402-watch": null});
        expect(done([paid])["x402-pay"]).toBe(true);
        expect(done([{...paid, outcome: "ok"}])["x402-pay"]).toBe(false);
        expect(stepsFor("x402", {feed: "off", events: [paid]}).find((step) => step.id === "x402-pay")?.done).toBeNull();
    });
});

describe("the x402 path's readings", () => {
    it("reads an address's USDC on Base with one eth_call", async () => {
        const fetcher = vi.fn(async () => Response.json({jsonrpc: "2.0", id: 1, result: `0x${(1_250_000).toString(16).padStart(64, "0")}`}));
        expect(await readUsdcBalance(ADDRESS, fetcher as unknown as typeof fetch)).toBe(1_250_000n);
        const body = JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as {params: [{to: string; data: string}]}; // this test's own call
        expect(body.params[0]).toEqual({to: BASE_USDC, data: balanceOfData(ADDRESS)});
        expect(balanceOfData(ADDRESS)).toBe(`0x70a08231${"0".repeat(24)}${ADDRESS.slice(2).toLowerCase()}`);
        expect(await readUsdcBalance(ADDRESS, (async () => Response.json({result: "0x"})) as unknown as typeof fetch)).toBe(0n);
        await expect(readUsdcBalance(ADDRESS, (async () => new Response("", {status: 429})) as unknown as typeof fetch)).rejects.toThrow("429");
        await expect(readUsdcBalance(ADDRESS, (async () => Response.json({error: {}})) as unknown as typeof fetch)).rejects.toThrow("no balance");
        expect(usdcOf(1_250_000n)).toBe("1.25");
        expect(usdcOf(3_000_000n)).toBe("3");
        expect(isAddress(` ${ADDRESS} `)).toBe(true);
        expect(isAddress("0x12")).toBe(false);
    });

    it("finds the latest record paid from the address, with its endpoint's page", () => {
        const feed = {
            records: [
                {payer: ADDRESS, endpoint_canonical: "https://api.example.com/a", paid_at: "2026-12-01T00:00:00Z", outcome: "worked"},
                {payer: ADDRESS.toLowerCase(), endpoint_canonical: "https://api.example.com/b", paid_at: "2026-12-04T00:00:00Z", outcome: "failed", reason: "no-delivery"},
                {payer: "0xother", endpoint_canonical: "https://api.example.com/c", paid_at: "2026-12-05T00:00:00Z", outcome: "worked"},
                null,
            ],
        };
        expect(latestPaidBy(feed, ADDRESS)).toEqual({
            endpoint: "https://api.example.com/b",
            outcome: "failed · no-delivery",
            paidAt: "2026-12-04T00:00:00Z",
            href: `/x402?u=${encodeURIComponent("https://api.example.com/b")}`,
        });
        expect(latestPaidBy({records: [{...feed.records[0], outcome: "failed"}]}, ADDRESS)?.outcome).toBe("failed");
        expect(latestPaidBy(feed, "0x0000000000000000000000000000000000000001")).toBeNull();
        expect(latestPaidBy({records: [{payer: ADDRESS, endpoint_canonical: "mailto:x", paid_at: "x"}]}, ADDRESS)).toBeNull();
        expect(latestPaidBy(null, ADDRESS)).toBeNull();
        expect(latestPaidBy({records: "no"}, ADDRESS)).toBeNull();
    });
});
