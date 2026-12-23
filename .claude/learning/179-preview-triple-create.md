# 179 — Why `previewTripleCreate` reverts on 1155, and its callers fixed

**Task:** `docs/tasks/190-preview-triple-create.md`
**Completed:** 2026-12-23
**Commit:** `25912a1f` (fix), `20c414e8` and `057168e4` (docs, after two verifier rounds)
**Verifier verdict:** PASS (third round)

## What shipped

- `packages/protocol/src/declare/{multivault,plan,identity-plan}.ts`: `previewTripleCreate(subject, predicate, object, assets)`, fed the same three parts each plan encodes in `createTriples`
- `apps/web/src/lib/abi/multi-vault.ts`, `apps/web/src/services/agent-import.ts`, `apps/sponsor/src/routes/deposit.ts`: the same
- `packages/protocol/test/declare-plan.test.ts`: two tests (the preview gets the created triple's parts; the selector is the live one). Fakes updated in protocol, mcp and scripts/test
- `scripts/measure/multivault-abi.ts`: compares every selector of ARP's two MultiVault ABIs with the deployed implementation's bytecode. 20 of 20 on both chains after the fix
- `docs/27` row 19 and step 1, `.claude/skills/intuition/SKILL.md:241`, `skills/arp/SKILL.md:251` corrected

## Surprises

- The cause was an upstream signature change, not a difference between the chains. 1155 lost the old selector `0x2747a57e` at block 10,007,923 (2026-10-27). 13579 took the same bytecode at block 9,969,963 (2026-12-15). The "different implementations" in `docs/27` was true on 2026-11-04 and stopped being true when 13579 caught up.
- At block 9,974,186 (2026-12-15), testnet 13579 took mainnet's costs: atom and triple ≈ 0.1, `minDeposit` 0.01. Since then the sponsor's `depositAmountWei` of 0.001 is below the floor, and `portability.md` point 3 ("100× apart") is false. Not fixed; it is Maxime's decision.
- The vendored Intuition skill taught the old signature. Left alone, it would have made the next task write the bug again.

## Decisions made

- **No ADR.** This is a bug fix to match an upstream ABI. The cost change will need one when Maxime decides, because it rewrites a rule.
- **`future/hire-loop` callers left unfixed.** That branch is not deployed, so they are latent, and the task and `docs/27` step 1 both say so.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Check 5 failed twice in verification: first `docs/27` and the skill were left stale; then the list of stale sites was written by hand and its own grep returned more hits. It closed when the list became the command plus its counted output (27 lines, 20 files).
- `.claude/rules/portability.md`: point 3 is wrong since 2026-12-15. It needs an ADR when the decision is made.

## Suggestions for future tasks

- When a contract call reverts with empty data, run `scripts/measure/multivault-abi.ts` first. A missing selector is a one-command diagnosis.
- A list of stale sites is the grep command plus its counted output, never a hand-written list.
- A fix to an upstream signature also checks the vendored skills (`.claude/skills/intuition/`) and the publishable `skills/arp/SKILL.md`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill and agent columns, declared tier. Every declaration that creates a triple is planned through this read. The fix moves ARP up no tier; it makes the declared tier work again on testnet and makes it plannable on 1155.
