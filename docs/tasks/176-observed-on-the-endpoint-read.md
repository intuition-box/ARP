# Task 176 — what the public record says, on one endpoint's read

**Status:** complete 2026-12-22 on `task/176-observed-read` (`9262fe15`, `7fb23e3a`); `task-verifier` PASS, post-mortem `.claude/learning/165-observed-on-the-endpoint-read.md`. Maxime's go, 2026-12-22 (the follow-up of task 175). ADR `0223`.
**Evidence ladder:** hire column (paid x402 calls), observed tier. A check before a payment now reads, for one endpoint,
the payments the chain shows to its payee and a third party's figures, without anyone having written a line. It moves
ARP up the ladder in what it serves before a line, and moves no order.
**Rules:** `code.md`, `security.md` (a public route reads an outside list and a chain; no signature), `portability.md`
(Base mainnet read, no transaction), `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test, `apps/sponsor`
lint and test, `apps/web` (`tsc -b`, lint, test, `check:tokens`; the doc changed), `check:scripts`, `test:scripts`,
`apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Why

ADR `0222`: ARP shows the observed record first. Task 175 measured it in a script; this serves it where a check before a
payment already asks (`GET /x402/endpoint`, task 173).

## What changed

- `packages/protocol/src/x402-observed.ts`: `x402ListedIndex` (the list keyed by canonical URL), `readX402Listed` (every
  page), `summariseTransfers`, `readX402ChainObserved` (a payee's USDC transfers over a window, a refused range halved,
  a cap on calls), the `X402Observed` block and its note. `X402EndpointRead` gains an optional `observed`.
- `apps/sponsor/src/x402-observed-cache.ts`: the list read at start and daily; a payee's chain read queued on first ask,
  kept `chainTtlMs`, an older read served while the next runs; at most `maxQueue` payees, from the list or the endpoint's
  own reading only.
- `apps/sponsor`: `GET /x402/endpoint` adds `observed`; `main.ts` builds the cache (7 days, 40 calls, 6 h, 50 payees),
  `ARP_X402_OBSERVED=off` turns it off.
- `apps/web/public/docs/x402-feed.md`: « What the public record already says ».
- Tests: 9 in `packages/protocol/test/x402-observed.test.ts`, 5 in `apps/sponsor/test/x402-observed-cache.test.ts`, 1 in
  `apps/sponsor/test/service.test.ts` (list, chain, payee from the endpoint's offers, the feed carries none of it).

## Not done, on purpose

No figure reaches the feed, the hook, the site or any order. No other network than Base.

## Do not do in this task

No change to the feed's schema, the floor or the score. No verdict word. No address read that neither the list nor the
endpoint's own reading names.
