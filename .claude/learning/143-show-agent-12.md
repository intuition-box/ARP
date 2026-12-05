# 143 — Agent 13579:12 is shown

**Task:** `docs/tasks/155-show-agent-12.md`
**Completed:** 2026-12-05
**Commit:** `e55e6a9a`, `5869c64c` (task file and ADR `0207` uncommitted at verification)
**Verifier verdict:** PASS

## What shipped

- `apps/web/src/data/arp-test-identities.json` — `agents.shown: [{id: 12, why}]`; `measured` dated 2026-12-05.
- `apps/web/src/services/test-identities.ts` — `isHiddenId` honours `shown`; `hiddenCaip19s()` gives 45 labels.
- `apps/web/src/pages/TestIdentitiesPage.tsx` — "Shown, inside that range" lists 13579:12 and its reason.
- `packages/protocol/src/failure-lines.ts` (`ArpTests.agents.shown?`, `withoutTests`) and
  `packages/protocol/src/skill-lines-feed.ts` (`testAgents.shown?`); the hook passes `agents` through unchanged.
- `scripts/build/build-skill-lines-feed.ts` passes `shown`; the four measurement sites keep the whole range, each
  with a comment.
- Tests: web service + new page test, protocol `published-lines` and `skill-lines-feed`, hook
  `pre-install-index` (old fixture's test agent moved 12 -> 13).
- `docs/34` `arp_test` row and x402 gap bullet; `apps/cli/CHANGELOG.md` Unreleased; `packaging/` regenerated, 0.0.9.

## Surprises

- The hook test fixture used agent 12 as its example of a test agent; showing 12 would have silently flipped it.
  Any fixture that names a real id inside a filter range is coupled to the data file.

## Decisions made

- **One list, two readings** — display surfaces honour `agents.shown`; measurements of outsiders read only
  `from..to`, so the user's own agent never counts as a stranger. ADR: `.claude/choices/0207-agent-12-is-shown.md`.
- **Committed feed snapshot not rebuilt** — dated snapshot (ADR `0154`); a scratch rebuild showed 4 non-`arp_test`
  lines, all agent 12.
- **ui-reviewer copy fix** — the `why` string rewritten for a visitor (`5869c64c`).

## Rules touched

- `.claude/rules/claims.md` — sufficient; the old wording ("test agent 12", "1 to 46") was grepped. The dated
  measurement in `docs/34` §"hasOutcome" ("ids 1 to 46") is left as written: true at its date.
- `.claude/rules/ui.md`, `code.md`, `workflow.md` — sufficient.

## Suggestions for future tasks

- A per-agent exception is not per-date: if a later task needs "shown from date X", it needs a new field, not a
  reuse of `shown`.
- Name fixture ids outside any real exception list, or derive them from the data file.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column (and the x402 line beside it), tier declared: one real agent's declared lines become visible on the
site, the hook and the feed instead of hidden as rehearsals, but no line moves to observed or corroborated, and the
measurements of outsiders stay at zero.
