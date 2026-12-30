# Task 226 — The other catalogue builders, as modules

**Status:** done 2026-12-30 on `task/226-builders-modules`, verified (`.claude/learning/215-builders-modules.md`).
**Evidence ladder:** skill column, declared tier. It does not move ARP up. It puts the logic behind what a reader is
shown about a skill from outside ARP — its repository's state and failure issues, the Trust Index, the sources ARP
withdraws for LeaderboardCoup — under the package's tests and its 90 % gate.

## Why

Group 4, part 2 of `docs/tasks/221` (ADR `0249`; the split is in `docs/tasks/225`): five builders, each turning a
dated reading or a published file into a committed file the MCP server, the CLI or the site bundles.

## Deliverables

1. `packages/protocol/src/bundled-readings.ts`: `repoFactsFile`, `pulseReadingsFile` and `outsideSignalsFile`, with
   the reading types `outsideSignalsFile` takes.
2. `packages/protocol/src/withdrawn-files.ts`: `leaderboardcoupIocsFile` and `withdrawnSourcesFile`. The CSVs come in
   as text with their sha256, which the script computes, so the package imports no `node:crypto`.
3. The five scripts are wrappers: `build-repo-facts.ts`, `build-pulse-readings.ts`, `build-outside-signals.ts`,
   `build-leaderboardcoup-iocs.ts`, `build-withdrawn-sources.ts`. Each keeps its header, its arguments, its JSON
   formatting and its output line.
4. Tests: `bundled-readings.test.ts` and `withdrawn-files.test.ts`, new.

Neither module is exported from the package index, for the reason task 223 gives.

## Checks

Each file was built before the change and after it on 2026-12-30, from the inputs its committed copy names, and each
pair was compared with `cmp`:

```
bun run scripts/build/build-repo-facts.ts
bun run scripts/build/build-pulse-readings.ts data/measurements/pulse-readings-2026-12-23T0811.json
bun run scripts/build/build-outside-signals.ts --liveness data/measurements/repo-liveness-2026-11-10.json \
  --issues data/measurements/repo-failure-issues-2026-11-10.json --trust data/measurements/x402-trust-index-2026-11-10.json
bun run scripts/build/build-leaderboardcoup-iocs.ts skills.csv kit.csv 2026-12-23
bun run scripts/build/build-withdrawn-sources.ts
```

All five are byte-identical to each other and to the committed files. The two CSVs are not in the repository. They
were fetched again from JFrog's URLs into the session's scratch space, and their sha256 match the ones the committed
file records (`92a1388b…`, `811786ac…`).

`build-outside-signals.ts` with no argument takes the newest reading of each kind. It was run with the three the
committed file names, so the comparison is of the code, not of a newer reading.

No `intuition-integrator` pass: none of these files reads or writes Intuition.

Gates:
- `packages/protocol`: lint, and test 2060 of 2064, 4 skipped, coverage passed.
- `check:scripts`, and `test:scripts` 55.
- `apps/cli` `packages --check` and `check:node`: unchanged.

## Do not do in this task

- Change a file's output.
- Export the new modules from the index.

## Next

Task 227: `build/og-image.ts` and `build/brand-assets.py`, the last part of group 4.
