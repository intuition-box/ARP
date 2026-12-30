import {describe, expect, it} from "vitest";

import {readSkillLinesFeed, readSkillsOfUsesEdges, type SkillLinesReadConfig} from "../src/skill-lines-read.js";
import {VERSION} from "../src/sources/intuition/terms.js";

type Answer = (query: string, variables: Record<string, unknown>) => Record<string, unknown>;

const transportOf = (answer: Answer) => {
    const seen: {query: string; variables: Record<string, unknown>}[] = [];
    return {
        seen,
        transport: {
            async request(query: string, variables: Record<string, unknown>) {
                seen.push({query, variables});
                return answer(query, variables);
            },
        },
    };
};

const object = (term_id: string, label: string | null, data: string | null = null) => ({object: {term_id, label, data}, object_term: null});
const versioned = (term_id: string, label: string) => ({object: null, object_term: {triple: {predicate_id: VERSION.toUpperCase(), subject: {term_id, label, data: null}}}});

describe("readSkillsOfUsesEdges", () => {
    it("keeps each skill a uses edge names, by its label, through a version, or from its document when unresolved", async () => {
        const {transport} = transportOf(() => ({
            triples: [
                object("0xAA", "github.com/acme/kit?skill=cut"),
                object("0xaa", "github.com/acme/kit?skill=cut"),
                object("0xbb", "https://github.com/acme/kit"),
                versioned("0xcc", "github.com/acme/kit?skill=trim"),
                object("0xdd", "Unknown", "ipfs://doc"),
                object("0xee", "Unknown", null),
                {object: {label: "no id"}, object_term: null},
                "not a row",
            ],
        }));
        const tools = await readSkillsOfUsesEdges(transport, async (data) => (data === "ipfs://doc" ? "https://github.com/acme/kit?skill=fade" : null));
        expect(tools).toEqual([
            {atomId: "0xaa", url: "https://github.com/acme/kit?skill=cut"},
            {atomId: "0xcc", url: "https://github.com/acme/kit?skill=trim"},
            {atomId: "0xdd", url: "https://github.com/acme/kit?skill=fade"},
        ]);
    });

    it("reads every page of the edges", async () => {
        const full = Array.from({length: 250}, (_, index) => object(`0x${index.toString(16)}`, "github.com/a/b"));
        const {transport, seen} = transportOf((_query, variables) => ({triples: variables["o"] === 0 ? full : [object("0xfff", "github.com/a/b?skill=last")]}));
        expect(await readSkillsOfUsesEdges(transport, async () => null)).toEqual([{atomId: "0xfff", url: "https://github.com/a/b?skill=last"}]);
        expect(seen.map((one) => one.variables["o"])).toEqual([0, 250]);
    });

    it("reads an answer with no triples as none", async () => {
        const {transport} = transportOf(() => ({}));
        expect(await readSkillsOfUsesEdges(transport, async () => null)).toEqual([]);
    });
});

describe("readSkillLinesFeed", () => {
    const config = (transport: SkillLinesReadConfig["transport"], over: Partial<SkillLinesReadConfig> = {}): SkillLinesReadConfig => ({
        transport,
        graphqlUrl: "https://index.example/v1/graphql",
        chainId: 1155,
        inContextOf: "0x01",
        predicates: {hasOutcome: "0x02", because: "0x03", needs: "0x04", with: "0x05"},
        payers: ["0xS", "0xS"],
        testWallets: [],
        testAgents: {chainId: 13579, from: 1, to: 11},
        attestors: ["0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f"],
        generatedAt: "2026-12-30T16:00:00.000Z",
        readUrl: async () => null,
        ...over,
    });

    it("reads the edges, the usage, the tree, and names its chain and date; no account line asks for a request", async () => {
        let asked = 0;
        const {transport, seen} = transportOf((query) => (query.includes("object_term") ? {triples: [object("0xaa", "github.com/acme/kit?skill=cut")]} : {triples: [], positions: []}));
        const feed = await readSkillLinesFeed(config(transport, {lineRequest: async () => {
            asked += 1;
            return null;
        }}));
        expect(feed.skills).toEqual([]);
        expect(feed.generated_at).toBe("2026-12-30T16:00:00.000Z");
        expect(JSON.stringify(feed)).toContain("eip155:1155");
        expect(asked).toBe(0);
        expect(seen.some((one) => one.variables["who"] !== undefined)).toBe(true);
    });

    it("refuses to build a feed when the domain tree read was cut", async () => {
        const {transport} = transportOf((query, variables) =>
            query.includes("object_term")
                ? {triples: []}
                : {triples: [], positions: Array.from({length: Number(variables["limit"] ?? 0)}, () => ({shares: "1", term: {triple: null}}))},
        );
        await expect(readSkillLinesFeed(config(transport))).rejects.toThrow("domain tree read was cut");
    });
});
