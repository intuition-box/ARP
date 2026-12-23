# 0217 — The bundled search starts with a `node` on `PATH` where the host refuses its own runtime

**Status:** Accepted. Amended by ADR `0225`, 2026-12-23: with no `node` on `PATH` either, the server makes the request `skills find` makes itself.
**Date:** 2026-12-09
**Amends:** ADR `0201` (the search package is bundled and runs beside an agent key): who starts the bundled copy.
**Triggered by:** the user's Claude Desktop run on Windows, 2026-12-08, recorded in the brief for task 166: every
`arp_pulse` phrase answered `"search": "unavailable"`, `"detail": "the search package exited with code
ERR_MCP_NODE_HOST_NOT_NODE"`. The user's « go lance la 166 », 2026-12-09.

## Context

ADR `0201` bundled `skills@1.7.6` as `skills-cli.js` beside the server's entry, so a release searches without `npx`,
and `apps/mcp/src/handlers/pulse.ts` `searchInvocation` started it as `process.execPath skills-cli.js find <query>`.
That assumes the server's own executable is Node. The Desktop extension declares a `node` server
(`apps/cli/scripts/mcpb.ts`, `server.type: 'node'`, `mcp_config.command: 'node'`), and on that Windows machine Desktop
ran it in a runtime whose executable refuses to start a script: the `spawn` emitted an `error` event with the code
`ERR_MCP_NODE_HOST_NOT_NODE`, which appears nowhere in ARP's code and which `describeSearchFailure` passed on as
"exited with code". Not reproduced here: WSL has no Claude Desktop. A web search on 2026-12-09 found no public source naming the code.

## Decision

1. **Runners, in order** (`searchRunners`): the server's own executable, unless it is Electron
   (`process.versions.electron`) or was already refused in this process; then the first `node` (`node.exe` on Windows)
   found by looking in an absolute directory of the search's own `PATH`, never a `node_modules/.bin`
   (`nodeOnPath`). The query, the arguments, the private `HOME` and the four variables are the same for both.
2. **Only a process that could not start moves on** (`runBundledSearch`). `runSearch` rejects with a `SearchFailure`
   whose `spawnCode` is set only from the `error` event; a search that started and failed, timed out or was cancelled
   is the answer, and is not run twice.
3. **With no runner left, a sentence the agent can act on**: `NO_NODE_RUNNER`, "install Node.js 22 or later and
   restart the app", never the host's raw code.
4. **Not run in process.** The bundled CLI is not loaded into the server or a worker thread: `HOME` set in a worker's
   environment does not change `os.homedir()`, which reads the real process's, so the package would lose the private
   home ADR `0201` gives it, next to the agent key Desktop keeps.
5. **The hook is not changed.** `apps/hook/src/share-ask.ts` also starts `process.execPath`, but the hook runs only under
   Claude Code, whose hooks command is `node "${CLAUDE_PLUGIN_ROOT}/bin/hook.js"` (`packaging/claude/arp/hooks/hooks.json`),
   and the Desktop extension carries the server alone, no hook (`apps/cli/scripts/mcpb.ts`).

## Consequences

- On a Desktop machine with Node.js installed and on `PATH` for the app, `arp_pulse` searches. The package then runs
  under that Node, which ARP did not ship: the user's own, at whatever version it is.
- On one without, the search says what to install, and `arp_find_tools` and `search_output` remain.
- Unverified until the user runs the `.mcpb` on Windows: whether Desktop passes the user's `PATH` to the server, and
  whether a `node` it finds there is allowed to start. The task records that run.
