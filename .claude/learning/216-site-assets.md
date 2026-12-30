# 216 — The site's assets: why their two builders stay scripts

**Task:** `docs/tasks/227-site-assets.md`
**Completed:** 2026-12-30
**Commit:** `uncommitted`
**Verifier verdict:** PASS (second run; the first failed on one dated claim)

## What shipped

- `docs/tasks/227-site-assets.md`: the decision task. `scripts/build/og-image.ts` and `scripts/build/brand-assets.py`
  stay in `scripts/`, which closes group 4 of `docs/tasks/221`.

## Surprises

- The first draft said `brand-assets.py` "last ran for `6d52b60e`". In fact `84e5ef09` changed the script a minute
  later (one lockup per GitHub theme) and wrote the two lockups. Only the favicon still dates from `6d52b60e`.
  `git log --follow -- <script>` settles this kind of claim; the commit you remember does not.

## Decisions made

- **Both builders stay scripts.** `og-image.ts` captures the built landing through a spawned Chromium, and
  `packages/protocol` spawns no process. `brand-assets.py` converts a font to paths, and porting it would add a font
  dependency for a file run by hand. No ADR: this fits ADR `0249`'s "each group reads its own files by hand", and task
  224's "What stays a script" is the precedent.
- **The ring geometry stays written twice**, in `SourceMark.tsx` and `brand-assets.py`, and the task file says so.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Check 5 and "run the command before you write it down" caught the stale
  commit reference.

## Suggestions for future tasks

- When a task cites "last ran for <sha>", run `git log --follow` on the script **and** on each output it writes. The
  outputs can have different last commits.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier, the same as tasks 225 and 226 whose group it closes. It does not move ARP up: no code
changes and no fact is added.
