# 221 — The ten catalogued repositories with no pin get one

**Task:** `docs/tasks/232-unpinned-skills.md`
**Completed:** 2026-12-31
**Commit:** uncommitted (branch `task/232-unpinned-skills`)
**Verifier verdict:** PASS (second pass; the first failed on an unrecorded decision that contradicted task 225)

## What shipped

- `scripts/build/build-skill-pins.ts`: keeps every held pin; pins a missing repository at its own listing time (first
  commit whose `skills-13579.json` names it, `git log -S`); `--check` re-derives each pin at its own time.
- `packages/protocol/src/skill-catalogue-files.ts`: `SkillPin.listedAt?`, `_note` says a rebuild keeps held pins.
- `data/catalogue/skill-pins-13579.json`: 41 repositories (31 + 10). The 31 are byte-identical to HEAD; the 10 carry
  `listedAt` from `4e99604c`, `c7722a0c`, `12c17f26`.
- `apps/mcp/test/content.test.ts`: the `unpinned` case removes easyzoom's pin through a mocked `data.js`.
- `packaging/claude/arp/bin/arp.js`: regenerated.
- `.claude/choices/0253-a-pin-at-its-repository-listing-time.md`.

## Surprises

- The first pass pinned the 10 at the catalogue's `recordedAt`, which task 225 (lines 72-74) had already called wrong.
  Measured: 3 of 10 repositories gave a different commit at their listing time, and 2 listed skills
  (`baoyu-url-to-markdown`, `auto-editor`) would have been served a SKILL.md older than the one listed.
- Re-running the old script would have silently moved 10 of the 31 held pins (six superpowers copies, marketingskills,
  designed-by-ai, caveman, taste-skill): GitHub now answers a different commit at `recordedAt`. Cause not checked.

## Decisions made

- **A held pin never moves; a missing one is pinned at its own listing time** — ADR `0253`. Agrees with task 225.
- **`--check` fails today and is left failing** — making it pass would move served versions (ADR `0253`).

## Rules touched

- `.claude/rules/claims.md` — sufficient; check 1 caught "follows its documented rule" stated without measuring
  whether the two dates give the same commit.
- `.claude/rules/workflow.md` — sufficient; the decision needed an ADR.

## Suggestions for future tasks

- Before rebuilding a generated file, grep `docs/tasks/` and `STATE.md` for an open question about it.
- A catalogue row added by hand needs its pin in the same commit; that gap is how task 232 came about.
- The listing time comes from this repository's git history. A squash of `dev` would move it for future rebuilds.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier (a content receipt, `docs/32` line 57). It does not move ARP up a tier, but it lets 8 more
listed skills produce receipts; 3 still answer 409 `ambiguous` under the unchanged rule.
