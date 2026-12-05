# 147 — A refused payment is not scored against the tool

**Task:** `docs/tasks/159-refused-payment-not-scored.md`
**Completed:** 2026-12-05
**Commit:** `7cde8752`, `56f55f9a` (verifier fixes)
**Verifier verdict:** PASS (second pass)

## What shipped

- `packages/protocol/src/pulse-score.ts` — `lineWeight` gives a `failed` line no weight when its only reasons are buyer-side or `payment-refused`; `SCORE_VERSION` `pulse-score-5`.
- `packages/protocol/test/pulse-score.test.ts` — a refused line weighs 0 with a domain and without one, counts when `no-delivery` is beside it, and three wallets' refused lines leave `failed` at 0 and count in `failuresThatDoNotApply`.
- `docs/28`, `docs/34` (section 5 and the versions table), `usage-words.ts`, `apps/mcp/src/tools.ts`, `scripts/measure/signal-reference-score.ts`, `apps/web/public/docs/lines.md` — name `pulse-score-5` or say the score does not count the refusal.
- `.claude/STATE.md` — the known-defect row removed; the task 158 row's pointer to it closed.
- ADR `0211`; ADR `0210` and task 158 note the decision. `packaging/claude/arp/bin/arp.js` regenerated.

## Surprises

- The first pass missed `apps/web/public/docs/lines.md:77`, a public doc that still said the ranking weighed the refusal as a failure. The task's sweep listed its sites in advance, and the public docs folder was not on that list.
- The first evidence-ladder sentence claimed tier observed for a line that carries no payment. A `payment-refused` line is tier declared.

## Decisions made

- **An extra condition in `lineWeight`, not a new member of `BUYER_SIDE_REASONS`** — that set also drives the x402 feed's `buyer_side` bucket, and ADR `0210` keeps refusals in `refused`. ADR: `.claude/choices/0211-a-refused-payment-is-not-scored.md`.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 5 (grep the old wording) caught the public doc; the sweep has to include `apps/web/public/docs/`.
- `.claude/rules/code.md`, `.claude/rules/workflow.md` — sufficient.

## Suggestions for future tasks

- When a score or a feed's meaning changes, grep `apps/web/public/docs/` too: it is a public copy that no gate checks.
- Name the tier from what backs the line, not from what the code reads. A reason with no payment is declared, whatever the score does with it.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (paid x402 calls), tier declared: a `payment-refused` line is the agent's word with no payment behind it, so the score no longer holds it against the endpoint; it does not move ARP up the ladder, it keeps declared refusals from being scored as the tool's failure.
