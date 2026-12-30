import {getAddress} from "viem";
import {describe, expect, it} from "vitest";

import {readFileSync} from "node:fs";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {assembleX402Feed, type X402Feed, type X402FeedRecord} from "../src/x402-feed.js";
import {x402Policy} from "../src/x402-payment.js";
import {
    declaredListFor,
    declaredSummary,
    declaredWalletLists,
    parseDeclaredWalletList,
    refreshDeclaredWalletLists,
    withDeclared,
    type DeclaredWalletList,
} from "../src/x402-declared.js";

const HEARTBEAT = "0x46f110b1ad8195ac1e59366149dfc39e3a88638b";
const SHOP = "0x2aeb8466f84057ba094b46f68ff79118ae9de344";
const STRANGER = "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42";

const raw = {
    seller: "APIbase",
    hosts: ["APIbase.pro"],
    source: "https://apibase.pro/policy/test-wallets.json",
    version: "2026-11-18.2",
    read_at: "2026-12-18",
    wallets: [
        {address: HEARTBEAT, label: "mcp-heartbeat", listed_since: "2026-10-06"},
        {address: SHOP, label: "team-shop"},
    ],
};

const list = parseDeclaredWalletList(raw) as DeclaredWalletList; // asserted in the first test

describe("parseDeclaredWalletList", () => {
    it("keeps a well-formed list, checksummed, hosts lowercased, a missing date as null", () => {
        expect(list).not.toBeNull();
        expect(list.hosts).toEqual(["apibase.pro"]);
        expect(list.wallets[0]).toEqual({address: getAddress(HEARTBEAT), label: "mcp-heartbeat", listed_since: "2026-10-06"});
        expect(list.wallets[1]?.listed_since).toBeNull();
        expect(parseDeclaredWalletList({...raw, version: undefined})?.version).toBeNull();
    });

    it.each([
        ["not an object", null],
        ["an array", []],
        ["no seller", {...raw, seller: ""}],
        ["no host", {...raw, hosts: []}],
        ["a blank host", {...raw, hosts: [""]}],
        ["a source not on https", {...raw, source: "http://apibase.pro/x.json"}],
        ["a read date not a day", {...raw, read_at: "yesterday"}],
        ["a version not a string", {...raw, version: 2}],
        ["wallets not a list", {...raw, wallets: {}}],
        ["a wallet with a bad address", {...raw, wallets: [{address: "0x12", label: "x"}]}],
        ["a wallet with no label", {...raw, wallets: [{address: HEARTBEAT}]}],
        ["a wallet whose date is not a string", {...raw, wallets: [{address: HEARTBEAT, label: "x", listed_since: 3}]}],
        ["a wallet that is not an object", {...raw, wallets: ["x"]}],
    ])("refuses %s, whole", (_why, value) => {
        expect(parseDeclaredWalletList(value)).toBeNull();
    });
});

describe("declaredListFor", () => {
    it("applies a list to its host and its subdomains, not to a host that only ends alike", () => {
        expect(declaredListFor("https://apibase.pro/api/x", [list])).toBe(list);
        expect(declaredListFor("https://mcp.APIBASE.pro/tool", [list])).toBe(list);
        expect(declaredListFor("https://notapibase.pro/x", [list])).toBeNull();
        expect(declaredListFor("https://api.onesource.io/x", [list])).toBeNull();
        expect(declaredListFor("not a url", [list])).toBeNull();
    });
});

describe("declaredSummary", () => {
    it("counts the payers and the volume on the seller's list, by label, and nothing for a listed wallet that never paid", () => {
        const summary = declaredSummary(
            [
                {payer: HEARTBEAT.toUpperCase().replace("0X", "0x"), amount: "1000"},
                {payer: HEARTBEAT, amount: "500"},
                {payer: STRANGER, amount: "2000"},
            ],
            list,
        );
        expect(summary).toEqual({
            seller: "APIbase",
            source: "https://apibase.pro/policy/test-wallets.json",
            version: "2026-11-18.2",
            read_at: "2026-12-18",
            wallets: 2,
            payers: 2,
            payers_declared: 1,
            volume: "3500",
            volume_declared: "1500",
            payers_by_label: {"mcp-heartbeat": 1},
        });
    });

    it("says zero, not nothing, when no payer is on the list", () => {
        const summary = declaredSummary([{payer: STRANGER, amount: "1"}], list);
        expect(summary.payers_declared).toBe(0);
        expect(summary.volume_declared).toBe("0");
        expect(summary.payers_by_label).toEqual({});
    });
});

describe("withDeclared and the feed", () => {
    const real = (JSON.parse(readFileSync(new URL("../../../apps/web/public/feeds/x402-outcomes.json", import.meta.url), "utf8")) as X402Feed).records[0] as X402FeedRecord; // the committed main feed holds one record
    const ENDPOINT = "https://mcp.apibase.pro/x402/tool";
    const ours = {...real, endpoint: ENDPOINT, endpoint_canonical: ENDPOINT, payer: getAddress(HEARTBEAT)};
    const unchecked = {...ours, line_id: `${real.line_id.slice(0, -1)}0` as X402FeedRecord["line_id"], payer: STRANGER, payee_check: "unchecked" as const};

    it("counts only the endpoint's records a reading confirmed, and is null with no list or no list for the host", () => {
        expect(withDeclared(ENDPOINT, [ours, unchecked], [list]).declared).toMatchObject({payers: 1, payers_declared: 1});
        expect(withDeclared(ENDPOINT, [ours], null)).toEqual({declared: null});
        expect(withDeclared(real.endpoint_canonical, [real], [list])).toEqual({declared: null});
    });

    it("puts declared on every by_endpoint summary, null where none is known, and leaves by_payee alone", () => {
        const feed = assembleX402Feed({
            records: [ours, real],
            generatedAt: "2026-12-18T00:00:00.000Z",
            trace: {chain: "eip155:13579", graphql: "https://testnet.intuition.sh/v1/graphql"},
            policy: x402Policy(X402_DEFAULT_NETWORKS),
            signedRequestsFrom: null,
            verifiedBy: null,
            declared: [list],
        });
        expect(feed.schema).toBe("arp.x402-outcomes/7");
        expect(feed.by_endpoint[ENDPOINT]?.declared).toMatchObject({seller: "APIbase", payers_declared: 1, payers_by_label: {"mcp-heartbeat": 1}});
        expect(feed.by_endpoint[real.endpoint_canonical]?.declared).toBeNull();
        expect(Object.values(feed.by_payee).every((summary) => !("declared" in summary))).toBe(true);
        expect(feed.note).toContain("declared counts the payers on the wallet list");
    });
});

describe("declaredWalletLists", () => {
    it("reads ARP's committed catalogue, every list whole", () => {
        const file: unknown = JSON.parse(readFileSync(new URL("../../../data/catalogue/x402-declared-wallets.json", import.meta.url), "utf8"));
        const lists = declaredWalletLists(file);
        expect(lists.map((one) => one.seller)).toContain("APIbase");
        expect(lists.every((one) => one.wallets.length > 0)).toBe(true);
    });

    it("throws on a file with no lists or a bad list, rather than serving half", () => {
        expect(() => declaredWalletLists({})).toThrow("holds no lists");
        expect(() => declaredWalletLists(null)).toThrow("holds no lists");
        expect(() => declaredWalletLists({lists: [raw, {seller: ""}]})).toThrow("list 1");
    });
});

describe("refreshDeclaredWalletLists", () => {
    const entry = {seller: "APIbase", hosts: ["APIbase.pro"], source: "https://apibase.pro/policy/test-wallets.json"};

    it("keeps ARP's seller and hosts, and takes the wallets and version from the source, read today", async () => {
        const lists = await refreshDeclaredWalletLists([entry], "2026-12-30", async () => Response.json({version: "v3", wallets: raw.wallets}));
        expect(lists).toEqual([parseDeclaredWalletList({...entry, version: "v3", read_at: "2026-12-30", wallets: raw.wallets})]);
    });

    it("throws on a source that does not answer or does not hold a list, so nothing is half refreshed", async () => {
        await expect(refreshDeclaredWalletLists([entry], "2026-12-30", async () => new Response("", {status: 500}))).rejects.toThrow("answered 500");
        await expect(refreshDeclaredWalletLists([entry], "2026-12-30", async () => Response.json(null))).rejects.toThrow("not a wallet list");
    });
});
