# Task 203 — An account line stands on its subject, not on who created its edge

**Status:** in progress 2026-12-23 on `task/speaksfor-griefing`.
**Evidence ladder:** skill column, declared tier. An account's declaration on 1155 can no longer be silenced by a
stranger's edge. It keeps a declared line declared, so it moves ARP up no tier.

## Why

ADR `0232` Consequences: a third party who creates `(caip10 account, uses, skill)` before the sponsoring service makes
that account's line on that skill count for nobody, for good.

## Deliverables

1. `packages/protocol/src/pulse-usage.ts`: `speaksFor` from the subject's label, whoever created the edge.
2. A test: a stranger's edge, a payer's outcome level on it, read as the account's, the stranger's row its own. It
   fails without the change.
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
