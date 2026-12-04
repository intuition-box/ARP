# Task 149 — the funnel is counted

**Status:** complete 2026-12-04 on `worktree-agent-a572e69798eaa6c87`, from `dev` `009a587e`, code in `c768a718`. `task-verifier` PASS on round 1; post-mortem `.claude/learning/137-the-funnel-is-counted.md`. Task 149, ADR `0204`, post-mortem `137`, allocated by the orchestrator.
**Rules:** `security.md`, `code.md`, `claims.md`, `workflow.md`; ADRs `0155`, `0161`.
**Required skills:** `arp-contributing`.

## Why

The user, 2026-12-04: « fais tout ça », on measuring the funnel. Until now ARP saw only its end: the
result lines on chain, every one of them ARP's own. Measured 2026-12-04T05:05Z on testnet 13579 by
`scripts/measure/funnel.ts` (which reads them through `scripts/helpers/line-writers.ts`): 14 `has
outcome` lines, 14 ARP's own, 0 a third party's, all of them inside the last 30 days. Whether nobody
arrives or people stop at the search, the content fetch or the identity, nothing recorded.

## What changes

1. **`packages/protocol/src/node/daily-counts.ts`** (`@arp-protocol/core/node`): `DailyCounts`,
   counts per UTC day under names a service's own `isName` accepts (any other throws), kept in
   memory or in a file rewritten whole at most every 2 s; 30 days kept. `statsResponse`: JSON,
   `Cache-Control: public, max-age=300`.
2. **Hosted MCP endpoint** (`apps/mcp/src/server.ts`, `apps/mcp/src/stats.ts`), under
   `ARP_HOSTED=1` only: `sessions` per `initialize`, `calls.<tool>` for the three served tools and
   `calls.unknown` for any other name, and `pulse.results` / `pulse.none` / `pulse.failed`, read
   from the answer's shape. `GET /stats`. A server that is not hosted counts nothing.
3. **Content server** (`apps/mcp/src/content-server.ts`): `requests`, `receipts_signed` (a 200 that
   carries `x-arp-receipt`), `refused`, `failed`. Totals only, never per skill (ADR `0204`).
   `GET /stats`.
4. **Sponsoring service** (`apps/sponsor/src/routes/stats.ts`, `ledger.ts`): `GET /stats` reads what
   was paid from the ledger (`spentOn`: per kind, `transactions` not reverted and `writes`), and
   counts each spending route's answer as `<route> <status>[ <rule>]` in `/data/sponsor-stats.json`
   (`SPONSOR_STATS`). A refusal is in no ledger, so this is the one thing counted beside it.
5. **Storage.** The MCP and content images set `ARP_STATS_FILE=/data/…-stats.json` and create
   `/data` for their user. A Coolify volume on `/data` keeps the counts across a redeploy; without
   it they restart with each deploy, and `/stats` says so (`since`, `kept`). Each flushes on
   `SIGTERM`.
6. **`scripts/measure/funnel.ts`**, with `scripts/helpers/funnel.ts` and
   `scripts/test/funnel.test.ts`: reads the three `/stats` and the result lines, prints one dated
   funnel over the last 30 UTC days and writes it to `data/measurements/funnel-<at>.json`. Only the
   lines are split into ARP's and a third party's (by agent, the skill lines feed's rule); the other
   steps hold no caller identifier and say so. A service that does not answer is "not answered",
   never zero.
7. **`apps/web/DEPLOY.md`**: the volume, the variables, the `curl` checks. ADR `0161` carries a note
   pointing to `0204`. `packaging/` regenerated (the CLI bundles the MCP server).

## The first output

`data/measurements/funnel-2026-12-04T0505.json`, against the services as deployed, which predate
this task: the three `/stats` are not answered (the MCP endpoint answers its info document, the
content server and the sponsor 404), and the lines are 14 ARP's, 0 a third party's, in the window
and over all time. The funnel's other steps fill once this is deployed.

## For the user, in Coolify

1. **MCP endpoint** (`mcp.arp.intuition.box`): Persistent storage → add a **Volume**, Destination
   Path `/data`, Source Path empty. Redeploy.
2. **Content server** (`content.arp.intuition.box`): the same, a volume on `/data`. Redeploy.
3. **Sponsor**: nothing; it already has its volume on `/data`. Redeploy.

Then `curl -s https://mcp.arp.intuition.box/stats | head -c 300` and the same on `content.` and
`sponsor.`: each prints `"service"` and, for the first two, `"kept": "file"`.

## Do not do in this task

- Count per skill, per agent, per caller or per session.
- Add authentication to `/stats`.
- Move any count into the ledger, or the ledger's spends into the stats file.

## Gates

`apps/mcp` test + lint, `apps/sponsor` test + lint, `packages/protocol` test, root `bun run check`,
`bun run test:scripts`, root `bun run test` exit 0, `bun run --cwd apps/cli packages --check`.
