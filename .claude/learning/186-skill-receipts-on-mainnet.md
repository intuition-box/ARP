# 186 — A skill is served on mainnet 1155 with a free receipt, and declared as the key's account

**Task:** `docs/tasks/197-skill-receipts-on-mainnet.md`
**Completed:** 2026-12-23
**Commit:** `38fd43e2` (branch `task/197-skill-receipts-mainnet`, on `origin/dev` `42e0edc3`)
**Verifier verdict:** PASS (second pass; the first failed on `docs/27:21`, claims.md check 5)

## What shipped

- `apps/mcp/src/content-server.ts` — `?chain=1155` signs a free receipt for 1155, an empty or absent chain is 13579, any other chain gets 400 `chain`; the process still starts only with `ARP_TARGET=testnet`
- `apps/mcp/src/content.ts` — `servedFrom(1155) = 13579` for the index and pins; `catalogueFor(1155)` stays empty
- `apps/mcp/src/desktop/loop.ts`, `handlers.ts` — `LoopConfig.chainId`; receipts filtered per chain; `ensureAgent` refuses any chain but 13579; mainnet `arp_declare_used` goes through `writeAccountLine`, backed only by a directory receipt (`isSkillMdOnly`), `listed_as` when 1155 lists the skill under another atom; `arp_file_category` refused on 1155
- `apps/mcp/src/line.ts` — `arp line` on 1155 passes `stateDir`, so a held receipt backs the line
- `apps/sponsor/src/chain-config.ts`, `indexer.ts`, `main.ts` — `spellingGraphs` and `repoSpellingsOnGraphs`: 1155 `/list-tool` also reads 13579's spellings
- `scripts/measure/catalogue-ids-across-chains.ts` (25/25 same id, re-run by the verifier) and `catalogue-repo-spellings.ts` (39/150 rows, not re-run by the verifier)
- ADR `0234`; ADRs `0094` §4, `0102` and `0233` annotated; `docs/27` §1, §3 and §4; `security.md`; `DEPLOY.md`; `apps/mcp/README.md`; `CHANGELOG`

## Surprises

- An atom id does not depend on the chain, but a repository's spelling does. GitHub's `full_name` differs from the catalogue for 9 of 40 repositories, so 1155 `/list-tool` would have produced other ids. The intuition-integrator caught this on its first pass.
- Six redirected forks (150 rows) cannot keep their id on 1155. They are written unbacked and say `listed_as`.

## Decisions made

- **Free receipt on 1155, one process, one key** — chosen by the user on 2026-12-23 (« Reçu gratuit »); the chain is a query parameter in the EIP-712 domain, not a second server. ADR: `.claude/choices/0234-a-skill-is-served-on-mainnet-with-a-free-receipt.md`.
- **Serve 13579's catalogue for 1155, no `skills-1155.json`** — a copy would drift. ADR `0234` §2.
- **A SKILL.md-only receipt (Chat) does not back a line** — a version is the directory digest (ADR `0185`). ADR `0234` §4.

## Rules touched

- `.claude/rules/security.md` — the content-receipt clause extended for 1155; sufficient
- `.claude/rules/claims.md` — sufficient; check 5 caught two superseded sentences that were left unstruck next to the correction in `docs/27:21`

## Suggestions for future tasks

- When adding a "since task N" note to a dated state table, strike the sentence it supersedes in the same cell, as the table's other rows do.
- Before 1155 listings can be served, redeploy the content server with this build and set the 1155 sponsor's `SPONSOR_CONTENT_SIGNERS` to the same address.
- Any id shared across chains must have every input to `calculateAtomId` pinned, spelling included. Measure it with a script, never by inspection.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: a content receipt is the node's signature over the files served to a key, so a 1155 line it backs is observed; nothing was sent and the content server was not redeployed, so it moves ARP up no tier today.
