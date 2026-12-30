# 210 — What each file under `scripts/` is for, and what moves out of it

**Task:** `docs/tasks/221-scripts-audit.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/221-scripts-audit`)
**Verifier verdict:** PASS (second pass; first pass failed on 4 items)

## What shipped

- `scripts/measure/scripts-audit.ts`: read-only classifier of the 178 `.ts`/`.mjs` files outside `scripts/test/` (shared, serves, tested, one-shot). It also lists the 10 other files under `scripts/` without reading them.
- `data/measurements/scripts-audit-2026-12-30T1457.json`: the quoted run (13 / 21 / 2 / 142, 10 others). `…T1453.json` is the first run, kept under ADR `0064`.
- `.claude/choices/0249-a-script-measures-a-module-serves.md`: a script is a measurement/demo or a thin wrapper. Logic that a served file depends on, or that two scripts share, moves to `packages/protocol`.
- `docs/tasks/221-scripts-audit.md`: five groups in order (x402, lines/usage feeds, agents, catalogue builders and site assets, test-only).

## Surprises

- The first heuristic matched only literal paths. It missed `seed/record-skills-catalogue.ts`, whose `skills-${chainId}.json` the MCP server and `apps/api` import. It also missed `build/og-image.ts`, whose `og.png` is built with `resolve(...)`. Both were serves files classed one-shot and tested.
- "Every file under `scripts/`" was really only the `.ts`/`.mjs` files. The 10 files left out included `demo/x402-seller.Dockerfile`, which runs `x402-fake-seller.ts` as the hosted seller. That is the one script that runs in production, and it was the user's exact question.
- "x402 observed column" is not a `docs/32` column. Earlier x402 tasks name it "hire column (paid x402 calls)".

## Decisions made

- **Script vs module boundary**: what reaches users or is shared moves to `packages/protocol`, group by group, with no output byte changed. ADR: `.claude/choices/0249-a-script-measures-a-module-serves.md`.
- **The fake seller goes to group 1**: whether it becomes `apps/seller` is decided in that task.
- **`deploy.sh` stays a script**: the deployment record is its output.

## Rules touched

- `.claude/rules/code.md`: sufficient, and unchanged on purpose (OOP rule kept, the user's decision).
- `.claude/rules/claims.md`: check 4/6 applied. Stated scope (".ts and .mjs") now matches the measured scope.

## Suggestions for future tasks

- A static audit of paths must handle template literals and `join`/`resolve` pieces before its counts are quoted. Spot-check every writing script by hand against the audit.
- Ask how a file is deployed (Dockerfile, Coolify), not only how it is imported or run by CI.
- Nit left open: the "What stays a script" paragraph says "less the one group 4 takes", but no one-shot file is in group 4 any more (`record-skills-catalogue.ts` is now serves). Drop the clause when the task closes.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (paid x402 calls), observed tier. It does not move ARP up: it is groundwork, so that the observed work can read Base from a tested package function, not from a script.
