# 217 — The two scripts only tests import: one function moves, the rest stays

**Task:** `docs/tasks/228-test-only-scripts.md`
**Completed:** 2026-12-30
**Commit:** `uncommitted`
**Verifier verdict:** PASS (second run; the first failed on the evidence-ladder tier)

## What shipped

- `packages/protocol/src/domains.ts`: `nearDomains(tree, domain, root)`, exported from the index. It takes
  `Pick<DomainTree, "subtree" | "pathToRoot">`.
- `apps/mcp/src/handlers/pulse.ts` and `scripts/measure/signal-reference-score.ts` call it in place of their two copies.
- `packages/protocol/test/domains.test.ts`: the test moved from `scripts/test/`, plus two cases (tied parents, the root).
- `packaging/claude/arp/bin/arp.js` regenerated. This closes group 5 of `docs/tasks/221`.

## Surprises

- The first header claimed the observed tier. `nearDomains` reads no runtime record. It decides which lines count as
  the same domain toward `WALLETS_TO_MOVE`, and that is corroborated.

## Decisions made

- **`referenceScore` and `discovery-eval.ts` stay scripts.** The product calls neither (`docs/34` § 5; model-answer
  reads for tasks 45c and 52). ADR `0249` covers this; no new ADR.

## Rules touched

- `.claude/rules/portability.md`: sufficient (shared protocol logic goes in `packages/protocol`).
- `.claude/rules/claims.md`: sufficient. The byte-identical before/after run on two feeds backs "no output changes".

## Suggestions for future tasks

- Name the tier from what the code decides (whose record, how many wallets), not from the feature it serves.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, corroborated tier: `nearDomains` fixes which lines count as the same domain toward the 3-wallet
threshold. It does not move ARP up: the reference score is byte-identical before and after.
