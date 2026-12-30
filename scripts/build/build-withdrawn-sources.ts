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

import {withdrawnSourcesFile, type LeaderboardcoupIocs} from "../../packages/protocol/src/withdrawn-files.ts";

const iocs = JSON.parse(readFileSync("data/catalogue/leaderboardcoup-iocs.json", "utf8")) as LeaderboardcoupIocs; // Safe: the file this repo builds, its shape in the module.

/** Named in the post and in neither CSV. */
const BY_HAND = [
    {
        source: "buruviqis88/agent-skills-kit",
        where: "the post's Update #2, 22 Dec 2026 17:10 UTC: « buruviqis88/agent-skills-kit (about 460 skills …) was first seen on 22 Dec. The account was already gone (404) the same day »",
    },
];

const data = withdrawnSourcesFile(iocs, BY_HAND);
writeFileSync("data/catalogue/withdrawn-sources.json", `${JSON.stringify(data, null, 2)}\n`);
console.log(`wrote data/catalogue/withdrawn-sources.json: ${data.counts.sources} sources (${data.counts.hosts} hosts, ${data.counts.repos} repositories, ${data.counts.byHand} by hand)`);
