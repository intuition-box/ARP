# 144 — The x402 feed by payee, and a page per payee

**Task:** `docs/tasks/156-x402-by-payee.md`
**Completed:** 2026-12-05
**Commit:** `d7b2d6c7` (branch `task/156-x402-by-payee`, from `dev` `d0542846`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/x402-feed.ts` — `by_payee` (checksummed `pay_to`) and `by_payee_network`, counted by one
  function `summariesBy` shared with `by_endpoint`; schema `arp.x402-outcomes/6`.
- `packages/protocol/test/x402-feed-by-payee.test.ts` — counting rules, checksum key, one network, totals equal to
  `by_endpoint`; `x402-feed-verified.test.ts` — service append and chain rebuild give the same `by_payee`.
- `scripts/build/build-x402-feed.ts` — Base Sepolia as the test feed's payee network; both committed feeds regenerated.
- `apps/web/src/pages/X402PayeePage.tsx`, `components/x402/X402Parts.tsx`, `services/x402-endpoint.ts` — `/x402?payee=`,
  parts shared with the endpoint page, which links each counted payee.
- `apps/web/public/docs/x402-feed.md`, `web-app.md`, `docs/34` — By payee section, schema 6, curl+jq commands with what
  they printed and on which file.

## Surprises

- The root `bun run test` timed out once on an `apps/mcp` fixed-port test under parallel load; a rerun was green.
  Not caused by this task.

## Decisions made

- **One network per payee aggregate, named in the file** — an address is one account per chain. ADR:
  `.claude/choices/0208-the-x402-feed-counts-by-payee-on-one-network.md`.
- **`endpoints` lists only counted records' endpoints** — an unchecked record does not link an endpoint to an address.
- **Schema bump to 6** — a new aggregate, unlike `verified_by`, is something a schema-pinned reader should notice.

## Rules touched

- `claims.md` check 6 — sufficient: the doc's commands were run against the local file and the live schema-5 feed, and
  the doc says which printed what (re-run by the verifier, same output).
- `code.md`, `ui.md`, `portability.md` — sufficient.

## Suggestions for future tasks

- When a feed aggregate is added, write it through the existing aggregate's function, so the agreement test covers it
  for free.
- Until the sponsor is redeployed, the live feed is schema 5 and the payee page shows records without counts.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: each record is a payment read on Base plus the payer's signed word; `by_payee` moves no
record up the ladder, it makes the same observed records readable by the address paid, widening who can consume them
without claiming corroboration.
