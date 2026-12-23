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
    for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
});

describe("writeLineHere on mainnet 1155", () => {
    it("refuses without ARP_SPONSOR, before any agent key is created", async () => {
        const home = mkdtempSync(join(tmpdir(), "arp-line-mainnet-"));
        for (const key of KEYS) delete process.env[key];
        Object.assign(process.env, {ARP_TARGET: "mainnet", ARP_HOME: home, ARP_NO_RECEIPTS: "1"});
        vi.resetModules();
        const {writeLineHere} = await import("../src/line.js");

        await expect(writeLineHere({toolUrl: "https://github.com/owner/repo", outcome: "worked"})).rejects.toThrow(
            "a line on mainnet goes through the 1155 sponsoring service: set ARP_SPONSOR to its URL",
        );
        expect(existsSync(join(home, "agent-key"))).toBe(false);
        expect(readdirSync(home)).toEqual([]);
    });
});
