# Task 166 — `arp_pulse` searches when Claude Desktop runs the server

**Status:** code complete 2026-12-09 on `task/166-pulse-under-desktop` (`a21ee17a`), `task-verifier` PASS, post-mortem `.claude/learning/155-pulse-searches-in-claude-desktop.md`. **Open until Maxime's Windows run is recorded** (last item below). Brief from Maxime, written 2026-12-08
(part A of a private brief; part B, outreach scans, is not in this repository).
**ADR:** `0217` (amends `0201`).
**Rules:** `code.md`, `security.md` (a package run beside an agent key), `claims.md`, `workflow.md`. Gates: `apps/mcp`
test (90 %, vitest), `apps/cli` test and `check:node`, `packages --check`, root `bun run check`, root `bun run test`.
**Required skills:** `arp-contributing`.

## What was seen

2026-12-08, Claude Desktop on Windows, the ARP extension (`.mcpb`), `arp_pulse` with `queries: ["ai video
generation", "generate video ai"]`. Every phrase answered:

```
"search": "unavailable",
"detail": "the search package exited with code ERR_MCP_NODE_HOST_NOT_NODE"
```

The code is nowhere in ARP. `runSearch` (`apps/mcp/src/search-run.ts`) records the `code` of the child's `error`
event, and `describeSearchFailure` printed it as an exit code. So the process was never started: the host refused
`spawn(process.execPath, [skills-cli.js, 'find', query])`. The same server searched normally the same day under
Claude Code (logged in the private brief's part B run), where `process.execPath` is Node.

## Cause

`searchInvocation` (`apps/mcp/src/handlers/pulse.ts`) starts the bundled copy with the server's own executable (ADR
`0201`). The extension declares a `node` server (`apps/cli/scripts/mcpb.ts`), and Desktop ran it in a runtime whose
executable will not start a script. Whether Desktop always did, or changed since task 141's check, cannot be told from
here: WSL has no Claude Desktop, and a web search on 2026-12-09 found no public source naming the code.

## What changed

1. `runSearch` rejects with a `SearchFailure` whose `spawnCode` is set only when the process could not start.
2. `searchRunners` and `runBundledSearch` (`pulse.ts`): the server's own executable first, unless it is Electron or was
   refused before in this process; then the first `node` (`node.exe` on Windows) in an absolute directory of the
   search's `PATH` that is not a `node_modules/.bin` (`nodeOnPath`). Only a process that could not start moves on.
3. With no runner, `NO_NODE_RUNNER`: "install Node.js 22 or later and restart the app", never the host's raw code.
4. `docs/22` and the CHANGELOG say so; ADR `0201`'s header points at `0217`.

Not done, with the reason in ADR `0217`: running the bundled CLI in process or in a worker thread. Checked
2026-12-09 with Node: in a worker given `env: {HOME: "/private/cli"}`, `process.env.HOME` is `/private/cli` and
`os.homedir()` is still the real home, so the package would lose its private home.

`apps/hook/src/share-ask.ts` also starts `process.execPath` and is unchanged: the hook runs only under Claude Code,
through `node "${CLAUDE_PLUGIN_ROOT}/bin/hook.js"`, and the Desktop extension carries no hook.

## Tests

`apps/mcp/test/search-runner.test.ts`, which does not compile against the old code (none of its functions existed):

- `nodeOnPath` skips relative directories and `node_modules/.bin`, looks for `node.exe` on Windows;
- the runners under Node and under Desktop's runtime;
- a host that refuses its own executable falls through to `node`, and the refusal is remembered;
- no `node`: `NO_NODE_RUNNER`, not the host's code; a search that started is not retried;
- with real processes: an executable that cannot start is passed over for a Node that can, and only a process that
  could not start carries `spawnCode`.

## Done when

- [x] Gates green.
- [x] `task-verifier` PASS.
- [ ] **Maxime's run**: the `.mcpb` from this release installed in Claude Desktop on Windows, `arp_pulse` called with one
      query, the answer's `search` and first lines saved under `data/measurements/`. Two outcomes are possible and both
      are recorded: results (Desktop passes a `PATH` with Node on it), or `NO_NODE_RUNNER` (it does not, or none is
      installed). The second means the fallback is not enough, and the next step is a decision.
