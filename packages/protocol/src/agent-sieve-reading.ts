/**
 * One walk of the 8004 sieve, as `scripts/measure/agent-sieve.ts` writes it, and the catalogue file the web app and the
 * MCP server bundle from it (task 87; moved here from `scripts/build/build-agent-sieve.ts` and the measurement by task
 * 224, ADR `0249`). The build took this row's type from a measurement script; now both take it from here.
 */
import type {Rung} from "./sieve.js";
import type {DocumentOutcome} from "./verify/types.js";

/** One agent as the walk read it. */
export type SieveRow = {
    chainId: number;
    registry: string;
    tokenId: string;
    name: string | null;
    at: string;
    rung: Rung;
    rungName: string;
    couldNotSay: boolean;
    anyLive: boolean;
    owner: string | null;
    document: DocumentOutcome;
    /** The request that proves the rung, as a curl a reader can paste. */
    proof: {url: string; code: string; curl: string} | null;
    endpoints: {name: string | null; protocol: string | null; url: string; status: string; code: string}[];
    emails: string[];
    feedback: {reviewers: number; sampled: number; fresh: number; other: number} | null;
    used: {lines: number; fromArp: number; fromOthers: number} | null;
};

/** A walk's rows, the last one per agent: a `--retry` appends rather than rewrites. */
export function latestSieveRows(jsonl: string): SieveRow[] {
    const latest = new Map<string, SieveRow>();
    for (const line of jsonl.split("\n")) {
        if (line.trim() === "") continue;
        const row = JSON.parse(line) as SieveRow; // a row agent-sieve.ts wrote
        latest.set(`${row.chainId}/${row.tokenId}`, row);
    }
    return [...latest.values()];
}

/** One agent in the catalogue file: its rung, whether a failure left it undecided, and the URL that proves it. */
export type AgentSieveCatalogueRow = {
    chainId: number;
    registry: string;
    tokenId: string;
    name: string | null;
    rung: Rung;
    couldNotSay: boolean;
    proofUrl: string | null;
    /** The protocols of the endpoints the walk confirmed and found alive. */
    kinds: string[];
    at: string;
};

/**
 * The catalogue file of one directory walk (`data/catalogue/agent-sieve-<chainId>.json`), highest rung first and by
 * name within a rung. `/agents` and `arp_find_agents` order by it, with its date.
 */
export function agentSieveCatalogue(rows: readonly SieveRow[], options: {source: string; directoryChainId: number; directoryChainName: string}) {
    const dates = rows.map((row) => row.at).sort();
    return {
        _note:
            `Every agent in ARP's directory on ${options.directoryChainName} ${options.directoryChainId} with the highest rung of the 8004 sieve it reached ` +
            "(packages/protocol/src/sieve.ts): 0 shell, 1 described, 2 declares an address, 3 answers, 4 speaks, 5 used. " +
            `Built by scripts/build/build-agent-sieve.ts from ${options.source}; do not edit by hand.`,
        directoryChainId: options.directoryChainId,
        source: options.source,
        checkedFrom: dates[0] ?? null,
        checkedTo: dates.at(-1) ?? null,
        agents: rows
            .map(
                (row): AgentSieveCatalogueRow => ({
                    chainId: row.chainId,
                    registry: row.registry,
                    tokenId: row.tokenId,
                    name: row.name,
                    rung: row.rung,
                    couldNotSay: row.couldNotSay,
                    proofUrl: row.proof?.url ?? null,
                    kinds: [...new Set(row.endpoints.filter((e) => e.protocol !== null && e.status === "confirmed" && e.code !== "dead").map((e) => e.protocol ?? ""))],
                    at: row.at,
                }),
            )
            .sort((a, b) => b.rung - a.rung || (a.name ?? "").localeCompare(b.name ?? "")),
    };
}
