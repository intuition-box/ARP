# Task 231 — The x402 feed carries what ARP read on chain about payees

**Status:** done 2026-12-31 on `task/231-x402-feed-observed`, verified (`.claude/learning/220-x402-feed-observed.md`).
**Evidence ladder:** hire column (paid x402 calls), observed tier. The fact is transfers to a payee, which ARP reads on
Base and which no agent wrote. It does not move ARP up a tier, since the fact is the same kind. It puts that fact in the
feed, so a reader of the file gets it as well as a visitor of the site.

## Why

The observed work listed in `docs/tasks/221` line 76 ends with "the feed's observed part". On 1155 the feed held no
record on 2026-12-31. The chain reads ARP made were on the site and its three routes, but not in the file aggregators
read.

## Decision

ADR `0252`: an added `observed` block, chain only, keyed by payee, with the list's URLs naming each payee. The schema
stays 7.

## Deliverables

1. `packages/protocol/src/x402-observed.ts`:
   - `X402FeedObserved`, `X402FeedObservedPayee` and `X402_FEED_OBSERVED_NOTE`;
   - `x402FeedObserved` and `x402ListedUrlsByPayee`, both exported from the index.
2. `packages/protocol/src/x402-feed.ts`: `X402Feed.observed?` and the `observed` parameter of `assembleX402Feed`.
3. `apps/sponsor`:
   - `X402ObservedCache.feedObserved()`, with the URLs by payee computed once per list read;
   - `currentX402Feed` passes the block in.
4. `apps/web/public/docs/x402-feed.md`, « Payments seen on chain, before any line ».
5. `packaging/claude/arp/bin/arp.js`, regenerated because the index changed.
6. Tests:
   - protocol: the block, the 20-URL cap, and a feed with and without the block;
   - sponsor: `feedObserved` reads nothing, leaves an unread payee and a read older than 12 hours out, and the served feed carries the reads with
     no listed figure.

## Checks

- `packages/protocol`: lint, then 2066 tests with coverage.
- `apps/sponsor`: 344 tests and `tsc`.
- `apps/cli`: `packages --check`, `check:node` and 130 tests.
- `apps/web`: `tsc -b`.

## Do not do in this task

- Put Coinbase's calls or payers in the feed.
- Bump the schema.
- Let any count or order read `observed`.
