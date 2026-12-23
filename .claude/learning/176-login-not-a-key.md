# 176 — a key is not a login

**Task:** `docs/tasks/187-login-not-a-key.md`
**Completed:** 2026-12-23
**Commit:** `83fa6f80` (fix), `b032b974` (changelog), on `task/187-login-not-a-key`
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/skill-requires.ts` — `LOGIN = /\b(auth login|log ?in|sign ?up)\b/i`; `api key` and `access token` no longer match.
- `packages/protocol/test/skill-requires.cov.test.ts` — the `ecc` line, prose `API key` / `access token` are not a login; `gh auth login` and `Sign up` still are.
- `data/catalogue/pulse-readings.json` — rebuilt from `data/measurements/pulse-readings-2026-12-23T0811.json` (515 of 521 read).
- `packaging/claude/arp/bin/{arp,hook}.js` — regenerated; `packages --check` matches.
- `apps/cli/CHANGELOG.md` — 0.0.13 line.

## Surprises

- The before/after reading pair (07:53 vs 08:11) is a clean A/B: across all 515 skills `skillMdSha` and `contentId`
  are unchanged; the only other field that moved is `repository` (stars) on 198 entries. So 263 -> 255, 8 lost,
  2 moved, 0 gained is entirely the reader change.
- One moved line now reads a table cell `"Failed Login"` in a KQL filter as a login: the keyword-match limit the
  task file already names under "Not done".

## Decisions made

- **No ADR** — a narrowing of one keyword match, with keys already their own reading (`skill-needs.ts`).

## Rules touched

- `.claude/rules/code.md` — sufficient.
- `.claude/rules/claims.md` — sufficient; counts re-derived by a script diffing `git show HEAD~2:` against the current file.
- `.claude/rules/workflow.md` — sufficient.

## Suggestions for future tasks

- When a reader change is measured by two dated readings, check `skillMdSha` across both before calling the delta the reader's: it is one line of script and it settles fairness.
- `docs/tasks/56-what-a-skill-needs.md` still describes the old login match (lines 31, 57, 76, with 263); it is a closed task file, left as record.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: what a skill's own file says is read correctly (a key is not shown as a login under
`no_login`), and it moves no order, since `login` is shown and never scored.
