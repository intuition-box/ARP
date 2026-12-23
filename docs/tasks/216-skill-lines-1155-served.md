# Task 216 — The 1155 skill lines feed is committed and served

**Status:** done 2026-12-23 on `task/skill-lines-1155-feed`, verified, post-mortem `.claude/learning/205-skill-lines-1155-served.md`, ADR `0246`.
**Evidence ladder:** skill column, declared tier. A feed of declarations, empty today; it moves ARP up no tier.

## Deliverables

1. `apps/web/public/feeds/skill-lines-1155.json`, built with `--mainnet` on 2026-12-23.
2. `apps/web/public/docs/skill-lines-feed.md`: « None is served yet » replaced. ADR `0246`; ADR `0238`'s note struck.

## Checks

```
bun run scripts/build/build-skill-lines-feed.ts --mainnet
grep -rn "public/feeds" apps/web/src scripts
```

The first printed `0 skills, 0 lines (0 not ARP's tests), 0 skipped, truncated false` at 17:24 UTC. The second finds no
test reading a skill-lines file; the one reader, `scripts/build/build-arp-usage-feed.ts`, is a script and reads the
testnet file.

## Do not do in this task

- Touch `apps/web/src`.
- Rebuild the testnet file.
