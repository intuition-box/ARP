# Task 204 — Domains on mainnet 1155, on demand

**Status:** done 2026-12-23, `task/204-domains-on-demand` (22856d96, 3ee82114). intuition-integrator PASS, task-verifier PASS, post-mortem `.claude/learning/193-domains-on-demand.md`. The user, 2026-12-23: « À la demande (Recommandé) ».
**Evidence ladder:** skill column, declared tier. A declared line on 1155 can name its domain, so a search places it.
Nothing is sent yet, so it moves ARP up no tier today.

## Why

ADR `0232` item 6 refused every domain on 1155, where ARP's tree does not exist. The user chose to write it on
demand, as skills are.

## Deliverables

1. `packages/protocol/src/declare/domain-path.ts`: `planDomainPath`, with tests.
2. `apps/sponsor`: `domainReferenceGraph` (13579's on 1155), `lines.domainTrees`, and `/line` writing the path after
   the line, backing an existing unbacked edge, within the ledger. Tests on 1155: path written after the line, nothing
   when 1155 reaches the domain, a domain the reference does not place refused with nothing spent.
3. `apps/mcp`: `writeAccountLine` sends the domain and drops it on `unknown_domain`; `arp_file_category`'s refusal
   reworded.
4. ADR `0240`; ADR `0232` item 6 struck; `security.md`'s 1155 row; `docs/27`; `apps/mcp/README.md`; CHANGELOG.

## Checks

```
cd packages/protocol && bun run lint && bun run test
cd apps/sponsor && bun run lint && bun test
cd apps/mcp && bun run lint && bun run test
cd apps/cli && bun run packages && bun run packages --check && bun test && bun run check:node
```

## Do not do in this task

- Send anything on 1155, or turn its sends on.
- Publish the tree up front.
- Open `/propose-category` or `arp_file_category` on 1155.
- Touch `apps/web/src`, the version, `package.json` or `server.json`.
