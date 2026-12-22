# 166 — The public record, on the endpoint's page

**Task:** `docs/tasks/177-observed-on-the-endpoint-page.md`
**Completed:** 2026-12-22
**Commit:** `4714b881`, fix `a6fb2f5e` (branch `task/177-observed-on-page`)
**Verifier verdict:** PASS (second round)

## What shipped

- `apps/web/src/services/x402-observed.ts` — reads the sponsor's `observed` field by field. A part not of the shape is unread and never guessed. Also says whether a part is still `being read`.
- `apps/web/src/hooks/use-x402-observed.ts` — asks again every 5 s while a part is being read, capped at 24 answers.
- `apps/web/src/components/x402/X402Parts.tsx` — `ObservedCard`, « On the public record ». It keeps the list (named from its source host) and the chain apart. Definitions are in `Hint`s, and an unread part says why.
- `apps/web/src/pages/X402EndpointPage.tsx` — the card in the facts column. It is absent when the answer carries no `observed`.
- `apps/web/nginx.conf` `location = /x402/endpoint` and the `apps/web/vite.config.ts` dev proxy forward to the sponsoring service, dropping Origin and cookies.
- `docs/30_THE_POSITIONING.md` — a dated amendment saying where the figures are now served and shown.
- Tests: 7 in the service, 4 in the page.

## Surprises

- `docs/30:23` said "no surface shows its figures yet". Task 176 had already made it stale, and this task made it false. Round 1 failed on it (claims.md check 5).

## Decisions made

- **No snapshot fallback on `/x402/endpoint`**, unlike the feed's proxy: a failed read is said to be one on the page. Nothing new needed an ADR, since it follows ADRs `0222` and `0223`.
- **Polling capped at 24 answers** — the sponsor's read is bounded, but the page should not depend on that.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 5 applies to a change in state as well as to a retraction: a task that makes a surface show something must grep for any "not shown yet" sentence.
- `.claude/rules/ui.md`, `code.md` — sufficient.

## Suggestions for future tasks

- When a task makes a figure visible, grep `docs/30` and `docs/12` for "yet" and "until it ships" before committing.
- `apps/web/nginx.conf` is outside every gate. Run `nginx -t` in the image once a Docker daemon is available.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: the endpoint's page now shows the chain's transfers to the payee and a third party's list, records no actor wrote by hand, before any line exists. It moves ARP up in what a reader sees before a line, and moves no order.
