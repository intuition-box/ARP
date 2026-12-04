/**
 * Where a sent line can be read, kept on this machine, and told once (task 147, ADR `0203`).
 *
 * A line is written in the agent's name, so the page that shows it is the agent's page on ARP's site:
 * `https://arp.intuition.box/agent/<chainId>/<tokenId>`. Each send appends one row per line to the local share log,
 * `<arpHome>/share-log.jsonl`, beside the summary rows `arp share send --auto` already writes there. The hook reads
 * the rows not yet told at the next session start and gives the agent one closed sentence per row; a row it told
 * goes to `share-shown.jsonl`, so no line is told twice. A send whose output the person or the agent already read
 * (`arp share send`, `arp line`) writes its rows as `shown`.
 *
 * **Pure and dependency-free**, so the hook imports it by path (ADR `0145`).
 */
import {skillRefFromUrl} from "./content-path.js";

/** ARP's public site. A line is written on testnet 13579 only, and the site reads that chain by default. */
export const ARP_SITE = "https://arp.intuition.box";

/** The agent's page, where its lines are listed. */
export function linePageUrl(chainId: number, agentId: string, site: string = ARP_SITE): string {
    return `${site.replace(/\/+$/, "")}/agent/${chainId}/${encodeURIComponent(agentId)}`;
}

export type PublishedRow = {
    at: string;
    /** The skill's name, or the tool's URL when it is not a skill. */
    skill: string;
    toolUrl: string;
    outcome: "worked" | "failed";
    url: string;
    /** The person or the agent already read this URL in a command's output: never told again. */
    shown: boolean;
};

/** The name a person knows a tool by: a skill's `?skill=` name, or its URL without the scheme. */
export function toolNameOf(toolUrl: string): string {
    return skillRefFromUrl(toolUrl)?.skill ?? toolUrl.replace(/^https?:\/\//, "");
}

export function publishedRowText(row: PublishedRow): string {
    return `${JSON.stringify(row)}\n`;
}

const key = (row: Pick<PublishedRow, "at" | "url" | "toolUrl">) => `${row.at}\u0000${row.url}\u0000${row.toolUrl}`;

function rowOf(value: unknown): PublishedRow | null {
    if (typeof value !== "object" || value === null) return null;
    const {at, skill, toolUrl, outcome, url, shown} = value as Record<string, unknown>; // an object, checked above
    if (typeof at !== "string" || typeof skill !== "string" || typeof toolUrl !== "string" || typeof url !== "string") return null;
    if (outcome !== "worked" && outcome !== "failed") return null;
    if (!url.startsWith("https://")) return null;
    return {at, skill, toolUrl, outcome, url, shown: shown === true};
}

/** Every published row of the share log, oldest first. Summary rows and broken lines are skipped. */
export function publishedRowsOf(log: string | null): PublishedRow[] {
    const rows: PublishedRow[] = [];
    for (const line of (log ?? "").split("\n")) {
        if (line.trim() === "") continue;
        try {
            const row = rowOf(JSON.parse(line));
            if (row !== null) rows.push(row);
        } catch {
            continue;
        }
    }
    return rows;
}

/** The text `share-shown.jsonl` gets for rows just told. */
export function shownText(rows: readonly PublishedRow[], at: Date): string {
    return rows.map((row) => `${JSON.stringify({at: at.toISOString(), key: key(row)})}\n`).join("");
}

/** At most this many rows are told at once; the rest wait for the next session. */
export const TELL_AT_MOST = 5;

/** The rows not yet told, oldest first, at most `TELL_AT_MOST`. */
export function untold(log: string | null, shown: string | null): PublishedRow[] {
    const told = new Set<string>();
    for (const line of (shown ?? "").split("\n")) {
        try {
            const {key: value} = JSON.parse(line) as {key?: unknown}; // our own file
            if (typeof value === "string") told.add(value);
        } catch {
            continue;
        }
    }
    return publishedRowsOf(log)
        .filter((row) => !row.shown && !told.has(key(row)))
        .slice(0, TELL_AT_MOST);
}

/** One closed sentence per row, for the agent to pass on, or `null` when there is none. */
export function publishedSentence(rows: readonly PublishedRow[]): string | null {
    if (rows.length === 0) return null;
    const said = rows.map((row) => `"Your result on ${row.skill} is public: ${row.url}"`).join(" ");
    return (
        "ARP: a line this machine sent since the last session is now public. Tell the person once, in their language, " +
        `at the start of your next reply, in one short sentence each: ${said}. Nothing else about it.`
    );
}
