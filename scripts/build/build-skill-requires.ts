/** Turn the dated requirements measurement into the file the MCP server bundles.
 *
 *      bun run scripts/build/build-skill-requires.ts
 *
 *  Task 56. Reads `data/measurements/skill-requires-2026-11-04T1046.json`, writes
 *  `data/catalogue/skill-requires.json`, keyed by the skill atom's label like `skill-facts.json`.
 *  Only skills that declare a CLI, run a command or mention a login get an entry, and `read` lists
 *  every skill whose file was read, so "nothing found in its file" and "file not read" stay two
 *  answers (ADR `0132`). Left unread: the skills not located, those found at several paths with
 *  different content, which the content server refuses and `not_fetchable` lists (ADR `0133`), and
 *  anything listed after this measurement. The measurement's `counts` holds how many of each.
 */
import {writeFileSync} from "node:fs";

import layouts from "../../data/measurements/skill-layouts-2026-11-04T1046.json";
import measured from "../../data/measurements/skill-requires-2026-11-04T1046.json";
import {skillRequiresFile, type SkillRequiresRow} from "../../packages/protocol/src/skill-catalogue-files.ts";

/** ARP's own skill moved to intuition-box/ARP on 2026-11-09, after this measurement. Both atoms stay
 *  on chain, so the moved label carries the measured row's entries too. Same file, same text. */
const MOVED: Record<string, string> = {
    "github.com/Wieedze/ARP?skill=arp": "github.com/intuition-box/ARP?skill=arp",
};

const out = skillRequiresFile({
    measured: measured as unknown as {measuredAt: string; rows: SkillRequiresRow[]}, // the measurement's row shape; JSON imports widen `status`
    ambiguous: layouts.ambiguous,
    moved: MOVED,
});

const path = "data/catalogue/skill-requires.json";
writeFileSync(path, `${JSON.stringify(out, null, 0)}\n`);
console.log(`${Object.keys(out.requires).length} skills with a requirement`);
console.log(`written to ${path}`);
