# Task 190 — Why `previewTripleCreate` reverts on 1155, and its callers fixed

**Status:** complete 2026-12-23, fix `25912a1f` on `dev`; `task-verifier` FAIL twice (a correction that landed in one place, then a hand-kept list the grep did not return), PASS on the third round; post-mortem `.claude/learning/179-preview-triple-create.md`. Maxime, 2026-12-23, « ok lance le diagnostic
previewTripleCreate », step 1 of `docs/27_THE_PASSAGE_TO_MAINNET.md` §3.
**Evidence ladder:** skill and agent columns, declared tier. A declaration (`uses`), an identity link and a sponsored
deposit are declared facts, and every one that creates a triple is planned through this read. It moves ARP up no tier;
it puts the declared tier back on testnet and makes it plannable on 1155.
**Rules:** `code.md`, `portability.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test;
`apps/mcp` lint and test; `apps/sponsor` lint and test; `apps/web` `tsc -b`, lint, test, `check:tokens`;
`check:scripts`, `test:scripts`; `apps/cli` test and `packages --check` once the release branch allows it.
**Required skills:** `arp-contributing`, `intuition`.

## The cause

Intuition's MultiVault v1.1.0 replaced `previewTripleCreate(bytes32 termId, uint256 assets)` by
`previewTripleCreate(bytes32 subjectId, bytes32 predicateId, bytes32 objectId, uint256 assets)`
(`0xIntuition/intuition-contracts-v2`, `src/protocol/MultiVault.sol:472`, read 2026-12-23). The old selector,
`0x2747a57e`, is in neither deployed implementation, so a call to it reverts with empty data. Nothing else ARP calls
changed: 19 of the 20 functions of ARP's two ABIs were present, and only this one was missing
(`scripts/measure/multivault-abi.ts`, output `data/measurements/multivault-abi-2026-12-23.txt`).

| chain | proxy upgraded to the implementation that lacks it | when (block time, UTC) |
| --- | --- | --- |
| 1155 | `0x07bf05d7…7b5f`, block 10,007,923 | 2026-10-27 17:41 |
| 13579 | `0x54a30d64…f76f`, block 9,969,963 | 2026-12-15 21:17 |

Read from the proxies' `Upgraded` events, 2026-12-23. The two implementations' bytecode is byte for byte identical.
`docs/27`'s "the two chains run different MultiVault implementations" was true on 2026-11-04 and no longer is.

## Reachability (claims check 1)

- **1155: latent.** Nothing of ARP writes there.
- **13579: live code, no failure observed.** Since 2026-12-15 every plan that creates a new triple reverts at the
  preview: `prepareDeclareUsed`, the identity plan, the web import, and the sponsoring service's `/deposit` when it
  creates the `uses` triple. The sponsoring service's account has nonce 99 at block 9,900,000 and today, so it sent
  nothing in that window, and no sponsored write failed on chain. Whether a request was refused before it was sent is
  not in any committed record.

## Deliverables

1. `packages/protocol/src/declare/multivault.ts`: the ABI fragment and `MultiVaultReads.previewTripleCreate` take
   the three parts. `plan.ts` and `identity-plan.ts` pass the triple's own subject, predicate and object.
2. `apps/web/src/lib/abi/multi-vault.ts` and `services/agent-import.ts`: the same.
3. `apps/sponsor/src/routes/deposit.ts`: the preview names the triple's parts.
4. Tests: the plan previews the same three parts it encodes in `createTriples`; the ABI's selector is the live
   contract's. Fakes updated in `packages/protocol`, `apps/mcp` and `scripts/test`.
5. `scripts/measure/multivault-abi.ts` (new), and `preview-before-create.ts` and `mainnet-readiness.ts` on the new
   signature. Output of the first two committed under `data/measurements/`.

## Found, not fixed here

On 2026-12-15 at 23:42 UTC (block 9,974,186), testnet 13579 took mainnet's figures. `getTripleCost` and
`getAtomCost` went from about 0.001 to about 0.1 tTRUST, and `minDeposit` went from 0.001 to 0.01. The output is in
`data/measurements/preview-before-create-2026-12-23.txt`. Two consequences follow:

- The sponsoring service deposits `depositAmountWei` 0.001 (its `/` route, 2026-12-23), which is now below
  `minDeposit`.
- Its daily budget of 1 tTRUST now pays for about ten atoms or triples, against about a thousand before.

- `.claude/rules/portability.md` point 3, "costs are 100× apart", was measured 2026-10-19 and is no longer true: the two
  chains now charge the same.

  The same figure, or testnet's old 0.001, is written at every hit of this command, run 2026-12-23 at `20c414e8`
  (append-only records, closed task files, generated `packaging/` and `data/` left out):

  ```
  git grep -n -e "100× apart" -e "100x apart" -e "100 times" -e "against 0.001" -e "0.001 on 13579" -e "0.001 on testnet" -- ':!.claude/choices' ':!.claude/learning' ':!docs/tasks' ':!packaging' ':!data'
  ```

  It returns 27 lines in 20 files. One is not about costs, `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md:460` ("100 times
  that score"). One is dated and still true of its date, `apps/web/public/docs/networks.md:83`. One is **live**:
  `apps/mcp/src/tools.ts:504`, a tool description an agent reads today. It says testnet's `minDeposit` is 0.001, when it
  has been 0.01 since block 9,974,186. It is bundled into `packaging/claude/arp/bin/arp.js`. The other 24 are comments,
  rules and docs. They are left for the sweep that follows Maxime's decision, which rewrites a rule and so needs an ADR.
- The two callers on `future/hire-loop` (`declare/endpoint-binding-plan.ts`, `delegation/register.ts`) still use the
  one-argument form. Latent: that branch is not deployed.

These are a decision for Maxime, not a part of this fix.

## Do not do in this task

- Change the sponsoring service's limits or amounts.
- Send any transaction, on either chain.
