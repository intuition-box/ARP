# Task 195 — The clients write and read a line on mainnet 1155, opted into

**Status:** done 2026-12-23, verified on the second round (`.claude/learning/184-clients-on-mainnet.md`), ADR `0233`. Maxime, 2026-12-23: « ok go pour la 195 ».
**Evidence ladder:** skill column, declared tier. A line is a writer's declared word about a skill; this lets a client
write that word on mainnet. Nothing is sent, so it moves ARP up no tier today.
**Rules:** `code.md`, `portability.md`, `security.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test;
`apps/cli` test, `check:node`, `packages --check`; `packages/protocol` test; `check:scripts`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/mcp/src/desktop/loop.ts`: `writeAccountLine`, a 1155 line about the key's account, no agent.
2. `apps/mcp/src/line.ts`: `writeLineHere` writes it on 1155, `ARP_SPONSOR` required.
3. `apps/mcp/src/config.ts` and `data/deployments/1155.json`: 1155's `in context of` and its sponsor among the payers.
4. `apps/cli/src/share.ts`, `cli.ts`: the line's page is the portal on 1155.
5. ADR `0233`, `apps/mcp/README.md`, `docs/27` §3 row 3, CHANGELOG.

## Do not do in this task

- Send anything on 1155, change any default target, host the 1155 service, edit the public site docs.
- Port `arp_get_skill`, the installer or the content receipt; open x402 or domains on 1155.
- Touch the version, `package.json` or `server.json`.

## Check

```
cd apps/mcp && bunx vitest run test/write-line.test.ts test/config.test.ts
```
