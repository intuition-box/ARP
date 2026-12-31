# 0250 — The observed chain read covers 30 days, the list's own window

**Status:** Accepted. Amends ADR `0223` on the window and the call cap only.
**Date:** 2026-12-31
**Triggered by:** `docs/tasks/229-x402-observed-30-days.md`. Maxime's choice, 2026-12-31: « ok continue sur la fenêtre 30 jours x402 ».

## Context

ADR `0223` reads a payee's USDC transfers on Base over 7 days, at most 40 log calls a read. The list it is shown beside,
Coinbase's x402 discovery list, gives its calls and payers over 30 days (`l30DaysTotalCalls`, `l30DaysUniquePayers`).
So the two figures on an endpoint's page cover different periods, and a reader cannot compare them.

30 days on Base is 1,296,000 blocks at 2 s a block, so 26 calls of 50,000 blocks before any range is halved.
Under 40 calls, that leaves 14 calls for halving. Measured on 2026-12-31 against PublicNode with
`readX402ChainObserved` and the sponsor's span, the four payees read took the following. A second run of
`0x7284D4…` the same day took 34 calls for 88,747 transfers.

| payee | 30-day transfers | calls | time |
| --- | --- | --- | --- |
| `0x7284D4…` | 88,786 | 32 | 30 s |
| `0x589a23…` | 106,364 | 26 | 19 s |
| `0x7697D5…` | 14,223 | 26 | 12 s |
| `0x325bdF…` | 10,998 | 26 | 10 s |

They are four of the ten payees in `data/measurements/x402-observed-2026-12-22T1857.json`: by its listed calls
#1, #2, #5 and #10, picked to span its range of transfers. The run is not committed: a check
of the cap, not a measurement.

## Decision

- **Window**: 30 days (`days: 30` in `apps/sponsor/src/main.ts`).
- **Cap**: 60 log calls a read. 26 cover the window and 34 are left for halving, against 33 left under ADR `0223`'s 40
  calls over 7 days.

The rest of ADR `0223` is unchanged: on demand, off the request path, kept 6 hours, a queue of 50 payees named by the
list or the endpoint's `402`, Base and USDC only, and no partial figure.

## Alternatives considered

- **Keep 40 calls**: the most calls a read took on 2026-12-31 was 32 to 34. A payee about twice as busy would get no figure.
- **No cap**: the cap is what keeps one payee from taking an unbounded number of calls on a public RPC.

## Consequences

- A read takes about four times as many calls. A full queue of 50 payees at 30 s each takes about 25 minutes to drain,
  so an endpoint asked about late in a burst waits longer for its first figure.
- `window_days` is 30 in every read. The web page prints it from the read, so its text changes without a code change.
- `apps/web/public/docs/x402-feed.md` says 30 days.
