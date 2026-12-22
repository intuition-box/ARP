# 170 — Why a hosted search failed

**Task:** `docs/tasks/181-why-a-search-failed.md`
**Completed:** 2026-12-22
**Commit:** b52131c4 on `task/181-why-a-search-failed`
**Verifier verdict:** PASS

## What shipped

- `apps/mcp/src/stats.ts` — `PulseOutcome` splits `failed` into `failed.unavailable`, `failed.error`, `failed.unreadable`; `countCall` adds `pulse.failed` as their total plus the kind; three names added to `MCP_COUNT_NAMES`. Reads the response's JSON shape only.
- `apps/mcp/test/stats.test.ts`, `apps/mcp/test/hosted.test.ts` — each kind asserted; the hosted `/stats` key list and the `unavailable` increment beside the total.
- `scripts/measure/funnel.ts` — searches step carries `failed_why`; `split_note` says its parts sum to less than `failed` before deployment.
- `packaging/claude/arp/bin/arp.js` — regenerated; `packages --check` matches the build.

## Surprises

- The 3 failures of 2026-12-22 could not be reproduced (four live searches returned skills), so the task counts the kind going forward rather than naming a cause. No cause is asserted, correctly.

## Decisions made

- **Total kept, kinds added beside it** — `pulse.failed` keeps its meaning so the 30 kept days stay comparable; the kinds are counted only from deployment. No ADR: adding constant names under ADR `0204`'s rule is the standard pattern.

## Rules touched

- `.claude/rules/code.md` — sufficient. No `any`, no new uncommented `as` cast (the casts are pre-existing), no dead code.
- `.claude/rules/claims.md` — sufficient; the task file and `split_note` state the scope of the new figures (from deployment only).

## Suggestions for future tasks

- ADR `0204`'s table of counted MCP names lists `pulse.results`, `pulse.none`, `pulse.failed` only; it has missed `pulse.invalid` since task 174 and now the three `pulse.failed.*`. When the next counter is added, record the name list in a dated amendment there, or point the ADR at `MCP_COUNT_NAMES` as the canonical list.
- Rerun `scripts/measure/funnel.ts` a few days after the hosted endpoint redeploys from `main` to read the first `failed_why`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: the counts are a runtime record the hosted server keeps, not a declaration, and the task only makes the funnel's failed step legible; it moves no skill up the ladder.
