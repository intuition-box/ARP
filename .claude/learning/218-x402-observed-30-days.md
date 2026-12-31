# 218 — The observed chain read covers 30 days

**Task:** `docs/tasks/229-x402-observed-30-days.md`
**Completed:** 2026-12-31
**Commit:** `uncommitted`
**Verifier verdict:** PASS (second run; the first failed on four wordings, none in the code)

## What shipped

- `apps/sponsor/src/main.ts`: the observed chain read uses `days: 30` and `maxCalls: 60` (it was 7 days and 40 calls).
  The same cache serves `GET /x402/endpoint` and `GET /x402/payee`.
- `apps/web/public/docs/x402-feed.md`: the `chain` paragraph and its example say 30.
- ADR `0250`, which amends ADR `0223`. 0223's Status line points to it.

## Surprises

- Activity at a payee moves a lot over nine days. `0x7284D4…` took 582,857 transfers in the 30 days to 2026-12-22 and
  88,786 in the 30 days to 2026-12-31. The call count for the same read went 32, then 34. A cap checked once is a
  sample, not a bound.
- The payee with the most transfers is not the one that needs the most calls: 106,364 transfers took 26 calls, and
  88,786 took 32 to 34. Bursts cause halving. Volume does not.

## Decisions made

- **30 days, the list's own window, at most 60 log calls.** 26 calls cover the window, and 34 are left for halving. ADR:
  `.claude/choices/0250-the-observed-chain-read-covers-30-days.md`.

## Rules touched

- `.claude/rules/claims.md`: sufficient. The first run failed on check 2: four payees were called "the top" and "the
  busiest", but they ranked #1, #2, #5 and #10. It also failed on check 5: append-only ADR 0223 had no pointer to its
  amendment. Check 3 failed too: the task cited step letters that `docs/tasks/221` does not have.

## Suggestions for future tasks

- When an ADR justifies a cap with a table of payees, say how they were picked and rank them in the file cited.
- When a change amends an append-only ADR, add the "Amended by" note to that ADR in the same change.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: the read counts USDC transfers on Base that no actor wrote by hand. It moves ARP no tier
higher. It only makes that fact cover the same 30 days as Coinbase's listed figures beside it.
