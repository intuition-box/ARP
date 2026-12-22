# 161 — coverage by activity: the paid calls and the money below the wallet floor

**Task:** `docs/tasks/172-coverage-by-activity.md`
**Completed:** 2026-12-22
**Commit:** `964093b0` (branch `task-172-coverage-activity`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/x402-feed.ts` — `x402Coverage()` adds `records`, `records_too_few_wallets` and `volume[]`
  (one entry per network and checksummed asset, smallest unit, sorted by key, never summed); `X402Coverage` type,
  header note and `X402_FEED_NOTE` updated. Schema stays `arp.x402-outcomes/7`.
- `packages/protocol/test/x402-funding.test.ts` — existing expectation extended; one new test (split across the floor,
  two assets on two networks kept apart, `unchecked` left out, empty feed).
- `apps/sponsor/test/service.test.ts` — the `POST /line` coverage expectation gains the fields.
- `apps/web/public/docs/x402-feed.md` — Coverage example and paragraph, schema history dated 2026-12-22.
- `apps/web/public/feeds/x402-outcomes.json`, `x402-outcomes-test.json` — rebuilt 2026-12-22; diff is the three fields,
  `generated_at`, `offers_read_at` and the note.
- `packaging/claude/arp/bin/arp.js` — regenerated; `packages --check` matches.

## Surprises

none worth recording. `movesTheOrder` already skips `unchecked` and buyer-side records, so the "below" set reuses the
endpoint test unchanged; `records` includes buyer-side payments, as `by_endpoint` does, and excludes refused attempts,
which live in `refused_records`.

## Decisions made

- **Added fields, no schema bump** — the hook CLI 0.0.11 and 0.0.12 read versions 5 to 7 only; same reasoning as task
  167's `coverage`. No ADR: follows the established pattern.
- **No web display** — `coverage` describes the whole feed; the app does not show ARP's measurements of itself.

## Rules touched

- `.claude/rules/claims.md` — sufficient. One number, one context held by construction: volume keyed by network and
  asset, never added.
- `.claude/rules/code.md` — sufficient.

## Suggestions for future tasks

- When a feed-level aggregate gains fields, grep the field name sibling (`payees_too_few_wallets`) to find every
  expectation and doc example: here, two tests, one doc, two feeds.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, corroborated tier: `coverage` now says how many of the counted paid calls and how much money sit below
the 3-wallet floor, not only how many endpoints and payees; it does not move ARP up the ladder, it measures how much of
the corroborated tier can move an order.
