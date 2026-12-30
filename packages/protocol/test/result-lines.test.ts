import {describe, expect, it} from "vitest";

import {aboutASkill, lineHolders, lineWriters, readResultLines, type ResultLine} from "../src/result-lines.js";

const OURS = "0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f";
const STRANGER = "0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42";
const PAID = "0x28D99C806850024a753E9604554D5279f1baF284";

const transportOf = (answer: (query: string, variables: Record<string, unknown>) => Record<string, unknown>) => {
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

describe("lineWriters", () => {
    it("counts creators and holders over every page, ours told apart", async () => {
        const page = Array.from({length: 250}, () => ({creator_id: OURS, positions: [{account_id: OURS}]}));
        const {transport, seen} = transportOf((_query, variables) => ({
            triples: variables["o"] === 0 ? page : [{creator_id: STRANGER, positions: [{account_id: STRANGER}, {account_id: PAID}]}, {creator_id: STRANGER, positions: []}],
        }));
        expect(await lineWriters(transport, "0xp", new Set([OURS.toLowerCase()]))).toEqual({total: 252, ours: 250, others: 2, otherWallets: 1, holdersOutsideOurs: 2});
        expect(seen.map((one) => one.variables["o"])).toEqual([0, 250]);
    });

    it("throws on an answer that holds no triples", async () => {
        const {transport} = transportOf(() => ({}));
        await expect(lineWriters(transport, "0xp", new Set())).rejects.toThrow("no triples");
    });
});

const node = (term_id: string, predicate: string, subject: string, object: string, parent: unknown = null) => ({
    term_id,
    predicate: {label: predicate},
    subject: {label: subject},
    object: {label: object},
    subject_term: {triple: parent},
});

describe("readResultLines", () => {
    const uses = node("0xt1", "uses", "Agent 13579:3", "github.com/a/b?skill=c");
    const context = node("0xt2", "in context of", "", "video", uses);
    const row = (term_id: string, parent: unknown, outcome: string) => ({
        ...node(term_id, "has outcome", "", outcome, parent),
        transaction_hash: `0x${term_id}`,
        created_at: "2026-12-30T10:00:00+00:00",
        creator_id: OURS,
        positions: [{account_id: PAID}],
    });

    it("walks each line back to its uses edge, through its domain when it names one, and on to its reason", async () => {
        const {transport} = transportOf((_query, variables) =>
            "s" in variables ? {triples: [{term_id: "0xt4", subject_id: "0xa", object: {label: "missing-key"}}]} : {triples: [row("0xa", context, "failed"), row("0xb", uses, "worked")]},
        );
        const lines = await readResultLines(transport, {hasOutcome: "0xh", because: "0xc"});
        expect(lines[0]).toEqual({
            termId: "0xa",
            transaction: "0x0xa",
            at: "2026-12-30T10:00:00+00:00",
            creator: OURS,
            outcome: "failed",
            usesTerm: "0xt1",
            agent: "Agent 13579:3",
            tool: "github.com/a/b?skill=c",
            domainTerm: "0xt2",
            domain: "video",
            reasonTerm: "0xt4",
            reason: "missing-key",
            holders: [PAID],
        });
        expect(lines[1]).toMatchObject({termId: "0xb", outcome: "worked", usesTerm: "0xt1", domainTerm: null, domain: null, reasonTerm: null, reason: null});
    });

    it("asks for no reasons when there is no line, and reads a line with nothing above it as about nothing", async () => {
        const empty = transportOf(() => ({triples: []}));
        expect(await readResultLines(empty.transport, {hasOutcome: "0xh", because: "0xc"})).toEqual([]);
        expect(empty.seen).toHaveLength(1);
        const bare = transportOf(() => ({triples: [{...row("0xz", null, ""), object: null, subject_term: null}]}));
        expect((await readResultLines(bare.transport, {hasOutcome: "0xh", because: "0xc"}))[0]).toMatchObject({outcome: "", usesTerm: null, agent: null, tool: null});
    });
});

describe("lineHolders", () => {
    const line = (holders: string[]): ResultLine => ({
        termId: "0xa",
        transaction: "0x1",
        at: "",
        creator: OURS,
        outcome: "worked",
        usesTerm: null,
        agent: null,
        tool: null,
        domainTerm: null,
        domain: null,
        reasonTerm: null,
        reason: null,
        holders,
    });

    it("tells a holder ours paid for from one nobody of ours did", async () => {
        const {transport, seen} = transportOf(() => ({deposits: [{receiver_id: PAID.toLowerCase()}]}));
        expect(await lineHolders(transport, [line([OURS, PAID, STRANGER.toLowerCase()])], [OURS])).toEqual({paidByUs: [PAID], independent: [STRANGER.toLowerCase()]});
        expect(seen[0]?.variables["r"]).toEqual([PAID, STRANGER]);
    });

    it("asks nothing when every holder is ours", async () => {
        const {transport, seen} = transportOf(() => ({}));
        expect(await lineHolders(transport, [line([OURS])], [OURS])).toEqual({paidByUs: [], independent: []});
        expect(seen).toHaveLength(0);
    });
});

describe("aboutASkill", () => {
    it("is true of a tool label that names a skill, and of nothing else", () => {
        const base = {termId: "", transaction: "", at: "", creator: "", outcome: "", usesTerm: null, agent: null, domainTerm: null, domain: null, reasonTerm: null, reason: null, holders: []};
        expect(aboutASkill({...base, tool: "github.com/a/b?skill=c"})).toBe(true);
        expect(aboutASkill({...base, tool: "github.com/a/b"})).toBe(false);
        expect(aboutASkill({...base, tool: null})).toBe(false);
    });
});
