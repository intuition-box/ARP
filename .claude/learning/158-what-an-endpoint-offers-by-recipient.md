# 158 — What an x402 endpoint offers to be paid through, by recipient

**Task:** `docs/tasks/170-what-an-endpoint-offers-by-recipient.md`
**Completed:** 2026-12-18
**Commit:** `dc990f57`, `670837de` (ui-reviewer notes)
**Verifier verdict:** PASS on the first run

## What shipped

- `packages/protocol/src/x402-offers.ts`: `x402EndpointOffers`, `withOffers`, `readX402Offers`; one entry per network, asset and recipient, schemes merged, lowest price, `offered`, `keyed`, `payers`, `volume`.
- `packages/protocol/src/x402-terms.ts`: `x402SchemedOffersOf` / `x402SchemedOffersOfRequired`; `X402Offer` and the old functions keep their shape.
- `packages/protocol/src/x402-feed.ts`: `offers`, `offers_read_at`, `offers_unread` on `by_endpoint` only; note extended; schema stays `arp.x402-outcomes/7`.
- `apps/sponsor/src/x402-offers-cache.ts`, `liveOffers` in `x402-terms-read.ts`: one unpaid `GET` per endpoint through the pinned client, at start, after each append, every 6 h; `ARP_X402_OFFERS=off`.
- `scripts/build/build-x402-feed.ts`: the same read, https only, no redirect, 15 s.
- `apps/web`: `OffersCard` ("Paid through") on `/x402?u=`.
- Feeds rebuilt 2026-12-18; docs: `x402-feed.md`, `apps/sponsor/README.md`, `.env.example`. ADR `0219`.

## Surprises

- Base Sepolia's public RPCs are pruned before block 59,500,000, so the test feed (not rebuilt since 2026-12-05) needed Tenderly's gateway. It now also carries task 167's `funding` and `coverage`, which it lacked.
- The hosted probe keeps no `402` offers (`ARP_PROBE_X402` off), so the offers had to be read live rather than taken from the probe.

## Decisions made

- **Offers that differ only by scheme are one entry**: a settled transfer does not name its scheme, so per-scheme counts would double count. ADR `0219` point 2.
- **No reading, no entries**: entries are never built from records alone. ADR `0219` point 4.
- **Schema stays 7** for the installed hooks (0.0.11, 0.0.12). ADR `0219` point 5.

## Rules touched

- `.claude/rules/security.md`: sufficient. The sponsor's new outbound `GET` goes through the pinned client (no private address, no redirect, 5 s, 64 KB) and is described in `apps/sponsor/README.md`, where the sponsor's connections to caller-named URLs are listed. `docs/22` covers the node, not the sponsor, so it needed no change.
- `.claude/rules/claims.md`: sufficient. The task's `curl` check was run by the verifier on 2026-12-18 and returned the two offers (`exact`, `batch-settlement`, Base USDC to `0x52E2…f3ea`, 1000) the feed records.
- `.claude/rules/code.md`: sufficient; the two new test casts carry a comment.

## Suggestions for future tasks

- The build script's https-only check is on the URL string. A public name that resolves to a private address would still be fetched from the builder's machine. The feed's private filter (`privateProbeTarget`) is also string-level. If the build ever runs unattended, route it through a pinned resolver like the sponsor's.
- `apps/sponsor/src/main.ts` gained a stray double blank line after `FUNDING_REFRESH_MS`. Fold it into the next sponsor change.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: each endpoint's own `402`, read live, is shown beside the feed's observed payments, so a recipient the feed holds no payment to is visible. It does not move ARP up, because no fact becomes corroborated and nothing is scored.
