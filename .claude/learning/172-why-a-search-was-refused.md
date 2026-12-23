# 172 — Why a hosted search was refused

**Task:** `docs/tasks/183-why-a-search-was-refused.md`
**Completed:** 2026-12-23
**Commit:** 03d3f408 on `task/183-why-a-search-was-refused`
**Verifier verdict:** PASS

## What shipped

- `apps/mcp/src/stats.ts` — `argumentsShape(params)` returns `empty` (absent, `null`, `{}`), `not_object` (string, array, other scalar) or `no_phrase` (an object with a key); `countCall` adds `pulse.invalid.<shape>` beside `pulse.invalid`, which stays the total; three names added to `MCP_COUNT_NAMES`. Reads `typeof` and `Object.keys(...).length` only.
- `apps/mcp/test/stats.test.ts` — each shape asserted, the zeroed names in the counts response.
- `apps/mcp/test/hosted.test.ts` — two refused calls (`{}` and an object keyed by a test word) counted as `empty` and `no_phrase`; the existing absent-words loop over `/stats` now covers the key name.
- `scripts/measure/funnel.ts` — `invalid_why` beside `failed_why`; `split_note` dates it from task 183's deployment.
- `.claude/choices/0204-what-the-hosted-services-count.md` — amendment names the three counters.
- `packaging/claude/arp/bin/arp.js` — regenerated; `packages --check` matches.

## Surprises

- The premise re-read live 2026-12-23: 2026-12-22 has 14 `arp_pulse` calls, 2 invalid; 2026-12-23 (still accumulating) 4 calls, 4 invalid — 6 of 18, as the task says.
- `callTool` in `server.ts` already turns a non-object `arguments` into `{}`, so a `not_object` call reaches the single -32602 in `pulse.ts` and is labelled correctly; the shape is read from the raw `params`, not the narrowed `args`. `pulse.ts` has one -32602 site, so `invalid` means "no phrase and no `search_output`" and nothing else.

## Decisions made

- **Total kept, shapes beside it** — same pattern as task 181 (post-mortem 170); no ADR beyond the 0204 amendment.
- **`phrasesOf` left unchanged** — the count comes first; widening the accepted argument names waits on what it shows.

## Rules touched

- `.claude/rules/code.md` — sufficient. No `any`, no new `as` cast, no dead code.
- `.claude/rules/claims.md` — sufficient; the premise figure is named with its source, date and the partial day.
- Never collect user text (standing instruction) — held: no key name or value leaves the process, and the hosted test proves a key name is absent from `/stats`.

## Suggestions for future tasks

- `not_object` is covered by the unit test only; a hosted test sending a string `arguments` would close the path end to end if the shape ever matters.
- Rerun `scripts/measure/funnel.ts` a few days after the hosted endpoint redeploys from `main` to read the first `invalid_why`, before touching `phrasesOf`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: the counts are a runtime record the hosted server keeps, and the task only makes the funnel's refused step legible by argument shape; it moves no skill up the ladder.
