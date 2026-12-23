# 180 — Testnet charges mainnet's figures: the sponsor's amounts and every text follow

**Task:** `docs/tasks/191-testnet-charges-mainnet-figures.md`
**Completed:** 2026-12-23
**Commit:** `21e6fd73`, `e827113c` on `task/191-testnet-costs`
**Verifier verdict:** PASS (second round)

## What shipped

- `packages/protocol/src/sponsor/limits.ts` — `ADR_0092_LIMITS.dailyBudget` is 10 tTRUST (`10^19`); tests read `limits.dailyBudget`, not a copy
- `apps/web/DEPLOY.md` — `SPONSOR_DEPOSIT_WEI` names the floor, `10000000000000000`; budget default 10 tTRUST; balance advice "about a day of budget"
- `apps/mcp/src/tools.ts` — `amount_wei` says 0.01 on both chains; `BelowMinDepositError`'s message (`declare/plan.ts`) no longer names a ratio
- `.claude/rules/portability.md` point 3 — rewritten: the costs are read, they moved once, equal since block 9,974,186 (ADR `0229`)
- Dated or updated texts across docs, the site's public docs, the protocol README, code comments, test comments, scripts and `skills/arp/SKILL.md`; CHANGELOG; `packaging/` regenerated

## Surprises

- Round 1 failed on claims.md check 5. The task-190 grep matched "100×" and "0.001"; eleven live copies spelled the gap "10×", "10x", "a tenth", "two orders of magnitude", "1e15 (0.001)" or "about 1 tTRUST". One was a runtime error string bundled in `arp.js`, which agents read.
- The first draft said every sponsored deposit "was refused". None was attempted, so the defect is latent.
- Chain reads match the ADR: on 13579 at block 9974185 atom 1.000000001e15, triple 1.000000002e15, minDeposit 1e15; at 9974186 (2026-12-15 23:42:24 UTC) 1.00000000001e17, 1.00000000002e17, 1e16, equal to 1155.

## Decisions made

- **Budget 10 tTRUST/day, deposit at the floor, no automatic `max(deposit, minDeposit)`** — the service never spends more than its configuration says. ADR: `.claude/choices/0229-testnet-charges-mainnet-figures-and-arp-follows.md` (amends `0092` item 3).

## Rules touched

- `.claude/rules/portability.md` — point 3 was wrong after 2026-12-15; rewritten under ADR `0229`.
- `.claude/rules/claims.md` — sufficient; check 5's "grep the number, not the sentence" was the catch.

## Suggestions for future tasks

- When a ratio changes, grep every spelling of it (`10×`, `10x`, `tenth`, `orders of magnitude`, the raw wei) as well as the number, and check error strings and tool descriptions first: agents read them.
- Hosted env on Coolify (`SPONSOR_DEPOSIT_WEI`, `SPONSOR_DAILY_BUDGET_WEI`) is still to be set by Maxime; the wallet held 9.26 tTRUST, under one day's budget.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill and agent columns, declared tier: a sponsored deposit can again meet the chain's floor once the host is updated, which restores the declared tier on testnet and moves ARP up no tier.
