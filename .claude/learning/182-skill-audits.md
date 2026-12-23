# 182 — skills.sh's security audits, wherever a skill is chosen

**Task:** `docs/tasks/193-skill-audits.md`
**Completed:** 2026-12-23
**Commit:** `bdd6af2c` on `task/193-skill-audits`, merged into `dev`
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/skill-audits.ts`: `readSkillAudits` (one GET, never throws, `404` read as none published), `parseSkillAudits`, `flaggedAudits`, `auditsSentence`, `auditsFact`. Dependency-free and exported from the core index
- `apps/hook/src/pre-install.ts`: `auditLinesFor`, read beside GitHub within `min(3 s, budget)`, no `permissionDecision`
- `apps/cli/src/check.ts`: `arp check` prints the block
- `apps/mcp/src/desktop/loop.ts`, `handlers.ts`: `arp_get_skill` returns `security_audits` and puts the block in the install dialog
- `apps/mcp/src/handlers/pulse.ts`: `security_audits` on each shown result, read in parallel with the agents
- `apps/api/src/audits.ts` and `GET /skill-audits?id=`: on demand, 6 h fresh, `404` never stored, soft cap of 200 writes per UTC day
- `apps/web`: service, hook and `SkillAudits` panel in the skill page's facts column
- `ARP_SKILL_AUDITS=off` in the hook, the CLI, `arp_pulse` and `arp_get_skill`; `apps/mcp/vitest.config.ts` sets it off
- Docs: `docs/22`, `docs/31`, site `testers.md` and `what-arp-publishes.md`, `skills/arp/SKILL.md`, CHANGELOG Unreleased; `node-outbound.ts` gets the module; run `node-outbound-2026-12-23T1037.json` (20 modules, 13 hosts, 16 sites, 9 outbound, 0 ours, re-run by the verifier with the same counts)

## Surprises

- skills.sh's docs say the audit route needs a Vercel OIDC token. It answered without one on 2026-12-23. A refusal therefore reads as "not read" and never as "no audit".
- skills.sh sends no CORS header, so the web page reads the audits through `apps/api`.
- `testers.md` said the hook "makes two network calls", which was already false before this task because of the x402 feed and the PayCheck reads. It was reworded to "include these" and not given a new count.

## Decisions made

- **Shown everywhere, blocking nothing, scoring nothing.** Every verdict that is not `pass` is listed, `fail` before `warn`, each with its day and link, followed by the number that passed. ADR: `.claude/choices/0231-skills-sh-security-audits-are-shown-everywhere-a-skill-is-chosen.md`.

## Rules touched

- `.claude/rules/code.md`: sufficient. Every `as` cast carries its comment.
- `.claude/rules/ui.md`: sufficient. The ui-reviewer passed it, with one advisory that was applied.
- `.claude/rules/claims.md`: sufficient. The figures in `docs/22` come from the committed run.

## Suggestions for future tasks

- `CLAUDE.md`'s directory map still describes the hook as reading "GitHub and the index before a skills install". Add skills.sh there the next time the router is edited.
- When a new outbound host is added, grep the site's privacy docs for any call count, because a count goes stale on every new host.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: a third party's dated scan of a skill's files is now shown at every choice point, and it moves ARP up no tier because nobody ARP knows stands behind it and it enters no score.
