# Task 175 — observed first: the premise amended, and what the public x402 record already says, measured

**Status:** complete 2026-12-22 on `task/175-observed-first` (`dd07e68a`, `983c3cdd`); `task-verifier` PASS, post-mortem `.claude/learning/164-observed-first.md`. Maxime's decision, 2026-12-22 (D1 and D2 of the premise review).
ADR `0222`.
**Evidence ladder:** hire column (paid x402 calls), observed tier. The tier is reached here from records ARP did not
write, without a line: payments on Base, and a third party's list beside them. It moves ARP up the ladder in what ARP can
know about an endpoint before anyone writes, and it moves no order.
**Rules:** `code.md`, `claims.md`, `portability.md` (Base mainnet read, no transaction), `workflow.md`. Gates:
`check:scripts`, `test:scripts`. Only `scripts/` and docs change.
**Required skills:** `arp-contributing`.

## Why

The review of 2026-12-22 found no result line by a third party in two months (`scripts/measure/funnel.ts`), one x402
record in the feed, ARP's own, and a public record that already holds the facts a check before paying needs. The
user decided to put the observed record first (D1) and to measure it (D2). ADR `0222` holds the reasoning.

## What changed

- `.claude/choices/0222-observed-first.md`: the decision.
- `docs/12_THE_IDEA.md` and `docs/30_THE_POSITIONING.md`: one dated amendment each, pointing at the ADR. Nothing removed.
- `scripts/measure/x402-observed.ts`: reads every page of Coinbase's x402 discovery list and quotes its figures as
  Coinbase's; then, for the `--top` Base USDC payees by those calls, reads USDC `Transfer` logs to each over `--days`:
  transfers, distinct payers, payers more than once, largest payer's share, volume. A range over the RPC's cap on
  results is halved until it fits. Writes `data/measurements/x402-observed-<UTC>.json`.
- `data/measurements/x402-observed-2026-12-22T1547.json`: the first run, committed (ADR `0064`), with the funnel and
  outside-lines runs the ADR cites (`funnel-2026-12-22T1525.json`, `outside-lines-2026-12-22T1525.json`).

## What the first run says (2026-12-22, 15:47 UTC)

- The list: 52,421 resources, 52,188 called in 30 days, 4,670,788 calls by its figures, across 3,796 hosts. 136
  resources at 1,000 calls or more hold 4,411,786 of them, and 106 of those show more than 100 calls per payer. 29,536
  resources show exactly one call.
- Base, the ten payees with the most listed calls, blocks 72,524,986 to 73,820,986 (about 30
  days): 1 to 495 distinct paying wallets each; one payee's 2,845 transfers all come from one wallet; the largest
  payer's share runs from 0.008 to 1.
- The list's summed call figures are 3.8 to 35 times the transfers seen on chain for the same payee. Why is not known:
  the list does not say how it counts, a payee can take USDC that is not a call, and a resource that also accepts
  another network may have been paid there.

## Not done, on purpose

No figure reaches `/x402/endpoint`, the feed, the hook or the site: that is a later task, once the measurement has been
read. No figure from the list moves an order or is summed with ARP's.

## Do not do in this task

No change to the feed schema, the score, the floor or any service. No transaction on any chain.
