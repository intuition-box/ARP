# Task 191 — Testnet charges mainnet's figures: the sponsor's amounts and every text follow

**Status:** complete 2026-12-23 on `task/191-testnet-costs`; `task-verifier` FAIL once (the gap's other spellings, among them `BelowMinDepositError`'s message), PASS on the second round; post-mortem `.claude/learning/180-testnet-charges-mainnet-figures.md`. Maxime, 2026-12-23: « oui fais les trois avant la
0.0.14 », then « faut tout adapté au mainnet ». The three were the deposit at 0.01, the testnet budget at 10 tTRUST a
day, and the tool description.
**Evidence ladder:** skill and agent columns, declared tier. A sponsored declaration's position is a declared fact.
Since 2026-12-15 every sponsored deposit would be refused below the chain's floor (none was attempted: the sponsor's nonce has not moved), and this puts the declared tier back
within reach on testnet. It moves ARP up no tier.
**Rules:** `code.md`, `portability.md` (rewritten, ADR `0229`), `claims.md`, `workflow.md`. Gates: `packages/protocol`
lint and test; `apps/mcp` lint and test; `apps/sponsor` lint and test; `apps/web` `tsc -b`, lint, test,
`check:tokens`; `check:scripts`, `test:scripts`; `apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `packages/protocol/src/sponsor/limits.ts`: `ADR_0092_LIMITS.dailyBudget` is 10 tTRUST. Its tests are tied to the
   value, not to a copy of it.
2. `apps/web/DEPLOY.md`: `SPONSOR_DEPOSIT_WEI` names the floor and the value, `10000000000000000`; the budget's
   default is 10 tTRUST.
3. `apps/mcp/src/tools.ts`: `amount_wei` says 0.01 on both chains.
4. `.claude/rules/portability.md` point 3 is rewritten: the costs are read, they moved once, and they are equal since
   block 9,974,186. ADR `0229`.
5. Every line task 190's grep returned now uses today's figures, or dates the old ones: rules, `STATE.md`, docs, code
   comments, scripts, the publishable `skills/arp/SKILL.md`, and the site's public docs (`concepts.md`, `glossary.md`,
   `networks.md`).
6. CHANGELOG line; `packaging/` regenerated.

## Check

```
git grep -n -e "100× apart" -e "100x apart" -e "100 times" -e "against 0.001" -e "0.001 on 13579" -e "0.001 on testnet" -- ':!.claude/choices' ':!.claude/learning' ':!docs/tasks' ':!packaging' ':!data'
```

Every hit is now dated history, like "100× apart until 2026-12-15", or the false positive `docs/34:460`. The same for
the other spellings of the gap:

```
git grep -n -E "10× |10x |a tenth|two orders of magnitude|1e15 \(0\.001\)|from 0\.001 on|about 1 tTRUST|3 tTRUST" -- ':!.claude/choices' ':!.claude/learning' ':!docs/tasks' ':!packaging' ':!data'
```

Its unrelated hits: `ToolCatalogControls.tsx:83` and `tool-catalog.ts:52` (a tenth of the market),
`scripts/measure/cohort-callable.ts:4`, `scripts/measure/position-substance.ts:87`, `STATE.md:365`, `:369`, `:697`,
`contracts/SECURITY_REVIEW.md:463` and `import-results.test.tsx:89` (other figures, dated or not about the gap).

## For Maxime, on Coolify (no agent session has access)

On the sponsor's application, set:

- `SPONSOR_DEPOSIT_WEI` = `10000000000000000`
- `SPONSOR_DAILY_BUDGET_WEI` = `10000000000000000000`

Then redeploy. The wallet `0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9` held 9.26 tTRUST on 2026-12-23, which is less
than one day's budget.

## Do not do in this task

- Send any transaction.
- Change mainnet's cap (ADR `0228`).
- Rewrite append-only records: ADRs, post-mortems and closed task files.
