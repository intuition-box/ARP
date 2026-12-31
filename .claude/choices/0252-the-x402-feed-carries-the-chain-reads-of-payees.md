# 0252 — The x402 feed carries the chain reads of payees, as an added field, schema 7

**Status:** Accepted. Amends ADR `0223`, which left the feed file unchanged.
**Date:** 2026-12-31
**Triggered by:** `docs/tasks/231-x402-feed-observed.md`. Maxime's plan, 2026-12-30 (« chaîne seulement »), and his go, 2026-12-31 (« ok continue sur la partie observé du flux »).

## Context

ARP's sponsoring service reads USDC transfers to x402 payees on Base (ADRs `0223`, `0250`, `0251`), and serves them on
`/x402/endpoint`, `/x402/payee` and `/x402/listed`. Its feed, `/feeds/x402-outcomes.json`, held none of it, and held no
record on 1155 on 2026-12-31. A reader of the feed, such as an aggregator, got nothing from ARP before a line existed.

Maxime chose, on 2026-12-30, ARP's own chain read only, without Coinbase's listed figures. The plan named a new
schema version. But every field added since schema 7 has kept it: the hook CLI installed from 0.0.10 to 0.0.19 reads
`X402_PAY_SCHEMAS`, 5 to 7 (`packages/protocol/src/x402-at-pay.ts:28`), and a schema 8 would make those hooks drop the
feed.

## Decision

- The feed the service serves carries **`observed`**: `{note, network, asset, payees}`. `payees` is keyed by
  checksummed address, sorted by the lowercased address, and holds the chain reads the service has on that network
  and asset from the last 12 hours, twice the read's TTL.
- Each payee holds the chain read's figures, the same as `chain` on `/x402/endpoint` without network, asset and
  address, which the block names once. It also holds `endpoints`, the canonical URLs Coinbase's list names that payee
  for (sorted, at most 20), and `endpoints_named`, their count.
- **Chain only:** neither the list's calls nor its payers are in the feed. A URL the list names is how a reader joins a
  payee to an endpoint, not a figure.
- **The schema stays 7**, as for every earlier added field. A rebuild from the chain alone (`build-x402-feed.ts`) and
  the committed snapshots have no `observed`.
- **A feed request reads nothing.** `feedObserved()` reports what the cache holds and queues no read.

## Alternatives considered

- **Schema 8.** Rejected: installed hooks would stop reading the feed. Nothing in `observed` changes how a record is
  read.
- **Keyed by endpoint.** Rejected: a read is of a payee, and a payee serves several endpoints. Keyed by endpoint, the
  feed would repeat one read under each URL, and a reader could sum the repeats.
- **No URLs.** Rejected: a payee address alone does not tell a reader which endpoint it belongs to.

## Consequences

- The feed's `observed` changes between two requests as reads come in. A payee leaves when the service restarts, when
  its read turns 12 hours old, or when a re-read fails. Each payee's `read_at` dates its figures; the top 25 are re-read
  within about 7 hours, so they stay.
- The payees in it are the 25 the list ranks highest, plus any a visitor asked about among those the list or the feed
  names. It is not every payee.
- Display only: no record, count, coverage or order in the feed reads it (ADR `0222`).
