# Task 206 — The hook, the pre-install read and `arp check` count account lines

**Status:** done 2026-12-23 on `task/hook-account-lines`, verified (`.claude/learning/195-hook-account-lines.md`), ADR `0242`.
**Evidence ladder:** skill column, declared tier. The declared lines on 1155 reach the readers beside a failure and
before an install. None exists yet, so it moves ARP up no tier today.

## Deliverables

1. `packages/protocol/src/failure-lines.ts`: `accountOfLabel`, viem-free, passed by `readSkillLines`.
2. A test: a payer's line on a `caip10:` subject read as the account's; any other subject keeps the payer's silence.
3. ADR `0242`; ADR `0232` item 4 struck; CHANGELOG; `packaging/` regenerated.

## Checks

```
cd packages/protocol && bun run lint && bun run test
cd apps/hook && bun run lint && bun test
cd apps/cli && bun run packages && bun run packages --check && bun test && bun run check:node
```

## Do not do in this task

- Add a dependency to the hook.
- Change `arp_pulse`'s checksum rule.
- Touch `DEFAULT_TARGET` or `arp.sponsorUrl` (task 205 is on them).
