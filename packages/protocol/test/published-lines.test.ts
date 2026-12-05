import {describe, expect, it} from "vitest";

import {linesSentence, withoutTests} from "../src/failure-lines.js";
import {
    linePageUrl,
    publishedRowsOf,
    publishedRowText,
    publishedSentence,
    shownText,
    TELL_AT_MOST,
    toolNameOf,
    untold,
    type PublishedRow,
} from "../src/published-lines.js";
import type {PulseDeclaration, PulseUsage} from "../src/pulse-usage.js";

const row = (at: string, extra: Partial<PublishedRow> = {}): PublishedRow => ({
    at,
    skill: "clip",
    toolUrl: "https://github.com/a/b?skill=clip",
    outcome: "worked",
    url: "https://arp.intuition.box/agent/13579/52",
    shown: false,
    ...extra,
});

describe("linePageUrl and toolNameOf", () => {
    it("names the agent's page on the site, and a tool by the name a person knows", () => {
        expect(linePageUrl(13579, "52")).toBe("https://arp.intuition.box/agent/13579/52");
        expect(linePageUrl(13579, "7", "http://localhost:5173/")).toBe("http://localhost:5173/agent/13579/7");
        expect(toolNameOf("https://github.com/a/b?skill=clip")).toBe("clip");
        expect(toolNameOf("https://mcp.example.com/mcp")).toBe("mcp.example.com/mcp");
    });
});

describe("the share log's published rows", () => {
    it("reads published rows and skips summaries, broken lines and rows that are not pages", () => {
        const log = [
            JSON.stringify({at: "x", sent: 1, failed: 0}),
            "{broken",
            "",
            publishedRowText(row("2026-12-04T09:00:00.000Z")).trim(),
            JSON.stringify({...row("y"), url: "javascript:alert(1)"}),
            JSON.stringify({...row("z"), outcome: "unsure"}),
            "null",
        ].join("\n");
        expect(publishedRowsOf(log)).toEqual([row("2026-12-04T09:00:00.000Z")]);
        expect(publishedRowsOf(null)).toEqual([]);
    });

    it("leaves out rows shown or told, and tells at most a few at once", () => {
        const rows = Array.from({length: TELL_AT_MOST + 2}, (_, at) => row(`2026-12-04T09:00:0${at}.000Z`));
        const log = [row("2026-12-04T08:00:00.000Z", {shown: true}), ...rows].map(publishedRowText).join("");
        const first = untold(log, null);
        expect(first).toHaveLength(TELL_AT_MOST);
        const told = `${shownText(first, new Date("2026-12-04T10:00:00.000Z"))}{broken\n`;
        expect(untold(log, told)).toEqual(rows.slice(TELL_AT_MOST));
    });

    it("says one closed sentence per row, or nothing", () => {
        expect(publishedSentence([])).toBeNull();
        expect(publishedSentence([row("a")])).toContain('"Your result on clip is public: https://arp.intuition.box/agent/13579/52"');
    });
});

describe("withoutTests and the sentence's lead", () => {
    const declaration = (writer: string, label: string | null): PulseDeclaration => ({
        tripleId: `0x${writer}`,
        agent: {atomId: `0xagent${writer}`, label},
        writer,
        declaredAt: null,
        domains: [],
        outcomes: ["worked"],
        lines: [{domain: null, outcome: "worked", reasons: [], form: "sibling"}],
    });
    const usage: PulseUsage = {
        declarations: [
            declaration("0xA", null),
            declaration("0xOURS", null),
            declaration("0xB", "Agent 13579:12"),
            declaration("0xC", "Agent 13579:99"),
            declaration("0xD", "Agent 8453:12"),
        ],
        agents: 5,
        wallets: 5,
        byDomain: {},
        byOutcome: {},
        byReason: {},
        byOthers: [],
        truncated: false,
    };
    const tests = {wallets: ["0xours"], chainId: 13579, agents: {from: 1, to: 46}};

    it("drops ARP's wallets and test agents on their chain, and keeps everyone else", () => {
        expect(withoutTests(usage, tests)?.declarations.map((row) => row.writer)).toEqual(["0xA", "0xC", "0xD"]);
        expect(withoutTests(null, tests)).toBeNull();
    });

    it("the lead replaces ARP's name when asked", () => {
        expect(linesSentence(withoutTests(usage, tests), "x", "here", "What agents wrote on")).toBe(
            "What agents wrote on x (here): 3 wallets wrote worked.",
        );
        expect(linesSentence(usage, "x", "here")).toMatch(/^ARP, lines agents wrote on x/);
    });

    it("keeps an agent shown inside the range, and still drops its neighbours (ADR 0207)", () => {
        const around: PulseUsage = {
            ...usage,
            declarations: [
                declaration("0xE", "Agent 13579:11"),
                declaration("0xF", "Agent 13579:12"),
                declaration("0xG", "Agent 13579:13"),
            ],
        };
        const shown = {...tests, agents: {from: 1, to: 46, shown: [{id: 12}]}};
        expect(withoutTests(around, shown)?.declarations.map((row) => row.writer)).toEqual(["0xF"]);
        expect(withoutTests(around, tests)?.declarations).toEqual([]);
    });
});
