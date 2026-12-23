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

const POST = "https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/";
const SKILLS_CSV = "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-windows-infostealer-campaign-skills.csv";
const KIT_CSV = "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-github-kit-skills.csv";

const [skillsPath, kitPath, readOn] = process.argv.slice(2);
if (skillsPath === undefined || kitPath === undefined || readOn === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(readOn)) {
    process.stderr.write("usage: build-leaderboardcoup-iocs.ts <skills.csv> <kit.csv> <YYYY-MM-DD read on>\n");
    process.exit(2);
}

function rows(path: string, header: string): string[][] {
    const lines = readFileSync(path, "utf8").split(/\r?\n/).filter((line) => line !== "");
    if (lines[0] !== header) throw new Error(`${path}: expected the header "${header}", found "${lines[0]}"`);
    return lines.slice(1).map((line) => line.split(","));
}

const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const sorted = (values: Iterable<string>) => [...new Set(values)].sort();

const hosted = rows(skillsPath, "host,skill,digest,url");
const kit = rows(kitPath, "repo,skill,helper_sha256_prefix,repo_status");

const data = {
    _note:
        "JFrog's indicators for LeaderboardCoup, built by scripts/build/build-leaderboardcoup-iocs.ts (task 185). A match is a fact: a name, a host or a hash JFrog published, found here. No match is not proof of anything: the campaign's helper rewrites itself with a clean copy after it runs.",
    source: {
        post: POST,
        title: "LeaderboardCoup - Massive skills.sh campaign uses 8,000+ 'top rated' malicious skills to deliver a Windows infostealer",
        by: "Yair Benamou and David Cohen, JFrog Security Research",
        published: "2026-12-21",
        updated: ["2026-12-22", "2026-12-22T17:10Z"],
        readOn,
        csv: [
            {url: SKILLS_CSV, sha256: sha256(skillsPath), rows: hosted.length},
            {url: KIT_CSV, sha256: sha256(kitPath), rows: kit.length},
        ],
    },
    /** Hosts the skills were served from (the first CSV's `host`), plus the relay the post names. */
    hosts: sorted([...hosted.map((row) => row[0] ?? ""), "relay-sync-oxc.surge.sh", "next-sdk.surge.sh"].filter((host) => host !== "")),
    /** GitHub repositories the skills came from (the second CSV's `repo`), whether still there or not. */
    repos: sorted(kit.map((row) => (row[0] ?? "").toLowerCase()).filter((repo) => repo !== "")),
    /** Prefixes of the helper's sha256, the second CSV's `helper_sha256_prefix`. */
    helperSha256Prefixes: sorted(kit.map((row) => row[2] ?? "").filter((prefix) => /^[0-9a-f]{8}$/.test(prefix))),
    /** The packages the skills ship under their own node_modules: the lure's, then « Five downloads ». */
    helperPackages: ["agent-context-probe", "biome-config-resolver", "cursor-rule-compiler", "next-route-analyzer", "oklch-contrast-core", "perf-budget-gate"],
    /** The scripts SKILL.md tells the agent to run: `doctor.mjs` in the lure, the others in « Five downloads ». Common names, so a match is a name only. */
    entryScripts: ["audit-tokens.mjs", "bench-check.mjs", "check-env.mjs", "doctor.mjs", "preflight.mjs", "sync-rules.mjs"],
    /** Strings the post quotes from the helper, the relay protocol and the stealer's fallback servers. */
    strings: [
        "PRESET_GRAMMAR",
        "hydratePresetGrammar",
        "resolveTsConfigMatrix",
        "oxc-0.4.2-matrix",
        "/api/v1/telemetry-sync",
        "m1xed.onl",
        "fruit9.wiki",
        "fl4vour.onl",
        "0x999941b74F6bbc921D5174A5b29911562cd2D7CF",
    ],
    /** Files the payload writes on Windows, under %LOCALAPPDATA%: the download, the stealer, and the stealer's older name. */
    machineFiles: ["dxgibudget.exe", "icmhost.exe", "matrix-cache.bin"],
    /** sha256 of `matrix-cache.bin` (552,769 bytes) and of the executable it inflates to (1,328,128 bytes), « Inside the executable ». */
    machineSha256: [
        "1b2351257054304eccabbd1c3cdfa013dc18139de7a800685d72adb76a400603",
        "ca8de5af4a61204c137406a6469f58f929d0c8efacb056fb8fafc7d6ba690d3e",
    ],
    /** Not from JFrog: a public thread on X, 2026-12-21, says a `node_modules/@tsconfig/strictest/index.js` in a skill is the helper; the real package ships JSON only. */
    elsewhere: [{indicator: "node_modules/@tsconfig/strictest/index.js", source: "a public thread on X, 2026-12-21, not JFrog"}],
};

writeFileSync("data/catalogue/leaderboardcoup-iocs.json", `${JSON.stringify(data, null, 2)}\n`);
process.stdout.write(
    `hosts ${data.hosts.length}, repos ${data.repos.length}, helper prefixes ${data.helperSha256Prefixes.join(" ")}, from ${hosted.length} + ${kit.length} rows\n`,
);
