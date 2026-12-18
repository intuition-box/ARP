# 0219 — What an x402 endpoint offers to be paid through is listed by recipient, beside what the feed paid there

**Status:** Accepted
**Date:** 2026-12-18
**Triggered by:** `docs/tasks/170-what-an-endpoint-offers-by-recipient.md`, follow-up 1 of task 167, from a public
exchange on dev.to (Felix, 2026-12-09, under "Your agent can't approve its own raise"): the unit under the endpoint is
(rail, payee), with "unkeyed rail" when a recipient has no row. Maxime's go for every 167 follow-up, 2026-12-18.

## Context

The feed counts an endpoint's payments under the endpoint and under each payee (ADR `0208`), but says nothing about
what the endpoint offers. An endpoint's `402` can name several networks, assets, schemes and recipients:
`https://api.onesource.io/api/chain/block-number` named two offers on 2026-12-18, `exact` and `batch-settlement`, both
Base USDC to `0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea`. A reader who sees a payee's counts cannot tell whether the
endpoint is also paid somewhere the feed never sees. The probe keeps `402` offers only with `ARP_PROBE_X402=on`, which
is off on the hosted probe (`GET /x402` answered "GET /probe or GET /healthz" on 2026-12-18), so there is no dated
reading to take them from.

## Decision

1. **`offers` on each `by_endpoint` summary**, with `offers_read_at` and `offers_unread`
   (`packages/protocol/src/x402-offers.ts`): one entry per network, asset and recipient, from a reading of the
   endpoint's own `402` (`schemes`, the lowest `price`, `offered`) and from its counted records (`payers`, `volume`).
   `keyed: false` when no counted record in the feed, of any endpoint, paid that recipient on that network: Felix's
   unkeyed rail. A recipient the records paid that the reading no longer names is an entry with `offered: false`.
2. **Offers that differ only by scheme are one entry.** A settled transfer does not say which scheme it went through,
   so per-scheme counts would repeat one set of payments under two rows.
3. **The reading is made when the feed is assembled**: one unpaid `GET` per endpoint in the build script (https only,
   no redirect, 15 s), and in the sponsoring service through the pinned client `/line` already uses for the payee
   check, at start, after each append and every 6 h, off the request path. Only the offers are kept. `ARP_X402_OFFERS=off`
   reads none.
4. **No reading, no entries**: `offers: null` and the reason. Entries are never built from the records alone.
5. **Added fields; the schema stays `arp.x402-outcomes/7`**, which the installed hooks (CLI 0.0.11, 0.0.12) read.
   Display only: nothing scores it. `by_payee` is unchanged.
6. **`X402Offer` keeps its four fields**; `x402SchemedOffersOf` returns them with `scheme`, so the terms check, the
   probe's stored readings and the hook's local offers do not change shape.

## Alternatives considered

- **One entry per offer, scheme included** — the payers and volume would repeat across schemes that share a recipient,
  and a reader adding them would double count.
- **Read the offers from the probe** — its readings of `402`s are off on the hosted probe, and turning them on is an
  operations decision outside this task.
- **Build entries from the signed terms on each record** — those are what a payer paid, not what the endpoint offers;
  they cannot show an unkeyed rail, which is the point.
- **Put `offers` on `by_payee` too** — a payee has no `402`; the endpoint is the unit Felix named.

## Consequences

**Positive:**
- A reader sees, under one endpoint, every recipient it asks to be paid by and which of them the feed holds payments
  to.

**Negative:**
- The sponsoring service and the build now make one unpaid `GET` per endpoint per read, to a URL somebody else listed.
  Bounded by the feed's own endpoints, which exclude loopback and private addresses.
- Only x402's EVM offers are read. The same OneSource endpoint also announced `tempo` payments in `www-authenticate` on
  2026-12-18, to another recipient; that is not x402 and is not listed.

**Neutral (worth knowing):**
- `offered` and `price` are as of `offers_read_at`, not as of each payment; the payee check of each record (ADR
  `0189`) is still the per-payment fact.

## References

- Related rule: `.claude/rules/claims.md` (no verdict about a seller), `.claude/rules/security.md`
- Related doc: `apps/web/public/docs/x402-feed.md` § What each endpoint offers, by recipient
- Related ADR: `0189` (terms and the payee check), `0208` (by payee), `0218` (funding)
