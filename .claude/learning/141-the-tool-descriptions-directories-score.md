# 141 — the tool descriptions directories score

**Task:** `docs/tasks/153-the-tool-descriptions-directories-score.md`
**Completed:** 2026-12-04
**Commit:** `62adce3d` (branch `task-153`, on `origin/dev` `e746ce12`)
**Verifier verdict:** PASS

## What shipped

- `apps/mcp/src/tools.ts` — every tool in `TOOLS` and `DESKTOP_TOOLS` rewritten to Glama's TDQS order (purpose, when and when not with the sibling named, returns, limits, read-only/free/no key); every required parameter with an `e.g.` and its source; `title` and MCP annotations (`READS`, `WRITES`) on every tool. `arp_pulse` keeps its text plus one sentence naming `arp_tool_reputation`.
- `apps/mcp/test/tool-definitions.test.ts` — per mode: description, title longer than the name, `readOnlyHint`/`openWorldHint`, no `ADR n`, every parameter described, every required one with an example; each hosted read names a sibling; planner vs sponsored-write annotations.
- `packaging/claude/arp/bin/arp.js` regenerated; `apps/cli/CHANGELOG.md` "Unreleased" entry; `.claude/STATE.md` row.

## Surprises

- None in behaviour. Verified by stripping `description`/`title`/`annotations` from old and new `TOOLS`/`DESKTOP_TOOLS` and comparing: identical, and `READ_TOOL_NAMES`/`PLUGIN_TOOL_NAMES` unchanged.
- `tools/list` serves the literal objects (`server.ts` `SERVED_TOOLS`), so `title` and `annotations` reach clients with no transport change.

## Decisions made

- **A planner is `readOnlyHint: true`** — it returns unsigned calls and changes nothing itself; the sponsored writes and `arp_propose_category` are `readOnlyHint: false`, `destructiveHint: false`. No ADR (task file, Decisions).
- **No `outputSchema`** — 2025-06-18 would then expect `structuredContent`, a behaviour change. No ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Limits checked against code: 200 edges (`packages/graphql/src/queries/tool-usage.ts` `limit: 200`), `MAX_LINES = 10`, `MAX_PROBED = 3`, `PROBE_TIMEOUT_MS = 5_000` (`apps/mcp/src/handlers/agents.ts:88-90`); field names `atom_id` (`pulse.ts:773`), `agents` entries with `agent_chain_id`/`agent_token_id`/`registry` (`agents.ts:793`), `staked`, `callable`/`not_callable`, `total_value_wei` all present.
- `.claude/rules/code.md` — sufficient; the one `as unknown as` cast in the test carries its comment.

## Suggestions for future tasks

- "5 seconds each" in `arp_agent_endpoints` is per attempt: `readNode` retries once after 1 s on a non-DNS failure, so one address can take about 11 s. Say "up to about 11 seconds" if a reader times calls.
- `arp_identity` now says "about nine Base agents in ten" without the 28,648-of-309,925 it came from (claims.md check 5: a compression lost the denominator). Restore it or drop the figure next time the text is touched.
- `arp_agent_endpoints` names `wallet_controls_declarer` but no longer says what it means (whether the line's writer controls the agent it names).
- When a directory grades tools, assert the grading criteria in a test (as here) so a later edit cannot silently drop a sibling name or an example.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Columns skill and agent, tier declared: the descriptions make the declared record easier for an outside agent to query correctly (which tool, which id from where), and it does not move ARP up the ladder, since nothing new is observed or corroborated.

**Addendum (same day, before commit):** the three non-blocking findings were fixed in `apps/mcp/src/tools.ts`:
`arp_agent_endpoints` says "5-second timeout, one retry" instead of "5 seconds each" and says what
`wallet_controls_declarer` means again; `arp_identity` carries its denominator (28,648 records against a highest
minted id of 309,925, measured 2026-10-20).
