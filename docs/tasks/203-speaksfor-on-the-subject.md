# Task 203 — An account line stands on its subject, not on who created its edge

**Status:** done 2026-12-23, `task/speaksfor-griefing` (9a209a79, 158fdccf, a450d947, b476e7d3). intuition-integrator PASS on the third round, task-verifier PASS on the second, post-mortem `.claude/learning/192-speaksfor-on-the-subject.md`.
**Evidence ladder:** skill column, declared tier. An account's declaration on 1155 can no longer be silenced by a
stranger's edge. It keeps a declared line declared, so it moves ARP up no tier.

## Why

ADR `0232` Consequences: a third party who creates `(caip10 account, uses, skill)` before the sponsoring service makes
that account's line on that skill count for nobody, for good.

## Deliverables

1. `packages/protocol/src/pulse-usage.ts`: `speaksFor` from the subject's label, whoever created the edge.
2. Tests: a stranger's edge with a payer's outcome level on it, read as the account's and the stranger's row its own
   (fails without the change); a stranger's outcome level the service holds a position on; an account's own edge the
   service wrote on, one declarer.
3. ADR `0239`. ADR `0232`'s bullet struck through, and its Status line amended.
4. `apps/cli/CHANGELOG.md` under « Unreleased »; `packaging/` regenerated.

## Checks

```
cd packages/protocol && bun run lint && bun run test
cd apps/mcp && bun run lint && bun run test
cd apps/cli && bun run packages && bun run packages --check && bun test && bun run check:node
```

## Do not do in this task

- Read signed requests (ADR `0239`, Alternatives).
- Touch the sponsor, `apps/web/src`, or the hook's failure read.
- Touch the version, `package.json` or `server.json`.
