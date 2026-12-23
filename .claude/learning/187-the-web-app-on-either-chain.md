# 187 — The web app on either chain, and everything follows the switch

**Task:** `docs/tasks/198-the-web-app-on-either-chain.md`
**Completed:** 2026-12-23
**Commit:** `6648b6a8` (branch `feat/web-chain-switch`, on `8a1a60c8`)
**Verifier verdict:** PASS (second pass; the first failed on stale wording only)

## What shipped

- `apps/web/src/lib/deployments.ts` — `deploymentFor(chainId)` over both records, `ChainDeployment`; carried on `ChainChoice.deployment`.
- `lib/sponsor.ts`, `lib/line-vocabulary.ts` (`lineVocabularyFor`), `hooks/use-pulse.ts`, `lib/chain-amounts.ts`, `hooks/use-atom-standing.ts`, `hooks/use-tool-catalog.ts` — the chosen chain's record, chain id in cache keys; mainnet's sponsor from `1155.json` only.
- `services/x402-endpoint.ts` `x402FeedPathFor`, `hooks/use-x402-feed.ts` `onChain`, `FeedNotOnChain` — mainnet says it has no feed (list, endpoint, payee, `/start` step).
- `services/sponsor-url.ts` `sponsorUrlFor`, `VITE_ARP_SPONSOR_URL_MAINNET`; listing signs for the chosen chain; category testnet only.
- `lib/site-config.ts` — switch offered unless `VITE_ALLOW_MAINNET=0`; `Dockerfile`, `DEPLOY.md`.
- `apps/web/check-chain-binding.ts` (`bun run check:chain-binding`) — in `ui.md`'s gates, 16 allowed files with reasons.
- Legal, `llms.ts`, and site docs (networks, web-app, overview, architecture, concepts, developers, lines, testers) name both chains.
- ADR `0235`, `portability.md` table, STATE row.

## Surprises

- The first verifier pass failed only on wording: `networks.md`'s paragraph the task rewrote still said "Nothing ARP sponsors is ever paid on mainnet", and `testers.md` promised "nothing you do here spends real money" on a site that now offers mainnet. Grepping `13579` in `apps/web/public/docs` and reading every hit found eight more sites.
- `useQuery` with `enabled: false` stays `isPending` forever; a page must check `onChain` first (ui-reviewer caught `X402Watch` stuck on "reading the feed…").
- The `in context of` atom differs per chain while word atom ids do not; Signals is always empty on 1155 (recorded in ADR `0235`).

## Decisions made

- **One record per chain on the choice, a gate against new testnet imports** — ADR: `.claude/choices/0235-the-web-app-on-either-chain.md`.
- **Mainnet without a feed says so** rather than showing testnet's x402 records under a mainnet label.
- **Repo docs outside the web app** (`README.md:18`, `docs/01:144`, `docs/31:5,158`) left for the user's decision, recorded in ADR `0235`.

## Rules touched

- `.claude/rules/ui.md` — gates now five (`check:chain-binding`).
- `.claude/rules/portability.md` — `apps/web` rows rewritten; sufficient.
- `.claude/rules/claims.md` — sufficient; §5 is what the first pass failed on.

## Suggestions for future tasks

- When a chain's capability changes, grep the chain id across `apps/web/public/docs` and read every hit before the verifier; "testnet only" lives in mermaid labels and table cells too.
- Nit left: `architecture.md`'s "the sponsoring wallet's key, one per instance" — both instances use one key today (ADR `0228` as amended); reword if the keys stay shared.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill and agent columns, declared tier: the site can read what is declared on mainnet 1155 as well as testnet, but it writes nothing new, so it moves ARP up no tier by itself.
