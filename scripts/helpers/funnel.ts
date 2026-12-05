/** The funnel's arithmetic, apart from its reads, so a test can hold it (task 149, ADR `0204`). Reads nothing. */

/** One day of a hosted service's `GET /stats` (`apps/mcp/src/stats.ts`). */
export type CountsDay = {day: string; counts: Record<string, number>};
/** One day of the sponsoring service's `GET /stats` (`apps/sponsor/src/routes/stats.ts`). */
export type SponsorDay = {day: string; paid: Record<string, {transactions: number; writes: number}>; answered: Record<string, number>};

/** What a `/stats` read came to: its days and how far back they reach, or why there are none. */
export type Read<T> = {status: "read"; since: string | null; kept: string | null; days: T[]} | {status: "not answered"; detail: string};

/** The window, as UTC day names: the last `days` days up to the one `now` falls in. */
export function windowOf(now: number, days: number): {from: string; to: string} {
    const day = 86_400_000;
    const today = Math.floor(now / day);
    return {from: new Date((today - days + 1) * day).toISOString().slice(0, 10), to: new Date(today * day).toISOString().slice(0, 10)};
}

const inWindow = (day: string, window: {from: string; to: string}) => day >= window.from && day <= window.to;

/** Each count summed over the window's days. */
export function sumCounts(days: readonly CountsDay[], window: {from: string; to: string}): Record<string, number> {
    const out: Record<string, number> = {};
    for (const row of days.filter((entry) => inWindow(entry.day, window))) {
        for (const [name, n] of Object.entries(row.counts)) out[name] = (out[name] ?? 0) + n;
    }
    return out;
}

/** The sponsor's `writes` per kind summed over the window, and its answers summed the same way. */
export function sumSponsor(days: readonly SponsorDay[], window: {from: string; to: string}): {paid: Record<string, number>; answered: Record<string, number>} {
    const paid: Record<string, number> = {};
    const answered: Record<string, number> = {};
    for (const row of days.filter((entry) => inWindow(entry.day, window))) {
        for (const [kind, n] of Object.entries(row.paid)) paid[kind] = (paid[kind] ?? 0) + n.writes;
        for (const [name, n] of Object.entries(row.answered)) answered[name] = (answered[name] ?? 0) + n;
    }
    return {paid, answered};
}

const AGENT_LABEL = /^Agent ([0-9]{1,10}):([0-9]{1,20})$/;

/**
 * Whether a result line is ARP's own, by the rule the skill lines feed uses (`skill-lines-feed.ts`) but for one
 * difference: the feed shows agent 12 (`agents.shown`), and this counts it as ARP's, since a measurement of outsiders
 * keeps the user's own agent out (ADR `0207`). About one of ARP's test agents, or, when its subject is no agent
 * label, written by one of ARP's wallets. The sponsoring service creates a tester's line with ARP's key (ADR `0144`), so the creator alone would call every sponsored line ARP's.
 */
export function isOurs(line: {agent: string | null; creator: string}, test: {chainId: number; from: number; to: number}, ourWallets: ReadonlySet<string>): boolean {
    const match = line.agent === null ? null : AGENT_LABEL.exec(line.agent);
    if (match === null) return ourWallets.has(line.creator.toLowerCase());
    const id = Number(match[2]);
    return Number(match[1]) === test.chainId && id >= test.from && id <= test.to;
}

/** Result lines, ARP's own and everybody else's, in the window and in all. */
export function splitLines(
    lines: readonly {agent: string | null; creator: string; at: string}[],
    window: {from: string; to: string},
    test: {chainId: number; from: number; to: number},
    ourWallets: ReadonlySet<string>,
): {window: {ours: number; third_party: number}; all_time: {ours: number; third_party: number}} {
    const count = (rows: readonly {agent: string | null; creator: string}[]) => {
        const ours = rows.filter((line) => isOurs(line, test, ourWallets)).length;
        return {ours, third_party: rows.length - ours};
    };
    return {window: count(lines.filter((line) => inWindow(line.at.slice(0, 10), window))), all_time: count(lines)};
}

/** The earliest day a source's counts can speak for: the window's start, or later when counting began later. */
export function countedFrom(read: Read<unknown>, window: {from: string}): string | null {
    if (read.status !== "read") return null;
    const since = read.since?.slice(0, 10) ?? null;
    return since !== null && since > window.from ? since : window.from;
}
