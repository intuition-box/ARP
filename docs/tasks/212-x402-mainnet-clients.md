# Task 212 — the clients' x402 paths on mainnet 1155

**Status:** done 2026-12-23, `1b4cc78e`, verified, post-mortem `.claude/learning/201-x402-mainnet-clients.md`. Maxime, 2026-12-23: « oui fais les trois corrections », the three code findings of task 211.
ADR `0243`.
**Evidence ladder:** hire column, observed tier. A paid call on mainnet can now be written from the CLI as the payer's
line, checked against a payment on Base, and the hook reads that chain's feed at pay time. Nothing is written until a
paid line is sent, so it moves ARP up no tier today; it opens the path that would.
**Rules:** `code.md`, `security.md`, `portability.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test;
`apps/hook` lint and test; `apps/sponsor` lint and test; `apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/hook/src/x402-at-pay.ts`: the pay-time feed is the chain `ARP_TARGET` names; `apps/hook/README.md`.
2. `apps/mcp/src/line.ts` and `apps/mcp/src/desktop/loop.ts`: on 1155, `arp line` with a payment checks it with
   `checkedPayment` before any key, refuses a payment its key did not make, and `writeAccountLine` signs a buyer's
   request with the payment, the URL paid without values and the terms. A refused payment is still refused.
3. `apps/sponsor/src/routes/line.ts`: the header comment says a buyer's paid line is taken on 1155.
4. `apps/web/public/docs/x402-feed.md`, the two sentences task 211 wrote about these gaps; `try-x402.md` and `cli.md`,
   the sentences task 210 wrote that the client refuses an x402 line on 1155; `apps/cli/CHANGELOG.md`
   under Unreleased; `packaging/` regenerated; ADR `0243`.

## Do not do in this task

- Edit other pages of `apps/web/public/docs` than `x402-feed.md`, `try-x402.md` and `cli.md`, whose sentences this task
  makes false (the latter two only after task 210 merged, as agreed with the orchestrator).
- Write a refused payment on 1155, send anything on chain, or touch the version, the root `package.json` or `server.json`.

## Check

```
cd apps/mcp && bun run lint && bun run test
cd apps/hook && bun run lint && bun test
cd apps/sponsor && bun run lint && bun test
cd apps/cli && bun run test && bun run check:node && bun run packages --check
```
