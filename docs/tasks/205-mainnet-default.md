# Task 205 — Mainnet 1155 the clients' default, for 0.0.17

**Status:** done 2026-12-23, `task/205-mainnet-default` (5aae3f77 and the commit after), verified on the second pass, post-mortem `.claude/learning/194-mainnet-default.md`. Maxime, 2026-12-23: « on oublie le sponsor testnet », then « oui,
prépare la 0.0.17 en mainnet par défaut ».
**Evidence ladder:** skill column, declared tier. Lines written by installed clients land on mainnet 1155, where the
index and the site now read; once the hosted sponsor serves 1155 and sends are on, a stranger's declared line is on the
chain that counts.
**Rules:** `code.md`, `portability.md`, `security.md`, `claims.md`, `workflow.md`. Gates: `apps/hook`, `apps/cli`,
`apps/mcp` tests; `apps/cli` `check:node` and `packages --check`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `DEFAULT_TARGET = 'mainnet'` (`apps/hook/src/line-chain.ts`).
2. `data/deployments/1155.json` `arp.sponsorUrl = https://sponsor.arp.intuition.box`.
3. Wording that names the default chain: `apps/cli/scripts/mcpb.ts`, `apps/cli/scripts/packages.ts`,
   `apps/cli/assets/plugin-skill.md`, `apps/cli/src/cli.ts`, `apps/mcp/src/tools.ts`, `README.md`, `skills/arp/SKILL.md`.
4. Tests updated to the new default, testnet behaviour kept under an explicit `ARP_TARGET=testnet`.
5. `packaging/` regenerated; ADR `0241`; CHANGELOG under « Unreleased »; `apps/web/DEPLOY.md`'s mainnet section; `apps/web/nginx.conf`: the 1155 feed forwarded to `sponsor.arp.intuition.box`, testnet's served from its snapshot.

## Do not do in this task

- Reconfigure Coolify, turn sends on, tag, publish to npm or the MCP Registry, or push to `main`.
- Rewrite the site's public docs (`apps/web/public/docs`); they are a follow-up.
- Delete testnet code paths.

## Check

```
bun run --cwd apps/hook test && bun run --cwd apps/cli test && bun run --cwd apps/mcp test
bun run --cwd apps/cli packages --check && bun run --cwd apps/cli check:node
```
