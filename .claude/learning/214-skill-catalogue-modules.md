# 214 — The skill catalogue's files, as modules

**Task:** `docs/tasks/225-skill-catalogue-modules.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/225-catalogue-modules`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/skill-catalogue-files.ts` — nine pure builders (`skillCatalogueFile`, `skillGoneFile`, `skillPathsFile`, `skillContentsFile`, `skillNodesFile`, `skillFactsFile`, `skillRequiresFile`, `skillPinsFile`, `skillsRecord`); the chain and source file named in a note come from the caller.
- `packages/protocol/src/skill-catalogue-reads.ts` — `readSkillPins` over an injected fetch, `readHeldTags` over a `GraphqlTransport`.
- Wrappers: `scripts/build/build-skill-{catalogue,gone,paths,contents,nodes,facts,requires,pins}.ts`, `scripts/seed/record-skills-catalogue.ts`.
- Tests: `packages/protocol/test/skill-catalogue-{files,reads}.test.ts`. Neither module exported from the index.
- Separate, own commit: `apps/web/src/data/skill-catalogue.json` rebuilt, 662 → 673 keys; the 662 unchanged, note and `_recordedAt` unchanged, and HEAD's script gives the same bytes.

## Surprises

- Two generated files had gone stale after 11 hand-added catalogue rows: `skill-catalogue.json` (rebuilt) and `skill-pins-13579.json` (31 of 41 repositories; not rebuilt, a rebuild would pin at a date before the listing).
- `record-skills-catalogue.ts` is wrong if run for real today (drops the 11 rows; `notTaggedButClassifiable` would be −55). Latent: it runs by hand only. Recorded in the task file, not fixed.
- The labels are inconsistent by history: four files `encodeURIComponent` the skill name, two do not. Kept as is; the module header says so.

## Decisions made

- **Raw `fetch` → `createGraphqlTransport`** in `record-skills-catalogue.ts`, same 30 s; it adds a non-OK throw and an 8 MiB cap, as task 223. No ADR; ADR `0249`.
- **The demo seller stays in `scripts/demo/`** — the user's decision of 2026-12-30; Coolify builds from that path.

## Rules touched

- `.claude/rules/code.md` — sufficient. New files: 99 % statements / 94 % branches (files), 100 % (reads).
- `.claude/rules/claims.md` — sufficient; "byte-identical" re-run by the verifier: all seven offline builders rebuilt, `git status` shows no change on `data/` or `apps/web/src/data` beyond the separate `skill-catalogue.json`; `build-skill-nodes.ts --check` matches (243 nodes, 510 skills).
- `.claude/rules/portability.md` — sufficient; no chain constant in either module.

## Suggestions for future tasks

- One package test run of four failed one test (2051/2056), not in the new files, not reproduced in three reruns. Name it if it recurs.
- Before a move, check whether each generated output is current with its input; a stale one hides as "byte-identical".

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: it puts the code behind the pre-install facts a reader sees about a skill under the package's tests, and does not move ARP up, because no new fact is recorded and none changed.
