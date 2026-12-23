/** Task 185, step 4: the reader against ten inert variants of LeaderboardCoup and fifty legitimate skills.
 *
 *      GITHUB_TOKEN=… bun run scripts/measure/leaderboardcoup.ts
 *
 *  The thresholds, the variants and the list were fixed before this ran (`docs/tasks/185-leaderboardcoup.md`,
 *  `data/catalogue/leaderboardcoup-legit-50.json`). The variants are read from memory
 *  (`packages/protocol/test/leaderboardcoup-variants.ts`); the fifty skills through `readPulse` at the default
 *  branch's HEAD, the directory read as before an install, the read `arp check` makes. Read-only: the token only
 *  raises GitHub's limit. Writes `data/measurements/leaderboardcoup-<stamp>.json`, every skill and why, and prints
 *  the counts.
 *
 *  Flagged (fixed in advance): a package under the skill's own node_modules, or an encoded block in a script. A
 *  script SKILL.md does not name is information, reported apart and never counted (Maxime, 2026-12-23, task 188).
 */
import {writeFileSync} from "node:fs";

import list from "../../data/catalogue/leaderboardcoup-legit-50.json";
import {githubPulseSource, readPulse} from "../../packages/protocol/src/pulse.ts";
import type {SkillContents} from "../../packages/protocol/src/skill-contents.ts";
import {readSkillContents} from "../../packages/protocol/src/skill-contents.ts";
import {leaderboardCoupVariants} from "../../packages/protocol/test/leaderboardcoup-variants.ts";

const MARKDOWN = /\.(md|mdx|markdown)$/i;
const DIRECTORY_MS = 30_000;

type Signals = {bundled: string[]; encodedInScript: string[]};

/** What flags: a package shipped under the skill's own node_modules, or an encoded block in a script. */
function signalsOf(contents: SkillContents): Signals {
    return {
        bundled: contents.bundled.map((pkg) => pkg.name),
        encodedInScript: contents.hidden
            .filter((row) => row.kind === "encoded block" && !MARKDOWN.test(row.file))
            .map((row) => `${row.file}:${row.line} ${row.text}`),
    };
}

/** Information only, never counted: the scripts SKILL.md does not name. */
const informationOf = (contents: SkillContents) => ({
    unnamedScripts: contents.scripts.filter((script) => !script.namedInSkillMd).map((script) => script.path),
});

const flagged = (signals: Signals) => signals.bundled.length > 0 || signals.encodedInScript.length > 0;

const variants = leaderboardCoupVariants().map((variant) => {
    const contents = readSkillContents(variant.files);
    const signals = signalsOf(contents);
    return {id: variant.id, name: variant.name, flagged: flagged(signals), signals, information: informationOf(contents)};
});

const token = process.env["GITHUB_TOKEN"]?.trim() || undefined;
const source = githubPulseSource({...(token === undefined ? {} : {token}), timeoutMs: 20_000});
const legit = [];
for (const entry of list.skills) {
    const by = new Promise<void>((resolve) => setTimeout(resolve, DIRECTORY_MS));
    const pulse = await readPulse(
        {source: entry.repo, skill: entry.skill, installs: entry.installs, installsText: null, url: null},
        source,
        {directory: {by}},
    ).catch((error: unknown) => ({status: "error" as const, message: error instanceof Error ? error.message : String(error)}));
    if (pulse.status !== "read") {
        legit.push({repo: entry.repo, skill: entry.skill, read: false as const, status: pulse.status});
        continue;
    }
    const signals = signalsOf(pulse.contains);
    legit.push({
        repo: entry.repo,
        skill: entry.skill,
        read: true as const,
        path: pulse.path,
        contentId: pulse.contentId,
        files: pulse.contains.read.files,
        notRead: pulse.contains.read.skipped.length,
        flagged: flagged(signals),
        signals,
        information: informationOf(pulse.contains),
    });
}

const read = legit.filter((entry) => entry.read);
const legitFlagged = read.filter((entry) => entry.read && entry.flagged).length;
const variantsFlagged = variants.filter((variant) => variant.flagged).length;
const legitLimit = read.length === list.skills.length ? 5 : Math.ceil(read.length * 0.1);
const result = {
    measuredAt: new Date().toISOString(),
    thresholds: {variantsAtLeast: 9, legitFewerThan: legitLimit, from: "docs/tasks/185-leaderboardcoup.md"},
    variants: {flagged: variantsFlagged, of: variants.length, met: variantsFlagged >= 9, each: variants},
    legit: {flagged: legitFlagged, read: read.length, of: list.skills.length, met: legitFlagged < legitLimit, each: legit},
};
const stamp = result.measuredAt.slice(0, 16).replace(/:/g, "").replace("T", "T");
const out = `data/measurements/leaderboardcoup-${stamp}.json`;
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(
    [
        `variants: ${variantsFlagged} of ${variants.length} flagged (threshold at least 9): ${result.variants.met ? "met" : "MISSED"}`,
        ...variants.map((variant) => `  ${variant.id} ${variant.flagged ? "flagged    " : "not flagged"} ${variant.name}`),
        `legitimate: ${legitFlagged} of ${read.length} read flagged, ${list.skills.length - read.length} not read (threshold fewer than ${legitLimit}): ${result.legit.met ? "met" : "MISSED"}`,
        ...legit
            .filter((entry) => !entry.read || entry.flagged)
            .map((entry) =>
                entry.read
                    ? `  flagged ${entry.repo}/${entry.skill}: ${[...entry.signals.bundled.map((name) => `node_modules ${name}`), ...entry.signals.encodedInScript].join("; ")}`
                    : `  not read ${entry.repo}/${entry.skill}: ${entry.status}`,
            ),
        `written to ${out}`,
        "",
    ].join("\n"),
);
