# 169 — The x402 list against the chain

**Task:** `docs/tasks/180-the-list-against-the-chain.md`
**Completed:** 2026-12-22
**Commit:** 1998918a, 9adc5bdb on `task/180-list-vs-chain`
**Verifier verdict:** PASS (second round)

## What shipped

- `scripts/measure/x402-observed.ts`: per payee, the schemes and networks its resources accept, the prices asked, the mean transfer, listed calls per transfer, listed payers per chain payer.
- `data/measurements/x402-observed-2026-12-22T1857.json`: one run, blocks 72,582,102 to 73,878,102 on Base, 52,483 resources listed.
- `.claude/choices/0222-observed-first.md`: dated amendment. For the ten most called Base payees, batching and another network are ruled out by measurement, and other USDC by reasoning. The list's calls are not payments settled on Base. What it counts is not stated.
- `apps/web/public/docs/x402-feed.md`: dates both runs (15:47 3.8 to 35, 18:57 5.7 to 35.2) and gives the scoped finding.

## Surprises

- The top payee's listed calls rose from 2,259,538 to 3,993,926 between the 15:47 and 18:57 runs. Over the same time its 30-day transfers fell from 598,946 to 582,857. So the list's figure is not a rolling count of those payments.
- One payee asks a single price of 0.02 USDC, yet its mean transfer is 0.018436 USDC. Some of its transfers are smaller than a call's price.

## Decisions made

- **No cause asserted**: the amendment rules causes out and names none. No new ADR, since the amendment sits in `0222`.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The first round failed on check 3, because the spec of the `exact` scheme was not cited. It also failed on check 2, because ten payees were generalised to the whole list. A third finding was a selective example: two of three single-price payees were named.

## Suggestions for future tasks

- A sentence that describes how an x402 scheme behaves cites `coinbase/x402/specs/schemes/`, even when the measurement already supports it.
- A finding measured on a top-N sample says "for these N" in every sentence that states it, including the public docs.
- When an argument rests on "the payees with property P", list all of them, including the one that fits less well.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The hire column, at the observed tier. Base `Transfer` logs are records nobody wrote by hand, and the task states what the third party's list measures and what it does not. No order or figure shown changes, so ARP does not move up the ladder.
