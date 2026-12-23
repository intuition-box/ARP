# Task 199 — Mainnet 1155 ready as the clients' default, the default unchanged

**Status:** done 2026-12-23, `task/199-mainnet-ready` (1193876b, ee05cedd), verified on the second pass, post-mortem `.claude/learning/188-mainnet-ready.md`. Maxime, 2026-12-23: « Cible par défaut », then
« Préparer, défaut inchangé ».
**Evidence ladder:** skill column, declared tier. It makes the reads beside a line follow the chain it is written on;
nothing is sent and the default does not change, so it moves ARP up no tier today.
**Rules:** `code.md`, `portability.md`, `claims.md`, `workflow.md`. Gates: `apps/hook` lint and test; `apps/cli` test,
`check:node`, `packages --check`; `apps/mcp` lint and test.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/hook/src/line-chain.ts`: `DEFAULT_TARGET`, `targetFrom`, `lineChainFor`.
2. The hook (`failure-answer.ts`, `pre-install.ts`, `share-ask.ts`) and `arp check` read `ARP_TARGET`'s chain.
3. `SERVER_ENV`, `arp line` and `arp share send` take `DEFAULT_TARGET`; `arp share` names the chain.
4. `data/deployments/1155.json` `arp.sponsorUrl` (null), read as the 1155 sponsor default by `arp line` and the
   sponsored tools.
5. ADR `0236`, `docs/27` §3 row 3, CHANGELOG.

## Do not do in this task

- Change the default, set `sponsorUrl`, publish, or touch the version, `package.json` or `server.json`.
- Edit `apps/web` or the public docs.

## Check

```
cd apps/hook && bun test test/line-chain.test.ts test/failure-answer.test.ts
cd apps/cli && bun test test/check.test.ts test/share.test.ts
```
