import {existsSync, mkdtempSync, readdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {afterEach, describe, expect, it, vi} from "vitest";

/**
 * `writeLineHere` on mainnet 1155 (task 195, ADR `0233`): the chain is read at load, so the module is
 * loaded fresh under `ARP_TARGET=mainnet`.
 */
const KEYS = ["ARP_TARGET", "ARP_HOME", "ARP_NO_RECEIPTS", "ARP_SPONSOR"] as const;
const saved = new Map(KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
    vi.doUnmock("../src/config.js");
    vi.unstubAllGlobals();
    for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
});

describe("writeLineHere on mainnet 1155", () => {
    it("refuses when neither ARP_SPONSOR nor the record names a sponsor, before any agent key is created", async () => {
        // Since task 205 (ADR 0241) the 1155 record names the hosted sponsor, so the refusal is reached through a
        // config that names none.
        const home = mkdtempSync(join(tmpdir(), "arp-line-mainnet-"));
        for (const key of KEYS) delete process.env[key];
        Object.assign(process.env, {ARP_TARGET: "mainnet", ARP_HOME: home, ARP_NO_RECEIPTS: "1"});
        vi.resetModules();
        vi.doMock("../src/config.js", async (actual) => ({...(await actual<typeof import("../src/config.js")>()), RECORD_SPONSOR_URL: null}));
        const {writeLineHere} = await import("../src/line.js");

        await expect(writeLineHere({toolUrl: "https://github.com/owner/repo", outcome: "worked"})).rejects.toThrow(
            "a line on mainnet goes through the 1155 sponsoring service: set ARP_SPONSOR to its URL",
        );
        expect(existsSync(join(home, "agent-key"))).toBe(false);
        expect(readdirSync(home)).toEqual([]);
    });

    it("writes through the record's hosted sponsor when ARP_SPONSOR is unset, and ARP_SPONSOR overrides it (task 205)", async () => {
        const asked: string[] = [];
        // A sponsor that refuses: only the URL a line is sent to is under test.
        vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
            asked.push(String(input));
            return Response.json({error: "refused in test"}, {status: 400});
        }));
        for (const sponsor of [undefined, "http://sponsor1155.test"]) {
            const home = mkdtempSync(join(tmpdir(), "arp-line-mainnet-"));
            for (const key of KEYS) delete process.env[key];
            Object.assign(process.env, {ARP_TARGET: "mainnet", ARP_HOME: home, ARP_NO_RECEIPTS: "1"}, sponsor === undefined ? {} : {ARP_SPONSOR: sponsor});
            vi.resetModules();
            const {writeLineHere} = await import("../src/line.js");
            await expect(writeLineHere({toolUrl: "https://github.com/owner/repo", outcome: "worked"})).rejects.toThrow();
        }
        expect(asked.length).toBeGreaterThan(0);
        const hosts = new Set(asked.map((url) => new URL(url).origin));
        expect([...hosts]).toEqual(["https://sponsor.arp.intuition.box", "http://sponsor1155.test"]);
    });
});
