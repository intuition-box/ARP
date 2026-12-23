# Task 200 — x402 on mainnet 1155

**Status:** done 2026-12-23, verified at `837ed637`, post-mortem `.claude/learning/189-x402-on-mainnet.md`. Maxime, 2026-12-23: « fais la tâche x402 sur mainnet ». ADR `0237`.
**Evidence ladder:** hire column, observed tier. An x402 line on mainnet is a payer's word, and the service reads the
payment on Base before it writes it. Nothing is sent until the user turns mainnet sends on, so it moves ARP up no tier
today.
**Rules:** `code.md`, `ui.md`, `security.md`, `portability.md`, `claims.md`, `workflow.md`. Gates: `apps/sponsor` lint
and test; `apps/web` `tsc -b`, lint, test, `check:tokens`, `check:chain-binding`; `check:scripts`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/sponsor/src/routes/line.ts`: a buyer's paid x402 line on 1155, an agent's still 403.
2. `apps/sponsor/src/main.ts`: on 1155 the feed is not seeded from testnet's snapshot.
3. `scripts/build/build-x402-feed.ts --mainnet` and `apps/web/public/feeds/x402-outcomes-1155.json`.
4. `apps/web`: `x402FeedPathFor` per chain, `/feeds/x402-outcomes-1155.json` in `nginx.conf`, the no-feed state removed.
5. `security.md`, `apps/web/DEPLOY.md` (the mainnet instance), the sponsor's README, the site's docs, ADR `0237`.

## Do not do in this task

- Send anything on 1155, turn `SPONSOR_MAINNET_SENDS` on, or touch Coolify.
- Write agent x402 lines or refused payments on 1155.
- Touch `apps/mcp`, `apps/cli`, `apps/hook`, `packaging/`, the version or `server.json`.

## Check

```
cd packages/protocol && bun run test
cd apps/sponsor && bun run lint && bun test
cd apps/web && bunx tsc -b && bun run lint && bun run test && bun run check:tokens && bun run check:chain-binding
bun run check:scripts
```
