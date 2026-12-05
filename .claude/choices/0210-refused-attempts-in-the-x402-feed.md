# 0210 — Refused x402 attempts: a line with no payment, listed apart in the feed

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** `docs/tasks/158-refused-attempts-in-the-x402-feed.md`, the user's decisions of 2026-12-05

## Context

A seller of a pre-payment check asked for "failed and refused attempts in the same feed". Since task 154 (ADR
`0206`) the hook keeps a `payment_refused` call in `~/.arp/x402-calls.jsonl` and proposes nothing. The x402 outcomes
feed lists paid records only, and ARP's sponsoring service refused any line about an endpoint without a payment.
A refused payment settled nothing, so there is no transaction to read on any chain: whatever ARP publishes about it
is the agent's word and nothing more.

The user decided four things: a refused attempt becomes a line without a payment proof; the feed lists it apart, in
its own `refused` count, never in `failed`, `worked`, `no_delivery` or `buyer_side`; the hook never blocks; consent
is the existing sharing choice (ADR `0191`, `0203`), and "always" covers it.

## Decision

1. **A closed reason, `payment-refused`** (`USAGE_REASONS`, eight words; `PAYMENT_REFUSED`). It is in neither
   `PAID_REASONS` nor `BUYER_SIDE_REASONS`. A line with it is about an x402 endpoint: it names the exact URL called
   (values removed, ADR `0186`), never a payment, no `needs`/`with` and no skill version.
2. **The line request's struct and version are unchanged (6).** The terms the agent was refused against, when the
   hook saw the `402`, go in the existing `payTo`, `asset`, `price` and `termsAt` fields. A paid line takes its
   network from the payment; a refused one has none, so **`payTo` carries the network as CAIP-10**,
   `eip155:<chain>:0x…`. A refused request with terms must have all four, `payTo` in that form; one without terms
   has all four empty. A paid request still takes a bare address, so no request version 6 already verified changes
   meaning. The rules are in `verifyLineRequest` (`packages/protocol/src/sponsor/line.ts`), with `refusedTermsOf` to
   read them back.
3. **The sponsoring service checks the terms like a payment's** (ADR `0189`): the probe's dated reading of the
   endpoint's `402` before `termsAt`, else a live read of the signed URL through `/list-tool`'s pinned client, and
   no new outbound call pattern. A reading that disagrees refuses (`422`, rule `payee`); none writes `unchecked`.
   The URL must reduce to the tool's canonical URL and carry no value. The line is form B ending at
   `(T3 failed, because, payment-refused)`, with no `paid with` level.
4. **How a refused line is recognised on chain**: the reason level `(T3, because, payment-refused)`, whose T3 is
   `(…, has outcome, failed)` under `(agent, uses, endpoint)`, **created by ARP's sponsoring service** (`verified_by`),
   with a wallet other than ARP's own behind every level. The chain holds **one such level per agent, endpoint and
   domain**: a second refusal by the same agent adds nothing, the service answers `created: false`, keeps no second
   request and appends no record. The service keeps the request only when its plan creates that level
   (`UsageContextPlan.reasonCallIndex`), under `refused:<level id>`, first wins, served at
   `GET /line-request?line=<level id>`. `buildX402Feed` reads those levels (`X402_REFUSED_LEVELS_QUERY`, the
   predicate `because` and the object `payment-refused`), filters them by creator, and reads each request back; the
   appended feed and the rebuild agree (`packages/protocol/test/x402-feed-verified.test.ts`, `refused_records`,
   `by_endpoint` and `by_payee`).
5. **The feed, schema `arp.x402-outcomes/7`**: a top-level `refused_records`, each with `payment: null`, the signed
   terms (network from the CAIP-10 prefix, or all `null`), `signed_request` and `signed_by_writer`. Summaries gain
   `refused`. `by_endpoint` counts every listed refused record under its canonical URL. `by_payee` counts one only
   when its network is `by_payee_network`, it names a `payTo` and its `payee_check` is not `unchecked`, as for a paid
   record. A refused record is in no other count, and in neither `records` nor `payers`. The main feed lists one on
   a network it reads, or with no terms; the test feed only those on its own network (`listRefusedWithoutTerms`).
6. **Hook and CLI.** A refused row is keyed by the tool call's id, `refused:<id>` (`x402CallKey`); its terms are the
   network the refusal names, else the `402`'s single network. The proposal states that no payment backs the line.
   The answer is `arp-x402: <call id> refused|no`, the grant key `x402:refused:<id>`. `arp share send` sends it under
   the sharing choice; `arp line --x402 <call id>` writes it by hand; `arp line --reason payment-refused` takes no
   `--payment-tx`, and `--network` only with all four terms. The hook never blocks the call.
7. **The pay-time sentence** (ADR `0209`) prints refused counts, "N refused (the agent's word, no payment behind it)",
   and reads schema 7.
8. **Web**: `/x402?u=` and `/x402?payee=` show the `refused` count and a "Refused attempts" list after the paid
   records, each row marked "no payment", filtered as the summaries count them.

## Alternatives considered

- **A new struct field for the network, version 7** — every request since version 6 would have stopped verifying,
  for one field that `payTo` can carry in a standard form (CAIP-10). The brief asked to keep the version unless the
  struct truly needed it.
- **Refused records in `records` with `settlement_tx: null`** — every reader keyed on a payment would have to learn
  to skip them, and a reader that did not would count them as failures, which the user ruled out.
- **One record per refusal** — the chain holds one reason level per agent, endpoint and domain, so a rebuild from
  the chain could not reproduce per-refusal records. One per level keeps the two in agreement.
- **Keep the request on every refusal, last wins** — a later request would change what an earlier record's
  `signed_request` says. First wins, and only when the level is created.

## Consequences

**Positive:**
- A pre-payment check can read refusals beside payments, from one feed, without counting them as failures.
- No request version 6 already verified changes meaning, and no new signing site exists: the line request is the
  same EIP-712 struct (`security.md`).

**Negative:**
- **A refused record proves nothing.** No payment backs it, and nothing on any chain says the call was made. A
  seller that refuses payments and an agent that says so cannot be told apart. The feed's note says so.
- A second refusal by the same agent about the same endpoint is not recorded.
- **`arp_pulse`'s score weighs a `payment-refused` line as a failure** (`lineWeight`,
  `packages/protocol/src/pulse-score.ts`: the reason is not in `BUYER_SIDE_REASONS`, so a failure with it counts).
  This is **latent**: no such line exists on 13579 (the word's atom
  `0x5bc9f094e84d782c92d7b3c630390110254ef5f911b482d5ec0ac82f834a954c` did not exist, read 2026-12-05). Excluding
  it is a score change and a `SCORE_VERSION` bump, which this task was told not to make: the user's decision.
  **Decided 2026-12-05, task 159, ADR `0211`:** excluded, `pulse-score-5`.
- **Deploy order.** The sponsoring service must be redeployed before a client sends the word: an older one refuses
  `payment-refused` as a malformed reason, and serves no `GET /line-request?line=`.

**Neutral (worth knowing):**
- The feed holds no refused record today: none has been written.
- The site reads `refused` in a pre-7 feed as `0` and no refused record; the hook accepts schemas 5, 6 and 7 and
  says nothing of refused attempts when there are none.

## References

- Related rule: `.claude/rules/security.md` (the line request's signing site and the lines row of the signing
  table, testnet 13579 only), `.claude/rules/claims.md`
- Related doc: `apps/web/public/docs/x402-feed.md` (Refused attempts), `docs/28_THE_SIGNAL.md`,
  `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md`
- Related ADR: `0144`, `0159`, `0186`, `0188`, `0189`, `0191`, `0203`, `0205`, `0206`, `0208`, `0209`
