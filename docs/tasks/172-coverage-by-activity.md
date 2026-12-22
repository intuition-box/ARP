# Task 172 — coverage by activity: the paid calls and the money below the wallet floor

**Status:** complete 2026-12-22 on `task-172-coverage-activity` (`964093b0`); `task-verifier` PASS, post-mortem `.claude/learning/161-coverage-by-activity.md`. Maxime's go ("construis la couverture par activité",
2026-12-22).
**Evidence ladder:** hire column (paid x402 calls), corroborated tier. `coverage` said how many endpoints and payees sit
below the 3-wallet floor; it now also says how many of the counted paid calls, and how much of the money, sit there. It
does not move ARP up the ladder: it says how much of the corroborated tier can move an order, by activity as well as by
count.
**Rules:** `code.md`, `claims.md` (one number, one context: never add across networks or assets), `workflow.md`. Gates:
`packages/protocol` lint and test, `apps/sponsor` lint and test, `apps/web` (`tsc -b`, lint, test, `check:tokens`; the
doc and the feeds changed), `check:scripts`, `test:scripts`, `apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Why

Phoenix (phoenixilands) on dev.to, comment `3om35` under "Twenty-one payers…", 2026-12-11: over his index of 3,132 Base
sellers, those with 3 payers or fewer are 67.8% of the rows and 0.43% of the calls (about 0.52% of the volume). A share of
endpoints below the floor overstates how much activity the floor leaves unranked, and `coverage` gave only that share.

## What changed

`x402Coverage()` in `packages/protocol/src/x402-feed.ts` adds three fields to `coverage`, over the records `by_endpoint`
counts (`payee_check` not `unchecked`):

- `records`: those records;
- `records_too_few_wallets`: those made at an endpoint counted in `endpoints_too_few_wallets`;
- `volume`: one entry per network and asset (`network`, checksummed `asset`, `volume`, `volume_too_few_wallets`), in the
  asset's smallest unit, sorted by key. Never summed across assets or networks.

Added fields only: the schema stays `arp.x402-outcomes/7`, because the hook CLI 0.0.11 and 0.0.12 read versions 5 to 7.
No score and no order reads them. `X402_FEED_NOTE` and the header note in `x402-feed.ts` say so;
`apps/web/public/docs/x402-feed.md` gains the fields in its Coverage example and paragraph and the date in the schema
history.

Tests: the existing coverage expectations in `packages/protocol/test/x402-funding.test.ts` and
`apps/sponsor/test/service.test.ts` gain the fields; one new test checks a split on both sides of the floor, two assets on
two networks kept apart, an `unchecked` payment left out, and an empty feed.

Both feeds rebuilt on 2026-12-22 (the test feed through `https://base-sepolia.gateway.tenderly.co`, as in task 169):
`apps/web/public/feeds/x402-outcomes.json` and `x402-outcomes-test.json`, 1 record each, coverage `records` 1,
`records_too_few_wallets` 1, volume 1000 of 1000 (0.001 USDC) on `eip155:8453` and `eip155:84532` respectively. The diff
is the three fields, `generated_at` and `offers_read_at`, and the note. `packaging/claude/arp/bin/arp.js` regenerated:
it bundles the protocol.

## Not done, on purpose

No web display. `coverage` describes the whole feed, not an endpoint or a payee, and the endpoint and payee pages are
the only x402 pages; the app does not show ARP's own measurements of itself.

## Do not do in this task

No change to `WALLETS_TO_MOVE`, `movesTheOrder`, the score or the schema version. No sum across networks or assets.
