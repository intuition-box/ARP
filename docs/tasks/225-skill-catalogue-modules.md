# Task 225 — The skill catalogue's files, as modules

**Status:** done 2026-12-30 on `task/225-catalogue-modules`, verified (`.claude/learning/214-skill-catalogue-modules.md`).
**Evidence ladder:** skill column, declared tier. It does not move ARP up. It puts the logic behind the files a reader
is shown about a skill before installing it — its description, what it needs, where its SKILL.md is, whether the
content server refuses it — under the package's tests and its 90 % gate.

## Why

Group 4 of `docs/tasks/221` (ADR `0249`) holds the catalogue builders and the site's assets. It is split in three
tasks, each checked on its own:
- **225, this one**: the eight `build-skill-*` files not yet moved, and `seed/record-skills-catalogue.ts`.
- 226: `build-repo-facts`, `build-outside-signals`, `build-pulse-readings`, `build-leaderboardcoup-iocs`,
  `build-withdrawn-sources`.
- 227: `build/og-image.ts` and `build/brand-assets.py`.

`build-skill-lines-feed.ts` moved in task 223.

**The demo seller stays in `scripts/demo/`**, on the user's decision of 2026-12-30 (« laisse-le dans scripts/demo »).
It runs at `https://seller.arp.intuition.box` from `scripts/demo/x402-seller.Dockerfile`, and moving it would change
the path Coolify builds from. Tasks 221 and 222 left this open.

## Deliverables

1. `packages/protocol/src/skill-catalogue-files.ts`, one pure function per file: `skillCatalogueFile`,
   `skillGoneFile`, `skillPathsFile`, `skillContentsFile`, `skillNodesFile`, `skillFactsFile`, `skillRequiresFile`,
   `skillPinsFile` and `skillsRecord`. Each takes what its script read and returns the document. Where a note names
   a chain or a source file, the caller passes it in (`skillNodesFile`'s `{id, name}`, `skillCatalogueFile`'s
   `source`). No file, no network.
2. `packages/protocol/src/skill-catalogue-reads.ts`:
   - `readSkillPins`: GitHub's newest commit at a listing time, through an injected fetch.
   - `readHeldTags`: the `has tag` positions an attestor holds, through a GraphQL transport.
3. The nine scripts are wrappers. Each keeps its header, its arguments, its JSON formatting and its output lines.
   `record-skills-catalogue.ts` keeps its two targets and the attestor check.
4. Tests, all in the package: `skill-catalogue-files.test.ts` and `skill-catalogue-reads.test.ts`, new.

Neither module is exported from the package index, for the reason task 223 gives.

`record-skills-catalogue.ts` read the indexer with a raw `fetch` and stopped on `errors`. It now goes through
`createGraphqlTransport`, at the same 30 s. That transport also throws on a non-OK status, and caps a body at 8 MiB,
as task 223 recorded for the lines.

## Checks

Every file was built before the change and after it on 2026-12-30, and each pair compared with `cmp`:

```
bun run scripts/build/build-skill-{catalogue,gone,paths,facts,requires,nodes}.ts
bun run scripts/build/build-skill-contents.ts data/measurements/skill-contents-2026-12-15T1303.json
```

All seven are byte-identical. `build-skill-nodes.ts --check` matches: 243 nodes, 510 skills.

`record-skills-catalogue.ts` was run from `HEAD` and from the branch, against the indexer on 13579, with the attestor
the committed record names. It was read-only. Both gave 662 skills, 656 tagged and 61 deliberately untagged, and the two
documents are equal but for `recordedAt`. The committed record was restored after the run.

`build-skill-pins.ts --check` was run once, unauthenticated (41 requests). It reports a difference, and the difference
is not this task's: see below. `readSkillPins` is tested over a fake fetch.

Gates:
- `packages/protocol`: lint, and test 2052 of 2056, 4 skipped, coverage passed.
- `check:scripts`, and `test:scripts` 55.
- `apps/cli` `packages --check` and `check:node`: unchanged.

## Found on the way, not caused by this task

`data/catalogue/skills-13579.json` holds 673 rows: 662 from the record of 2026-10-29, and 11 skills listed later and
added by hand (`12c17f26`, `c7722a0c`). Two files built from it were not rebuilt:
- `apps/web/src/data/skill-catalogue.json` had 662. It is rebuilt in this task, in its own commit: 673 skills, the 11
  new ones with their atom and no domain (all 11 are `untagged`). None of the 662 changed. The web's repository pages read it.
- `data/catalogue/skill-pins-13579.json` pins 31 repositories, and the catalogue names 41. The 10 not pinned are the
  repositories of the 11 later skills. A rebuild would pin them at the commit GitHub dates before 2026-10-29, before
  they were listed, which is wrong. It is left as it is, and how the content server serves those 10 is an open question.

`intuition-integrator` found two more, in `record-skills-catalogue.ts`, latent until it is run for real:
- It reads only the 662 rows of `skill-domains-2026-10-29.json`, so a real run would drop the 11 hand-added rows, and
  `skill-catalogue.json` built after it would lose them.
- The read of 2026-12-30 found 656 skills tagged where the committed record says 601, with 61 untagged: a real run
  would write `notTaggedButClassifiable` as 662 − 656 − 61 = −55, and change about 55 domains. The attestor now holds
  `has tag` positions from the OASF tags on skills the keyword table abstains on.

Neither is fixed here: the record is run by hand, and what it should count now is a decision about the tree, not a move.

## Do not do in this task

- Change a file's output, except the separate rebuild of `skill-catalogue.json`.
- Rebuild `skill-pins-13579.json`, or re-run `record-skills-catalogue.ts` for real.
- Export the new modules from the index.

## Next

Task 226: the other builders of group 4.
