# Task 188 — JFrog's sources withdrawn from the results

**Status:** complete 2026-12-23 on `task/188-withdrawn-sources`; `ui-reviewer` FAIL once (the report link's `underline` beaten by
the unlayered `a` rule), fixed with `linkClass`; `task-verifier` PASS; post-mortem `.claude/learning/177-withdrawn-sources.md`. Maxime, 2026-12-23, « Urgent, avant toute com ».
**Evidence ladder:** skill column, observed tier. JFrog's published reading of these sources is an observation by a
third party, and the search stops ranking and linking what it names. It moves ARP up no tier; it takes rows out.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test; `apps/mcp` lint
and test; `apps/web` `tsc -b`, lint, test, `check:tokens`; `check:scripts`; `apps/cli` test, `check:node`,
`packages --check`.
**Required skills:** `arp-contributing`.

## What changed

- `data/catalogue/withdrawn-sources.json` (523 sources) and `scripts/build/build-withdrawn-sources.ts`.
- `packages/protocol/src/withdrawn.ts`: `withdrawnSet`, `isWithdrawnSource`, `splitWithdrawn`.
- `apps/mcp/src/handlers/pulse.ts`: `withdrawn` and `not_reachable` in the answer; `tools.ts` says what they are.
- `apps/web`: `services/withdrawn.ts`; `/search` counts withdrawn rows; `/pulse/<source>/…` reads nothing of one; the
  unreachable sentence names the causes.
- `scripts/measure/leaderboardcoup.ts`: an unnamed script is `information`, never counted.
- ADR `0226`. Tests in each workspace.

## Not done, on purpose

~~`arp check`, `arp_get_skill` and the hook do not consult the list.~~ They do since task 189 (ADR `0227`). The hosts of Update #2 outside the CSVs are not
withdrawn. The product panels are not reworded: none said « alert ».
