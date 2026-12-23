# 200 — The x402 feed page, read against mainnet

**Task:** `docs/tasks/211-x402-feed-page-mainnet.md`
**Completed:** 2026-12-23
**Commit:** `6dbcde15` (branch `docs/x402-feed-mainnet`)
**Verifier verdict:** PASS (second pass; the first failed on two items)

## What shipped

- `apps/web/public/docs/x402-feed.md`: one file per chain. `x402-outcomes-1155.json` is live from the 1155 sponsor
  (0 records on 2026-12-23). `x402-outcomes.json` is testnet's committed copy (1 OneSource record, `signed_request`
  an object). The hook reads testnet's copy. `arp line` with a payment refuses on 1155. Refused attempts are testnet
  only. Every dated run names its chain.

## Surprises

- First pass failed on two items:
  - The record example was moved to `chainId` 1155 but kept `backed_by: "position"`. On 1155 every line is a buyer's,
    so `signature` is the only possible value (`apps/sponsor/src/routes/line.ts:138`, `:561`).
  - "every release up to 0.0.17" named an unpublished version as a release (npm had 0.0.16).
- The mainnet GraphQL query prints nothing by construction: `paid with` is not yet an atom on 1155 (`docs/34`
  line 140). The page now says so.
- `apps/sponsor/src/routes/line.ts:62-65` (header comment) still says x402 lines are refused on 1155, but the code
  at 133-145 accepts a buyer's. This is out of scope here and left for a code task.

## Decisions made

- nothing notable

## Rules touched

- `.claude/rules/claims.md`: sufficient. Check 5 applies to examples too. Changing one field of an example (the
  chain) means re-checking the fields that depend on it (`backed_by`, dates).

## Suggestions for future tasks

- When an example is moved to another chain, check every field of it against what that chain's code can produce.
- Do not write "release N" without `npm view @arp-protocol/cli version`. Name the code (`X402_FEED_URL`) instead.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: the page says on which chain each x402 record, query and example stands. It moves ARP
up no tier, because it changes what the site says, not what is recorded.
