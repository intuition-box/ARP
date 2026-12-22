# Task 174 — the hosted search is counted right, and accepts the names callers guess

**Status:** complete 2026-12-22 on `task/174-pulse-fixes` (`2b5f4742`, `2bb3ca6f`); `task-verifier` PASS, post-mortem `.claude/learning/163-the-hosted-search-counted.md`. Maxime's go, 2026-12-22.
**Evidence ladder:** skill column, observed tier. `GET /stats` is ARP's own observed record of its funnel, and until now it
said that no hosted search had ever returned a skill. The fix lets that record be read. It does not move ARP up the ladder:
it repairs the instrument, and it removes a refusal that kept searches from running at all.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test, `check:scripts`, `test:scripts`,
`apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Why

`scripts/measure/funnel.ts`, run on 2026-12-22 (`data/measurements/funnel-2026-12-22T1525.json`, uncommitted, in the
main checkout), printed 94 hosted searches since 2026-12-04: 0 with results, 16 none and 78 failed, a count that
held -32602 refusals among searches that did not run. Two defects:

1. `pulseOutcome` (`apps/mcp/src/stats.ts`) counted `results` only from a non-empty `results` field. The answer has
   never had one: it puts skills under `skills`. A call to the hosted server that returned 251 found and 15 read raised
   `pulse.none` (checked on `/stats`, 2026-12-22 15:32 UTC). The unit test passed because it faked the field.
2. A call whose arguments held no phrase under `queries` or `query` was refused with -32602 and counted `failed`.
   A call with `need` set was refused that way (checked the same day). How many of the 78 were such refusals, and who sent them, is not known: no argument and no
   caller is kept (ADR `0204`). Some may be directory tool checks with no arguments at all.

## What changed

- `apps/mcp/src/stats.ts`: `results` reads a non-empty `skills`. A new outcome, `invalid`, counts a -32602 refusal,
  so `failed` keeps meaning a search that did not run. `pulse.invalid` is added to `MCP_COUNT_NAMES`.
- `apps/mcp/src/handlers/pulse.ts`: `phrasesOf(args)` reads the phrases from `queries`, `query`, `need`, `q`,
  `search`, `keywords`, `text` and `prompt`, each as a string or a list of strings, trimmed, without repeats, up to 4.
  The schema is unchanged. A call with none of them is still refused, with the same message.
- `scripts/measure/funnel.ts`: prints `invalid`, and a `split_note` saying the counts kept before this reached the hosted
  server put found searches under `none` and refused calls under `failed`. The kept days are not rewritten.
- Tests: `apps/mcp/test/stats.test.ts` reads `skills`, checks that a stray `results` is `none`, and that -32602 is
  `invalid` and -32603 `failed`; `apps/mcp/test/hosted.test.ts` lists the new name; `apps/mcp/test/pulse-phrases.test.ts`
  holds 4 tests for `phrasesOf`.
- `packaging/claude/arp/bin/arp.js` regenerated.

## Not done, on purpose

No argument or caller is logged to learn which names were sent: the list is a guess at common names, and ADR `0204`
stands. The 30 kept days are not corrected: nothing in them says which `none` found skills.

## Do not do in this task

No change to the answer, the schema or the score. No new counted name other than `pulse.invalid`.
