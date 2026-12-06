# Task 162 — A tool atom is never Unknown

**Status:** complete 2026-12-06 on `fix/162-never-unknown` (from `origin/dev`; `45ab1aa0`, `a264d7c7`, `42dddc74`, `81a13222`).
`ui-reviewer` PASS, `intuition-integrator` PASS (third round), `task-verifier` PASS, post-mortem
`.claude/learning/150-a-tool-atom-is-never-unknown.md`.
**ADR:** `0213`.
**Post-mortem:** `150`.
**Rules:** `code.md`, `ui.md`, `security.md`, `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`, `intuition`.

## Why

The user, 2026-12-06: « pourquoi on a des unknown ? », then « je veux qu'un agent puisse faire ça mais il faut un
protocole pour que ça ne soit jamais unknown ».

`/tools` listed two atoms the indexer labels `Unknown`. They are
`github.com/riekelt/technical-writer?skill=technical-writing` (`0xd2444cc6…`) and `?skill=writing-design-docs`
(`0xb5d32306…`). Agent 13579:12 wrote them on 2026-12-05 at 10:13 UTC from a session in another project. That
session called `arp_declare_used` in plan mode, then signed the plan itself. A tool's atom is `ipfs://<cid>` of a
document derived from its URL, so the plan could be signed without that document being published. The plan
carried the document as `pin_document`, and nothing used it. The indexer could not read the CID, so it labelled
the atoms `Unknown`.

Repaired 2026-12-06 at about 03:02 UTC with `scripts/seed/pin-tool.ts` over the two URLs. The CIDs matched, and
within four minutes the indexer read both atoms as their URLs, checked by a GraphQL read of their labels. So
pinning after the fact repairs an atom.

## Build

1. `packages/protocol/src/sponsor/pin-tool.ts`, `pinToolDocument`: asks the sponsoring service's `POST /pin-tool`.
   It reports `pinned` only when the service pinned the exact URI the atom derives from.
2. `apps/sponsor/src/routes/pin-tool.ts`, `POST /pin-tool { url }`:
   - Derives the tool's Thing from the URL and pins it through Intuition's pinning API.
   - Takes no signature and makes no transaction.
   - Refuses a URL that carries a value (ADR `0190`).
   - Has one shared daily cap, 500 by default.
   - May be called from a browser, from the origins allowed for `/list-tool`.
3. Every path in this repository that hands out or sends a tool atom's creation publishes the document first, and
   refuses when it cannot:
   - the MCP server's `arp_declare_used` and `arp_declare_session`
   - the web app's tool registration
   - `scripts/agent/agent-declare-used.ts` and `scripts/demo/demo-adopt.ts`

   The sponsored path (`/list-tool`) already did. The operator's seed scripts pin with `pin-tool.ts` (ADR `0213`).
4. Docs:
   - `docs/22`: the MCP server's new outbound call.
   - `packages/protocol/README.md`, `skills/arp/SKILL.md` (an outside agent calls `/pin-tool` before creating), and
     the comments that called pinning optional.
   - The registration screen no longer offers "the document to pin".

## Do not do in this task

- Change how an atom id is derived.
- Pin identity atoms through the new route. `/identity` already pins them.

## Acceptance

- The sponsor's `/pin-tool`, the MCP plans and the web registration are each tested for:
  - the publish happening first
  - the refusal when it fails
- The two scripts are typechecked (`check:scripts`); `agent-declare-used.ts`'s refusal is run once against the hosted
  service before it serves `/pin-tool`, which must print no call.
- `apps/web`, `apps/mcp`, `apps/sponsor`, `apps/cli` and `packages/protocol` are green, as are `bun run check`,
  `packages --check` and `check:node`.
- The two atoms read as their URLs on 13579.
