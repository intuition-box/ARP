import type {getWalletLineAgents, StrictIdentityAtom} from "@arp-protocol/core";
import {isAddress, type Address} from "viem";

import {
    lineAnchor,
    lineText,
    loadAgentLines,
    type AgentLineRow,
    type AgentLinesReads,
} from "./agent-lines";
import type {LineVocabulary} from "./landing-field";
import {isHiddenAddress, isHiddenAgent} from "./test-identities";

/**
 * Check a line (task 146): has this agent written at least one line, and which. For a person, and for a
 * quest operator who wants a yes or a no they can link to.
 *
 * Every read is one the agent page already makes: the agent's atom, its lines (`loadAgentLines`), and for a
 * wallet the agents whose `uses` edges it stands behind. ARP's own test identities never pass: an agent on the
 * list, an atom that claims to be one, a listed wallet and a wallet that pays for lines all read as ARP's.
 */
export type LineCheckSubject =
    | {kind: "agent"; chainId: number; tokenId: string}
    | {kind: "wallet"; address: string};

/** `13579:47` or `13579/47`, or a wallet address. A bare number is refused: it names no chain. */
export function lineCheckSubjectOf(input: string): LineCheckSubject | null {
    const text = input.trim();
    const pair = /^(\d+)\s*[/:]\s*(\d+)$/.exec(text);
    if (pair !== null) {
        const chainId = Number(pair[1]);
        if (!Number.isSafeInteger(chainId) || chainId <= 0) return null;
        return {kind: "agent", chainId, tokenId: (pair[2] ?? "").replace(/^0+(?=\d)/, "")};
    }
    return isAddress(text, {strict: false}) ? {kind: "wallet", address: text} : null;
}

/** The page's path for a subject, so a check is a link. */
export function lineCheckPath(subject: LineCheckSubject): string {
    return subject.kind === "agent"
        ? `/check/${subject.chainId}/${subject.tokenId}`
        : `/check/wallet/${subject.address.toLowerCase()}`;
}

/** One line as the check lists it. */
export type CheckedLine = {
    tripleId: string;
    skillAtomId: string;
    skill: string;
    skillIsId: boolean;
    /** `presentation · task done`, as the agent page's loupe prints it; `null` when nothing was written on the use. */
    text: string | null;
    /** A line names an outcome; a bare `uses` is a declaration, not a line, and does not count. */
    hasOutcome: boolean;
    declaredAt: string | null;
    /** The line's row on the agent page, when the agent's chain and token id are known. */
    href: string | null;
};

export type CheckedAgent = {
    atomId: string;
    name: string;
    ref: {chainId: number; tokenId: string} | null;
    isTest: boolean;
    lines: CheckedLine[];
};

export type LineCheck =
    /** The subject itself is one of ARP's test agents or wallets. */
    | {kind: "test"}
    /** No atom on this graph claims the agent: nothing can have been written about it. */
    | {kind: "no-atom"}
    /** Several atoms claim it; picking one would let a stranger choose the answer. */
    | {kind: "ambiguous"; reason: string}
    | {kind: "read"; agents: CheckedAgent[]; truncated: boolean};

export type LineCheckVerdict = "yes" | "no" | "test";

/** Yes when an agent that is not ARP's wrote a line with an outcome. Only ARP's agents found: test. */
export function verdictOf(check: LineCheck): LineCheckVerdict {
    if (check.kind === "test") return "test";
    if (check.kind !== "read") return "no";
    if (check.agents.some((agent) => !agent.isTest && agent.lines.some((line) => line.hasOutcome))) return "yes";
    return check.agents.length > 0 && check.agents.every((agent) => agent.isTest) ? "test" : "no";
}

export type LineCheckReads = AgentLinesReads & {
    agentAtom: (
        agent: {chainId: number; tokenId: string; registry?: Address},
        graphqlUrl: string,
    ) => Promise<StrictIdentityAtom>;
    walletAgents: typeof getWalletLineAgents;
    agentRefForAtom: (atomId: string, graphqlUrl: string) => Promise<{chainId: number; tokenId: string} | null>;
};

/** A wallet can stand behind many agents' lines; past this many the check stops reading and says so. */
export const WALLET_AGENT_LIMIT = 10;

function checkedLines(rows: readonly AgentLineRow[], ref: {chainId: number; tokenId: string} | null): CheckedLine[] {
    return rows.map((row) => ({
        tripleId: row.tripleId,
        skillAtomId: row.atomId,
        skill: row.name,
        skillIsId: row.nameIsId,
        text: lineText(row.parts),
        hasOutcome: row.parts.some((part) => part.outcome !== null),
        declaredAt: row.declaredAt,
        href: ref === null ? null : `/agent/${ref.chainId}/${ref.tokenId}#${lineAnchor(row.tripleId)}`,
    }));
}

const agentName = (ref: {chainId: number; tokenId: string}) => `Agent ${ref.chainId}:${ref.tokenId}`;

export async function loadLineCheck(
    subject: LineCheckSubject,
    chain: {graphqlUrl: string},
    vocabulary: LineVocabulary,
    registry: Address | undefined,
    reads: LineCheckReads,
): Promise<LineCheck> {
    if (subject.kind === "agent") {
        const ref = {chainId: subject.chainId, tokenId: subject.tokenId};
        if (isHiddenAgent(ref)) return {kind: "test"};
        const atom = await reads.agentAtom(registry === undefined ? ref : {...ref, registry}, chain.graphqlUrl);
        if (atom.status === "none") return {kind: "no-atom"};
        if (atom.status === "ambiguous") return {kind: "ambiguous", reason: atom.reason};
        const hidden = await reads.hiddenAtomIds(chain.graphqlUrl);
        if (hidden.has(atom.atom.toLowerCase())) return {kind: "test"};
        const lines = await loadAgentLines(atom.atom, chain, vocabulary, reads);
        return {
            kind: "read",
            agents: [{atomId: atom.atom, name: agentName(ref), ref, isTest: false, lines: checkedLines(lines.used, ref)}],
            truncated: lines.truncated,
        };
    }

    const wallet = subject.address.toLowerCase();
    if (isHiddenAddress(wallet) || vocabulary.payers.some((payer) => payer.toLowerCase() === wallet)) {
        return {kind: "test"};
    }
    const [found, hidden] = await Promise.all([
        reads.walletAgents(subject.address, {graphqlUrl: chain.graphqlUrl}),
        reads.hiddenAtomIds(chain.graphqlUrl),
    ]);
    const read = found.agents.slice(0, WALLET_AGENT_LIMIT);
    let truncated = found.truncated || found.agents.length > read.length;
    const agents = await Promise.all(
        read.map(async (agent): Promise<CheckedAgent> => {
            const ref = await reads.agentRefForAtom(agent.atomId, chain.graphqlUrl);
            const name = ref === null ? (agent.label ?? agent.atomId) : agentName(ref);
            const isTest = hidden.has(agent.atomId.toLowerCase()) || (ref !== null && isHiddenAgent(ref));
            if (isTest) return {atomId: agent.atomId, name, ref, isTest, lines: []};
            const lines = await loadAgentLines(agent.atomId, chain, vocabulary, reads);
            truncated = truncated || lines.truncated;
            return {atomId: agent.atomId, name, ref, isTest, lines: checkedLines(lines.used, ref)};
        }),
    );
    return {kind: "read", agents, truncated};
}
