/** Build `data/catalogue/skill-facts.json` — the two things about a skill the chain does not carry.
 *
 *      bun run scripts/build/build-skill-facts.ts
 *
 *  Reads committed measurements, writes one file. No network, no chain, nothing to sign.
 *
 *  ## Why these two are in the bundle and not fetched
 *
 *  A skill atom carries its **normalised URL and nothing else** — name, description, image and url
 *  are all pure functions of it (ADR `0054`), because a free-text field inside a hashed document is
 *  a duplicate generator: `github.com` already resolves five distinct atoms on mainnet for exactly
 *  that reason. The id is the hash of the document, so adding a sentence now would create 662 new
 *  atoms rather than annotate the existing ones. That door is closed, deliberately.
 *
 *  So the front has to get a description from somewhere else, and measured 2026-10-29 there are
 *  three candidates and only one works in a browser:
 *
 *  ```
 *  skills.sh                   NO CORS header  — a browser cannot read it at all
 *  api.github.com              CORS *          — but 60 requests an hour, per VISITOR's IP,
 *                                                and a token must never ship to a browser
 *  raw.githubusercontent.com   CORS *          — no token, no per-visitor quota
 *  ```
 *
 *  A one-line description is small, changes rarely, and is needed for **every row in a list** —
 *  662 requests to render one page is not a design. It goes in the bundle. The SKILL.md behind it
 *  is large, changes often, and is wanted for **one** skill at a time; that one is fetched from
 *  `raw.githubusercontent.com` at detail time and cached.
 *
 *  ## What this file is not
 *
 *  Not a source of truth and not a claim ARP stakes. It is a dated copy of what skills.sh showed on
 *  2026-10-29, carried so a list can be read. The install count in particular is somebody else's
 *  number, it moves, and **it cannot tell two identical files apart** — six repositories named
 *  `superpowers` carry 86 byte-identical SKILL.md files between them
 *  (`measure/skill-content-duplicates.ts`) and the counter reports six separate successes. That is
 *  why it ranks and never tags (`docs/20`).
 */
import {readFileSync, writeFileSync} from "node:fs";

import installs from "../../data/measurements/skills-installs-2026-10-29.json";
import domains from "../../data/measurements/skill-domains-2026-10-29.json";
import files from "../../data/measurements/skill-requires-2026-11-04T1046.json";
import {skillFactsFile} from "../../packages/protocol/src/skill-catalogue-files.ts";

// Both repositories: the skill moved to intuition-box/ARP on 2026-11-09, and its Wieedze/ARP atom
// stays on chain (no deletion), so a reader may still land on either label.
const FIRST_PARTY = [
    {repo: "intuition-box/ARP", skill: "arp", file: "skills/arp/SKILL.md"},
    {repo: "Wieedze/ARP", skill: "arp", file: "skills/arp/SKILL.md"},
];

const out = skillFactsFile({
    measuredOn: "2026-10-29",
    installs: installs.rows,
    domains: domains.rows,
    files: (files as unknown as {rows: {repo: string; skill: string; status: string; description?: string | null}[]}).rows, // the measurement's row shape
    firstParty: FIRST_PARTY.map((own) => ({...own, text: readFileSync(own.file, "utf8")})),
});

const path = "data/catalogue/skill-facts.json";
writeFileSync(path, `${JSON.stringify(out, null, 0)}\n`);

const described = Object.values(out.facts).filter((fact) => fact.description.length > 0).length;
const counted = Object.values(out.facts).filter((fact) => fact.installs !== null).length;
console.log(`${Object.keys(out.facts).length} skills · ${described} with a description · ${counted} with a count`);
console.log(`written to ${path}`);
