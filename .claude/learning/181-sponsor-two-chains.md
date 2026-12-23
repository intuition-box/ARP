# 181 — The sponsoring service runs on either chain: mainnet 1155 opens skill listings first

**Task:** `docs/tasks/192-sponsor-two-chains.md`
**Completed:** 2026-12-23
**Commit:** `1874f5e2`, `1e4c60b5`, `09a9c05c` on `task/192-sponsor-two-chains`
**Verifier verdict:** PASS (second round)

## What shipped

- `apps/sponsor/src/chain-config.ts` — `SPONSOR_CHAIN_ID` 13579 or 1155, each read from its own deployment record; `assertSponsorChain(expected, actual)`; `chainRefusal` (1155: only `POST /list-tool`, 403 `chain` elsewhere, 503 `mainnet-off` until `SPONSOR_MAINNET_SENDS=on`); `dailyBudgetFor` with `MAINNET_BUDGET_CEILING` 5·10^18
- `apps/sponsor/src/alerts.ts` — `createAlerter`, `withAlerts`: `cap-reached` and `balance-low` POSTed to `SPONSOR_ALERT_URL` once per UTC day, no user data
- `apps/sponsor/src/main.ts` — every chain value from the config; registries optional on 1155; budget via `budgetOrFail()`; `GET /` note names the chain
- `data/deployments/1155.json` — `arp.lines.inContextOf` `0x892054b0…5390`
- `packages/protocol/src/sponsor/limits.ts` — budget refusal ends "it resets at 00:00 UTC"; `packaging/` regenerated
- `apps/web/DEPLOY.md`, `apps/sponsor/README.md`, Dockerfile, `CLAUDE.md`, `docs/27` §3, CHANGELOG, ADR `0230`
- Tests: `chain-config.test.ts`, `alerts.test.ts`, `service.test.ts`; sponsor 325 pass, 0 fail

## Surprises

- Round 1 failed on two counts. First, `SPONSOR_DAILY_BUDGET_WEI` could raise the 1155 cap above 5 TRUST. ADR `0230` said so openly, but ADR `0228` says the cap moves "never by an environment variable alone". Second, the `main.ts` header still said the process refuses every chain but 13579, though line 1 of the same file had been updated.
- The verifier checked on 1155 that every term `planToolListing` writes already exists (`isTermCreated` true for `HAS_TYPE`, `SKILL_TYPE`, `MCP_SERVER_TYPE` and `source`), as does `in context of`. These are plain-string or shared atoms, so a listing on 1155 creates only the tool's atom, its repository and the edges.

## Decisions made

- **One service, chain chosen by env; 1155 opens `/list-tool` only, sends off until confirmed** — ADR: `.claude/choices/0230-the-sponsor-runs-on-mainnet-for-skill-listings-first.md` (builds on `0228`, `0229`).
- **On 1155 the budget may be lowered, never raised** — above 5 TRUST the service refuses to start, keeping ADR `0228`'s "amendment only".

## Rules touched

- `.claude/rules/security.md` — sufficient; row 2 of the signing table already covers listings on 1155 "after the port and the first send confirmed in session".
- `.claude/rules/portability.md` — sufficient; every chain value comes from `data/deployments/<id>.json`, and costs are still read from the chain.
- `.claude/rules/claims.md` — check 5 caught the stale header. Public docs saying "testnet only" (`apps/web/public/docs/*`, `docs/31`, `docs/28`) are still true of where it pays today, and are left for the first 1155 deploy.

## Suggestions for future tasks

- When an ADR says a figure moves "only by amendment", enforce it in code at start-up, not in the ADR's prose.
- The task that opens lines on 1155 must replace the `SPONSOR_CHAIN_ID` (13579) checks in `routes/line.ts`, `propose-category.ts` and `deposit.ts`. It must also update the public "testnet only" docs and `apps/sponsor/package.json:5`, which is stale now and was left because the task forbade touching `package.json`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. It lets a sponsored skill listing reach mainnet's graph, but it sends nothing, so it moves ARP up no tier today.
