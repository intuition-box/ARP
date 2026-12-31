# 0222 — Observed first: ARP shows what is already on the record before any line exists, and lines are added on top

**Status:** Accepted. **Amended by ADR `0251`, task 230:** the list chooses and orders one table, `/x402`'s most called endpoints, stated as the list's; it still moves no ARP order.
**Date:** 2026-12-22
**Triggered by:** `docs/tasks/175-observed-first.md`. Maxime's decision, 2026-12-22, on a review of the founding premise
(decisions D1 and D2).

## Context

`docs/12` makes the line an agent writes the fuel of the signal, and `docs/32` puts the observed tier as a rung a line
can reach. Two months after the public launch (2026-11-11), measured on 2026-12-22:

- **No line by a third party.** `scripts/measure/funnel.ts`: 17 result lines on testnet 13579 all time, all ARP's, 0 third
  party (`data/measurements/funnel-2026-12-22T1525.json`). `scripts/measure/outside-lines.ts`: 0 of 35 deposits on a line since 2026-11-11 by or for an outside wallet
  (`data/measurements/outside-lines-2026-12-22T1525.json`).
- **The x402 feed holds 1 record**, ARP's own (`apps/web/public/feeds/x402-outcomes.json`).
- **What exists without anyone writing.** Coinbase's public x402 discovery list carries 52,421 resources, with call and
  payer figures per resource (`scripts/measure/x402-observed.ts`, `data/measurements/x402-observed-2026-12-22T1547.json`).
  On Base, USDC `Transfer` logs to the ten payees with the most calls on that list name 1 to 495 distinct paying
  wallets each over 30 days; one payee's transfers all come from a single wallet.
- **What third parties replied about.** The exchanges that went somewhere (a pre-payment checker, a seller-side auditor,
  a commenter on dev.to) asked about facts observed before paying: who is paid, the price announced, whether the
  endpoint answers. None asked about a skill's line.

A line asks work of the person who gains nothing from it: it serves the next reader. At this volume the 3-wallet floor
(ADR `0143`) is never reached, so ARP's order is skills.sh's order with the facts read from a skill's files.

## Decision

**ARP shows the observed record first, and the declared record on top of it.** The mechanism of `docs/12` is unchanged:
a line is still written in form B, ranked from 3 wallets, and its deposit is still not read. What changes is what ARP
shows before a line exists, and so what a first user gets:

1. **For a skill**: what its files hold, its copies and its repository's failure issues (already built), first, without
   asking anything.
2. **For an x402 endpoint**: what the public record already says. The paying wallets on the chain the payment settles
   on, how many paid more than once, the largest payer's share, and the figures a third-party list publishes, each
   quoted with who said it and when. Never summed with ARP's own figures, never a verdict.
3. **Lines** stay the layer that explains a failure and moves the order. They are asked for once, as today.

The three tiers of `docs/32` do not change. The observed tier becomes the base of what is shown instead of a rung
reached later.

**D2, as a first step, is a measurement, not a feature**: `scripts/measure/x402-observed.ts` reads the list and the
chain and writes a dated file. Whether the figures reach `/x402/endpoint` or the hook is a later task, once the
measurement has been read.

## Drift signals checked (`docs/12`)

- Not "measure whether the agent was right": paying again is a behaviour on the record, not ground truth, and nothing
  here reads correctness (ADR `0049`).
- Not "score from other providers' assessments": a third party's list is quoted beside, with its source, and moves no
  order. The chain is read raw.
- Not a relay, not a host, not a registry of ARP's own.

## Consequences

- A first user gets something before anyone has written a line.
- ARP depends on public sources it does not control (a list's figures, an RPC's log history). Each figure carries its
  source and date. A source that stops answering leaves a figure absent, never guessed.
- The two sources disagree, and the disagreement is a finding, not an error to reconcile. On the ten payees above, the
  list's summed call figures are 3.8 to 35 times the transfers seen on chain, each source counting its own 30 days. Why is not
  known: the list does not say how it counts, a payee can take USDC that is not a call, and a resource that also
  accepts another network may have been paid there.
- `docs/12` and `docs/30` carry a dated amendment pointing here. Nothing is removed from them.

## Amendment, 2026-12-22 (task 180)

The three candidate causes in Consequences were tested or ruled out on the ten most called Base payees, one run at
18:57 UTC (`scripts/measure/x402-observed.ts`, `data/measurements/x402-observed-2026-12-22T1857.json`, blocks
72,582,102 to 73,878,102, 52,483 resources listed):

- **Batching is not it.** Every resource those ten payees are listed for accepts only the `exact` scheme, which the x402
  specification settles by a transfer of the stated amount to the stated payee through `transferWithAuthorization`
  (https://github.com/coinbase/x402/blob/main/specs/schemes/exact/scheme_exact_evm.md, read 2026-12-22). None accepts
  `batch-settlement` or `upto`.
- **Another network is not it for nine of them.** Nine accept Base only; the tenth, 0x325bdF…, also accepts Solana.
- **Other USDC is ruled out by reasoning, not measured**: it would add transfers on chain and none to the list, so it
  makes the gap smaller.
- **The transfers match the paid calls where the price allows a check.** Three payees ask a single price on every
  resource. Two ask 0.001 USDC and their mean transfer is exactly 0.001 USDC, with 5.7 and 7.6 listed calls per
  transfer. The third, 0x7284D4…, asks 0.02 USDC and its mean transfer is 0.018436 USDC: some of its transfers are
  smaller than a call's price, which can only widen the gap.

On that run, for these ten payees, the list counts 5.7 to 35.2 calls per transfer to the same payee, and 2.5 to 76.6
listed payers per wallet seen paying on chain (listed payers are summed over resources, so a wallet paying two resources
counts twice there; 0x7284D4…, with two resources, shows 11.2). For these ten payees, then, the list's calls are not
payments settled on Base, and its listed payers are not wallets seen paying on Base. Between the 15:47 and 18:57 runs
the same day, 0x7284D4…'s listed calls rose from 2,259,538 to 3,993,926 while its transfers over each run's 30 days went
from 598,946 to 582,857: the list's figure is not a rolling count of those payments either. What it counts instead is
not stated: Coinbase's documentation says only that the quality field « reports its call count and unique payer count
over the last 30 days » (https://docs.cdp.coinbase.com/x402/bazaar, read 2026-12-22), and no page read defines a call.
ARP keeps quoting the list as it states it, beside the chain, and draws no cause from the gap.
