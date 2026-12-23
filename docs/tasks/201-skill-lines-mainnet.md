# Task 201 — The skill lines feed on mainnet 1155

**Status:** done 2026-12-23, `task/201-skill-lines-mainnet` (679a965b, c704312b, 4d3fe73d). intuition-integrator FAIL then PASS, task-verifier PASS, post-mortem `.claude/learning/190-skill-lines-mainnet.md`.
**Evidence ladder:** skill column, declared tier. The 1155 lines become readable by a registry beside its own
listing. No line exists there yet, so this moves ARP up no tier today.

## Why

`docs/27` §3 row 7: a feed for aggregators. The skill lines feed read 13579 only, and on 1155 every line from ARP's
clients is about the signer's `caip10:` account, with the edge created by the sponsoring service, which the feed left
out as a payer's.

## Deliverables

1. `scripts/build/build-skill-lines-feed.ts --mainnet`: reads 1155's record and graph, writes
   `apps/web/public/feeds/skill-lines-1155.json` by default.
2. `packages/protocol/src/skill-lines-feed.ts`: `accountOf` input, `account` field, no skip for an account label.
   The script passes `accountOf` on both chains.
3. Unit tests for the account line: with and without the rule, and a stranger's row on an account atom.
   The edge scan finds a skill through a versioned line's `(skill, version, digest)` object.
4. `apps/web/public/docs/skill-lines-feed.md` and `docs/34` name the 1155 file and `account`.
5. ADR `0238`.

## Checks

```
cd packages/protocol && bun run lint && bun run test
bun run check:scripts && bun run test:scripts
bun run scripts/build/build-skill-lines-feed.ts --mainnet --out /tmp/skill-lines-1155.json
```

## Do not do in this task

- Commit a built feed file, or serve one: nothing is on 1155 yet.
- Touch `apps/web/src`, the x402 feed (task 200), or the sponsor.
- Verify signed requests in the feed (ADR `0238`, Alternatives).
