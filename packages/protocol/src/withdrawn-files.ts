/** JFrog's LeaderboardCoup indicators and the sources ARP withdraws, shaped into their two committed files (moved from
 *  `scripts/build/build-leaderboardcoup-iocs.ts` and `build-withdrawn-sources.ts` by task 226, ADR `0249`). Pure: the
 *  CSVs come in as text with their sha256, hashed by the caller, so the package needs no `node:crypto`. */

const POST = "https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/";
const SKILLS_CSV = "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-windows-infostealer-campaign-skills.csv";
const KIT_CSV = "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-github-kit-skills.csv";

/** One published CSV: its text, where it was read from on disk (named in an error), and its sha256. */
export type PublishedCsv = {text: string; path: string; sha256: string};

function csvRows(csv: PublishedCsv, header: string): string[][] {
    const lines = csv.text.split(/\r?\n/).filter((line) => line !== "");
    if (lines[0] !== header) throw new Error(`${csv.path}: expected the header "${header}", found "${lines[0]}"`);
    return lines.slice(1).map((line) => line.split(","));
}

const sorted = (values: Iterable<string>) => [...new Set(values)].sort();

/**
 * `data/catalogue/leaderboardcoup-iocs.json`: the hosts and repositories of JFrog's two CSVs, the rest quoted from the
 * post by section, as read on `readOn`. Throws on a CSV whose header is not the published one.
 */
export function leaderboardcoupIocsFile(skills: PublishedCsv, kitCsv: PublishedCsv, readOn: string) {
    const hosted = csvRows(skills, "host,skill,digest,url");
    const kit = csvRows(kitCsv, "repo,skill,helper_sha256_prefix,repo_status");
    return {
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
                {url: SKILLS_CSV, sha256: skills.sha256, rows: hosted.length},
                {url: KIT_CSV, sha256: kitCsv.sha256, rows: kit.length},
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
}

/** What `withdrawnSourcesFile` reads of the indicators file. */
export type LeaderboardcoupIocs = {
    source: {post: string; title: string; by: string; published: string; readOn: string; csv: {url: string; sha256: string; rows: number}[]};
    hosts: string[];
    repos: string[];
};

/** A source the post names outside the CSVs, with where it names it. */
export type ByHandSource = {source: string; where: string};

/**
 * `data/catalogue/withdrawn-sources.json`: every host and repository of the indicators, and the sources named by hand,
 * lower-cased, deduplicated and sorted.
 */
export function withdrawnSourcesFile(iocs: LeaderboardcoupIocs, byHand: readonly ByHandSource[]) {
    const lower = (value: string) => value.trim().toLowerCase();
    const sources = [...new Set([...iocs.hosts.map(lower), ...iocs.repos.map(lower), ...byHand.map((entry) => lower(entry.source))])].sort();
    return {
        _note:
            "Sources withdrawn from ARP's search results (arp_pulse, arp.intuition.box/search): every host and repository of JFrog's two LeaderboardCoup CSVs, and the sources its post names outside them. Built by scripts/build/build-withdrawn-sources.ts; do not edit by hand. A source here is not read, not ranked and not linked; it is counted, with this reason.",
        reason: `listed by JFrog Security Research in its LeaderboardCoup report (${iocs.source.published})`,
        by: iocs.source.by,
        title: iocs.source.title,
        post: iocs.source.post,
        readOn: iocs.source.readOn,
        csv: iocs.source.csv,
        byHand,
        counts: {hosts: iocs.hosts.length, repos: iocs.repos.length, byHand: byHand.length, sources: sources.length},
        sources,
    };
}
