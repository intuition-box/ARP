# 171 — two small known defects closed

**Task:** `docs/tasks/182-two-small-defects.md`
**Completed:** 2026-12-22
**Commit:** `f74042c1`, `9de46dc5` (ladder sentence)
**Verifier verdict:** PASS (round 2)

## What shipped

- `apps/web/src/lib/abi/identity-registry.ts` — `totalAgents()` removed from the ABI fragment and its header; no caller in `apps/` or `packages/`.
- `apps/web/tsconfig.node.json` — `vitest.config.ts` added to `include`, so `tsc -b` checks it (zero errors, as task 21 measured).
- `.claude/STATE.md` — both known-defect rows struck through with the closing note.

## Surprises

- Round 1 failed only on the evidence-ladder line, "none of the three columns; hygiene". This is the same failure as post-mortem 72 round 1. A hygiene task still has to name the column its code serves.

## Decisions made

- **`ui-reviewer` skipped** — the change is an ABI constant and a tsconfig `include`, with no component, style or copy change. The verifier accepted that.

## Rules touched

- `.claude/rules/workflow.md` — sufficient. The ladder sentence is required even for hygiene, and the precedent (PM 72) was already there.
- `.claude/rules/claims.md` — check 4 is satisfied: `tsc -p tsconfig.node.json --listFilesOnly` lists both config files.

## Suggestions for future tasks

- For a hygiene task, name the column the touched code serves (here, agent column, declared tier, for the ERC-8004 ABI) and say it moves no tier. Writing "none" fails verification.
- When a tsconfig `include` changes, cite `--listFilesOnly` output rather than a bare `tsc -b` exit code.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Agent column, declared tier. The ABI that reads the ERC-8004 identity registry no longer names a function that reverts on the canonical registry, and `tsc -b` now covers `vitest.config.ts`. It moves ARP up no tier, because nothing new is read or written.
