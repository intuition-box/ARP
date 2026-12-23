# 191 — GitHub's language bar shows the code, not the bundles

**Task:** `docs/tasks/202-gitattributes.md`
**Completed:** 2026-12-23
**Commit:** `f0e84231`
**Verifier verdict:** PASS (second pass; the first failed on a claim error)

## What shipped

- `.gitattributes` — `packaging/**` and `.claude-plugin/**` marked `linguist-generated`, nothing else.
- `docs/tasks/202-gitattributes.md` — the task, its measurement on `main` with the two commands, the check.
- `.claude/STATE.md` — row 202 and the header line.

## Surprises

- The first "Measured" section paired GitHub's `languages` figure (drawn from `main`) with a bundle size taken from the
  dev worktree, whose bundles are newer: 4,633,388 against 4,627,329 on `main`, which left a wrong remainder of 2,593
  bytes. Measured on `main`, bundles 4,627,329 plus five hand-written files 8,652 equal the API's 4,635,981 exactly.
- linguist's `documentation.yml` excludes `^[Dd]ocs?/`, so `docs/design`'s HTML was never in the bar. Verified at the
  source, not assumed.

## Decisions made

- **No ADR** — a presentation attribute with no protocol effect, agreed with the orchestrator.

## Rules touched

- `.claude/rules/claims.md` — sufficient; check 2 (one number, one context) caught the branch mix-up.

## Suggestions for future tasks

- A figure GitHub computes is computed on the default branch: measure the files on `origin/main`, not in the worktree.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

None: it changes how GitHub draws the repository page and nothing ARP records or states, so it moves ARP up nothing;
accepted as an honest answer for a user-requested presentation change.
