import {describe, expect, it} from "vitest";

import {buildAgentSieveFeed, type AgentSieveRow} from "../src/agent-sieve-feed.js";
import type {GraphqlTransport} from "@arp-protocol/graphql";

import {buyerOfSubjectLabel} from "../src/sponsor/line.js";
import {getPulseUsage, type PulseDeclaration, type PulseUsage} from "../src/pulse-usage.js";
import type {KeptAccountRequest} from "../src/skill-line-requests.js";
import {buildSkillLinesFeed, SKILL_LINES_SCHEMA, type SkillLinesInput} from "../src/skill-lines-feed.js";
import {lineRequestTypedDataJson, type LineRequest} from "../src/sponsor/line.js";

const ATOM = "0xAA";
const ARP = "0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f";
const SPONSOR = "0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9";
const OTHER = "0x2222222222222222222222222222222222222222";
const SIGNER = "0x3333333333333333333333333333333333333333";

const declaration = (writer: string, label: string | null, rest: Partial<PulseDeclaration> = {}): PulseDeclaration => ({
    tripleId: "0x01",
    agent: {atomId: "0xagent", label},
    writer,
    declaredAt: "2026-11-09T20:00:00.000Z",
    domains: [],
    outcomes: [],
    lines: [],
    ...rest,
});

const usage = (declarations: PulseDeclaration[], truncated = false): PulseUsage => ({
    declarations,
    agents: 1,
    wallets: 1,
    byDomain: {},
    byOutcome: {},
    byReason: {},
    byOthers: [],
    truncated,
});

const input = (declarations: PulseDeclaration[], extra: Partial<SkillLinesInput> = {}): SkillLinesInput => ({
    tools: [{atomId: ATOM, url: "https://github.com/anthropics/skills?skill=pptx"}],
    usage: new Map([[ATOM.toLowerCase(), usage(declarations)]]),
    domains: new Set(["tool", "presentation"]),
    arpWallets: [ARP],
    payers: [SPONSOR],
    testAgents: {chainId: 13579, from: 1, to: 38},
    trace: {chain: "eip155:13579", graphql: "https://testnet.intuition.sh/v1/graphql"},
    generatedAt: "2026-11-10T00:00:00.000Z",
    ...extra,
});

describe("buildSkillLinesFeed", () => {
    it("writes one record per line, with outcome, reasons, needs and with", () => {
        const feed = buildSkillLinesFeed(
            input([
                declaration(OTHER, "Agent 8453:2340", {
                    lines: [
                        {domain: "presentation", outcome: "failed", reasons: ["missing-program"], form: "nested", needs: ["libreoffice"]},
                        {domain: "presentation", outcome: "worked", reasons: [], form: "nested", with: ["python3"]},
                    ],
                }),
            ]),
        );
        expect(feed.schema).toBe(SKILL_LINES_SCHEMA);
        const [skill] = feed.skills;
        expect(skill?.repo).toBe("anthropics/skills");
        expect(skill?.skill).toBe("pptx");
        expect(skill?.lines).toHaveLength(2);
        expect(skill?.lines[0]).toMatchObject({writer: OTHER, agent: "Agent 8453:2340", domain: "presentation", outcome: "failed", needs: ["libreoffice"], arp_test: false});
        expect(skill?.by_outcome).toEqual({failed: 1, worked: 1});
        expect(skill?.by_need).toEqual({libreoffice: 1});
        expect(skill?.by_with).toEqual({python3: 1});
        expect(skill?.wallets_outside_arp).toBe(1);
    });

    it("marks ARP's own wallets and test identities as arp_test", () => {
        const feed = buildSkillLinesFeed(input([declaration(ARP.toLowerCase(), "Agent 8453:1"), declaration(OTHER, "Agent 13579:12")]));
        const lines = feed.skills[0]?.lines ?? [];
        expect(lines.map((line) => line.arp_test)).toEqual([true, true]);
        expect(feed.skills[0]?.wallets).toBe(2);
        expect(feed.skills[0]?.wallets_outside_arp).toBe(0);
    });

    it("never carries free text: a domain outside the tree and a typed agent label become null", () => {
        const feed = buildSkillLinesFeed(
            input([declaration(OTHER, "my secret project notes", {domains: ["call me at 555"]})]),
        );
        const line = feed.skills[0]?.lines[0];
        expect(line).toMatchObject({agent: null, domain: null, outcome: null});
        expect(JSON.stringify(feed)).not.toContain("secret");
        expect(JSON.stringify(feed)).not.toContain("555");
        expect(feed.skipped.count).toBe(2);
    });

    it("leaves out a skill nobody wrote about, and a URL that is not a skill", () => {
        const feed = buildSkillLinesFeed(
            input([], {tools: [{atomId: ATOM, url: "https://github.com/a/b?skill=c"}, {atomId: "0xbb", url: "https://api.example.com/x402"}]}),
        );
        expect(feed.skills).toEqual([]);
        expect(feed.skipped.reasons).toEqual({"not a skill URL": 1});
    });

    it("does not mark an agent shown inside the range as arp_test, and still marks 11 and 13 (ADR 0207)", () => {
        const feed = buildSkillLinesFeed(
            input(
                [declaration(OTHER, "Agent 13579:11"), declaration(OTHER, "Agent 13579:12"), declaration(OTHER, "Agent 13579:13")],
                {testAgents: {chainId: 13579, from: 1, to: 46, shown: [{id: 12}]}},
            ),
        );
        expect(feed.skills[0]?.lines.map((line) => [line.agent, line.arp_test])).toEqual([
            ["Agent 13579:11", true],
            ["Agent 13579:12", false],
            ["Agent 13579:13", true],
        ]);
    });

    it("leaves out the row of a payer, which created the edge and said nothing", () => {
        const feed = buildSkillLinesFeed(input([declaration(SPONSOR, "Agent 13579:12")]));
        expect(feed.skills).toEqual([]);
        expect(feed.skipped.reasons).toEqual({"an edge a payer created, which says nothing": 1});
    });

    const LEVEL = `0x${"ab".repeat(32)}`;
    const kept = (over: Partial<LineRequest> = {}): KeptAccountRequest => {
        const request: LineRequest = {
            agent: OTHER,
            agentRegistry: "",
            agentId: "",
            tool: ATOM,
            domain: "",
            outcome: "worked",
            reason: "",
            payment: "",
            endpoint: "",
            need: "",
            payTo: "",
            asset: "",
            price: "",
            termsAt: 0,
            version: "",
            evidence: "",
            nonce: "0x01",
            expiresAt: 1,
            ...over,
        };
        return {signed: {typed_data: lineRequestTypedDataJson(request, 1155), signature: "0x5151"}, request};
    };

    it("names a wallet's own account line by its label, and counts no skip for it (task 201, ADR 0238)", () => {
        const label = `caip10:eip155:1155:${OTHER}`;
        const accountOf = (subject: string | null) => (subject === label ? OTHER : null);
        const line = {domain: null, outcome: "worked" as const, reasons: [], form: "sibling" as const, levels: [LEVEL]};
        const accountRequests = new Map([[LEVEL, kept()]]);
        const feed = buildSkillLinesFeed(input([declaration(OTHER, label, {lines: [line]})], {accountOf, accountRequests}));
        expect(feed.skills[0]?.lines[0]).toMatchObject({writer: OTHER, agent: null, account: label, outcome: "worked", arp_test: false});
        expect(feed.skills[0]?.lines[0]?.signed_request?.signature).toBe("0x5151");
        expect(feed.skipped.count).toBe(0);
        // Without the rule the label is no agent's and no account's, and counted.
        const without = buildSkillLinesFeed(input([declaration(OTHER, label, {lines: [line]})]));
        expect(without.skills[0]?.lines[0]).toMatchObject({agent: null, account: null});
        expect(without.skipped.reasons).toEqual({"agent label not of the form Agent <chain>:<id>, written null": 1});
    });

    it("lists an account line only beside a kept request that matches it (task 213, ADR 0244)", () => {
        const label = `caip10:eip155:1155:${OTHER}`;
        const accountOf = (subject: string | null) => (subject === label ? OTHER : null);
        const line = {domain: "video", outcome: "failed" as const, reasons: ["missing-key" as const], form: "nested" as const, levels: [LEVEL]};
        const build = (accountRequests?: ReadonlyMap<string, KeptAccountRequest>) =>
            buildSkillLinesFeed(input([declaration(OTHER, label, {lines: [line]})], {accountOf, domains: new Set(["video"]), ...(accountRequests === undefined ? {} : {accountRequests})}));
        const skippedOnly = {"an account line with no signed request that checks": 1};
        expect(build().skills).toEqual([]);
        expect(build().skipped.reasons).toEqual(skippedOnly);
        const wrongs: Partial<LineRequest>[] = [{outcome: "worked"}, {reason: "no-delivery"}, {domain: "audio"}, {agent: ARP}, {tool: "0xBB"}];
        for (const wrong of wrongs) {
            expect(build(new Map([[LEVEL, kept({outcome: "failed", reason: "missing-key", domain: "video", ...wrong})]])).skipped.reasons).toEqual(skippedOnly);
        }
        const right = build(new Map([[LEVEL, kept({outcome: "failed", reason: "missing-key", domain: "Video"})]]));
        expect(right.skills[0]?.lines[0]).toMatchObject({account: label, domain: "video", outcome: "failed"});
        expect(right.skipped.count).toBe(0);
    });

    it("does not look under the edge, and gives every other line none", () => {
        const label = `caip10:eip155:1155:${OTHER}`;
        const accountOf = (subject: string | null) => (subject === label ? OTHER : null);
        const line = {domain: null, outcome: "worked" as const, reasons: [], form: "sibling" as const};
        const feed = buildSkillLinesFeed(
            input([declaration(OTHER, label, {lines: [line]}), declaration(OTHER, "Agent 8453:7", {tripleId: "0x02", lines: [line]})], {
                accountOf,
                accountRequests: new Map([["0x01", kept()]]),
            }),
        );
        expect(feed.skills[0]?.lines.map((row) => row.signed_request?.signature ?? null)).toEqual([null]);
        expect(feed.skipped.reasons).toEqual({"an account line with no signed request that checks": 1});
    });

    it("keeps both of an account's lines when one sits on the edge and one on a domain, read through getPulseUsage", async () => {
        const label = `caip10:eip155:1155:${SIGNER}`;
        const accountOf = (subject: string | null) => buyerOfSubjectLabel(subject)?.payer ?? null;
        const edge = {term_id: "0xE", object_id: ATOM, creator_id: SPONSOR, created_at: null, subject: {term_id: "0xS", label}, positions: [{account_id: SPONSOR}]};
        const q = (subject: string, predicate: string, value: string) => ({term_id: `${subject}-${value}`, subject_id: subject, predicate_id: predicate, creator_id: SPONSOR, object: {label: value}, positions: [{account_id: SPONSOR}]});
        const rows = [q("0xE", "0xCTX", "video"), q("0xE-video", "0xOUT", "worked"), q("0xE", "0xOUT", "failed"), q("0xE-failed", "0xBEC", "timed-out")];
        const transport: GraphqlTransport = {request: async (query: string) => ({triples: query.includes("PulseUses") ? [edge] : rows})};
        const read = await getPulseUsage([ATOM], {graphqlUrl: "unused", inContextOf: "0xCTX", hasOutcome: "0xOUT", because: "0xBEC", payers: [SPONSOR], accountOf, levels: true, transport});
        const accountRequests = new Map([
            ["0xe-video-worked", kept({agent: SIGNER, domain: "video", outcome: "worked"})],
            ["0xe-failed", kept({agent: SIGNER, outcome: "failed", reason: "timed-out"})],
        ]);
        const feed = buildSkillLinesFeed({...input([]), usage: read, accountOf, accountRequests, domains: new Set(["video"])});
        expect(feed.skills[0]?.lines.map((row) => [row.domain, row.outcome, row.signed_request === null])).toEqual([
            ["video", "worked", false],
            ["video", "failed", false],
        ]);
        expect(feed.skipped.count).toBe(0);
    });

    it("gives no account to a stranger's line on an account atom: its writer is not that account", () => {
        const label = `caip10:eip155:1155:${OTHER}`;
        const accountOf = (subject: string | null) => (subject === label ? OTHER : null);
        const line = {domain: null, outcome: "failed" as const, reasons: [], form: "nested" as const};
        const feed = buildSkillLinesFeed(input([declaration(ARP, label, {lines: [line]})], {accountOf}));
        expect(feed.skills[0]?.lines[0]).toMatchObject({writer: ARP, agent: null, account: null});
        expect(feed.skipped.reasons).toEqual({"agent label not of the form Agent <chain>:<id>, written null": 1});
    });

    it("says when the read was cut", () => {
        const feed = buildSkillLinesFeed({...input([]), usage: new Map([[ATOM.toLowerCase(), usage([declaration(OTHER, null)], true)]])});
        expect(feed.truncated).toBe(true);
    });
});

const sieveRow = (tokenId: string, rung: number, extra: Partial<AgentSieveRow> = {}): AgentSieveRow => ({
    chainId: 8453,
    registry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
    tokenId,
    rung,
    couldNotSay: false,
    proofUrl: "https://example.com/mcp",
    kinds: ["mcp"],
    at: "2026-11-09T18:02:01.721Z",
    ...extra,
});

describe("buildAgentSieveFeed", () => {
    const build = (rows: AgentSieveRow[]) =>
        buildAgentSieveFeed({rows, checkedFrom: "a", checkedTo: "b", source: "data/x.jsonl", generatedAt: "2026-11-10T00:00:00.000Z"});

    it("keys each agent by chain, registry and token, highest rung first, and counts by rung", () => {
        const feed = build([sieveRow("10", 1, {proofUrl: null, kinds: []}), sieveRow("2", 4), sieveRow("3", 4)]);
        expect(feed.agents.map((agent) => agent.agent.split(":").at(-1))).toEqual(["2", "3", "10"]);
        expect(feed.agents[0]?.agent).toBe("eip155:8453:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432:2");
        expect(feed.by_chain).toEqual({"eip155:8453": {0: 0, 1: 1, 2: 0, 3: 0, 4: 2, 5: 0}});
    });

    it("keeps no text beside the URL: a malformed row is skipped, a non-URL proof and an unknown kind dropped", () => {
        const feed = build([sieveRow("x", 4), sieveRow("5", 9), sieveRow("6", 3, {proofUrl: "hello world", kinds: ["mcp", "free text"]})]);
        expect(feed.skipped.count).toBe(2);
        expect(feed.agents[0]).toMatchObject({proof_url: null, kinds: ["mcp"]});
    });
});
