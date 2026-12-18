# 159 — the rail test measured against one hour of Base, and the test feed rebuilt

**Task:** `docs/tasks/169-the-rail-test-measured-and-the-test-feed-rebuilt.md`
**Completed:** 2026-12-18
**Commit:** `3310f571`, fix `08ae6815`, on `task-169-x402-followups`
**Verifier verdict:** PASS (second run)

## What shipped

- `scripts/measure/rail-threshold.ts` → `data/measurements/rail-threshold-2026-12-18T1104.json` — every USDC sender on Base over 1,800 blocks with its distinct destinations; `--join` adds names after the run.
- `data/measurements/rail-threshold-labels-2026-12-18.json` — basescan names for the 28 senders at 25 or more destinations, with `not_verbatim` marking the ones read from a summary.
- `packages/protocol/src/x402-funding.ts` rule 7, `apps/web/public/docs/x402-feed.md` rule 7, two `Hint`s in `apps/web/src/components/x402/X402Parts.tsx` — no longer say "an exchange, a bridge"; they say the test catches fan-out and cite the run.
- The test feed's rebuild landed with task 170; this task's file says so.

## Surprises

- Of 3,357 senders, 12 reached 50 destinations: six liquidity pools, two Safe multisigs, a proxy named OwnedProxy, an unverified contract and two EOAs (one delegated by EIP-7702). A bridge solver (34), an aggregator executor (49) and a HotWallet contract (33) fell below, and no wallet tagged as an exchange sent to 25 or more.
- The first verifier run failed on the one-sentence summary of the 12. The list of kinds covered 11, because the OwnedProxy was folded into "multisigs" and the 7702-delegated EOA was called "plain". The task's table was right, and the summary written from it was not.

## Decisions made

- **Threshold unchanged** — `RAIL_MIN_DESTINATIONS` stays 50. Lowering it to 30 would catch the solver and the hot wallet, and also a phishing contract and a market maker. That choice is left to Maxime and Felix. No ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check #2 caught a category summary that did not add up to its count. When a sentence sums a labelled set into kinds, add the kinds up against the count before writing it.

## Suggestions for future tasks

- When a summary groups labelled items into kinds, write the per-kind counts and check that they add up to the total.
- Commit an RPC cross-check (two endpoints returning the same log count) as a measurement, rather than mentioning it in prose.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, corroborated tier. It measures how far the funding block's rail rule can be trusted, and corrects four sites that overstated it. It does not move ARP up the ladder, but it stops a corroborated-tier display from claiming more than it shows.
