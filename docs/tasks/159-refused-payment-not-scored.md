# Task 159 — A refused payment is not scored against the tool

**Status:** complete 2026-12-05 on `fix/159-refused-not-scored` (from `origin/dev` `c71c6bb4`; code `7cde8752`, docs
`56f55f9a`). `task-verifier` PASS on the second run, post-mortem `.claude/learning/147-refused-payment-not-scored.md`.
**ADR:** `0211`.
**Post-mortem:** `147`.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` `bun run test`, root `bun run check`,
`apps/cli` `packages --check`.
**Required skills:** `arp-contributing`.

## Why

ADR `0210` left open whether `arp_pulse`'s score counts a `payment-refused` line as the endpoint's failure. The user's
go, 2026-12-05, on the recommendation to exclude it.

## Build

1. `lineWeight` (`packages/protocol/src/pulse-score.ts`) gives a `failed` line no weight when its only reasons are
   buyer-side or `payment-refused`. `SCORE_VERSION` `pulse-score-5`.
2. Tests: a refused line weighs 0 in a domain and with none; with `no-delivery` beside it, it counts; three wallets'
   refused lines leave `failed` at 0 and are counted in `failuresThatDoNotApply`.
3. `docs/28`, `docs/34`, `usage-words.ts`, the MCP tool's `reason` description and
   `scripts/measure/signal-reference-score.ts` name `pulse-score-5`. STATE's known-defect row closes.

## Do not do in this task

- Change `BUYER_SIDE_REASONS` or the x402 feed: refused attempts stay in `refused` (ADR `0210`).
- Touch the line request or the sponsor.

## Acceptance

- The tests above pass; root `bun run check` and the protocol suite with coverage pass.
- No `pulse-score-4` left as the current version anywhere outside append-only records.
