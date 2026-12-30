# 215 — The other catalogue builders, as modules

**Task:** `docs/tasks/226-builders-modules.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/226-builders-modules`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/bundled-readings.ts` — `repoFactsFile`, `pulseReadingsFile`, `outsideSignalsFile` and the three reading types; pure, the paths named in a note come from the caller.
- `packages/protocol/src/withdrawn-files.ts` — `leaderboardcoupIocsFile`, `withdrawnSourcesFile`; the CSVs come in as text with a sha256 the script computes, so no `node:crypto` in the package.
- Wrappers: `scripts/build/build-{repo-facts,pulse-readings,outside-signals,leaderboardcoup-iocs,withdrawn-sources}.ts`, headers, arguments, JSON formatting and output lines kept.
- Tests: `packages/protocol/test/{bundled-readings,withdrawn-files}.test.ts`. Neither module exported from the index.

## Surprises

- None worth recording. The two JFrog CSVs are not in the repo; refetched, their sha256 match the committed file's (`92a1388b…`, `811786ac…`), so the byte comparison covers that builder too.

## Decisions made

- **No `intuition-integrator` pass** — none of the five reads or writes Intuition (GitHub, x402 Doctor, JFrog, a local pulse reading). Verifier agrees.
- **`build-outside-signals.ts` reads the Trust Index first**, so its licence error can surface after the other two reads rather than before; only the order of errors when several inputs are bad changes, no output. No ADR; ADR `0249`.

## Rules touched

- `.claude/rules/code.md` — sufficient. New files: 100 % lines, statements and functions, 87.5 % branches over the two files (above the 90 % package total, which passed).
- `.claude/rules/claims.md` — sufficient; "byte-identical" re-run by the verifier: all five builders rebuilt from the inputs the committed files name, `git status --short data apps/web` empty afterwards. The newest readings in `data/measurements/` are the ones named, so the no-argument default gives the same file.
- `.claude/rules/portability.md` — sufficient; no chain constant in either module.

## Suggestions for future tasks

- When a builder's input is not in the repo (the CSVs here), compare its sha256 with the one the committed output records before calling a rebuild identical.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: it puts the code behind the outside facts a reader sees about a skill (repository state, failure issues, the Trust Index, the withdrawn sources) under the package's tests, and does not move ARP up, because no new fact is recorded and none changed.
