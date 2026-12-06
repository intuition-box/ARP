# 150 — A tool atom is never Unknown

**Task:** `docs/tasks/162-a-tool-atom-is-never-unknown.md`
**Completed:** 2026-12-06
**Commit:** `45ab1aa0`, `a264d7c7`, `42dddc74`, `81a13222` (branch `fix/162-never-unknown`)
**Verifier verdict:** PASS

## What shipped

- `apps/sponsor/src/routes/pin-tool.ts`: `POST /pin-tool { url }`. It derives the Thing from the URL and pins it. It needs no signature and sends no transaction. It refuses a URL that carries a value (ADR `0190`). One shared daily cap of 500 counts distinct successful pins only.
- `packages/protocol/src/sponsor/pin-tool.ts`: `pinToolDocument`. It answers `pinned` only when the service's URI equals `toolAtomUri(url)`.
- Paths that now publish the document before they create the atom, and refuse otherwise:
  - `apps/mcp/src/handlers/declare.ts`: `arp_declare_used`, after its budget refusal, and `arp_declare_session`. Both planners lost `readOnlyHint`.
  - `apps/web/src/services/tool-register.ts`: the web registration, with a new `not-published` guard. The screen no longer shows "the document to pin".
  - `scripts/agent/agent-declare-used.ts` and `scripts/demo/demo-adopt.ts`.
- Docs updated: `docs/22` (the new outbound call, `ARP_SPONSOR`), `skills/arp/SKILL.md`, `packages/protocol/README.md` and the `declare/index.ts` example. Comments that called pinning optional were reworded.
- ADR `0213`.

## Surprises

- The old wording called pinning optional ("only makes the document readable"). In practice, an atom created without its document reads as `Unknown`. The plan carried `pin_document`, and the caller signed without it.
- Pinning late repairs an atom: two atoms on 13579 read as their URLs within minutes. The verifier re-read both labels on 2026-12-06.
- intuition-integrator failed the task twice:
  - `demo-adopt.ts` was missed at first.
  - The cap first counted attempts instead of distinct successful pins.

## Decisions made

- **The sponsor pins for anyone, keyless; agent-facing paths fail closed.** An agent outside ARP does not hold Intuition's pin key. A warning beside the plan is exactly what failed on 2026-12-05. ADR: `.claude/choices/0213-a-tool-atom-is-published-before-it-is-created.md`.
- **Pin after the budget refusal.** A plan that would be refused spends no pin.
- **The operator's seed scripts are not gated.** They hold the key and use `scripts/seed/pin-tool.ts`.

## Rules touched

- `.claude/rules/security.md`: sufficient. The route adds no signature site and signs nothing. It spends only the pin API key.
- The route has no per-caller limit. One caller sending 500 distinct URLs in a day blocks new-tool plans until UTC midnight. It fails closed, and ADR `0213` records this.
- `.claude/rules/claims.md`: sufficient. Old wording was grepped. The surviving "Pinning only makes…" lines are in `.claude/STATE.md:659` and `apps/mcp/src/handlers/agents.ts:538`. Both concern identity atoms, which are out of scope.

## Suggestions for future tasks

- Before a planner or route can create an atom, check whether that atom needs off-chain data to be readable. If it does, publish the data first or refuse, and never hand it back as a field for the caller to act on.
- When a task says "every path that does X", grep for every caller of the planner (`prepareDeclareUsed`, `toolAtomUri`), demos included, before review.
- Untested: whether mainnet 1155's indexer reads a late pin.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. A skill an agent declares now always reads as its URL, so the declared tier is legible and indexable instead of `Unknown`. It does not move ARP up a tier.
