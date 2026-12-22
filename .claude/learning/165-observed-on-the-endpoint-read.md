# 165 — What the public record says, on one endpoint's read

**Task:** `docs/tasks/176-observed-on-the-endpoint-read.md`
**Completed:** 2026-12-22
**Commit:** `9262fe15`, fix `7fb23e3a` (branch `task/176-observed-read`)
**Verifier verdict:** PASS (second round)

## What shipped

- `packages/protocol/src/x402-observed.ts` — the Coinbase list indexed by canonical URL, every page read, a payee's USDC transfers on Base over a window (a refused range is halved, calls are capped).
- `apps/sponsor/src/x402-observed-cache.ts` — the list read at start and then daily. A payee's chain read is queued on first ask and kept 6 h. The queue holds at most 50 payees, all from the list or the endpoint's own 402.
- `apps/sponsor/src/routes/line.ts`, `main.ts`, `service.ts` — `observed` on `GET /x402/endpoint` only; `ARP_X402_OBSERVED=off`.
- `apps/web/public/docs/x402-feed.md` — « What the public record already says ».
- ADR `0223`; tests: 9 in protocol, 5 in the cache, 1 in the service test.

## Surprises

- Coinbase's list ignores `resource`, `query` and `payTo`. Its `limit` comes back as 20 below 20 and as 1000 above 1000, so 1000 is the page size that works (re-tested by the verifier with curl).
- The busiest listed payee had 598,946 transfers over 30 days but only about 27,000 over the last 7. Traffic dropped; it is not truncation: one 50,000-block call and four 12,500-block calls returned the same 3,467 logs.

## Decisions made

- **Read off the request path, chain on demand, served on the endpoint read only** — the list is read daily, a payee's transfers when first asked about, and the feed is unchanged. ADR: `.claude/choices/0223-the-observed-record-on-the-endpoint-read.md`.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Round 1 failed on check 1: the ADR said the busiest payees are past the 40-call cap, and the task's own smoke had counted the busiest one. The size also gave `du -sh` MiB as MB.

## Suggestions for future tasks

- Before writing what a cap excludes, compute what the cap holds (calls × results per answer) and compare it with the largest measured case.
- Quote a size from `du -b`, not `du -sh`, which reports MiB.
- Avoid `Math.max(...spread)` over unbounded data: Bun throws RangeError at 800,000 arguments.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: before a payment, the check now shows a third party's list and the chain's transfers to the payee, records no actor wrote by hand. It moves ARP up in what is served before any line is written, and moves no order.
