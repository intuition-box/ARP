# 149 — An Endpoints index on /tools

**Task:** `docs/tasks/161-an-endpoints-index-on-tools.md`
**Completed:** 2026-12-06
**Commit:** `84860f41`, ui-reviewer notes `dfb60332` (branch `feat/161-endpoints-tab`)
**Verifier verdict:** PASS

## What shipped

- `apps/web/src/services/tool-catalog.ts` — `ToolIndex` gains `endpoints`. `toolIndexOf` returns `ToolIndex | null`: skill source → skills, `owner/repo` on `github.com` → repos, any other http(s) address with a dotted host → endpoints, anything else → `null`. A non-GitHub `owner/repo` shows its full label. `toolSortAxesFor("endpoints")` offers Signals only.
- `apps/web/src/pages/ToolCatalog.tsx` — reads `?index=endpoints`. An endpoint held by the x402 feed links to `/x402?u=`. The feed is fetched only on that index. With no axis to offer, the page shows no order control.
- Tests in `tool-filters.test.ts` (every branch of `toolIndexOf`), `tool-rank.test.ts` (endpoint axes, with and without Signals) and `ToolCatalog.states.test.tsx` (paid link, atom link, `Unknown` in no index, Repositories without x402 rows). Fixtures in `ToolCatalog.test.tsx` were moved to GitHub labels.
- `.claude/choices/0212-an-endpoints-index-on-tools.md`.

## Surprises

- Test fixtures labelled repository rows `tool-N`, which no longer reads as an address. With the new rule they would have fallen into no index, so the fixtures had to become `github.com/owner/tool-N`.

## Decisions made

- **A label that is no address goes in no index** — rather than under Endpoints, where its row would link nowhere useful. ADR: `.claude/choices/0212-an-endpoints-index-on-tools.md`.
- **`parseToolLabel` stays unchanged** — the gate on the host lives in `toolIndexOf` and `displayNameOf`, as the atom page already does (ADR `0187`). ADR `0212`.

## Rules touched

- `.claude/rules/ui.md` — sufficient. No figure, column or sentence was added to a row.
- `.claude/rules/code.md` — sufficient.

## Suggestions for future tasks

- When a classifier narrows (from "everything else" to a positive rule), grep the test fixtures for labels that the old fallback silently accepted.
- A repository on GitLab or Codeberg would now land under Endpoints. Revisit if one enters the catalogue.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, declared tier: an x402 endpoint an agent declared is now filed as an endpoint and one click from its paid-call records, so the declared tier reads correctly. It does not move ARP up the ladder.
