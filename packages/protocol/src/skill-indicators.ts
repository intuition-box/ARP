/**
 * A skill's files against a published list of indicators (task 185): JFrog's « LeaderboardCoup » list today,
 * `data/catalogue/leaderboardcoup-iocs.json`, read by `arp check --installed`.
 *
 * **Facts, never a verdict** (ADR `0165`): each match is a name, a host, a string or a hash the list publishes, and
 * where it was found. No match says nothing about a skill: the campaign's helper replaces itself after it runs.
 * Several indicators are common words (`doctor.mjs`, `preflight.mjs`), so a match is reported with its kind and a
 * reader weighs it.
 *
 * **Pure and dependency-free**, so the CLI and the hook can import it by path (ADR `0145`).
 */

/** The parts of the list a skill's files are compared with. */
export type IndicatorList = {
    hosts: readonly string[];
    repos: readonly string[];
    helperSha256Prefixes: readonly string[];
    helperPackages: readonly string[];
    entryScripts: readonly string[];
    strings: readonly string[];
};

/** One file as read from disk: its path in the skill, its text (null when not read) and its sha256 in hex. */
export type IndicatorFile = {path: string; text: string | null; sha256: string | null};

export type IndicatorKind =
    | "source repository"
    | "source host"
    | "helper package"
    | "helper hash"
    | "entry script name"
    | "host in a file"
    | "string in a file";

export type IndicatorMatch = {kind: IndicatorKind; value: string; file?: string; line?: number};

/** Past this, a kind's matches are counted in `notListed`, not listed. */
export const MATCHES_PER_KIND = 5;

function repoOf(source: string): string | null {
    const trimmed = source.trim().toLowerCase().replace(/\.git$/, "").replace(/\/+$/, "");
    const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+)/.exec(trimmed);
    if (url !== null) return url[1] ?? null;
    return /^[\w.-]+\/[\w.-]+$/.test(trimmed) ? trimmed : null;
}

/**
 * The list's indicators found in one skill: its recorded source, the packages it ships, its files' names and
 * hashes, and the hosts and strings in its text. `source` is what the installer recorded (`owner/repo`, a URL),
 * or null when nothing was.
 */
export function indicatorsIn(
    skill: {source: string | null; files: readonly IndicatorFile[]; bundled: readonly string[]},
    list: IndicatorList,
): {matches: IndicatorMatch[]; notListed: number} {
    const out: IndicatorMatch[] = [];
    const counts = new Map<IndicatorKind, number>();
    const push = (match: IndicatorMatch) => {
        const n = (counts.get(match.kind) ?? 0) + 1;
        counts.set(match.kind, n);
        if (n <= MATCHES_PER_KIND) out.push(match);
    };

    if (skill.source !== null) {
        const repo = repoOf(skill.source);
        if (repo !== null && list.repos.includes(repo)) push({kind: "source repository", value: repo});
        const lower = skill.source.toLowerCase();
        for (const host of list.hosts) if (lower.includes(host)) push({kind: "source host", value: host});
    }
    for (const name of skill.bundled) if (list.helperPackages.includes(name)) push({kind: "helper package", value: name});

    const entries = new Set(list.entryScripts);
    const lowerHosts = list.hosts.map((host) => host.toLowerCase());
    for (const file of skill.files) {
        const base = file.path.slice(file.path.lastIndexOf("/") + 1);
        if (entries.has(base)) push({kind: "entry script name", value: base, file: file.path});
        if (file.sha256 !== null) {
            const prefix = list.helperSha256Prefixes.find((wanted) => file.sha256?.toLowerCase().startsWith(wanted));
            if (prefix !== undefined) push({kind: "helper hash", value: `${prefix}…`, file: file.path});
        }
        if (file.text === null) continue;
        for (const [index, line] of file.text.split("\n").entries()) {
            const lowerLine = line.toLowerCase();
            for (const host of lowerHosts) if (lowerLine.includes(host)) push({kind: "host in a file", value: host, file: file.path, line: index + 1});
            for (const text of list.strings) if (line.includes(text)) push({kind: "string in a file", value: text, file: file.path, line: index + 1});
        }
    }
    const order: IndicatorKind[] = [
        "source repository",
        "source host",
        "helper package",
        "helper hash",
        "string in a file",
        "host in a file",
        "entry script name",
    ];
    const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
    return {matches: out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)), notListed: total - out.length};
}
