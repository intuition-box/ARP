# 175 — `arp_pulse` searches without Node.js

**Task:** `docs/tasks/186-search-without-node.md`
**Completed:** 2026-12-23 (code. Acceptance on Windows without Node is still open by design)
**Commit:** `66e5dafa`, `f98feaa1` on `task/186-search-without-node`
**Verifier verdict:** PASS (second pass; the first failed on field sanitisation)

## What shipped

- `apps/mcp/src/search-direct.ts`: `searchSkillsDirect`, the `GET https://skills.sh/api/search?q=` that `skills find`
  makes, printed as it prints it. `sanitizeField` mirrors `sanitizeMetadata`, and `formatInstalls` mirrors the package's.
- `apps/mcp/src/handlers/pulse.ts`: `orDirect`, which fires only on `SearchFailure(NO_NODE_RUNNER)`.
- `apps/mcp/test/search-direct.test.ts`, `apps/mcp/test/search-runner.test.ts`.
- `scripts/measure/search-parity.ts` and `data/measurements/search-parity-2026-12-23T0811.json`: 5 queries, the package
  and the direct request identical row for row, with install counts, on 2026-12-23 08:11 UTC.
- ADR `0225` (amends `0217`). One CHANGELOG line under 0.0.13, with no version bump.

## Surprises

- "Prints what the package prints" was true of the print loop and false of the fields. `searchSkillsAPI` runs
  `sanitizeMetadata` over `name`, `id` and `source` (`apps/cli/dist/skills-cli.js:16976`), and the first version did
  not. A repository author writes `name`, so a `\n` in it let one row be replaced by a forged row with any install
  count. The 5-query parity run could not show this. The defect was latent: no live row was found carrying one.
- The fix was checked against the package's own function, extracted and run over 200,000 random strings, with 0
  differences. The six regexes are byte-identical to `skills-cli.js`.

## Decisions made

- **Text, not `parseSkillsIndex`**: one reader (`parseSkillsFind`) for both paths, with no 50-row cap. ADR `0225` §4.
- **A failure is a `SearchFailure`, never `[]`**: this deliberately diverges from the package, which returns `[]`. ADR `0225` §3.

## Rules touched

- `.claude/rules/claims.md`: sufficient. A parity claim over sampled queries covers the queries, not the fields'
  edge cases. Compare against the upstream function itself.
- `.claude/rules/code.md`: sufficient.

## Suggestions for future tasks

- When re-implementing a third party's output format, read the whole path from the fetch to the print, sanitisers
  included, not only the print loop. Then diff against the extracted upstream function, not only against live samples.
- If `skills` is bumped, rerun `scripts/measure/search-parity.ts` and re-diff `sanitizeField` against the new bundle.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: on Desktop without Node the search returned nothing, and now it reaches a skill's facts
read from its own files before install. It keeps ARP at observed rather than moving it up, because the same rows come
back in the same order.
