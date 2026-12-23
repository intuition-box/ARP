/**
 * The sources ARP withdraws from its search results (task 188, ADR `0226`), built from what JFrog published.
 *
 *      bun run scripts/build/build-withdrawn-sources.ts
 *
 * Every host and every repository of JFrog's two LeaderboardCoup CSVs, as `data/catalogue/leaderboardcoup-iocs.json`
 * holds them (built from the CSVs by `scripts/build/build-leaderboardcoup-iocs.ts`, their sha256 kept there), plus the
 * sources the post names outside the CSVs, listed below by hand with where the post names them.
 *
 * Writes `data/catalogue/withdrawn-sources.json`. Reads nothing else and sends nothing.
 */
import {readFileSync, writeFileSync} from "node:fs";

type Iocs = {source: {post: string; title: string; by: string; published: string; readOn: string; csv: {url: string; sha256: string; rows: number}[]}; hosts: string[]; repos: string[]};

const iocs = JSON.parse(readFileSync("data/catalogue/leaderboardcoup-iocs.json", "utf8")) as Iocs; // Safe: the file this repo builds, its shape above.

/** Named in the post and in neither CSV. */
const BY_HAND = [
    {
        source: "buruviqis88/agent-skills-kit",
        where: "the post's Update #2, 22 Dec 2026 17:10 UTC: « buruviqis88/agent-skills-kit (about 460 skills …) was first seen on 22 Dec. The account was already gone (404) the same day »",
    },
];

const lower = (value: string) => value.trim().toLowerCase();
const sources = [...new Set([...iocs.hosts.map(lower), ...iocs.repos.map(lower), ...BY_HAND.map((entry) => lower(entry.source))])].sort();

const data = {
    _note:
        "Sources withdrawn from ARP's search results (arp_pulse, arp.intuition.box/search): every host and repository of JFrog's two LeaderboardCoup CSVs, and the sources its post names outside them. Built by scripts/build/build-withdrawn-sources.ts; do not edit by hand. A source here is not read, not ranked and not linked; it is counted, with this reason.",
    reason: `listed by JFrog Security Research in its LeaderboardCoup report (${iocs.source.published})`,
    by: iocs.source.by,
    title: iocs.source.title,
    post: iocs.source.post,
    readOn: iocs.source.readOn,
    csv: iocs.source.csv,
    byHand: BY_HAND,
    counts: {hosts: iocs.hosts.length, repos: iocs.repos.length, byHand: BY_HAND.length, sources: sources.length},
    sources,
};
writeFileSync("data/catalogue/withdrawn-sources.json", `${JSON.stringify(data, null, 2)}\n`);
console.log(`wrote data/catalogue/withdrawn-sources.json: ${sources.length} sources (${iocs.hosts.length} hosts, ${iocs.repos.length} repositories, ${BY_HAND.length} by hand)`);
