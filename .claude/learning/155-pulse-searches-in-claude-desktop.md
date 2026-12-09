# 155 — `arp_pulse` searches when Claude Desktop runs the server

**Task:** `docs/tasks/166-pulse-searches-in-claude-desktop.md`
**Completed:** 2026-12-09 (code side; the Windows Desktop run is pending the user)
**Commit:** `a21ee17a`
**Verifier verdict:** PASS, with the user's `.mcpb` run on Windows recorded as open

## What shipped

- `apps/mcp/src/search-run.ts` — `SearchFailure`, `spawnCode` set only from the child's `error` event.
- `apps/mcp/src/handlers/pulse.ts` — `nodeOnPath`, `searchRunners`, `runBundledSearch`, `NO_NODE_RUNNER`, `ownRefused`; only the bundled path uses them, `npx` is unchanged.
- `apps/mcp/test/search-runner.test.ts` — 7 tests, including a real-process fallback and the planted `node_modules/.bin`.
- ADR `0217` (amends `0201`, whose header points at it); `docs/22`; `apps/cli/CHANGELOG.md` under 0.0.12 (unpublished: npm has 0.0.8–0.0.11, checked 2026-12-09); `packaging/` rebuilt.

## Surprises

- The host's refusal arrived as a spawn `error` event and was printed as "exited with code", so the symptom read as a crash of the package, not a refusal to start it.
- Running the bundled CLI in a worker is not a way round it: a worker's `env.HOME` does not change `os.homedir()`.
- The brief assumed the release would be 0.0.13; 0.0.12 was never published, so the entry sits under 0.0.12.

## Decisions made

- **Fall through only on a process that could not start** — a search that started, failed or timed out is never run twice. ADR `0217`.
- **`node` looked up by hand on the already-filtered `PATH`** — absolute directories only, no `node_modules/.bin`, no shell. ADR `0217`.
- **Not in process, hook unchanged** — `HOME` isolation would be lost; the hook runs only under Claude Code. ADR `0217`.

## Rules touched

- `.claude/rules/security.md` — sufficient. No new signature site; the fallback runs the same pinned package with the same four variables under the user's own Node. Residual, recorded: any absolute `PATH` directory the user put ahead of their real Node is trusted (same trust as their shell); the `node_modules/.bin` match is case-sensitive, which a Windows `PATH` written in another case would slip past; a directory named `node` passes `existsSync` and then fails as a spawn error, which surfaces as that error rather than `NO_NODE_RUNNER`.
- `.claude/rules/claims.md` — sufficient; the ADR says the cause was not reproduced and the code has no public source.

## Suggestions for future tasks

- A runtime-specific failure needs the runtime: put "the user's run" in Done when, as here, and keep it open in `STATE.md` rather than ticking the task closed.
- When a child-process error is reported to an agent, say whether it started; "exited with code" for a spawn refusal cost a day of reading.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, the step from declared toward observed: it restores the pre-install search in Claude Desktop, the entry point to installing a skill and writing its line from the runtime, so it moves nothing up by itself but unblocks one of the two target runtimes — pending the user's Windows run to confirm.
