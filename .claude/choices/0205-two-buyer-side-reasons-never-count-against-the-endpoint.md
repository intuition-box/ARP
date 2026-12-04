# 0205 — Two buyer-side reasons, `timed-out` and `proof-only`, never count against the endpoint

**Status:** Accepted
**Date:** 2026-12-04
**Amends:** ADR `0138` (the closed reasons: a sixth and a seventh, and what the score reads), ADR `0159`
(point 3: what `no-delivery` means), ADR `0090` (the hook's local outcomes: `paid_proof_only`)
**Triggered by:** the user's brief of 2026-12-04, carried out by `docs/tasks/150-two-buyer-side-reasons.md`.
ARP had said in public that two buyer-side reasons would be added; an x402 payer answered, in the same public
exchange, that most failed paid calls are a timeout, where the seller usually finishes the work and the loss is
that the result existed only in the response that expired. The brief: « une raison pour un appel expiré avant
toute réponse, une pour une preuve de paiement renvoyée ».

## Context

The closed reasons of a line (`packages/protocol/src/declare/usage-words.ts`) were five. `no-delivery`
(ADR `0159`) meant "paid, got nothing back". That one word held two different events: a seller who took the
payment and answered with nothing usable, and a buyer who paid, whose seller did the work, and who never
received the result because the response expired on its side. The first is about the endpoint; the second is
mostly not. `arp_pulse`'s score (`pulse-score.ts`) counted every `no-delivery` against the tool, and the x402
feed's `by_endpoint` (`x402-feed.ts`) counted it in `failed`.

## Decision

1. **Two more closed reasons**, both on the buyer's side of a call (`BUYER_SIDE_REASONS`):
   - `timed-out`: the buyer stopped waiting before any response arrived. A payment the buyer later found
     settled may be named (the `paid with` level), or none.
   - `proof-only`: the payment's proof came back (a settlement) and the result did not, and the payer puts the
     loss on its own side of the call: a response that expired, a result it did not fetch. It names its payment
     (`PAID_REASONS`), as `no-delivery` does: the sponsoring service and `arp line` refuse it without one.
2. **`no-delivery` is narrowed**: paid, the seller answered, and nothing usable came back; the payer holds the
   seller responsible.
3. **Neither new reason counts against the tool.** `lineWeight` gives a failure whose every reason is
   buyer-side the weight 0 in every domain, for every reader (`SCORE_VERSION` `pulse-score-4`); such a wallet
   is counted in `failures_that_do_not_apply`. The x402 feed keeps such a record in `records` and counts it in
   `by_endpoint[…].buyer_side`, never in `failed` (schema `arp.x402-outcomes/5`). A failure that also gives a
   reason against the tool stays the tool's.
4. **The line request stays version 6.** `reason` is a `string` in the EIP-712 struct, so new words change no
   type and nothing a signature covers. A sponsoring service built before this task refuses a request with
   either new word (`malformed`, `reason`) and accepts every other one, so the CLI and the sponsor do not have
   to ship together; the new words work once the sponsor is redeployed.
5. **Existing `no-delivery` lines stay as written** (append-only). Written before 2026-12-04, a `no-delivery`
   meant "paid, nothing back" and may be any of the three; nothing on chain tells which, and the readers count
   it as `no-delivery`, against the endpoint, as before. ARP's own demo lines (the test feed's records, the
   fake seller's empty answer) are such lines.
6. **The hook** (`apps/hook/src/classify.ts`), which records locally and writes no line: a settled payment in
   the payload with nothing else back, or with a timeout after it, is `paid_proof_only` (until now part of
   `paid_no_delivery`); `paid_no_delivery` keeps a settlement followed by any other failure; `timeout` stays
   `timeout`. The correspondence to the line's reasons is documented in that file and not wired: nothing turns
   a local outcome into a line (task 125).
7. **The atoms** `timed-out` and `proof-only` do not exist on 13579 (read 2026-12-04, ids in
   `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md`). They are created on first use by whoever writes the first line with
   them, as every reason was (`prepareUsageContext` plans a `create-atom` call for a missing word; the sponsoring service's `/line` runs it).

## Alternatives considered

- **Keep one word and add a flag** ("the seller answered: yes/no"). A flag is not a closed word and would need
  a new level or a struct field, a line-request version bump and a CLI-and-sponsor release together, for the
  same information.
- **Bump the line request to version 7** so a reader can tell an old `no-delivery` from a new one by the signed
  domain. Rejected: it forces every client to upgrade at once (v6 would stop verifying, as v5 did), and it
  would separate only lines the sponsoring service kept a request for. The date of the line already says which
  meaning it was written under.
- **Count the buyer-side reasons at a reduced weight** (0.5). Rejected: the brief says they never count against
  the endpoint, and any weight above 0 holds a lost response against the seller who did the work.
- **Name them after the hook's outcomes** (`paid-no-result`). Rejected: read beside `no-delivery`, it says the
  same thing; `proof-only` says what the buyer holds.

## Consequences

**Positive:**

- A payer whose result was lost on its own side can say so without lowering the endpoint.
- `no-delivery` now says something about the seller.

**Negative:**

- The reason is the payer's word, as every reason is: the payment proves a payment, not which side lost the
  result. A payer that wants to spare an endpoint writes `proof-only`; one that wants to harm it still writes
  `no-delivery`. Nothing here checks either.
- Old `no-delivery` lines keep counting against the endpoint, including the ones that were a lost response.
- Narrowing `no-delivery` breaks the rule `docs/34` §7 states (a word is never redefined; a new meaning is a
  new word), which task 151 wrote the same day. It was done on the user's brief, which asked for the
  redefinition; `docs/34` names it as the one exception. The alternative, a new word for the narrow meaning
  and `no-delivery` left wide, was not weighed with the user.
- A `timed-out` line without a payment names no endpoint URL (an endpoint only follows a payment, ADR `0162`),
  so it is about the tool's atom only and is not an x402 feed record.

**Neutral (worth knowing):**

- `pulse-score-4` computes the same number as `pulse-score-3` on every line on 13579 today: no line carries
  either word.
- The x402 feeds published under `apps/web/public/feeds/` were built before this task and still say schema
  `/4`; the next build writes `/5`.
- The HOL adapter output (`arp-usage.ts`) reads skill lines and was not changed: a skill line with a buyer-side
  reason would count there as a failure. It is a proposed rule for a third party, not ARP's ranking.

## References

- Related rule: `.claude/rules/security.md` (the line request's signing site: unchanged, still version 6)
- Related doc: `docs/28_THE_SIGNAL.md`, `apps/web/public/docs/lines.md`, `apps/web/public/docs/x402-feed.md`
- Related ADR: `0138`, `0159`, `0162`, `0166`, `0186`, `0189`, `0192`, `0090`
- Task: `docs/tasks/150-two-buyer-side-reasons.md`
