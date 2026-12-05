# Task 155 — Agent 13579:12 is shown

**Status:** complete 2026-12-05 on `task/155-show-agent-12` (from `origin/dev` `d0542846`; implementation `e55e6a9a`, `5869c64c`), verified by `task-verifier`, post-mortem `.claude/learning/143-show-agent-12.md`.
**ADR:** `0207`.
**Post-mortem:** `143`.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`. Gates: root `bun install --frozen-lockfile`,
`bun run --cwd packages/protocol build`, root `bun run check`, root `bun run test`, `bun run test:scripts`;
`apps/web` (`bunx tsc -b`, `bun run lint`, `bun run test`, `bun run check:tokens`); `apps/cli` (`bun test`,
`bun run check:node`, `bun run packages`, `bun run packages --check`).
**Required skills:** `arp-contributing`.

## Why

The user's decision, 2026-12-05: agent 13579:12 (held by `0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42`, the agent
key on the user's own machine) is no longer a rehearsal. The user uses ARP with it now and wants its lines shown on
the site. He accepted that its earlier test lines (the demo seller's `x402-demo/no-delivery`, OneSource) become
visible too. Agents 1 to 46 are otherwise still hidden.

## Deliverables

1. `apps/web/src/data/arp-test-identities.json`: `agents.shown`, a list of `{id, why}` inside the range that are
   not hidden, holding 12; `measured` says when.
2. Display surfaces read it:
   - `apps/web/src/services/test-identities.ts` (`isHiddenAgent`, `hiddenCaip19s`) and
     `apps/web/src/pages/TestIdentitiesPage.tsx`, which states the exception on `/test-identities`;
   - `packages/protocol/src/failure-lines.ts` (`ArpTests.agents.shown`, `withoutTests`), passed through by
     `apps/hook/src/pre-install.ts`;
   - `packages/protocol/src/skill-lines-feed.ts` (`testAgents.shown`) and `scripts/build/build-skill-lines-feed.ts`.
3. Measurements keep agent 12 out, with a comment at each site: `scripts/measure/outside-lines.ts`,
   `scripts/measure/funnel.ts` and `scripts/helpers/funnel.ts`, `scripts/measure/signal-generator-queries.ts`.
4. Behavioural tests that 12 is not hidden and 11 and 13 still are: web (service and page), protocol
   (`withoutTests`, the feed), hook (the pre-install sentence).
5. `apps/cli/CHANGELOG.md` Unreleased entry; `packaging/` regenerated (version stays 0.0.9).
6. ADR `0207`; `docs/34` `arp_test` row and the x402 gap bullet corrected.

## Every consumer of the file, decided

| consumer | kind | agent 12 |
| --- | --- | --- |
| `apps/web/src/services/test-identities.ts` | display | shown |
| `apps/web/src/pages/TestIdentitiesPage.tsx` | display | the exception printed |
| `apps/hook/src/pre-install.ts` → `withoutTests` | display | counted |
| `scripts/build/build-skill-lines-feed.ts` → `buildSkillLinesFeed` | display (public feed) | not `arp_test` |
| `scripts/measure/outside-lines.ts` | measurement of outsiders | excluded |
| `scripts/measure/funnel.ts`, `scripts/helpers/funnel.ts` | measurement of outsiders | excluded |
| `scripts/measure/signal-generator-queries.ts` | measurement of outsiders | excluded |

Found with `grep -rln "arp-test-identities\|agents\.from\|agents\.to\b\|ArpTests\|withoutTests\|testAgents"`
over `*.ts`, `*.tsx`, `*.json`, `*.mjs` outside `node_modules` and `packaging/`. `apps/mcp`, `apps/sponsor`,
`apps/api`, `apps/probe` do not read the file.

## Do not do in this task

- Rebuild the committed feed snapshot `apps/web/public/feeds/skill-lines.json` (a dated snapshot, ADR `0154`); the
  next rebuild applies the change.
- Change the hidden wallets list, or any measurement's count.
- Publish the CLI or bump its version.
