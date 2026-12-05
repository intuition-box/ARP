# 0211 — A refused payment is not scored against the tool

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** `docs/tasks/159-refused-payment-not-scored.md`, the user's go on 2026-12-05 after ADR `0210` left it open

## Context

Task 158 (ADR `0210`) added the closed reason `payment-refused`: an x402 payment refused or failed before it settled,
written as a line with no payment. The x402 feed counts it apart, in `refused`. `arp_pulse`'s score did not: `lineWeight`
excused only `BUYER_SIDE_REASONS` (`timed-out`, `proof-only`, ADR `0205`), so a `failed` line whose only reason was
`payment-refused` counted against the endpoint. ADR `0210` recorded this as latent (no such line on 13579) and the
user's decision.

## Decision

A `failed` reason of `payment-refused` gives a line no weight in `arp_pulse`'s score, like the buyer's side of a call.
A line that also gives a reason that applies still counts. `SCORE_VERSION` becomes `pulse-score-5`.

## Alternatives considered

- **Add `payment-refused` to `BUYER_SIDE_REASONS`** — that set also drives the x402 feed's `buyer_side` bucket, and ADR
  `0210` keeps refused attempts in their own `refused` bucket and `refused_records`. One extra condition in
  `lineWeight` changes the score and nothing else.
- **Keep counting it** — a refusal can come from the buyer's balance, wallet or facilitator as well as the seller, and
  nothing was paid, so it says nothing the score can hold against the tool.

## Consequences

**Positive:**
- The score and the feed agree: neither counts a refused attempt as the endpoint's failure.

**Negative:**
- A seller that refuses every valid payment is not penalised in the score by lines that say so. The feed still lists
  those lines in `refused_records`, where a reader can weigh them.

**Neutral (worth knowing):**
- No score changes today: no `payment-refused` line exists on 13579 (the word's atom
  `0x5bc9f094e84d782c92d7b3c630390110254ef5f911b482d5ec0ac82f834a954c` did not exist, read 2026-12-05).
- Such a line still counts in `failuresThatDoNotApply`, so a reader is told a failure was left out.

## References

- Related doc: `docs/28_THE_SIGNAL.md`, `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md`
- Related ADR: `0210` (amended), `0205`, `0138`, `0143`
- Code: `packages/protocol/src/pulse-score.ts` `lineWeight`
