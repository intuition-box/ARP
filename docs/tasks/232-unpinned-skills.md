# Task 232 — The ten catalogued repositories with no pin get one

**Status:** done 2026-12-31 on `task/232-unpinned-skills`, verified (`.claude/learning/221-unpinned-skills.md`).
**Evidence ladder:** skill column, observed tier. A content receipt is an observed record (`docs/32` line 57): the skill
was served to this agent at a pinned commit. It does not move ARP up a tier. It lets eight skills that `arp_pulse` already
shows produce one, where before none could.

## Why

The user asked to measure `arp_get_skill` on the ten repositories `data/catalogue/skill-pins-13579.json` did not hold.
On 2026-12-31, `https://content.arp.intuition.box/content/<atom>` answered **404 `unpinned` for all 11 of their skills**,
with and without `?chain=1155`. The pinned control, `mattpocock/skills` grill-me, answered 200.

`arp_pulse` puts those ids in front of agents: on 2026-12-31 a search for "cut silences video" in `video` ranked
`nateherkai/herk-edit-kit` cut-mistakes first, with its `atom_id`. An agent passing that id to `arp_get_skill`
got the 404.

The ten repositories were added to `skills-13579.json` after the pins were built, and `build-skill-pins.ts` was not run
again.

## Decision

ADR `0253`. A held pin never moves. A repository missing a pin is pinned at its own listing time, the committer date of
the first commit that put it in the catalogue. This settles the question task 225 left open
(`docs/tasks/225-skill-catalogue-modules.md` lines 72-74) and agrees with its judgment: pinning these 10 at the
catalogue's `recordedAt` of 2026-10-29 would be wrong. A first pass of this task did exactly that. `task-verifier`
failed it: 3 pins were then from before the listing, and 2 served SKILL.md files differed from the listed ones.

## What was done

1. `scripts/build/build-skill-pins.ts`:
   - keeps every pin held;
   - pins each repository missing one at its listing time, read with `git log -S` on `skills-13579.json`;
   - `--check` re-derives each pin at its own listing time.
2. `packages/protocol/src/skill-catalogue-files.ts`: `SkillPin.listedAt`, optional, and a `_note` that says a rebuild
   keeps the held pins.
3. `data/catalogue/skill-pins-13579.json` holds 41 repositories, up from 31, written by the script:
   - the 31 old pins are byte-identical;
   - the 10 new ones carry their `listedAt`: 2026-11-03T20:01:03Z for easyzoom, JimLiu and softaworks (`4e99604c`),
     2026-11-04T11:02:14Z for browser-use and louisedesadeleer (`12c17f26`), and 2026-11-04T08:06:16Z for the other
     five (`c7722a0c`).
4. `--check` on 2026-12-31 names 10 of the 31 old pins and none of the new ones. GitHub answers a different commit at
   `recordedAt` for:
   - the six `superpowers` copies: `101-skills`, `bankai-skills`, `its-a-skill-issue`, `magentosh`, `qu-skills` and
     `skills-shell`;
   - `coreyhaines31/marketingskills`, `designed-by-ai/skills`, `juliusbrussee/caveman` and `leonxlnx/taste-skill`.

   Why was not checked. It could be a rewritten history, or a commit pushed later with an earlier committer date
   (`_limits`). They are not moved.
5. `apps/mcp/test/content.test.ts`: the `unpinned` case had used easyzoom's atom, which is now pinned. The test now
   removes that pin through a mocked `data.js` instead.
6. `packaging/claude/arp/bin/arp.js` was regenerated because the bundled pins changed.

## Result, served locally from this tree with no signer, 2026-12-31

| answer | skills |
| --- | --- |
| 200 | easyzoom webpage-to-markdown, JimLiu baoyu-url-to-markdown, softaworks web-to-markdown, WyattBlue auto-editor, Melvynx short-editing, clueso-ai remove-filler-words, browser-use video-use, louisedesadeleer cut-video |
| 409 `ambiguous` | herk-edit-kit cut-silences and cut-mistakes (2 paths each), affaan-m/ECC video-editing (4 paths), each with different contents |

The three `ambiguous` answers come from the server's existing rule: it does not pick between copies whose contents
differ. Changing that rule is a separate decision and is not part of this task.

## Gates

- `apps/mcp`: `bun run test`, 760 passed. `bun run lint`.
- `apps/cli`: `bun run packages --check`, `check:node`, `bun run test` (130 pass).
- `packages/protocol`: `bun run lint`, `bun run test` (2066 pass, 4 skipped).
- `check:scripts` (exit 0), `test:scripts` (54 pass). `build-skill-pins.ts` has no test of its own; `scripts/` is outside the coverage gate.

The live server serves these pins once `main` is deployed.

## Do not do in this task

- Re-pin an existing repository.
- Change the `ambiguous` rule.
- Pin repositories that are outside the catalogue.
