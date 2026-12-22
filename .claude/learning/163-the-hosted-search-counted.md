# 163 — the hosted search is counted right, and accepts the names callers guess

**Task:** `docs/tasks/174-the-hosted-search-counted-and-accepted.md`
**Completed:** 2026-12-22
**Commit:** `2b5f4742`, `2bb3ca6f` (on `task/174-pulse-fixes`)
**Verifier verdict:** PASS (second pass; the first failed on two code comments that overclaimed)

## What shipped

- `apps/mcp/src/stats.ts` — `pulseOutcome` reads a non-empty `skills` (the answer's real field) for `results`; -32602 is `invalid`; `pulse.invalid` added to `MCP_COUNT_NAMES`.
- `apps/mcp/src/handlers/pulse.ts` — exported `phrasesOf(args)` reads `queries`, `query`, `need`, `q`, `search`, `keywords`, `text`, `prompt`; schema unchanged.
- `scripts/measure/funnel.ts` — prints `invalid` and a `split_note` for counts kept before the fix.
- Tests: `apps/mcp/test/stats.test.ts`, `hosted.test.ts`, new `pulse-phrases.test.ts`. `packaging/claude/arp/bin/arp.js` regenerated.

## Surprises

- `pulseOutcome` had read `results`, a field the answer never had. The unit test agreed with it because it faked the same field. So `/stats` showed 0 searches with results from 2026-12-04 on.
- The only empty answer (the early return in `answer`) does carry `results: []`. That made the wrong field look plausible.

## Decisions made

- **`invalid` split from `failed`** — `failed` keeps meaning "the search did not run". No ADR.
- **Kept days not rewritten** — nothing in them says which `none` found skills. `split_note` says so instead.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The first pass failed on code comments: one put "78 of 94" refusals on a count that mixed refusals and searches that did not run, the other compared frequencies that nobody measured. Checks 1 and 3 apply to comments.

## Suggestions for future tasks

- A test of a parser over a response should build the response from the handler's real answer, not from a hand-written fake of its shape.
- A count with no caller kept (ADR `0204`) supports "how many", never "who" or "why". Write comments to that limit.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: `GET /stats` is ARP's runtime record of hosted searches. The fix makes that record readable and stops refusing guessed argument names, but it repairs the instrument rather than adding evidence, so it does not move ARP up.
