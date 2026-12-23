# Task 198 — The web app on either chain, and everything follows the switch

**Status:** done 2026-12-23, verified on the second round (`.claude/learning/187-the-web-app-on-either-chain.md`), ADR `0235`. Maxime, 2026-12-23: « dans la web app on doit pouvoir swich mainenet et test net et tout doit
s'adapter », then « oui tout est validé par intuition on y va ». ADR `0235`.
**Evidence ladder:** skill and agent columns, declared tier. The site reads what was declared on mainnet 1155, where
the cohort is, as well as on testnet. It writes nothing new, so it moves ARP up no tier by itself; it is what lets a
reader see a mainnet declaration once one is written.
**Rules:** `code.md`, `ui.md`, `portability.md`, `workflow.md`, `claims.md`. Gates: `apps/web` `tsc -b`, `lint`,
`test` (coverage 90 %), `check:tokens`, and the new `check:chain-binding`.
**Required skills:** `arp-contributing`.

## What did not follow the switch

The switch (ADR `0059`, `0061`, `0105`) moved graph reads and MultiVault reads and writes. These stayed on 13579:

- `lib/deployments.ts` bundled one record, 13579's; Pulse, the line words, the payers and Signals read it.
- `lib/sponsor.ts` answered `null` on 1155, though `data/deployments/1155.json` records a sponsor since ADR `0230`.
- The line vocabulary used 13579's `in context of`, a different atom from 1155's (both records say so).
- The x402 feed's cache key carried no chain, and the feed is built from 13579's lines only.
- The listing request was signed for 13579 whatever the switch said.
- A repository page showed ARP's testnet domain tags on mainnet.
- The hosted site hid the switch (task 74); legal and `llms.txt` said testnet only.

## Deliverables

1. `lib/deployments.ts`: `deploymentFor(chainId)`, both records; `ChainChoice.deployment`.
2. `lib/sponsor.ts`, `lib/line-vocabulary.ts`, `hooks/use-pulse.ts`, `lib/chain-amounts.ts`, `hooks/use-atom-standing.ts`,
   `hooks/use-tool-catalog.ts`: each chain's own record, the chain in every cache key.
3. `services/x402-endpoint.ts` `x402FeedPathFor`, `hooks/use-x402-feed.ts` `onChain`: mainnet says it has no feed.
4. `services/sponsor-url.ts` `sponsorUrlFor`, `VITE_ARP_SPONSOR_URL_MAINNET`; `use-list-tool` signs for the chosen
   chain; `use-propose-category` testnet only.
5. `lib/site-config.ts`: the switch is offered unless `VITE_ALLOW_MAINNET=0`; `Dockerfile`, `DEPLOY.md`.
6. `services/legal.ts`, `docs/llms.ts`: both networks named; mainnet's TRUST has value.
7. `check-chain-binding.ts` (`bun run check:chain-binding`), in `ui.md`'s gates.
8. ADR `0235`, `portability.md`'s table, STATE.

## Do not do in this task

- Send anything on 1155, or set an environment variable on Coolify.
- Build an x402 feed or an agent sieve for 1155; port the import, the mint or the category route to mainnet.
- Touch `apps/mcp`, `apps/sponsor`, `apps/cli`, the version, `package.json` at the root or `server.json`.

## Check

```
cd apps/web && bunx tsc -b && bun run lint && bun run test && bun run check:tokens && bun run check:chain-binding
```
