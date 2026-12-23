/**
 * Sources withdrawn from a search's results (task 188, ADR `0226`): what JFrog published for the LeaderboardCoup
 * campaign, `data/catalogue/withdrawn-sources.json`. The caller passes the list, so this module holds no data and
 * names no campaign.
 *
 * A source is skills.sh's: `owner/repo` for a GitHub repository, or a host for a skill served from a site. Compared
 * lower-cased, with a `github.com/` prefix or a trailing `.git` taken off, so the same repository written two ways is
 * one source. Pure and dependency-free.
 */

const normal = (source: string): string =>
    source
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^github\.com\//, "")
        .replace(/\/+$/, "")
        .replace(/\.git$/, "");

export function withdrawnSet(sources: readonly string[]): ReadonlySet<string> {
    return new Set(sources.map(normal));
}

export function isWithdrawnSource(source: string, withdrawn: ReadonlySet<string>): boolean {
    return withdrawn.has(normal(source));
}

/** The rows to show, and the ones withdrawn, each list in its given order. */
export function splitWithdrawn<T extends {source: string}>(rows: readonly T[], withdrawn: ReadonlySet<string>): {kept: T[]; withdrawn: T[]} {
    const kept: T[] = [];
    const out: T[] = [];
    for (const row of rows) (isWithdrawnSource(row.source, withdrawn) ? out : kept).push(row);
    return {kept, withdrawn: out};
}

/**
 * Whether a URL is on a withdrawn source (task 189): a GitHub URL by its `owner/repo`, any other URL by its host,
 * the two forms skills.sh names a source by. `false` for what does not parse as a URL.
 */
export function isWithdrawnUrl(url: string, withdrawn: ReadonlySet<string>): boolean {
    let parsed: URL;
    try {
        parsed = new URL(url.includes("://") ? url : `https://${url}`);
    } catch {
        return false;
    }
    const host = parsed.hostname.replace(/^www\./, "");
    if (host !== "github.com") return withdrawn.has(normal(host));
    const [owner, repo] = parsed.pathname.split("/").filter((part) => part !== "");
    return owner !== undefined && repo !== undefined && isWithdrawnSource(`${owner}/${repo}`, withdrawn);
}

/** What the hook, `arp check` and `arp_get_skill` say for a withdrawn source, the same sentence in all three. */
export function withdrawnNotice(source: string, list: {reason: string; post: string}): string {
    return `Withdrawn: ${source} is ${list.reason}. ARP read none of its files. The report: ${list.post}`;
}
