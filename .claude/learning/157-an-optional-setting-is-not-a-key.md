# 157 — A setting the code can do without is not shown as a key

**Task:** `docs/tasks/168-an-optional-setting-is-not-a-key.md`
**Completed:** 2026-12-15
**Commit:** `210e48f0` (rebased on `dev` `af4d568c`; was `c70b08c1`)
**Verifier verdict:** PASS on the first run

## What shipped

- `packages/protocol/src/skill-needs.ts`: `SkillKey.why` gains `"optional"`; `fallsBackFrom(files, name)` reads every script read of a name (default, ternary, `${X:+}`, positive guard whose next code does not stop); a line naming it beside `throw`/`exit`/"required" keeps it a key.
- `packages/protocol/src/before-install.ts`: "N keys" counts `secret` only; "Asks for" lists asked keys, then `optional key(s): …`; an optional key still names its paid service.
- `apps/web/src/components/atom/BeforeInstall.tsx`: "no keys" when every key is optional, each marked "optional, ".
- `packages/protocol/test/skill-needs-optional.test.ts`: brainstorming fixture (commit `522986da`, read 2026-12-15), each fallback shape, empty defaults, stops, unknown shapes.
- `scripts/measure/optional-keys-live.ts` → `data/measurements/optional-keys-2026-12-15T1109.json` (before on `3e35e69c`, after on the branch).
- `apps/web/public/docs/concepts.md`, `apps/cli/CHANGELOG.md`; `packaging/` regenerated.

## Surprises

- The repository's `.env` held a `GITHUB_TOKEN` GitHub refused (401), and Bun loads it by itself, so the live check said "the repository did not answer" on every skill until run from outside the repository.
- All three required-key skills picked for acceptance 2 name their key in SKILL.md, so the live run never reaches `fallsBackFrom` on them. The task file says so; the code-only no-fallback case is covered by unit tests.

## Decisions made

- **Named in SKILL.md, even in prose, stays a key**: prose is not read for "optional" (task spec point 3).
- **An empty default is not a fallback** (`""`, `null`, `None`, `${X:-}`): the code still has nothing.
- **An optional key still names its paid service**: leaving it out would understate what the skill can reach.
- No ADR: the rules were specified in the task file, and the one added choice (paid service) is recorded there. Acceptable under `workflow.md`, the reading stays facts only (ADR `0165`).

## Rules touched

- `.claude/rules/claims.md`: sufficient. The measurement's `before` half came from a one-off copy of the script on `3e35e69c`, not committed; its `_note` says so. Next time commit the copy or make the script take a ref.
- `.claude/rules/code.md`: sufficient.

## Suggestions for future tasks

- When an acceptance asks for live cases of a code path, pick cases that reach it (here: a key read only in a script, with no fallback), or say in the acceptance that none was found.
- `apps/web/src/data/skill-contents.json` keeps `secret` for optional keys until the next build.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: it narrows what the check before install reports from a skill's own files, so a declared-tier fact no longer overstates what a person must provide; it does not move ARP up the ladder.
