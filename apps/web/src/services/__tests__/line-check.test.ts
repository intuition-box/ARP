import type {AgentLines, PulseDeclaration, PulseUsage, StrictIdentityAtom} from "@arp-protocol/core";
import {describe, expect, it, vi} from "vitest";

import {
    lineCheckPath,
    lineCheckSubjectOf,
    loadLineCheck,
    verdictOf,
    WALLET_AGENT_LIMIT,
    type LineCheck,
    type LineCheckReads,
} from "../line-check";
import type {LineVocabulary} from "../landing-field";

const CHAIN = {graphqlUrl: "https://graph.test"};
const SPONSOR = "0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9";
const VOCABULARY: LineVocabulary = {
    rpcUrl: "https://rpc.test",
    chainId: 13579,
    multiVault: "0x0000000000000000000000000000000000000001",
    inContextOf: "0xctx",
    payers: [SPONSOR],
};
/** Not on ARP's list (it ends at 46), so its lines count. */
const AGENT_ATOM = "0xA47";
const WALLET = "0x1111111111111111111111111111111111111111";

const usage = (declarations: PulseDeclaration[] = []): PulseUsage => ({
    declarations,
    agents: 0,
    wallets: 0,
    byDomain: {},
    byOutcome: {},
    byReason: {},
    byOthers: [],
    truncated: false,
});

const declaration = (over: Partial<PulseDeclaration>): PulseDeclaration => ({
    tripleId: "0xline",
    agent: {atomId: AGENT_ATOM, label: "Agent 13579:47"},
    writer: SPONSOR,
    holders: [SPONSOR, WALLET],
    declaredAt: "2026-12-01T10:00:00+00:00",
    domains: [],
    outcomes: [],
    lines: [],
    ...over,
});

/** The agent's own lines: one with an outcome, and one bare use. */
const written: AgentLines = {
    usedBy: usage(),
    used: [
        {
            tool: {atomId: "0xpdf", label: "github.com/anthropics/skills?skill=pdf"},
            declaration: declaration({
                tripleId: "0xLINE",
                domains: ["documents"],
                lines: [{domain: "documents", outcome: "worked", reasons: [], form: "nested"}],
            }),
        },
        {
            tool: {atomId: "0xvideo", label: "video"},
            declaration: declaration({tripleId: "0xBARE", declaredAt: null}),
        },
    ],
    truncated: false,
};

function reads(over: Partial<LineCheckReads> = {}): LineCheckReads {
    return {
        getAgentLines: vi.fn(async () => written),
        hiddenAtomIds: vi.fn(async () => new Set<string>()),
        vocabularyIds: vi.fn(async () => ({hasOutcome: "0xout", because: "0xbecause"})),
        agentAtom: vi.fn(async (): Promise<StrictIdentityAtom> => ({status: "found", atom: AGENT_ATOM as never})), // a test atom id, not 32 bytes
        walletAgents: vi.fn(async () => ({agents: [{atomId: AGENT_ATOM, label: "Agent 13579:47"}], truncated: false})),
        agentRefForAtom: vi.fn(async () => ({chainId: 13579, tokenId: "47"})),
        ...over,
    };
}

const agent47 = {kind: "agent", chainId: 13579, tokenId: "47"} as const;

function readOf(check: LineCheck): Extract<LineCheck, {kind: "read"}> {
    if (check.kind !== "read") throw new Error(`expected a read, got ${check.kind}`);
    return check;
}

describe("lineCheckSubjectOf", () => {
    it("reads chain and token, either separator, and drops leading zeros", () => {
        expect(lineCheckSubjectOf(" 13579:47 ")).toEqual(agent47);
        expect(lineCheckSubjectOf("13579 / 047")).toEqual(agent47);
    });

    it("reads a wallet address in any case", () => {
        expect(lineCheckSubjectOf(WALLET.toUpperCase().replace("0X", "0x"))).toEqual({
            kind: "wallet",
            address: WALLET.toUpperCase().replace("0X", "0x"),
        });
    });

    it("refuses a bare number, a zero chain and anything else", () => {
        expect(lineCheckSubjectOf("47")).toBeNull();
        expect(lineCheckSubjectOf("0:47")).toBeNull();
        expect(lineCheckSubjectOf("pdf")).toBeNull();
        expect(lineCheckSubjectOf("0x1234")).toBeNull();
    });
});

describe("lineCheckPath", () => {
    it("puts the agent or the wallet in the path", () => {
        expect(lineCheckPath(agent47)).toBe("/check/13579/47");
        expect(lineCheckPath({kind: "wallet", address: "0xABC"})).toBe("/check/wallet/0xabc");
    });
});

describe("loadLineCheck for an agent", () => {
    it("lists its lines, counts the one with an outcome, and links each to its row", async () => {
        const r = reads();
        const check = await loadLineCheck(agent47, CHAIN, VOCABULARY, "0xREG", r);
        expect(r.agentAtom).toHaveBeenCalledWith({chainId: 13579, tokenId: "47", registry: "0xREG"}, CHAIN.graphqlUrl);
        expect(check).toMatchObject({
            kind: "read",
            truncated: false,
            agents: [
                {
                    name: "Agent 13579:47",
                    isTest: false,
                    lines: [
                        {
                            skillAtomId: "0xpdf",
                            text: "documents · task done",
                            hasOutcome: true,
                            declaredAt: "2026-12-01T10:00:00+00:00",
                            href: "/agent/13579/47#line-0xline",
                        },
                        {skillAtomId: "0xvideo", text: null, hasOutcome: false, declaredAt: null},
                    ],
                },
            ],
        });
        expect(verdictOf(check)).toBe("yes");
    });

    it("asks without a registry on a chain ARP has none", async () => {
        const r = reads();
        await loadLineCheck({kind: "agent", chainId: 8453, tokenId: "2"}, CHAIN, VOCABULARY, undefined, r);
        expect(r.agentAtom).toHaveBeenCalledWith({chainId: 8453, tokenId: "2"}, CHAIN.graphqlUrl);
    });

    it("never reads one of ARP's test agents", async () => {
        const r = reads();
        const check = await loadLineCheck({kind: "agent", chainId: 13579, tokenId: "46"}, CHAIN, VOCABULARY, undefined, r);
        expect(check).toEqual({kind: "test"});
        expect(verdictOf(check)).toBe("test");
        expect(r.agentAtom).not.toHaveBeenCalled();
    });

    it("reads an atom that claims to be a test agent as ARP's", async () => {
        const check = await loadLineCheck(agent47, CHAIN, VOCABULARY, undefined, reads({
            hiddenAtomIds: async () => new Set([AGENT_ATOM.toLowerCase()]),
        }));
        expect(check).toEqual({kind: "test"});
    });

    it("says no when the agent has no atom, or several", async () => {
        const none = await loadLineCheck(agent47, CHAIN, VOCABULARY, undefined, reads({agentAtom: async () => ({status: "none"})}));
        expect(none).toEqual({kind: "no-atom"});
        expect(verdictOf(none)).toBe("no");
        const several = await loadLineCheck(agent47, CHAIN, VOCABULARY, undefined, reads({
            agentAtom: async () => ({status: "ambiguous", reason: "two atoms"}),
        }));
        expect(several).toEqual({kind: "ambiguous", reason: "two atoms"});
        expect(verdictOf(several)).toBe("no");
    });

    it("says no when every use was written without an outcome", async () => {
        const check = await loadLineCheck(agent47, CHAIN, VOCABULARY, undefined, reads({
            getAgentLines: async () => ({...written, used: written.used.slice(1)}),
        }));
        expect(verdictOf(check)).toBe("no");
    });
});

describe("loadLineCheck for a wallet", () => {
    it("reads the lines of each agent the wallet stands behind", async () => {
        const r = reads();
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, r);
        expect(r.walletAgents).toHaveBeenCalledWith(WALLET, {graphqlUrl: CHAIN.graphqlUrl});
        expect(verdictOf(check)).toBe("yes");
    });

    it("marks a test agent among them and does not read its lines", async () => {
        const r = reads({
            walletAgents: async () => ({
                agents: [
                    {atomId: "0xT", label: "Agent 13579:3"},
                    {atomId: "0xC", label: null},
                    {atomId: "0xN", label: null},
                ],
                truncated: false,
            }),
            hiddenAtomIds: async () => new Set(["0xc"]),
            agentRefForAtom: async (atomId) => (atomId === "0xT" ? {chainId: 13579, tokenId: "3"} : null),
        });
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, r);
        expect(check).toMatchObject({
            kind: "read",
            agents: [
                {atomId: "0xT", name: "Agent 13579:3", isTest: true, lines: []},
                {atomId: "0xC", name: "0xC", isTest: true, lines: []},
                {atomId: "0xN", name: "0xN", isTest: false, ref: null},
            ],
        });
        // The agent with no identity still counts, and its lines have no row to link to.
        expect(readOf(check).agents[2]?.lines[0]?.href).toBeNull();
        expect(r.getAgentLines).toHaveBeenCalledTimes(1);
        expect(verdictOf(check)).toBe("yes");
    });

    it("reads test when the wallet stands behind ARP's test agents only", async () => {
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, reads({
            agentRefForAtom: async () => ({chainId: 13579, tokenId: "46"}),
        }));
        expect(verdictOf(check)).toBe("test");
    });

    it("says no when the wallet stands behind nothing", async () => {
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, reads({
            walletAgents: async () => ({agents: [], truncated: false}),
        }));
        expect(check).toEqual({kind: "read", agents: [], truncated: false});
        expect(verdictOf(check)).toBe("no");
    });

    it("never reads ARP's own wallets or the sponsor's", async () => {
        for (const address of ["0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f", SPONSOR.toLowerCase()]) {
            const r = reads();
            expect(await loadLineCheck({kind: "wallet", address}, CHAIN, VOCABULARY, undefined, r)).toEqual({kind: "test"});
            expect(r.walletAgents).not.toHaveBeenCalled();
        }
    });

    it("stops past its limit and says the list is a floor", async () => {
        const agents = Array.from({length: WALLET_AGENT_LIMIT + 1}, (_, n) => ({atomId: `0x${n}`, label: null}));
        const r = reads({walletAgents: async () => ({agents, truncated: false})});
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, r);
        expect(check).toMatchObject({kind: "read", truncated: true});
        expect(readOf(check).agents).toHaveLength(WALLET_AGENT_LIMIT);
    });

    it("says the list is a floor when an agent's own read was cut", async () => {
        const check = await loadLineCheck({kind: "wallet", address: WALLET}, CHAIN, VOCABULARY, undefined, reads({
            getAgentLines: async () => ({...written, truncated: true}),
        }));
        expect(check).toMatchObject({kind: "read", truncated: true});
    });
});
