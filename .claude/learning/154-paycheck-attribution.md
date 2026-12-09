# 154 — Lumière PayCheck named where people look: a docs section and the install notice

**Task:** `docs/tasks/165-paycheck-attribution.md`
**Completed:** 2026-12-09
**Commit:** `uncommitted` (working tree on `dev`)
**Verifier verdict:** PASS (second run. The first failed only because the evidence-ladder answer was missing; it is now on line 7 of the task file)

## What shipped

- `apps/web/public/docs/x402-feed.md` — PayCheck paragraph moved into `## Lumière PayCheck grades`, right after "Where it is"; facts unchanged, first sentence reworded.
- `apps/web/src/services/docs.ts` — `headingId` applies NFD and strips combining marks, so the anchor is `#lumiere-paycheck-grades`; test in `docs.test.ts`.
- `apps/web/public/docs/install.md`, `what-arp-publishes.md` — links to `/docs/x402-feed#lumiere-paycheck-grades`.
- `packages/protocol/src/paycheck.ts` — `PAYCHECK_NOTICE` names Lumière PayCheck; same string in the protocol, hook and CLI install tests and in `install.md`.
- `packaging/claude/arp/bin/arp.js`, `hook.js` — regenerated with bun 1.3.14; only the notice line differs.

## Surprises

- `apps/web/src/docs/llms.test.ts` already checks that every `#anchor` link in the docs lands on a heading, using `headingId`. Without the accent fix, the new links would have failed there, not in the browser.
- The only other non-ASCII characters in doc headings are em dashes (`web-app.md`). NFD leaves them alone, so no existing anchor moved.

## Decisions made

- **Strip accents in `headingId` instead of using an ASCII heading** — keeps PayCheck's name as it writes it, and gives a readable anchor. The task file records this; no ADR needed.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The old-wording grep (check 5) finds the old notice only in task files 164 and 165, as intended.
- `.claude/rules/code.md` — sufficient.
- `.claude/rules/workflow.md` — sufficient. The first verifier run failed on the missing evidence-ladder sentence, as the rule says it should.

## Suggestions for future tasks

- Put the evidence-ladder sentence in the task file header when the task is written, so the verifier never fails on it.
- When changing a pinned user-facing string, grep for the old string across `apps/`, `packages/`, `packaging/` and `docs/` before regenerating the plugin. Here that showed four test and doc sites plus two bundles.
- Regenerate the plugin with the CI's bun (1.3.14), and check that the diff of the bundles is only the intended lines.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, and it moves ARP up no tier: it only names the third-party source in a notice and a docs section; PayCheck's grade stays an unsigned outside observation shown beside ARP's feed, never written into ARP's records, counts or score.
