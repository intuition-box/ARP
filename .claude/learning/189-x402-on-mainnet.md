# 189 — x402 on mainnet 1155: a buyer's line, its own feed, its own service

**Task:** `docs/tasks/200-x402-on-mainnet.md`
**Completed:** 2026-12-23
**Commit:** `46b005a6`..`837ed637` on `feat/x402-mainnet`, rebased on `origin/dev`
**Verifier verdict:** PASS (second pass; the first failed on a stale snapshot)

## What shipped

- `apps/sponsor/src/routes/line.ts`: on 1155, `/line` takes a buyer's paid x402 line, kept by its payment. An agent's line gets 403. A refused payment gets 401, because `verifyLineRequest` requires an agent.
- `apps/sponsor/src/main.ts`: the mainnet service seeds its feed from nothing unless `SPONSOR_X402_FEED_SEED` names a file. It reads its payment networks through `x402FeedNetworks('main')`, so a test network refuses to start.
- `packages/protocol/src/x402-feed.ts`: `requestChainId`. A kept request signed for another chain reads as none. There is one new test for it.
- `scripts/build/build-x402-feed.ts --mainnet` and `apps/web/public/feeds/x402-outcomes-1155.json`, which has 0 records and trace `eip155:1155`. The builder reads 1155's `arp.sponsorUrl` first, then falls back to `https://sponsor-mainnet.arp.intuition.box`.
- `apps/web`:
  - `x402FeedPathFor` gives each chain its own path, and `useX402Feed` keys the query by chain.
  - `FeedNotOnChain` is removed.
  - `X402Watch` reads no feed on mainnet.
  - `nginx.conf` forwards `/feeds/x402-outcomes-1155.json` and falls back to the snapshot.
  - `DEPLOY.md` documents the mainnet instance.
- ADR `0237`, `security.md` (the mainnet row and the signature site), the site's docs, and `docs/27` row 2.

## Surprises

- The first verification failed on the committed snapshot. It had been built before the fix that made `--mainnet` default to the mainnet service, so it said `signed_requests_from: null`, and the committed script no longer produces that. Rebuilding it to a scratch file and diffing showed the gap.
- The brief's evidence-ladder answer said "corroborated". The task file said "observed, no move". The task file was right: 0 records on 1155, and sends are off.

## Decisions made

- **Each chain keeps its own feed and its own ledger.** So one Base payment can back one line on each chain, and no feed holds both. ADR: `.claude/choices/0237-x402-on-mainnet.md`.
- **No test network on 1155.** Test USDC never backs a line paid for in real TRUST. ADR `0237` item 5.

## Rules touched

- `.claude/rules/claims.md`: sufficient. "Commit the script, not the number" caught the stale snapshot.
- `.claude/rules/security.md`: amended in place (the mainnet row and the signature site), under ADR `0237`.

## Suggestions for future tasks

- After a fix changes a builder's defaults, rebuild every committed snapshot it produces in the same commit, then diff.
- `nginx.conf`'s 1155 route was not run, because no Docker daemon was available. Check it once on the deployed site.
- `apps/mcp/src/desktop/loop.ts:602` still says x402 lines on 1155 come later. Fix it with the client-side session.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: on 1155 a buyer's x402 line is a payer's word that the service checks against a payment read on Base, but mainnet sends are off and no record exists, so it moves ARP up no tier today.
