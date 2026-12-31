# Task 229 — The observed chain read covers 30 days

**Status:** done 2026-12-31 on `task/229-x402-window`, verified (`.claude/learning/218-x402-observed-30-days.md`).
**Evidence ladder:** hire column (paid x402 calls), observed tier. The read counts USDC transfers settled on Base:
ARP reads them from the chain, and no agent wrote them. It does not move ARP up a tier, since the fact is the same kind.
It makes that fact cover the same 30 days as Coinbase's listed figures beside it, so the two can be compared.

## Why

The first item of the observed work `docs/tasks/221` line 76 lists ("30 days, other networks, …"), the window half. Maxime chose it on 2026-12-31. The
endpoint page (`/x402?u=`) and the payee page (`/x402?payee=`) show Coinbase's listed calls and payers over 30 days, and
ARP's chain read over 7. The two cannot be compared.

## Decision

ADR `0250`, which amends ADR `0223`: 30 days, and at most 60 log calls a read. The measurement behind the cap is in
the ADR: 26 to 34 calls and 10 to 30 s for four of the ten payees measured on 2026-12-22, read on 2026-12-31.

## Deliverables

1. `apps/sponsor/src/main.ts`: `days: 30`, `maxCalls: 60`, and the comment above them.
2. `apps/web/public/docs/x402-feed.md`: the `chain` paragraph and its example say 30 days.
3. ADR `0250`.

The web page prints `window_days` from the read (`X402Parts.tsx`, `X402Before.tsx`), so no web code changes.

## Checks

- `apps/sponsor`: 337 tests pass, and `tsc --noEmit` is clean.
- No test covers `main.ts`'s wiring. The read itself, `readX402ChainObserved`, is tested in
  `packages/protocol/test/x402-observed.test.ts`. Its 30-day behaviour was run live on 2026-12-31, as ADR `0250`
  records.

## Visible after

A merge of dev into main, since Coolify deploys the sponsoring service and the site from main.

## Do not do in this task

- Other networks: the second item of that list, which needs the networks the list names, measured first.
- Put the read in the feed, or on the `/x402` list (the last two items of that list).
