# 138 — Two buyer-side reasons, never held against the endpoint

**Task:** `docs/tasks/150-two-buyer-side-reasons.md`
**Completed:** 2026-12-04
**Commit:** uncommitted
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/declare/usage-words.ts` — `timed-out`, `proof-only`; `BUYER_SIDE_REASONS`, `PAID_REASONS`; `no-delivery` narrowed to "the seller answered".
- `packages/protocol/src/sponsor/line.ts` — `PAID_REASONS` need a payment; line request stays version 6.
- `packages/protocol/src/pulse-score.ts` — buyer-side failures weigh 0; `pulse-score-4`.
- `packages/protocol/src/x402-feed.ts` — `by_endpoint[…].buyer_side`, out of `failed`; schema `arp.x402-outcomes/5`.
- `apps/hook/src/classify.ts` — `paid_proof_only` (settlement + blank content, or settlement + timeout); correspondence table, not wired.
- `apps/mcp/src/line.ts`, `apps/mcp/src/tools.ts` — same payment rule in `arp line`; enum asserted equal to `USAGE_REASONS`.
- Docs: `docs/28`, `22`, `31`, `34` (term ids on 13579), web docs (`lines`, `x402-feed`, `glossary`, `concepts`, `cli`, `mcp-tools`, `what-arp-publishes`, `local-memory`), hook README, `skills/arp/SKILL.md`, CLI CHANGELOG 0.0.7, `security.md` signing list, ADR `0090`/`0138`/`0159` headers.

## Surprises

- A new closed word needs no line-request version bump when the field is a free `string`: an old sponsor refuses only requests carrying the new word, so CLI and sponsor need not ship together.
- The hook's former `paid_no_delivery` mostly was the new `proof-only` (blank content after a settlement), not the narrowed `no-delivery`.

## Decisions made

- **No version 7** — the struct does not change; the line's date says which `no-delivery` meaning applies. ADR: `.claude/choices/0205-two-buyer-side-reasons-never-count-against-the-endpoint.md`.
- **Weight 0, not reduced** — the brief says never against the endpoint. ADR `0205`.
- **Old `no-delivery` lines unchanged** — append-only graph; still counted against the endpoint. ADR `0205`.
- **Mixed reasons stay the endpoint's** — any reason against the tool keeps the failure the tool's.

## Rules touched

- `.claude/rules/security.md` — sufficient; signing-site list amended to name `proof-only` beside `no-delivery`.
- `.claude/rules/claims.md` — sufficient; the third party's "most failed paid calls are a timeout" is attributed through ADR `0205`, which records it as the user's relay of a public exchange.

## Suggestions for future tasks

- Rebuild the x402 feeds (`scripts/build/build-x402-feed.ts`, `--test`) so the published files say `/5`, and redeploy the sponsor before announcing the new words.
- When a reason set grows, grep `Record<UsageReason` and `USAGE_REASONS[` index uses (`scripts/measure/signal-sim.ts` picks among the first 4 by index).

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Agent column (x402 endpoints called by agents, and skill readers of the score), tier declared: the reasons are the payer's word, so it does not move ARP up the ladder; it keeps declared buyer-side failures from being misattributed to the endpoint.
