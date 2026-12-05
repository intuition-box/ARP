# 146 — Refused attempts in the x402 feed

**Task:** `docs/tasks/158-refused-attempts-in-the-x402-feed.md`
**Completed:** 2026-12-05
**Commit:** `8dc97084`, `1319ca77` (on `origin/dev` `ef20ef4b`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/declare/usage-words.ts` — closed reason `payment-refused` (eight words), in neither `PAID_REASONS` nor `BUYER_SIDE_REASONS`.
- `packages/protocol/src/sponsor/line.ts` — request struct and version 6 unchanged; refused rules in `verifyWith` (endpoint, no payment, terms all-or-none with `payTo` as CAIP-10), `isRefusedLineRequest`, `refusedTermsOf`.
- `packages/protocol/src/declare/usage-context.ts` — `reasonCallIndex`, so the service knows when its plan creates the reason level.
- `apps/sponsor/src/routes/line.ts`, `line-requests.ts`, `x402-feed-store.ts` — `checkRefusal` (canonical URL, payee via probe or pinned live read), replay check before any read, `keepRefused` first-wins only when the level is created, `GET /line-request?line=`, refused records appended and served.
- `packages/protocol/src/x402-feed.ts` — schema `arp.x402-outcomes/7`, `refused_records`, `refused` in `by_endpoint` and `by_payee`, chain rebuild via `X402_REFUSED_LEVELS_QUERY`; agreement test extended (`x402-feed-verified.test.ts`).
- Hook (`refused:<id>` key, proposal, `arp-x402: <id> refused|no`), CLI/MCP (`arp line --x402 <id>`, `--reason payment-refused`), pay-time sentence, web endpoint and payee pages, docs and `security.md` signing list and lines row.

## Surprises

- The chain holds one reason level per agent, endpoint and domain, so a second refusal cannot be a second record; the feed is one record per level to keep rebuild and appended feed in agreement.
- A refused request has no payment to carry its network, so the network rides in `payTo` as CAIP-10 rather than a new struct field.

## Decisions made

- **CAIP-10 `payTo` instead of version 7** — keeps every verified version 6 request valid. ADR: `.claude/choices/0210-refused-attempts-in-the-x402-feed.md`.
- **Refused records apart, not in `records`** — readers keyed on a payment need not learn to skip them. ADR `0210`.
- **First request wins, only when the level is created** — an earlier record's `signed_request` never changes. ADR `0210`.

## Rules touched

- `.claude/rules/security.md` — signing list and lines row extended; no new signing site.
- `.claude/rules/claims.md` — sufficient; the `pulse-score` treatment of `payment-refused` as a failure is stated as latent (no such line on 13579, atom not created as of 2026-12-05).

## Suggestions for future tasks

- Score: `lineWeight` counts a `payment-refused` line as a failure; excluding it needs a `SCORE_VERSION` bump and the user's decision.
- The committed snapshots `apps/web/public/feeds/x402-outcomes*.json` still say schema `/6`; regenerate with `scripts/build/build-x402-feed.ts` on the next feed build.
- `refusedFromChain` calls `fetchLevels` over all levels twice in a row on purpose (each pass climbs one level); a one-line comment would save the next reader a double take.
- Deploy order: sponsor before any client sends the word.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (x402 calls to paid endpoints), tier declared: a refused record is the agent's signed word with no payment or chain fact behind it, so it widens what is declared beside the paid (observed) records but moves no refused fact up the ladder.
