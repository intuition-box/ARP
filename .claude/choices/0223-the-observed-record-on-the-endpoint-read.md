# 0223 — The observed record is read off the request, on demand for the chain, and served on the endpoint read only

**Status:** Accepted. **Amended by ADR `0250`, task 229:** the chain read covers 30 days, at most 60 log calls a read. **Amended by ADR `0251`, task 230:** the record is also served on `GET /x402/payee` and `GET /x402/listed`, and the list's 25 most called payees are read in advance. **Amended by ADR `0252`, task 231:** the feed carries the chain reads, keyed by payee.
**Date:** 2026-12-22
**Triggered by:** `docs/tasks/176-observed-on-the-endpoint-read.md`, the follow-up ADR `0222` named. Maxime's go, 2026-12-22.

## Context

ADR `0222` puts what the public record says about an x402 endpoint before any line. Its measurement read two sources:
Coinbase's x402 discovery list and USDC `Transfer` logs on Base. Serving them to a check that runs before a payment raises
three questions: how to read a list that cannot be queried one resource at a time (its `resource`, `query` and `payTo`
parameters are ignored, measured 2026-12-22), how to read a chain whose busiest payees take hundreds of thousands of
transfers a month, and where to serve the result.

## Decision

- **The list**: every page, at start and once a day, kept as an index by the feed's canonical URL. Its figures are quoted
  with its source and the time ARP read it, never re-derived or summed with ARP's.
- **The chain**: one payee at a time, read the first time an endpoint is asked about, off the request path, over 7 days,
  kept 6 hours; an older read is served with its `read_at` while the next is queued. At most 40 log calls a read: a
  busier payee gets no figure and the reason, never a part. The queue holds 50 payees, and only payees the list or the
  endpoint's own `402` names, so a caller cannot make the service read an address of its choosing.
- **Where**: `observed` on `GET /x402/endpoint` only. The feed file is unchanged, and so is its schema; the read's schema
  stays `arp.x402-endpoint/1`, the field being added.
- `ARP_X402_OBSERVED=off` turns it off. The RPC is the funding read's (`ARP_X402_LOGS_RPC_8453`, else PublicNode).

## Consequences

- The first answer about an endpoint has no chain figure. A checker that needs one asks again.
- The service fetches about 174 MB from Coinbase a day (53 pages, 173,528,254 bytes on disk on 2026-12-22) and keeps an index of some 52,000 entries
  in memory.
- A read stops at 40 log calls, about 800,000 transfers at PublicNode's 20,000 results an answer, and a payee past that
  is not counted. The limit is latent: on 2026-12-22 the list's busiest payee was read over 7 days within it (about
  27,000 transfers, in under 9 s, a live run not committed).
- "Only payees the list names" bounds what the route can be made to read, not who chooses them: anyone can list a
  resource on Coinbase's list with any `payTo`. The queue and the list's size are the bound.
- The service depends on two outside sources. Either failing leaves its half `null` with why; neither stops the read.
