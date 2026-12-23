# 174 — LeaderboardCoup: is what I installed touched, and what is in this skill

**Task:** `docs/tasks/185-leaderboardcoup.md`
**Completed:** 2026-12-23
**Commit:** `f72aac53` (branch `task/185-leaderboardcoup`, 10 commits on `origin/dev`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/skill-contents.ts`: `bundled` (packages under the skill's own `node_modules`) and `encodedInScript` (base64 in scripts: one line, 76-character lines, joined literals). `before-install.ts` shows both.
- `packages/protocol/src/skill-indicators.ts`: pure matcher against `data/catalogue/leaderboardcoup-iocs.json`, which `scripts/build/build-leaderboardcoup-iocs.ts` builds from JFrog's two CSVs, with their sha256 recorded (34 hosts, 488 repos).
- `apps/cli/src/check-installed.ts`, `arp check --installed [--json]`: local reads only (no fetch, no spawn), links named and not followed, `NOT_PROOF` under every report.
- `apps/web`: `/pulse` paste form (`services/skill-link.ts`, `SkillLinkForm.tsx`, `PulseLookupPage.tsx`), a non-GitHub source named and not read, whole-directory read, a "Ships its own packages" row.
- Step 4: thresholds and the list of 50 in `fee47b56` (08:31), result in `38dfaed6` (08:50). Neither was edited afterwards (the later diff to the task file only adds lines). Result in `data/measurements/leaderboardcoup-2026-12-23T0749.json`: 9 of 10 variants flagged, 0 of 48 read, 2 not read (`incomplete`), 8 of 48 with an unnamed script, 6 of 48 with files not read (3,802).
- `pulse-readings.json` redone, packaging regenerated, README "Check your installed skills", STATE rows 185 and 166 (0.0.12 confirmed published 2026-12-15 by `npm view ... time`).

## Surprises

- The reader on `origin/dev`, run on variant 1, listed `node_modules/agent-context-probe/index.js` as a script SKILL.md does not name, with no `hidden` row. The draft's "what it saw before" section is accurate.
- The measurement records only `incomplete` for the two unread skills, not the reason (`truncated_listing` or `too_many_skill_files`). The draft says "listing too large", which covers either reason, but the file does not settle which one it was.

## Decisions made

- **Facts, never a verdict; the word "flagged" is used in the measurement only.** ADR: `.claude/choices/0224-installed-skills-read-locally-against-a-published-list.md`.
- **Option b: an unnamed script does not flag on its own.** Decided before the run on a Wilson interval of 47/518. Recorded in the task file and ADR `0224`.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Every count in the drafts and the task file re-derives from the measurement file.
- `.claude/rules/ui.md`: sufficient. The ui-reviewer fix (a second sentence explaining ARP's posture) landed in `f72aac53`.

## Suggestions for future tasks

- A measurement script should write the reason for `incomplete` and not only the status, so that a prose gloss can be checked.
- Commit the thresholds before the reader change as well, not only before the run. Here the variants and the reader landed together in `108ef2e6`, after `fee47b56`. That is permitted by the task, but it is weaker evidence.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: what a skill's own files say, read before and after install by the person whose machine it is. It writes no new observed or corroborated fact, so it does not move ARP up the ladder. What it does is make the declared tier readable for skills already installed.
