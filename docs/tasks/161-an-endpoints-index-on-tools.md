# Task 161 — An Endpoints index on /tools

**Status:** complete 2026-12-06 on `feat/161-endpoints-tab` (from `origin/dev`; `84860f41`, `dfb60332`). `ui-reviewer`
PASS, `task-verifier` PASS, post-mortem `.claude/learning/149-an-endpoints-index-on-tools.md`.
**ADR:** `0212`.
**Post-mortem:** `149`.
**Rules:** `code.md`, `ui.md`, `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`.

## Why

The user, 2026-12-05, with a screenshot of `/tools?index=repos`: « pourquoi les x402 apparaisse dans repositorie sur
la page tools ». `toolIndexOf` filed every row without a skill source under Repositories. So an x402 endpoint an
agent wrote a line about showed up there as "named by agents". So did `seller…/x402-demo/no-delivery`, which reads as
`owner/repo` once its host is dropped, and two atoms the indexer labels `Unknown`. The user chose a third index,
Endpoints, over hiding them.

## Build

1. `apps/web/src/services/tool-catalog.ts`:
   - `ToolIndex` gains `endpoints`.
   - `toolIndexOf` sends rows as follows:
     - a row with a skill source → Skills
     - `owner/repo` on `github.com` → Repositories (the atom page's rule, ADR `0187`)
     - any other http(s) address with a dotted host → Endpoints
     - anything else → no index (`null`)
   - A non-GitHub `owner/repo` row shows its full label as its name.
   - The Endpoints index offers Signals as its only order.
2. `apps/web/src/pages/ToolCatalog.tsx`:
   - The page reads `?index=endpoints`.
   - An endpoint that ARP's x402 feed holds links to `/x402?u=`. That is the pattern `AgentClaims` uses (task 154).
   - With no order to offer, the page shows no order control.
3. Tests for each branch of `toolIndexOf`, for the axes, and for the page on the Endpoints index.

## Do not do in this task

- Change `parseToolLabel`, the atom page, or the nav.
- Add a figure, a column or a sentence to the rows.

## Acceptance

- `apps/web`: `tsc -b`, `lint`, `test`, `check:tokens` green.
- On `?index=repos`, no x402 URL, no non-GitHub `owner/repo`, and no `Unknown`.
  The Repositories list gets shorter on purpose: an atom whose label is no address, the two `Unknown` among them, is
  listed in no index, and its atom page stays.
- On `?index=endpoints`, a paid endpoint opens its x402 records, and any other endpoint opens its atom page.
