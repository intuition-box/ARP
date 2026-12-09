import {readFileSync} from "node:fs";
import {join} from "node:path";

import {describe, expect, it} from "vitest";

import {
    PAYCHECK_NOTICE,
    paycheckNoticeText,
    type PaycheckEntry,
    paycheckCanonical,
    paycheckEntryFor,
    paycheckFindings,
    paycheckHash,
    paycheckKey,
    paycheckNetwork,
    paycheckPage,
    paycheckPayee,
    paycheckPrefix,
    paycheckRangeOf,
    paycheckRangeUrl,
    paycheckSentence,
} from "../src/paycheck.js";

// Recorded from `GET https://lumierepaycheck.org/v1/range/{prefix}` on 2026-12-06 (task 164).
const fixture = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8"));
const RANGE_CB5 = fixture("paycheck-range-cb5.2026-12-06.json");
const RANGE_3FA = fixture("paycheck-range-3fa.2026-12-06.json");

// A monitored endpoint in the `cb5` range: grade A, proceed, delivery verified, one Base quote.
const TAF = "https://2s.io/api/aviation/taf";
const TAF_PAYEE = "0x2b6D4988Db4723E6908Db86Ab2b8dFBc51FC32C5";

const entry = (over: Partial<PaycheckEntry> = {}): PaycheckEntry => ({
    hash: "a".repeat(64),
    grade: "C",
    verdict: "caution",
    score: 74,
    delivery: "unverified",
    payToMode: "fixed",
    quotes: [{network: "eip155:8453", payTo: "0xFe257Ef6Dc89F5b688aC52Ef3eb8648C629fA9C4", amount: "3000"}],
    declaredPayTo: null,
    ...over,
});

describe("paycheckCanonical", () => {
    it("follows PayCheck's own example", () => {
        expect(paycheckCanonical("https://API.example.com/v1/quote/?q=1")).toBe("https://api.example.com/v1/quote");
    });

    it("lowercases scheme and host, drops a default port, keeps another", () => {
        expect(paycheckCanonical("HTTPS://Api.Example.COM:443/A")).toBe("https://api.example.com/A");
        expect(paycheckCanonical("http://api.example.com:80/a")).toBe("http://api.example.com/a");
        expect(paycheckCanonical("https://api.example.com:8443/a")).toBe("https://api.example.com:8443/a");
    });

    it("drops the query, the fragment and credentials, and keeps www.", () => {
        expect(paycheckCanonical("https://user:pw@www.example.com/a?key=secret#top")).toBe("https://www.example.com/a");
    });

    it("drops trailing slashes except the root", () => {
        expect(paycheckCanonical("https://api.example.com/v1///")).toBe("https://api.example.com/v1");
        expect(paycheckCanonical("https://api.example.com/")).toBe("https://api.example.com/");
        expect(paycheckCanonical("https://api.example.com")).toBe("https://api.example.com/");
    });

    it("refuses what is not an http(s) URL", () => {
        expect(paycheckCanonical("ftp://example.com/a")).toBeNull();
        expect(paycheckCanonical("not a url")).toBeNull();
    });
});

describe("paycheckKey and the range", () => {
    it("hashes the canonical form, and the prefix is the hash's first 3 characters", async () => {
        const key = await paycheckKey(`${TAF}/?q=1`);
        expect(key).toEqual({canonical: TAF, hash: "cb53ab587f7d2343720db60bfa7681519bc03ac12c979b7d6f40bdffb9a8ecd4"});
        expect(paycheckPrefix(key!.hash)).toBe("cb5");
        expect(paycheckRangeUrl("cb5")).toBe("https://lumierepaycheck.org/v1/range/cb5");
        expect(paycheckRangeUrl("cb5", "http://127.0.0.1:9/")).toBe("http://127.0.0.1:9/v1/range/cb5");
        expect(await paycheckKey("mailto:a@b")).toBeNull();
        expect(await paycheckHash("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    });

    it("finds a monitored endpoint in a recorded range", async () => {
        const key = await paycheckKey(TAF);
        const entries = paycheckRangeOf(RANGE_CB5, "cb5");
        expect(entries?.length).toBe(59);
        const found = paycheckEntryFor(entries!, key!.hash);
        expect(found).toMatchObject({grade: "A", verdict: "proceed", delivery: "verified", payToMode: "fixed", declaredPayTo: null});
    });

    it("finds nothing for an endpoint not in the range", async () => {
        const entries = paycheckRangeOf(RANGE_3FA, "3fa");
        expect(entries?.length).toBe(50);
        expect(paycheckEntryFor(entries!, `3fa${"0".repeat(61)}`)).toBeNull();
    });

    it("refuses an answer that is not a range, or for another prefix, and drops malformed entries", () => {
        expect(paycheckRangeOf(null, "abc")).toBeNull();
        expect(paycheckRangeOf({entries: {}}, "abc")).toBeNull();
        expect(paycheckRangeOf({prefix: "abd", entries: []}, "abc")).toBeNull();
        const kept = paycheckRangeOf(
            {
                entries: [
                    {hash: `abc${"1".repeat(61)}`, grade: "B", verdict: "proceed", quotes: [{network: "base", payTo: "0x1", amount: 5}, {network: 1}], declaredPayTo: ["0x2", 3]},
                    {hash: `abd${"1".repeat(61)}`, grade: "B", verdict: "proceed"},
                    {hash: "short", grade: "B", verdict: "proceed"},
                    {hash: `abc${"2".repeat(61)}`, verdict: "proceed"},
                    "not an entry",
                ],
            },
            "abc",
        );
        expect(kept).toEqual([
            {
                hash: `abc${"1".repeat(61)}`,
                grade: "B",
                verdict: "proceed",
                score: null,
                delivery: "unverified",
                payToMode: "fixed",
                quotes: [{network: "base", payTo: "0x1", amount: "5"}],
                declaredPayTo: ["0x2"],
            },
        ]);
        expect(paycheckRangeOf({entries: [{hash: `abc${"1".repeat(61)}`, grade: "B", verdict: "x", quotes: [{network: "n", payTo: "p", amount: null}]}]}, "abc")?.[0]?.quotes).toEqual([
            {network: "n", payTo: "p", amount: ""},
        ]);
    });
});

describe("paycheckFindings and paycheckPayee", () => {
    it("fires nothing for the payee, network and price PayCheck has seen", () => {
        const one = entry();
        expect(paycheckFindings(one, {network: "eip155:8453", payTo: "0xfe257ef6dc89f5b688ac52ef3eb8648c629fa9c4", amount: "3000"})).toEqual([]);
        expect(paycheckPayee(one, {payTo: "0xFE257EF6DC89F5B688AC52EF3EB8648C629FA9C4"})).toBe("matches");
        expect(paycheckPayee(one, {})).toBeNull();
        expect(paycheckPayee(one, {payTo: ""})).toBeNull();
    });

    it("reads `base` as eip155:8453 on either side", () => {
        const older = entry({quotes: [{network: "base", payTo: "0xAA", amount: "100"}]});
        expect(paycheckFindings(older, {network: "eip155:8453", payTo: "0xaa", amount: "100"})).toEqual([]);
        expect(paycheckFindings(entry(), {network: "Base", payTo: "0xFe257Ef6Dc89F5b688aC52Ef3eb8648C629fA9C4"})).toEqual([]);
        expect(paycheckNetwork("base-sepolia")).toBe("eip155:84532");
        expect(paycheckNetwork(" solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp ")).toBe("solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp");
    });

    it("an avoid verdict", () => {
        expect(paycheckFindings(entry({verdict: "avoid", grade: "F"}))).toEqual([{rule: "avoid", grade: "F"}]);
    });

    it("a network the endpoint was never seen on, and then no payee or price comparison on it", () => {
        expect(paycheckFindings(entry(), {network: "eip155:137", payTo: "0xother", amount: "999999"})).toEqual([{rule: "network", network: "eip155:137"}]);
        expect(paycheckPayee(entry(), {network: "eip155:137", payTo: "0xother"})).toBe("none-seen");
    });

    it("a payee neither seen nor declared; a declared one passes", () => {
        expect(paycheckFindings(entry(), {payTo: "0x0000000000000000000000000000000000000001"})).toEqual([{rule: "payee"}]);
        const declared = entry({declaredPayTo: ["0x0000000000000000000000000000000000000001"]});
        expect(paycheckFindings(declared, {network: "eip155:8453", payTo: "0x0000000000000000000000000000000000000001"})).toEqual([]);
    });

    it("skips the payee rule for a seller that uses a new address per request", () => {
        const fresh = entry({payToMode: "per_request"});
        expect(paycheckFindings(fresh, {payTo: "0x0000000000000000000000000000000000000001"})).toEqual([]);
        expect(paycheckPayee(fresh, {payTo: "0x01"})).toBe("per-request");
    });

    it("compares a Solana address exactly and an EVM one without case", () => {
        const sol = entry({quotes: [{network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", payTo: "AbCdEf", amount: "10"}]});
        expect(paycheckPayee(sol, {network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", payTo: "AbCdEf"})).toBe("matches");
        expect(paycheckPayee(sol, {network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", payTo: "abcdef"})).toBe("differs");
    });

    it("a price above the highest seen, beyond 2%", () => {
        const two = entry({quotes: [{network: "eip155:8453", payTo: "0xa", amount: "1000"}, {network: "eip155:8453", payTo: "0xa", amount: "3000"}, {network: "eip155:8453", payTo: "0xa", amount: "0"}]});
        expect(paycheckFindings(two, {amount: "3060"})).toEqual([]);
        expect(paycheckFindings(two, {amount: "3061"})).toEqual([{rule: "price", amount: "3061", highest: "3000"}]);
        expect(paycheckFindings(two, {amount: "1.5"})).toEqual([]);
        expect(paycheckFindings(entry({quotes: [{network: "eip155:8453", payTo: "0xa", amount: "free"}]}), {amount: "5"})).toEqual([]);
    });
});

describe("paycheckSentence", () => {
    it("before the call: grade, verdict, delivery and the page, named as PayCheck's", async () => {
        const key = await paycheckKey(TAF);
        const found = paycheckEntryFor(paycheckRangeOf(RANGE_CB5, "cb5")!, key!.hash)!;
        expect(paycheckSentence(found, TAF)).toBe(
            "PayCheck (independent paid tests, lumierepaycheck.org) on https://2s.io/api/aviation/taf: grade A, proceed, delivery verified. " +
                "https://lumierepaycheck.org/e?url=https%3A%2F%2F2s.io%2Fapi%2Faviation%2Ftaf",
        );
    });

    it("after a 402: the payee comparison, and one attributed sentence per rule that fired", () => {
        expect(paycheckSentence(entry(), "https://a.example/x", {network: "eip155:8453", payTo: "0xfe257ef6dc89f5b688ac52ef3eb8648c629fa9c4"})).toContain(
            "grade C, caution, delivery unverified, payee matches.",
        );
        const said = paycheckSentence(entry(), "https://a.example/x", {network: "eip155:8453", payTo: TAF_PAYEE, amount: "9000"})!;
        expect(said).toContain("grade C, caution, delivery unverified.");
        expect(said).toContain("PayCheck: the payee asked for is not among the wallets PayCheck has seen or the seller has declared for this endpoint.");
        expect(said).toContain("PayCheck: the amount asked for, 9000, is above the highest price PayCheck has seen for this endpoint on that network, 3000 (atomic units).");
        expect(said).not.toMatch(/hijack|fraud|scam/i);
        expect(paycheckSentence(entry(), "https://a.example/x", {network: "eip155:1"})).toContain(
            "PayCheck: the network asked for, eip155:1, is not one PayCheck has seen this endpoint use.",
        );
        expect(paycheckSentence(entry({payToMode: "per_request"}), "https://a.example/x", {payTo: "0x1"})).toContain("the seller uses a new payee per request");
        expect(paycheckSentence(entry({quotes: []}), "https://a.example/x", {payTo: "0x1"})).toContain("no payee seen to compare");
    });

    it("an avoid verdict is in the head, said once", () => {
        const said = paycheckSentence(entry({verdict: "avoid", grade: "F"}), "https://a.example/x", {})!;
        expect(said).toContain("grade F, avoid, delivery unverified.");
        expect(said.match(/avoid/g)?.length).toBe(1);
    });

    it("nothing for insufficient_data or free", () => {
        expect(paycheckSentence(entry({verdict: "insufficient_data"}), "https://a.example/x")).toBeNull();
        expect(paycheckSentence(entry({verdict: "free"}), "https://a.example/x")).toBeNull();
    });

    it("the page and the notice", () => {
        expect(paycheckPage("https://a.example/x", "https://pc.example/")).toBe("https://pc.example/e?url=https%3A%2F%2Fa.example%2Fx");
        expect(JSON.parse(paycheckNoticeText("init", new Date("2026-12-06T00:00:00.000Z")))).toEqual({notice: "paycheck", via: "init", at: "2026-12-06T00:00:00.000Z"});
        expect(PAYCHECK_NOTICE).toBe(
            "ARP now also shows grades from Lumière PayCheck (lumierepaycheck.org) before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to it. Turn it off with ARP_PAYCHECK=off.",
        );
    });
});
