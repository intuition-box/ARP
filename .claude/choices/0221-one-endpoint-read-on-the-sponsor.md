# 0221 — One endpoint's part of the x402 feed is served by the sponsor, and the URL asked about reaches it

**Status:** Accepted
**Date:** 2026-12-22
**Triggered by:** `docs/tasks/173-one-endpoint-read.md`, on Maxime's go, 2026-12-22.

## Context

A check that runs before an x402 payment, built by someone else, could read ARP's figures for the endpoint about to be
paid. Today it would download the whole feed and reduce URLs the way a line does. ARP's hook does that already, on
purpose: the URL about to be paid never leaves the machine (task 157).

## Decision

`GET /x402/endpoint?u=` on the sponsoring service returns one endpoint's part of the feed, `arp.x402-endpoint/1`: the
feed's `by_endpoint` entry, the `by_payee` entries the endpoint's counted records paid, and `too_few_wallets` by the test
`coverage` counts. It is assembled from the same store at the same instant as `/feeds/x402-outcomes.json`, so the two
never disagree, and it recomputes nothing. Any origin, never cached. An endpoint the feed holds nothing on answers 200
with `summary: null`, because the absence is the answer. A `u` with no redacted form answers 400.

## Consequences

- The URL a caller is about to pay reaches ARP's sponsoring service, and possibly the host's request log. The service
  stores nothing of it. The doc says so and names the whole feed as the private route. ARP's own hook keeps reading the
  whole feed.
- A new schema, versioned on its own. `summary` is the feed's entry as is, so it changes when the feed's schema does, and
  `feed.schema` says which.
- No score and no order reads it, and it carries no verdict word.
