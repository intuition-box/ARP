/** Turn the dated pulse reading into the file `arp_pulse` bundles (task 113).
 *
 *      bun run scripts/build/build-pulse-readings.ts data/measurements/pulse-readings-<stamp>.json
 *
 *  Reads one run of `scripts/measure/pulse-readings.ts` and writes `data/catalogue/pulse-readings.json`, keyed by
 *  the skill atom's label (lower case). Only `read` rows enter, so a skill the reading missed is read live. The
 *  search's own fields (installs, the link) are left out, and so is `requires.description`, which no answer prints. Rerun both after a change to what `readPulse` or `readSkillContents`
 *  returns: `apps/mcp/test/pulse-readings.test.ts` fails on a bundle whose fields no longer match the reader's.
 */
import {readFileSync, writeFileSync} from "node:fs";

import {pulseReadingsFile, type PulseReadingRow} from "../../packages/protocol/src/bundled-readings.ts";

const path = process.argv[2];
if (path === undefined) {
    console.error("pass the measurement: data/measurements/pulse-readings-<stamp>.json");
    process.exit(1);
}

const measured = JSON.parse(readFileSync(path, "utf8")) as {measuredAt: string; rows: PulseReadingRow[]}; // a file the measurement wrote
const out = pulseReadingsFile(measured, path);
writeFileSync("data/catalogue/pulse-readings.json", `${JSON.stringify(out)}\n`);
console.log(`${Object.keys(out.skills).length} skills written to data/catalogue/pulse-readings.json`);
