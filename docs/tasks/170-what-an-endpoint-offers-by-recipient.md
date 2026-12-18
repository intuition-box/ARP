# Task 170 — What an x402 endpoint offers to be paid through, by recipient

**Status:** complete 2026-12-18 on `task-170-felix-unit` (`dc990f57`, `670837de`); `ui-reviewer` and `task-verifier` PASS, post-mortem `.claude/learning/158-what-an-endpoint-offers-by-recipient.md`. Follow-up 1 of task
167 (`docs/tasks/167-where-the-payers-money-came-from.md`). Maxime's go for every 167 follow-up, 2026-12-18.
**ADR:** `0219`.
**Rules:** `code.md`, `claims.md` (never a verdict about a seller), `security.md` (an outbound `GET` to a listed URL),
`portability.md`, `ui.md`, `workflow.md`. Gates: `packages/protocol`, `apps/sponsor`, `apps/web` (`tsc -b`, lint, test,
`check:tokens`), `check:scripts`, `test:scripts`, `apps/cli` (test, `check:node`, `packages --check`).
**Required skills:** `arp-contributing`.

**Evidence ladder:** hire column (paid x402 calls), observed tier: it shows, beside the feed's observed payments, every
recipient an endpoint's own `402` names and which of them the feed holds payments to. It does not move ARP up: no new
fact is corroborated, and nothing is scored.

## Why

Felix (dev.to, 2026-12-09, in `ARP-business-dev/outreach/log.md`): the unit under the endpoint is (rail, payee), with
"unkeyed rail" when a recipient has no row. The feed counted payments by endpoint and by payee, and said nothing about
the rails an endpoint offers that no payment in the feed went through.

## What was built

1. **`packages/protocol/src/x402-offers.ts`**: `x402EndpointOffers` (one entry per network, asset and recipient:
   schemes, lowest price, `offered`, `keyed`, `payers`, `volume`), `withOffers`, `readX402Offers`.
   `x402-terms.ts` gains `x402SchemedOffersOf` / `x402SchemedOffersOfRequired`; `X402Offer` is unchanged.
2. **The feed**: `by_endpoint` summaries carry `offers`, `offers_read_at`, `offers_unread` (`assembleX402Feed`'s
   `offers`, `buildX402Feed`'s `offers` reader). Schema stays 7; the note says what `offers` is.
3. **`scripts/build/build-x402-feed.ts`**: one `GET` per endpoint, https only, no redirect, 15 s;
   `ARP_X402_OFFERS=off`. The header now says Base Sepolia's public RPCs are pruned before block 59,500,000.
4. **`apps/sponsor`**: `X402OffersCache` (start, after each append, every 6 h), `liveOffers` through the pinned client;
   `ARP_X402_OFFERS=off`.
5. **`apps/web`**: a "Paid through" card on `/x402?u=`: recipient (linked to its payee page when the feed counts it,
   else the explorer), `unkeyed`, `not offered now`, network · schemes · price, payers · volume, the reading's day.
6. **Docs**: `x402-feed.md` § What each endpoint offers, by recipient; `apps/sponsor/README.md`; `.env.example`.
7. **Feeds rebuilt** 2026-12-18 (`ARP_SPONSOR=https://sponsor.arp.intuition.box`; the test feed with
   `ARP_X402_RPC_84532` and `ARP_X402_LOGS_RPC_84532` at `https://base-sepolia.gateway.tenderly.co`).

## Acceptance

1. **Unit tests**: `packages/protocol/test/x402-offers.test.ts` (scheme parsing, merge by scheme, lowest price,
   unkeyed, keyed by another endpoint's records, not offered now, unchecked and non-numeric amounts left out, reasons,
   assembly and `by_payee` untouched), the `buildX402Feed` reader in `x402-feed-verified.test.ts`;
   `apps/sponsor/test/x402-offers-cache.test.ts`, `liveOffers` in `x402-terms-read.test.ts`, the route test in
   `service.test.ts`; `apps/web/src/pages/X402EndpointPage.test.tsx` (rows, links, tags, unread, no EVM offer, a feed
   before the field, no verdict word).
2. **The real record**, `apps/web/public/feeds/x402-outcomes.json`, built 2026-12-18: one entry for OneSource's
   endpoint, Base USDC to `0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea`, schemes `batch-settlement` and `exact`, price
   1000 (0.001 USDC), keyed, 1 payer, volume 1000. Checkable with
   `curl -sD - -o /dev/null https://api.onesource.io/api/chain/block-number | grep -i payment-required`, the header
   base64-decoded.
3. **The test feed**, `x402-outcomes-test.json`: one entry, Base Sepolia USDC to
   `0x000000000000000000000000000000000000dEaD`, scheme `exact`, keyed, 1 payer.

## Do not do in this task

No score, `SCORE_VERSION` or floor reads `offers`; no verdict word; no offer outside x402's EVM `accepts` (the `tempo`
`www-authenticate` offers are not read); no change to `X402Offer` or the probe; no `offers` on `by_payee`.
