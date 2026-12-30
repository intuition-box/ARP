# Task 220 — Two debts left by post-mortems 203 and 207

**Status:** done 2026-12-30 on `task/220-two-doc-debts`, verified (`.claude/learning/209-two-doc-debts.md`).
**Evidence ladder:** skill column, declared tier. It re-dates a catalogue figure and defines a feed field, so that a
reader does not take ARP's own agent for an outside writer. Nothing moves up.

## Deliverables

1. The unrecorded-atom count, written as "61 of 662" on 2026-10-29, re-measured and re-dated at the five sites that
   state it: `apps/mcp/src/content.ts` (the comment on `contentIndexFor`, and the 404 reason a caller reads),
   `apps/mcp/src/session-log.ts`, `apps/mcp/src/handlers/declare.ts`, `packages/protocol/src/session.ts`, and the
   comment in `packages/protocol/test/session.test.ts`. Post-mortem 203 asked for it.
2. `wallets_outside_arp` defined in `apps/web/public/docs/skill-lines-feed.md`'s field list. Post-mortem 207 asked for it.
3. `packaging/` regenerated, because `arp.js` bundles the 404 reason.

## Checks

```
bun run scripts/measure/catalogue-atom-ids.ts --chain 13579
```

Run 2026-12-30 against `data/catalogue/skills-13579.json`:
- 673 rows, 612 with a recorded atom, 61 with none.
- 0 recorded ids differ from the derived id, and 0 are not on chain.
- The 61 unrecorded rows all have an atom on chain.
- Local keccak256 agreed on 0 of 673.

Left as they are: the other "662" sites state other measurements (layouts, tags, receipts), each dated, and are not
this count.

Gates:
- `packages/protocol`: lint, and test 1984.
- `apps/mcp`: test 760, `tsc --noEmit`.
- `apps/cli`: bun test 130, `check:node`, `packages --check`.

## Do not do in this task

- Record the 61 missing ids in the catalogue. That is a backlog item, blocked on `docs/20`'s classification question.
