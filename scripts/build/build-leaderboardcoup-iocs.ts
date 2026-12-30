/** JFrog's published indicators for « LeaderboardCoup », as one dated file `arp check --installed` reads (task 185).
 *
 *      curl -sSo skills.csv https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-windows-infostealer-campaign-skills.csv
 *      curl -sSo kit.csv https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-github-kit-skills.csv
 *      bun run scripts/build/build-leaderboardcoup-iocs.ts skills.csv kit.csv 2026-12-23
 *
 *  The two CSVs give the hosts and the repositories; the rest is quoted from the post, by section, as read on the date
 *  given. The CSVs' sha256 are written beside them, so a reader can check the file was built from the published copies.
 *  Writes `data/catalogue/leaderboardcoup-iocs.json`. Reads nothing else and sends nothing.
 */
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";

import {leaderboardcoupIocsFile, type PublishedCsv} from "../../packages/protocol/src/withdrawn-files.ts";

const [skillsPath, kitPath, readOn] = process.argv.slice(2);
if (skillsPath === undefined || kitPath === undefined || readOn === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(readOn)) {
    process.stderr.write("usage: build-leaderboardcoup-iocs.ts <skills.csv> <kit.csv> <YYYY-MM-DD read on>\n");
    process.exit(2);
}

const csv = (path: string): PublishedCsv => ({
    text: readFileSync(path, "utf8"),
    path,
    sha256: createHash("sha256").update(readFileSync(path)).digest("hex"),
});

const data = leaderboardcoupIocsFile(csv(skillsPath), csv(kitPath), readOn);

writeFileSync("data/catalogue/leaderboardcoup-iocs.json", `${JSON.stringify(data, null, 2)}\n`);
const [hosted, kit] = data.source.csv;
process.stdout.write(
    `hosts ${data.hosts.length}, repos ${data.repos.length}, helper prefixes ${data.helperSha256Prefixes.join(" ")}, from ${hosted?.rows} + ${kit?.rows} rows\n`,
);
