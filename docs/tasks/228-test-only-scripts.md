# Task 228 — The two scripts only tests import: one function moves, the rest stays

**Status:** done 2026-12-30 on `task/228-test-only-scripts`, verified (`.claude/learning/217-test-only-scripts.md`).
**Evidence ladder:** skill column, corroborated tier. `nearDomains` decides which lines count as the same domain
toward the 3-wallet threshold (`WALLETS_TO_MOVE`), in `arp_pulse` and in the reference score of `docs/34` § 5. The
two now share one function where they had two copies. It does not move ARP up: no output changes. It closes group 5
of `docs/tasks/221`, the last group of the audit.

## Why

`docs/tasks/221` put two files in group 5 because only tests import them: `scripts/measure/discovery-eval.ts` and
`scripts/measure/signal-reference-score.ts`. The rule for that group: a module if the product calls it, a script
otherwise. ADR `0249` adds that logic two places share moves to `packages/protocol`. Read by hand:

- **`signal-reference-score.ts`'s `nearDomains`** is `apps/mcp/src/handlers/pulse.ts`'s logic, retyped. Its own
  comment said so ("as `apps/mcp/src/handlers/pulse.ts` builds them"). Both take every node below a domain and every
  node above it except the root, and leave out the domain itself. The two copies could drift, and the reference score
  would then stop matching what `arp_pulse` does.
- **`referenceScore`** stays in the script. The product never calls it: `docs/34` § 5 says it is a reference, not
  ARP's verdict. It already imports `signalOf`, `scoreFrom` and `WALLETS_TO_MOVE` from `pulse-score.ts` and retypes
  none of them.
- **`discovery-eval.ts`** stays a script. `references` and `agentByName` read a model's answer for the repository
  and package names it cites, and `checkReferences` looks them up with `gh api`, npm, PyPI and skills.sh. That is
  the measurement of tasks 45c and 52, and nothing in `apps/` or `packages/` reads answers that way.

## What changed

1. `packages/protocol/src/domains.ts` adds `nearDomains(tree, domain, root)`. It takes
   `Pick<DomainTree, "subtree" | "pathToRoot">`, so the MCP tests' tree stubs still fit. The index exports it.
2. `apps/mcp/src/handlers/pulse.ts` calls it in place of its five inline lines. `near` starts empty and
   `readRecord` runs once, so the set is the same.
3. `scripts/measure/signal-reference-score.ts` imports it and drops its copy. The test moved from
   `scripts/test/signal-reference-score.test.ts` to `packages/protocol/test/domains.test.ts`, which adds two more
   cases: a domain the tree cannot place (tied parents), and the root.
4. `packaging/claude/arp/bin/arp.js` is regenerated, because the CLI bundles `pulse.ts`.

## Checks

- The reference score, run before and after on the same feed, is byte-identical once `at` is removed. That holds on
  `data/measurements/skill-lines-feed-2026-12-04.json` (11 skills, 2 domain entries) and on the live
  `https://arp.intuition.box/feeds/skill-lines.json` read on 2026-12-30 (2 domain entries, 5 near domains each). The
  domain tree was read live from testnet 13579 for both runs.
- `packages/protocol`: lint, then 2063 tests pass with coverage. `apps/mcp`: 760 tests pass. `check:scripts` passes,
  and `test:scripts` runs 54 tests (55 before, since one moved). `apps/cli`: `packages --check` and `check:node`
  pass.

## Do not do in this task

- Move `referenceScore` or anything in `discovery-eval.ts` into the package.
- Change what `arp_pulse` counts as near.

## Deliverables

1. `nearDomains` in `packages/protocol/src/domains.ts`, with its tests.
2. `pulse.ts` and `signal-reference-score.ts` calling it.
3. This file, and `.claude/STATE.md`: group 5 closed, so the audit of `docs/tasks/221` is closed too (A and B of the
   plan). C to F remain.
