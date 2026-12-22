# Task 182 — two small known defects closed

**Status:** complete 2026-12-22 on `task/182-two-small-defects` (`f74042c1`, `9de46dc5`); `task-verifier` FAIL on the
first round (an evidence-ladder sentence with no column), fixed, PASS on the second; post-mortem
`.claude/learning/171-two-small-defects.md`. Maxime's « oui merge sur main et continue » after task 181; the
two rows of `.claude/STATE.md`'s known defects that needed only a small change.
**Evidence ladder:** agent column, declared tier. The ABI that reads the ERC-8004 identity registry, the declared
tier's source for an agent, no longer names a function that reverts on the canonical registry, and `tsc -b` now covers
`vitest.config.ts` (`claims.md` check 4). It moves ARP up no tier: nothing new is read or written.
**Rules:** `code.md`, `ui.md` (gates), `claims.md`, `workflow.md`. Gates: `apps/web` `tsc -b`, lint, test,
`check:tokens`.
**Required skills:** `arp-contributing`.

## What changed

- `apps/web/src/lib/abi/identity-registry.ts`: `totalAgents()` removed from the ABI fragment and its header. Nothing in
  `apps/` or `packages/` calls it (`grep -rn totalAgents apps/web/src packages`), and STATE recorded it as reverting on
  the canonical registry.
- `apps/web/tsconfig.node.json`: `vitest.config.ts` added to `include`, beside `vite.config.ts`, so `tsc -b` checks it.
  It typechecks with zero errors, as task 21 measured.
- `.claude/STATE.md`: both rows struck from known defects.

## Not done, on purpose

No other known defect is touched. The ABI's other entries are not re-probed against the canonical registry.
