# 204 — `docs/27` says a search and the content server answer on 1155

**Task:** `docs/tasks/215-docs27-search-and-content.md`
**Completed:** 2026-12-23
**Commit:** uncommitted (branch `task/215-docs27-search`, off `af54f6d4`)
**Verifier verdict:** PASS

## What shipped

- `docs/27_THE_PASSAGE_TO_MAINNET.md` §1, rows « Finding a tool or a skill » and « Getting a skill, with a receipt »:
  stale wording struck, dated readings added. No other row changed (`git diff -U0` shows one hunk, lines 20–21).

## Surprises

none worth recording

## Decisions made

- **Keep the 2026-11-04 atom count, dated, in the past tense** — the task forbade re-stating it as current, and it was
  not re-measured.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The verifier re-ran the task's curl (2026-12-23:
  `"id":1155,"name":"Intuition","ask":"?chain=1155","price":"free"`) and ADR `0245`'s count command (`612 673`).
  The search readings match `docs/tasks/214-ids-on-1155.md` lines 10–12. "From skills.sh's index" is backed by code:
  `apps/mcp/src/handlers/find-tools.ts:375`, `:508`. No sentence claims a line on 1155.

## Suggestions for future tasks

- The row's "since task 214" describes code on `dev`, not in the published 0.0.17. When 0.0.18 ships, date the
  sentence to that release.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: a checklist brought up to date with dated readings, which writes nothing on chain and
moves ARP up no tier.
