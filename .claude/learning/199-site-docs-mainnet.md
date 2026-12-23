# 199 — The site's public docs after the switch to mainnet 1155

**Task:** `docs/tasks/210-site-docs-mainnet.md`
**Completed:** 2026-12-23
**Commit:** `396b5e63`, fixes `b0c61c61` (branch `task/210-site-docs-mainnet`)
**Verifier verdict:** PASS (second pass; the first failed on three items)

## What shipped

- `apps/web/public/docs/` — 18 pages say what is true since ADR `0241`: clients write on 1155 by default from 0.0.17, the one hosted sponsor serves 1155 alone, testnet has none; the hosted read-only endpoint, `arp_file_category`, the ERC-8004 flow and the testnet x402 feed stay testnet, said so. `x402-feed.md` left to task 211.

## Surprises

- The client refuses x402 lines and `--parent` on 1155 (`writeAccountLine`, `apps/mcp/src/desktop/loop.ts:612`) while the hosted service accepts an x402 buyer's line there (ADR `0237`): `try-x402.md` writes nothing under the 0.0.17 default.
- `server.json` still fixed `ARP_TARGET=testnet`; fixed on `dev` in b834c40e, outside this task.

## Decisions made

- **Testnet branches kept, scoped, not deleted** — every "in the agent's name" survives only where it says testnet. No ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The first pass failed on its checks: a time ("15:04 UTC") in no record (the record reads 15:06); a diagram whose edited arrow covered mainnet while its unedited Note still said `register()` on first use (check 5); and a tool the task named (`arp_file_category`) that no page mentioned.

## Suggestions for future tasks

- When a doc gives a time, cite the record's word for it: "read at", not "since".
- When one line of a diagram is edited, re-read every Note and label in the same block.
- A deliverable that names an item: grep the docs for that name before reporting done.
- Two wording slips left after the fix pass, harmless to the public reading: the task file's server.json note has b834c40e spliced inside a quote, and `install.md:131`'s "the plugin's three read tools, and no hook" now trails the 0.0.17 clause.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: a reader told a line is written on mainnet 1155 can find and check it there, but the docs move no tier by themselves.
