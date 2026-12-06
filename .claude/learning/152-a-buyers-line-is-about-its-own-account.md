# 152 — A buyer's line is about its own account (task 163, amendment B2)

**Task:** `docs/tasks/163-an-x402-line-without-installing-arp.md`, section "Amendment: B2, the buyer's own account"
**Completed:** 2026-12-06
**Commit:** `39ce7bf0`, `1df53b2b` on `task/163-b2-wallet-subject` (from `origin/dev` `8aad9830`)
**Verifier verdict:** PASS (second pass; the first failed on the gate and the ADR header listed below)

## What shipped

- `packages/protocol/src/sponsor/line.ts` — `buyerSubjectLabel` (`caip10:<network paid on>:<checksummed payer>`) and `buyerOfSubjectLabel` (reads only that spelling).
- `apps/sponsor/src/routes/line.ts` — a buyer's line is about that atom, created first among the calls if missing, counted in the line's value and caps; the answer names `subject`, not an agent.
- Removed: `apps/sponsor/src/buyer-registrar.ts`, `routes/buyer-agent.ts`, their test, `buyerPrecheck`, the `buyer-agent` ledger kind, `checkBuyerAgentLimits`. The sponsor calls the MultiVault and nothing else again.
- `packages/protocol/src/x402-feed.ts` — a signature-only line is kept only when its subject is the payer's label on the network it paid on; no `agentKeys` read for it.
- Docs: `apps/web/public/docs/x402-feed.md`, `skills/arp/SKILL.md`, `docs/34`, `apps/sponsor/README.md`, `security.md` signing table, `CLAUDE.md`, headers of ADRs 0032/0094/0159/0214, `STATE.md` row 163.
- `scripts/measure/caip10-spelling.ts` — backs ADR 0215's spelling counts (13579: 37 of 4,808 lower case; 1155: 172 of 5,002; 2026-12-06).

## Surprises

- A new measure script with top-level `await` and no import or export fails `check:scripts` (TS1375). The gates had been run before the script was added; root `bun run check` was red at the first verification. Fix: `export {};`.
- The supersession header said "points 1, 5 and 6 of 0214 stand" while 0215 replaced point 5's subject condition and withdrew point 7. Same failure as claims.md §5: the partial supersession was written from memory of the points, not by reading each one.

## Decisions made

- **The subject is the payer's `caip10:` account on the network it paid on, checksummed** — the minted agent proved nothing the signature did not, and cost a second contract on the allow-list. ADR: `.claude/choices/0215-a-buyers-line-is-about-its-own-account.md`.
- **The user's condition is in the docs** — invisible to a reader following the 8004 partner guide; joinable by reading an agent's `agentWallet` and building the label per payment network, with no write.

## Rules touched

- `.claude/rules/security.md` — signing table row updated; sufficient.
- `.claude/rules/claims.md` — sufficient; §5 caught the partial-supersession header.

## Suggestions for future tasks

- Re-run root `bun run check` after adding any file under `scripts/`, not only the package gates; a doc-only round that adds a script is not doc-only.
- When an ADR supersedes part of another, list the old ADR's points one by one in the header: stands, amended, withdrawn.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The agent column at the observed tier: the outcome is declared, but the payment behind it is read on its own chain. It moves ARP up because a paying wallet now writes a line with one signature and nothing minted. On testnet 13579, from 2026-11-11 to 2026-12-05, no wallet outside ARP wrote a line (`data/measurements/outside-lines-2026-12-05T1412.json`). No buyer line has been written on chain yet, so it is not corroborated.
