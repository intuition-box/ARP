# Task 213 — The skill lines feed carries each account line's signed request

**Status:** done 2026-12-23 on `task/213-account-line-requests`, verified (`.claude/learning/202-account-line-requests.md`), ADR `0244`.
**Evidence ladder:** skill column, declared tier. The account lines on 1155 become checkable without ARP's word, but
they are still declarations; none exists yet, so it moves ARP up no tier today.

## Deliverables

1. `packages/protocol/src/pulse-usage.ts`: `PulseLine.levels`, opt-in by `levels: true`.
2. `packages/protocol/src/skill-line-requests.ts`: `readAccountLineRequests`, `requestMatchesLine`, with tests.
3. `packages/protocol/src/skill-lines-feed.ts`: `signed_request` on each record; an account line listed only beside a
   kept request that matches it. Tests.
4. `scripts/build/build-skill-lines-feed.ts` reads the requests from the sponsoring service.
5. `apps/web/public/docs/skill-lines-feed.md`: the field. ADR `0244`; ADR `0238`'s alternative marked taken.

## Checks

```
cd packages/protocol && bun run lint && bun run test
bun run check:scripts && bun run test:scripts
cd apps/hook && bun test
cd apps/cli && bun run packages && bun run packages --check && bun test && bun run check:node
bun run scripts/build/build-skill-lines-feed.ts --mainnet --out <scratch>
```

## Do not do in this task

- Change `arp_pulse`'s counting, or any reader that does not ask for `levels`.
- Touch `apps/sponsor/src/routes/line.ts` (the web session edits it).
- Commit a feed file.
