# Task 193 — skills.sh's security audits, wherever a skill is chosen

**Status:** complete 2026-12-23 on `task/193-skill-audits`; `ui-reviewer` PASS, `task-verifier` PASS; post-mortem `.claude/learning/181-skill-audits.md`.
Maxime, 2026-12-23: « ce skill doit ressortir https://www.skills.sh/vercel-labs/skills/find-skills/security/snyk
critical aussi », then « partout, aussi dans arp_pulse et la page skill ».
**Evidence ladder:** skill column, observed tier. A partner's scan of a skill's files is a third party's observation,
dated; ARP now shows it at every moment a skill is chosen. It moves ARP up no tier: nobody ARP knows stands behind it,
and it enters no score.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test; `apps/hook` lint
and test; `apps/cli` lint, test, `check:node`, `packages --check`; `apps/mcp` lint and test; `apps/api` lint and test;
`apps/web` `tsc -b`, lint, test, `check:tokens`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `packages/protocol/src/skill-audits.ts`: `readSkillAudits` (one `GET /api/v1/skills/audit/{source}/{skill}`, never
   throws, a `404` read as none published), `parseSkillAudits`, `flaggedAudits`, `auditsSentence` (the text block) and
   `auditsFact` (the JSON). Exported from the core index; dependency-free, the hook imports it by path.
2. `apps/hook/src/pre-install.ts`: the block for each skill an install names, beside GitHub, within the install's
   budget and 3 s. No `permissionDecision` (ADR `0165`).
3. `apps/cli/src/check.ts`: `arp check <skill>` prints the block.
4. `apps/mcp/src/desktop/loop.ts` and `handlers.ts`: `arp_get_skill` puts the block in the install question and
   returns `security_audits`.
5. `apps/mcp/src/handlers/pulse.ts`: each shown result carries `security_audits`, read beside the agents.
6. `apps/api/src/audits.ts` and `GET /skill-audits?id=`: on demand, cached six hours, no `404` stored, 200 writes a day.
7. `apps/web`: `services/skill-audits.ts`, `hooks/use-skill-audits.ts`, `components/atom/SkillAudits.tsx`, on the
   skill page's facts column.
8. `ARP_SKILL_AUDITS=off` in all four local readers; `docs/22` names the connection and the variable;
   `scripts/measure/node-outbound.ts` lists the new module, with a new run in `data/measurements/`.
9. Tests in each workspace; `packaging/` regenerated; ADR `0231`; a CHANGELOG line under Unreleased.

## Measured

- `GET https://skills.sh/api/v1/skills/audit/vercel-labs/skills/find-skills`, 2026-12-23, no token: `200`, five
  audits, Snyk `fail` / `CRITICAL` audited 2026-12-22T20:25:47Z, Gen Agent Trust Hub, Socket, Runlayer and ZeroLeaks
  `pass`. An id nobody audited: `404`. No `access-control-allow-origin` header.
- Live, from this branch: `node apps/cli/dist/cli.js check vercel-labs/skills/find-skills` and the hook on
  `npx skills add vercel-labs/skills --skill find-skills` both print
  `Snyk: fail, CRITICAL (2026-12-22) https://skills.sh/vercel-labs/skills/find-skills/security/snyk` and `4 others pass.`
- `bun run scripts/measure/node-outbound.ts`, 2026-12-23: 20 modules, 13 host literals, 16 call sites, 9 outbound,
  0 ours (`data/measurements/node-outbound-2026-12-23T1037.json`).

## Do not do in this task

- Block an install, withdraw a skill, or weigh an audit in the score. Bundle a copy of the audits. Deploy `apps/api`.

## Next

- Redeploy `apps/api` so the skill page's panel reads `/skill-audits` (on Maxime's go, from `main`).
