# Task 192 — The sponsoring service runs on either chain: mainnet 1155 opens skill listings first

**Status:** complete 2026-12-23 on `task/192-sponsor-two-chains`; `task-verifier` FAIL once (the 1155 budget could be raised by env, and a stale header comment), PASS on the second round; post-mortem `.claude/learning/181-sponsor-two-chains.md`. Maxime, 2026-12-23: « oui go pour la 192, caip10 et
reçus gratuits », then « le coté a mettre en avant cest surtout les skills aujourdhui » and « le x402 update viendras
apres ».
**Evidence ladder:** skill column, declared tier. A sponsored skill listing puts a skill on mainnet's graph, where a
declaration about it can then be written. The port moves ARP's skill column toward mainnet; it sends nothing, so it
moves ARP up no tier today.
**Rules:** `code.md`, `portability.md`, `security.md`, `claims.md`, `workflow.md`. Gates: `apps/sponsor` lint and
test; `packages/protocol` lint and test; `check:scripts`; `apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`, `intuition`.

## Deliverables

1. `apps/sponsor/src/chain-config.ts`: `SPONSOR_CHAIN_ID` (13579 or 1155), each chain read from its own deployment
   record; `assertSponsorChain(expected, actual)`; `chainRefusal`, which opens only `POST /list-tool` on 1155 and
   answers 503 there until `SPONSOR_MAINNET_SENDS=on`; `dailyBudgetFor`, which refuses a 1155 budget above 5 TRUST.
2. `apps/sponsor/src/alerts.ts`: `createAlerter` and `withAlerts`, the pings of ADR `0228` item 5 to
   `SPONSOR_ALERT_URL`.
3. `apps/sponsor/src/main.ts` reads every chain value from the config; registries are optional on 1155; the budget
   default is the chain's. `GET /`'s note names the chain.
4. `data/deployments/1155.json`: `arp.lines.inContextOf`, the `in context of` atom on 1155.
5. `packages/protocol/src/sponsor/limits.ts`: the budget refusal ends "it resets at 00:00 UTC" (ADR `0228` item 5).
6. `apps/web/DEPLOY.md`, `apps/sponsor/README.md`: the four variables. CHANGELOG line. ADR `0230`.

## Do not do in this task

- Send anything on 1155, or set `SPONSOR_MAINNET_SENDS=on` anywhere.
- Open lines, deposits, categories or x402 on 1155; write the 1155 catalogue; change a client's target.
- Touch the version, `package.json` or `server.json`.

## Check

```
cd apps/sponsor && bun run lint && bun run test
```

A local run with a throwaway key, `SPONSOR_CHAIN_ID=1155` and sends unset, 2026-12-23: the service starts and prints
`chain 1155, mainnet: /list-tool only, sends off`; `POST /line` and `POST /deposit` answer 403 `rule: "chain"`,
`POST /list-tool` answers 503 `rule: "mainnet-off"`, `GET /` answers chain 1155 and the mainnet note. With no
`SPONSOR_CHAIN_ID` it starts on 13579 with a budget of `10^19`. With `SPONSOR_CHAIN_ID=1155` and
`SPONSOR_DAILY_BUDGET_WEI=6000000000000000000` it does not start: "ADR 0228 caps it at 5000000000000000000".

`in context of` on 1155:

```
cast call 0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e "isTermCreated(bytes32)(bool)" 0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390 --rpc-url https://rpc.intuition.systems/http
```
