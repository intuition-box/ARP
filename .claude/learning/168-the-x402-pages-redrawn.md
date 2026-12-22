# 168 — The x402 pages, redrawn

**Task:** `docs/tasks/179-the-x402-pages-redrawn.md`
**Completed:** 2026-12-22
**Commit:** f66bb1e3, ad7e37c2, 56c20918, 4bde287b on `task/179-x402-pages-redesign`
**Verifier verdict:** PASS (second round)

## What shipped

- `apps/web/src/components/x402/X402Before.tsx`: `X402Head` and « Before you pay » (`EndpointBefore`, `PayeeBefore`), built from the skill page's `BeforeSection` and `QuestionRow`.
- `apps/web/src/components/atom/BeforeParts.tsx`: `QuestionRow` takes an optional `hint`.
- `apps/web/src/pages/X402EndpointPage.tsx`, `X402PayeePage.tsx`: the title is the path or the address, « Before you pay » comes first, and the facts column has the site's width. The « Paid calls » card and the endpoint page's « Payee » card are removed.
- `apps/web/src/services/x402-endpoint.ts`: `x402EndpointParts` (host and title).
- `apps/web/src/components/x402/X402Parts.tsx`: `CountsCard` deleted (no caller was left).

## Surprises

- Removing a card's last call site left its export dead, and no gate saw it: eslint does not flag unused exports. The verifier failed the first round on `CountsCard`.
- The old endpoint « Payee » card showed the latest check of any recipient. The new « Paid to » row shows a check only for the recipient the current offer names. This is a correction (ui-reviewer round 1), and the other checks stay on each record line.

## Decisions made

- **Counts folded into one row**: « Through ARP » carries every field of the removed card. Zero-valued optional fields (no delivery, buyer's side, unchecked, refused) are omitted. No ADR: presentation only.

## Rules touched

- `.claude/rules/code.md` — sufficient. « No unused exports » caught the dead card, but only by hand.
- `.claude/rules/claims.md` — sufficient. A summary figure lost its window (« calls on Coinbase's list »), and the window is now restored in the text.
- `.claude/rules/ui.md` — sufficient.

## Suggestions for future tasks

- When a card is removed, grep its export name over `apps/web/src` before committing; lint will not report the export.
- A summary line that shortens a row still carries the row's window and chain.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The hire column, at the observed and declared tiers: no figure, source or order changed, so ARP does not move up the ladder, but the observed record a buyer decides on before paying now comes first on the page.
