# 195 — The hook, the pre-install read and `arp check` count account lines

**Task:** `docs/tasks/206-hook-account-lines.md`
**Completed:** 2026-12-23
**Commit:** `f2eab60d`, `c38af1d3`, `e4e00584` (branch `task/hook-account-lines`)
**Verifier verdict:** PASS (second round; first round failed on the evidence-ladder sentence only)

## What shipped

- `packages/protocol/src/failure-lines.ts`: `accountOfLabel`, a viem-free rule (`caip10:eip155:<chain>:0x<40 hex>` maps to the address, any case), passed by `readSkillLines` as `accountOf`.
- `packages/protocol/src/declare/resolve-subject.ts`: `resolveIdentityAtomStrict` answers `ambiguous` for an identity atom labelled `/^\s*caip10:/i`, so `/line` and `/deposit` refuse it with a 409. It reads `AgentIdentity.atomLabel` (new, optional, set by the Intuition source) and falls back to `metadata.name`.
- Tests in `packages/protocol/test/failure-lines.test.ts` and `packages/protocol/test/resolve-identity-strict.test.ts`.
- ADR `0242`. ADR `0232` item 4 struck through. ADR `0239`'s Status notes the gap it closed. A CHANGELOG bullet. `packaging/` regenerated.

## Surprises

- Dropping the checksum check was safe only if no payer row could sit on a `caip10:` label the sponsor did not build. The integrator found one route that could create such a row: `/line`'s agent path and `/deposit` resolve the agent's atom through a permissionless `same as`, and that atom could be `caip10:`-labelled. The gap was latent (0 rows on either chain). It was closed in the same task, and the fix also hardens `arp_pulse`'s reader under ADR `0239`.
- The first verifier round failed on the evidence-ladder sentence alone. The caller's report said "observed, moves onto mainnet". The task file said "declared, no tier today". Measured reachability (0 lines) settles it for the task file.

## Decisions made

- **No keccak in the hook**: the sponsor's write invariant (it writes on `caip10:` only under labels it builds, and refuses `caip10:`-labelled identity atoms) gives the safety the checksum would. ADR: `.claude/choices/0242-the-hook-reads-account-lines-without-a-checksum.md`.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Check 1 (reachability) decided the evidence-ladder sentence.
- `.claude/rules/portability.md`, `code.md`: sufficient.

## Suggestions for future tasks

- When a reader loosens a check because of a writer's invariant, list every writer path that reaches the subject and re-check each one. The `same as` resolution was the path missed here.
- Write the completion report's evidence-ladder sentence from the task file's Status block, not from memory.
- The reachability figure (0 under ARP's `uses` on 13579 and 1155; 5 under another `uses` atom on 13579) has no committed script. It was re-read by hand with a `triples_aggregate` query on 2026-12-23. A `scripts/measure/` script would make it re-runnable.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. It lets the hook, the pre-install read and `arp check` count 1155's account lines. None exist yet (0 under ARP's `uses` term on either chain, 2026-12-23), so it moves ARP up no tier today.
