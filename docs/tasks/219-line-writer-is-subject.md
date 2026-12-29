# Task 219 — On an account's line, only the account and its payer are writers

**Status:** done 2026-12-29 on `task/219-line-writer-is-subject`, verified (`.claude/learning/208-line-writer-is-subject.md`, ADR `0247`).
**Evidence ladder:** skill column, declared tier. It keeps a declaration from being counted for a wallet that wrote
nothing. A false count no longer climbs the tier, but nothing moves up.

## Deliverables

1. `packages/protocol/src/pulse-usage.ts`: on an account's edge, a holder that is neither the account nor a payer is
   not a declarer. The feed, `arp_pulse`, the hook and `arp check` all read this module.
   `packages/protocol/src/x402-feed.ts`, paid and refused records: on a line about an account, only that account
   writes (`accountWriterOf`).
2. Two tests in `packages/protocol/test/pulse-usage.test.ts`. One is the case read on 1155 and fails without the fix;
   the other keeps the account's own position. One test in `x402-feed-verified.test.ts`, a buyer's line that a
   stranger holds, which also fails without the fix.
3. ADR `0247`, plus one bullet in `apps/web/public/docs/skill-lines-feed.md`.
4. `packaging/` regenerated.

## Checks

```
bun run scripts/build/build-skill-lines-feed.ts --mainnet --out /tmp/sl1155.json   # 1 skill, 1 line, 0 skipped
```

Before the fix, the same build printed `1 skills, 2 lines (2 not ARP's tests), 1 skipped` at about 13:29 UTC. Read
around 15:20 UTC without the fix, the line counts 3 wallets (ADR `0247`, Context). Gates:
- `packages/protocol` lint and test: 1984 pass.
- `apps/mcp`: 760 (one run timed out at 5 s on `line-mainnet.test.ts` under load, and passed alone and on the rerun).
- `apps/cli`: 130, plus `check:node` and `packages --check`.
- `apps/hook`: 260, 0 fail.
- `apps/sponsor`: 337.
- `test:scripts`: 58.

## Do not do in this task

- Agent edges: deferred, latent on 1155 (ADR `0247`).
- Commit the rebuilt feed: task 218 does.
