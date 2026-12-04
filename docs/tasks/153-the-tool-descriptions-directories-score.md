# Task 153 — the tool descriptions directories score

**Status:** verified 2026-12-04, `task-verifier` PASS (round 1), post-mortem `.claude/learning/141-the-tool-descriptions-directories-score.md`; on the worktree branch, for the orchestrator to merge into `dev`.
**ADR:** none (below).
**Rules:** `code.md`, `claims.md`, `workflow.md`; `docs/30` for what a description may claim. Gates: `apps/mcp`
(test, lint), `apps/cli` (test, `check:node`, `packages --check`), root `bun run check`, root `bun run test`.
**Required skills:** `arp-contributing`.

## Why

Glama lists ARP from the official MCP registry (https://glama.ai/mcp/connectors/io.github.Wieedze/arp) and
grades each tool with its Tool Definition Quality Score (TDQS). Read by the user 2026-12-04: `arp_pulse` A;
`arp_agent_endpoints` B, 3.4 of 5 (Usage Guidelines 2: "no statement of when to use this tool versus
arp_pulse or arp_tool_reputation"); `arp_tool_reputation` B, 3.2 of 5 (Parameters 2: "The description says
nothing about tool_atom_id or the attested_by filter"). The user asked for better scores.

## What TDQS rewards

Source: Glama's open specification, `github.com/glama-ai/tool-definition-quality-score`, `README.md` at commit
`b9881b0c` (2026-09-04), read 2026-12-04; announced at
https://glama.ai/blog/2026-04-03-tool-definition-quality-score-tdqs (2026-04-03). An LLM scores six
dimensions, 1 to 5, weighted: Purpose Clarity 25 % (5 = verb + resource, distinguished from siblings), Usage
Guidelines 20 % (5 = when, when not, and the named alternative), Behavioral Transparency 20 % (graded against
the annotations: a description adds what annotations cannot carry, auth, limits, side effects), Parameter
Semantics 15 % (baseline 3 when the schema describes over 80 % of parameters; the description must add
format, relationships and ranges), Conciseness & Structure 10 % (front-loaded, every sentence earns its
place), Contextual Completeness 10 % (returns explained when there is no documented output schema). A is
3.5 and above, B 3.0. The server's score is 70 % definition quality (60 % mean, 40 % minimum TDQS) and
30 % coherence (disambiguation, naming, tool count, completeness). Its own checklist: one specific sentence
of purpose, when and when not with the alternative named, MCP annotations, every parameter documented, no
restating the schema.

## Deliverables

1. `apps/mcp/src/tools.ts`: every tool in `TOOLS` and `DESKTOP_TOOLS` rewritten in that order: purpose,
   when to use it and which sibling instead, what it returns, its limits from the code (200 declarations,
   the 10 latest lines, the 3 newest signed addresses with a 5-second timeout and one retry, 25 a page, daily limits on the
   sponsored writes), read-only / free / no key where true; every required parameter with an `e.g.` example
   and where its value comes from; internal references (`ADR 0034`, a source path) dropped. A `title` and MCP
   annotations on every tool (protocol `2025-06-18`, the version `server.ts` answers; the server is
   hand-written JSON-RPC, with no `@modelcontextprotocol/sdk`). `arp_pulse`, graded A, keeps its text and
   gains one sentence naming `arp_tool_reputation`.
2. `apps/mcp/test/tool-definitions.test.ts`: in each mode, every served tool has a description, a title
   longer than its name, `readOnlyHint` and `openWorldHint`, no `ADR` reference, every parameter described
   and every required one with an example; each hosted read names a sibling; the annotations of a planner
   and of a sponsored write.
3. `packaging/` regenerated; `apps/cli/CHANGELOG.md` under "Unreleased".

## Decisions

- **A planner is `readOnlyHint: true`.** `arp_declare_used`, `arp_declare_session`, `arp_stake_on_used`,
  `arp_take_position`, `arp_exit_position` and `arp_record_reachable` change nothing themselves: they return
  unsigned calls the caller signs elsewhere, and each description says so. TDQS scores a description that
  contradicts its annotations at 1; "returns unsigned calls, sends nothing" does not contradict read-only.
  What does write, `arp_propose_category` and the sponsored set's `arp_get_skill`, `arp_declare_used` and
  `arp_file_category`, is `readOnlyHint: false`, `destructiveHint: false`. No ADR: the annotations describe
  the behaviour ADR `0038` already fixed.
- **No `outputSchema`.** It would document the returns, but the 2025-06-18 specification then expects
  `structuredContent` in every result, which is a behaviour change. Returns stay in the description.

## Do not do in this task

- Change any tool's behaviour, name, schema shape or the set a mode serves.
- Claim what `docs/30` forbids: lines "written by the agents themselves" as fact, or a score that says a
  skill works. No framework names.
- Put `TRUST`, `vault`, `bonding`, `minShare`, `ERC-8004` or `Intuition` in a description the read mode
  serves (`server.test.ts` holds it).

## Note for the user

Glama reads the live server. The new text shows there after a `dev` → `main` release and a redeploy of the
hosted MCP server, then Glama's next scan.
