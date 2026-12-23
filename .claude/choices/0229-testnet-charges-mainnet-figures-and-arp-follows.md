# 0229 — Testnet charges mainnet's figures, and ARP's amounts and texts follow

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** task 190's finding. The user, 2026-12-23: « oui fais les trois avant la 0.0.14 », then « faut tout
adapté au mainnet ».

## Context

At block 9,974,186 (2026-12-15 23:42 UTC), Intuition testnet 13579 took mainnet 1155's figures:

| | before | since |
| --- | --- | --- |
| `getAtomCost()` | 0.001000000001 | 0.100000000001 |
| `getTripleCost()` | 0.001000000002 | 0.100000000002 |
| `minDeposit` | 0.001 | 0.01 |

These figures are re-derivable with `scripts/measure/preview-before-create.ts` (the output is in
`data/measurements/preview-before-create-2026-12-23.txt`), or with `cast call … --block 9974185` and `--block 9974186`.

Three things in ARP were tuned to the old figures:

- **The deposit amount.** The sponsoring service deposits `SPONSOR_DEPOSIT_WEI`, 0.001 on the hosted service. That is
  now below `minDeposit`, so `planSponsoredDeposit` refuses every sponsored deposit with
  `SponsoredBelowMinDepositError` before anything is sent. It is a refusal, not a revert.
- **The daily budget.** The default, 1 tTRUST a day (ADR `0092`), paid about a thousand terms at the old figures and
  pays about ten at the new ones.
- **The texts.** `.claude/rules/portability.md` point 3 says the costs are 100× apart, and so do 27 lines in 20 files
  (task 190). One of those lines is a tool description that agents read: it says testnet's minimum deposit is 0.001.

## Decision

1. **A sponsored deposit is 0.01 tTRUST** (`SPONSOR_DEPOSIT_WEI=10000000000000000`), the chain's `minDeposit`. The
   variable keeps no default: it is set on the host. `apps/web/DEPLOY.md` names this value and the floor.
2. **The daily budget defaults to 10 tTRUST** (`ADR_0092_LIMITS.dailyBudget`, `10^19`). This amends ADR `0092` item 3.
   On a host that sets `SPONSOR_DAILY_BUDGET_WEI` itself, the host's value wins, and it is changed there.
3. **Every text uses the figures both chains charge today.** Where an old figure is kept, it is dated. The rule keeps
   its point, "read it from the chain, never tune on testnet": the figures have moved once, and they can move again.
   Mainnet's 5 TRUST a day (ADR `0228`) is a separate cap and does not change.

## Alternatives considered

- **Deposit `max(SPONSOR_DEPOSIT_WEI, minDeposit)` automatically.** Rejected: the service would spend more than its
  configuration says, without being told to. The refusal is already explicit, and the floor is now documented.
- **Keep 1 tTRUST a day.** Rejected by the user. A day would pay for one or two lines.

## Consequences

**Positive:**
- A sponsored deposit can succeed again once the host is updated.
- No text tells an agent or a reader that testnet is a hundred times cheaper.

**Negative:**
- The hosted service needs two variables changed by hand on Coolify: `SPONSOR_DEPOSIT_WEI` to
  `10000000000000000`, and `SPONSOR_DAILY_BUDGET_WEI` to `10000000000000000000`. Task 117 set the budget explicitly,
  so the new default does not reach the host on its own. No agent session holds access to Coolify.
- The sponsoring wallet held 9.26 tTRUST on 2026-12-23, less than one day's budget.

**Neutral (worth knowing):**
- The one-argument preview fixed in task 190 and these figures changed on the same day, by the same upgrade.

## References

- Related rule: `.claude/rules/portability.md` point 3 (rewritten)
- Related ADR: `0092` (budget amended), `0228` (mainnet cap), `0129`
- Related task: `docs/tasks/190-preview-triple-create.md`, `docs/tasks/191-testnet-charges-mainnet-figures.md`
