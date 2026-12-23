/**
 * Does the search without Node answer what `skills find` answers? (task 186, ADR `0225`)
 *
 * For each query, the same minute: the bundled `skills find` (`apps/cli/dist/skills-cli.js`, built by
 * `bun run --cwd apps/cli packages`) run under `node`, and `searchSkillsDirect`, the request `arp_pulse` makes itself
 * where no process can start that copy. Both are read by `parseSkillsFind`; the rows are compared in order, with their
 * install counts. skills.sh's figures move, so only two answers from the same run are comparable.
 *
 *   bun run scripts/measure/search-parity.ts
 *
 * Writes `data/measurements/search-parity-<at>.json`. Reads skills.sh only; nothing is signed or written elsewhere.
 */
import {spawnSync} from "node:child_process";
import {existsSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";

import {parseSkillsFind} from "../../packages/protocol/src/pulse.ts";
import {searchSkillsDirect} from "../../apps/mcp/src/search-direct.ts";

const CLI = resolve("apps/cli/dist/skills-cli.js");
if (!existsSync(CLI)) throw new Error(`${CLI} is missing: run \`bun run --cwd apps/cli packages\` first`);

const QUERIES = ["video editing", "trim silence video", "pdf extract tables", "postgres migrations", "zzqx nothing here"];
const at = new Date().toISOString();
const rows: Record<string, unknown>[] = [];
for (const query of QUERIES) {
    const home = mkdtempSync(join(tmpdir(), "search-parity-"));
    const run = spawnSync("node", [CLI, "find", query], {
        encoding: "utf8",
        timeout: 30_000,
        env: {PATH: process.env["PATH"] ?? "", HOME: home, DISABLE_TELEMETRY: "1", DO_NOT_TRACK: "1", NO_COLOR: "1"},
    });
    rmSync(home, {recursive: true, force: true});
    const fromPackage = parseSkillsFind(run.stdout ?? "");
    const fromDirect = parseSkillsFind(await searchSkillsDirect(query, {timeoutMs: 15_000, stop: new AbortController().signal}));
    const first = fromPackage.findIndex((row, index) => JSON.stringify(row) !== JSON.stringify(fromDirect[index]));
    rows.push({
        query,
        package_rows: fromPackage.length,
        direct_rows: fromDirect.length,
        identical: JSON.stringify(fromPackage) === JSON.stringify(fromDirect),
        first_difference: first === -1 && fromPackage.length === fromDirect.length ? null : first === -1 ? fromPackage.length : first,
        first_two: fromDirect.slice(0, 2).map((row) => `${row.source}@${row.skill} ${row.installsText ?? "-"}`),
    });
}
const result = {at, cli: "skills@1.7.6, bundled", compared: "parseSkillsFind over each answer, rows in order with install counts", queries: rows};
const file = `data/measurements/search-parity-${at.slice(0, 16).replace(":", "")}.json`;
writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`);
console.log(JSON.stringify(result, null, 1));
console.log(`wrote ${file}`);
