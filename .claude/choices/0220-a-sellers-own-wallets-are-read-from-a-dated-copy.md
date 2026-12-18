# 0220 — A seller's own wallets are read from ARP's dated copy of its list

**Status:** Accepted
**Date:** 2026-12-18
**Triggered by:** `docs/tasks/171-a-sellers-own-wallets.md`, follow-up 2 of task 167, on Maxime's go ("toute").

## Context

APIbase publishes the wallets it pays its own x402 endpoints from (`https://apibase.pro/policy/test-wallets.json`, 20
addresses under four labels, found by Phoenix on dev.to on 2026-12-09). A payer on a seller's own list is the seller's
traffic by the seller's word: a stronger fact than a funding link (ADR `0218`), and one that needs no hop. The feed should
say how many of an endpoint's payers are on it.

## Decision

1. **A dated copy, not a live read.** ARP keeps each list in `data/catalogue/x402-declared-wallets.json`, with the source
   and the day it read it, refreshed by `scripts/build/build-declared-wallets.ts`. The feed build and the sponsoring
   service read the copy and ask no seller's server. A live read would add a third-party host the service calls on a
   schedule, let a seller change what an old feed said, and make two builds of one graph differ by the seller's state.
   The cost: a list changed by its seller is not seen until the copy is refreshed and the sponsor redeployed; `read_at`
   says which day's list a figure counts against.
2. **A list applies to hosts ARP names for it**, a host and its subdomains, set by hand when a list is added. The seller's
   list does not say which endpoints are its own; the host does, and a payee address could be shared.
3. **By endpoint only**, over the endpoint's counted records (`payee_check` not `unchecked`), as every other figure in
   `by_endpoint`. `by_payee` carries none: a payee can serve hosts of several sellers.
4. **`null` means no list known**, never "none of the payers": the card is absent rather than showing zero.
5. **A wallet on the list that never paid is not counted.** The list says whose wallets they are, not that they paid; the
   first activity of each listed wallet is measured apart (`scripts/measure/declared-wallets.ts`), not put in the feed.
6. **Added field, schema stays 7**, display only, read by no score (as ADR `0218`, `0219`).

## Consequences

On 2026-12-18 no APIbase endpoint is in the feed, so every `declared` is `null` and no card shows. The mechanism is
tested on recorded shapes and on the committed copy. The sponsor's Docker allowlist adds the catalogue file.
