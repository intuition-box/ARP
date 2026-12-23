# Task 197 — A skill is served on mainnet 1155 with a free receipt, and declared as the key's account

**Status:** done 2026-12-23, verified on the second round (`.claude/learning/186-skill-receipts-on-mainnet.md`), ADR `0234`; the intuition-integrator passed with notes on its second round. Maxime, 2026-12-23, on `arp_get_skill` on 1155:
« Reçu gratuit ».
**Evidence ladder:** skill column, observed tier. A content receipt is the node's signature over the files served to a
key, so a line it backs is observed, not only declared (`docs/32`). This makes that possible on 1155; nothing is sent
and the content server is not redeployed, so it moves ARP up no tier today.
**Rules:** `code.md`, `portability.md`, `security.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test;
`apps/sponsor` lint and test; `apps/cli` test, `check:node`, `packages --check`; `check:scripts`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/mcp/src/content-server.ts`: `?chain=1155` signs for 1155, free; another chain is refused.
2. `apps/mcp/src/content.ts`: `servedFrom`, 1155 served from 13579's catalogue and pins;
   `scripts/measure/catalogue-ids-across-chains.ts` measures that the ids are the same.
3. `apps/mcp/src/desktop/loop.ts`, `handlers.ts`: with `ARP_TARGET=mainnet`, `arp_get_skill` asks a 1155 receipt,
   `arp_declare_used` writes the account line with the receipt when it is over the directory, `arp_file_category` is
   refused, nothing is minted; receipts kept per chain. `arp line` on 1155 sends a held receipt too.
4. `apps/sponsor`: a test that the 1155 `/line` accepts a 1155 receipt as evidence and refuses a 13579 one; on 1155
   `/list-tool` reads 13579's repository spellings after 1155's (`spellingGraphs`, `repoSpellingsOnGraphs`), measured by
   `scripts/measure/catalogue-repo-spellings.ts`; a skill listed under another atom than the one served is written
   without its receipt and said so (`listed_as`).
5. ADR `0234` (amends `0102` and `0233`), `docs/27`, `.claude/rules/security.md`, `apps/web/DEPLOY.md`,
   `apps/mcp/README.md`, CHANGELOG.

## Do not do in this task

- Send anything on 1155, redeploy the content server, host the 1155 sponsor, change a default target, edit the public
  site docs.
- Port the installer; open `/deposit`, categories or x402 on 1155; price a receipt.
- Touch the version, `package.json` or `server.json`.

## Check

```
cd apps/mcp && bunx vitest run test/content-server.test.ts test/content.test.ts test/desktop.test.ts test/desktop-handlers-mainnet.test.ts test/write-line.test.ts
cd apps/sponsor && bun test test/service.test.ts -t "free content receipt"
bun run scripts/measure/catalogue-ids-across-chains.ts
bun run scripts/measure/catalogue-repo-spellings.ts
```
