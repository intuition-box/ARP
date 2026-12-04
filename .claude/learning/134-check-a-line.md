# 134 — Check a line: a yes or a no anyone can link to, and a link to each line

**Task:** `docs/tasks/146-check-a-line.md`
**Completed:** 2026-12-04
**Commit:** `2facde66`, `580492a4`
**Verifier verdict:** PASS (round 2)

## What shipped

- `packages/graphql/src/queries/pulse-usage.ts` — `WALLET_USES_SUBJECTS_QUERY`: subjects of the `uses` edges a wallet created or holds.
- `packages/protocol/src/agent-lines.ts` — `getWalletLineAgents`, exported from `@arp-protocol/core`; tested in `packages/protocol/test/wallet-line-agents.test.ts`.
- `apps/web/src/services/line-check.ts` — parses a subject, reads the agent's lines; ARP's test agents, atoms claiming one, listed wallets and the sponsor never pass; several atoms for one agent read as no.
- `apps/web/src/hooks/use-line-check.ts`, `apps/web/src/pages/LineCheckPage.tsx` — `/check`, `/check/:chainId/:tokenId`, `/check/wallet/:address`, lazy in `App.tsx`.
- `apps/web/src/components/agent/AgentClaims.tsx`, `apps/web/src/components/atom/ClaimList.tsx`, `apps/web/src/hooks/use-hash-target.ts` — "what it used" rows, each `id="line-<triple id>"`, the fragment's row selected and scrolled to.
- `apps/web/public/docs/web-app.md` — lists the page.
- `scripts/measure/versioned-queries-valid.ts` — sends the new query.

## Surprises

- A wording replace across the repo reached an append-only task file (`docs/tasks/95-*.md:22`). Every gate stayed green; only the verifier's diff read caught it. Restored in `580492a4`.
- On 13579, 2026-12-04, no third-party agent had a line, so "Yes" is unseen on real data.

## Decisions made

- **`/check`, not `/quest`** — the page is for anyone; a quest is one use of it.
- **The agent page lists what it used as rows** — a link to one line needs a row to point at; reuses `Group`.
- **The rows print the figure the loupe already showed** — `fieldGroups` has carried it since task 95; nothing new is counted.
- No ADR.

## Rules touched

- `.claude/rules/claims.md` — check 5 sufficient; its corollary held: a replace for a retraction must be scoped to the files meant, never repo-wide, and append-only records are outside that scope.
- `.claude/rules/ui.md`, `code.md` — sufficient.

## Suggestions for future tasks

- After any bulk wording replace, run `git diff <base> --stat` and read every file it lists that the task did not name.
- When a third-party line appears on 13579, open `/check` on it to see "Yes" on real data.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Column agent (and skill), tier declared: it makes a declared line checkable and linkable by a third party, which helps lines get written, but it adds no record the actor did not write, so it does not by itself move ARP to observed.
