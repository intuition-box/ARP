# Task 186 — `arp_pulse` searches without Node.js

**Status:** complete 2026-12-23 on `task/186-search-without-node`; `task-verifier` FAIL on the first round (fields printed
without the package's `sanitizeMetadata`, so a name could forge a row), fixed, PASS on the second; post-mortem
`.claude/learning/175-search-without-node.md`. Maxime's run of the `.mcpb` 0.0.12 in Claude Desktop on
Windows, 2026-12-23: `NO_NODE_RUNNER`; then « oui fais la 186 et prépare la release 0.0.13 ».
**Evidence ladder:** skill column, observed tier. The search is how a person reaches a skill's facts read from its own
files before install; on Desktop without Node it returned nothing. It moves no order: the same rows come back.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test; `check:scripts`; `apps/cli` test,
`check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## What changed

- `apps/mcp/src/search-direct.ts`: `searchSkillsDirect`, the request `skills find` makes, printed as it prints it.
- `apps/mcp/src/handlers/pulse.ts`: `orDirect`, used only on `NO_NODE_RUNNER`.
- Tests: `apps/mcp/test/search-direct.test.ts`, `apps/mcp/test/search-runner.test.ts`.
- `scripts/measure/search-parity.ts` and `data/measurements/search-parity-2026-12-23T0811.json`: 5 queries, the
  bundled package and the direct request identical row for row with install counts.
- ADR `0225`, amending `0217`. `apps/cli/CHANGELOG.md`: one line under 0.0.13 (prepared in `487de3ba`, no bump).
- `packaging/claude/arp/bin/arp.js` regenerated.

## Acceptance still open

Maxime's run of the 0.0.13 `.mcpb` on Windows without Node: "video editing" gives 100 results,
`affaan-m/ecc@video-editing` then `social-media-skills/video-editing-skill`, compared the same day with a run with Node.
