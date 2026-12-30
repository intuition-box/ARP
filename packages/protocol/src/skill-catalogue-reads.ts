/** The two reads behind the skill catalogue's files (moved from `scripts/build/build-skill-pins.ts` and
 *  `scripts/seed/record-skills-catalogue.ts` by task 225, ADR `0249`): the commit GitHub dates at a listing time, and
 *  the `has tag` positions ARP's attestor holds. Both read only; neither names a chain. */
import type {FetchLike, GraphqlTransport} from "@arp-protocol/graphql";

import type {HeldTag, SkillPin} from "./skill-catalogue-files.js";

/**
 * The newest commit on each repository's default branch at or before `until`:
 * `GET /repos/{repo}/commits?until=<until>&per_page=1`. Returns the pins, and one line per repository GitHub gave
 * none for; a caller writes nothing while `failed` holds a line.
 */
export async function readSkillPins(
    repos: readonly string[],
    until: string,
    fetcher: FetchLike,
    token?: string,
): Promise<{pins: Record<string, SkillPin>; failed: string[]}> {
    const headers: Record<string, string> = {accept: "application/vnd.github+json", "user-agent": "arp-pins"};
    if (token) headers["authorization"] = `Bearer ${token}`;
    const pins: Record<string, SkillPin> = {};
    const failed: string[] = [];
    for (const repo of repos) {
        const url = `https://api.github.com/repos/${repo}/commits?until=${encodeURIComponent(until)}&per_page=1`;
        const response = await fetcher(url, {headers});
        if (!response.ok) {
            failed.push(`${repo}: HTTP ${response.status}`);
            continue;
        }
        // GitHub's list-commits answer: an array of commits, the newest first.
        const [first] = (await response.json()) as {sha: string; commit: {committer: {date: string}}}[];
        if (first === undefined) {
            failed.push(`${repo}: no commit at or before ${until}`);
            continue;
        }
        pins[repo] = {commit: first.sha, committedAt: first.commit.committer.date};
    }
    return {pins, failed};
}

/** The indexer caps a page at 100 whatever `limit` asks for — see `scripts/verify/audit-skill-tags.ts`. */
const PAGE = 100;

const HELD = `query($who: String!, $pid: String!, $limit: Int!, $offset: Int!) {
  positions(
    where: {account_id: {_eq: $who}, shares: {_gt: "0"}, term: {triple: {predicate_id: {_eq: $pid}}}}
    limit: $limit
    offset: $offset
    order_by: {term_id: asc}
  ) {
    term_id
    term { triple { subject { term_id label } object { label } } }
  }
}`;

/** Every position with shares that `attestor` holds on a triple whose predicate is `predicate`, by term id. */
export async function readHeldTags(transport: GraphqlTransport, attestor: string, predicate: string): Promise<HeldTag[]> {
    const held: HeldTag[] = [];
    for (let offset = 0; ; offset += PAGE) {
        const data = await transport.request(HELD, {who: attestor, pid: predicate, limit: PAGE, offset});
        // The query above selects exactly this shape.
        const page = (data as {positions?: HeldTag[]}).positions ?? [];
        held.push(...page);
        if (page.length < PAGE) break;
    }
    return held;
}
