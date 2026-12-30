# Task 223 — The lines group: the skill lines feed's read and the result lines' reads, as modules

**Status:** done 2026-12-30 on `task/223-lines-modules`, verified (`.claude/learning/212-lines-modules.md`).
**Evidence ladder:** skill column, declared tier. It does not move ARP up. It puts the read behind the skill lines feed,
one of the files aggregators take a skill's lines from, under tests, where the sponsoring service can call it.

## Why

Group 2 of `docs/tasks/221` (ADR `0249`):
- `scripts/build/build-skill-lines-feed.ts` builds both served skill lines feeds. It read the `uses` edges, the usage,
  the account lines' kept requests and the domain tree itself.
- `scripts/helpers/line-writers.ts` held the result-line reads that six scripts import, with ARP's wallets and
  testnet fixed in.
- `scripts/build/build-arp-usage-feed.ts` was already a wrapper. Its rule is `packages/protocol/src/arp-usage.ts`, so
  it is left as it is.

## Deliverables

1. `packages/protocol/src/skill-lines-read.ts`:
   - `readSkillsOfUsesEdges`, the skills the `uses` edges name;
   - `readSkillLinesFeed`, the whole read, shaped by `buildSkillLinesFeed`.

   No chain is named. The deployment's fields, the predicates, ARP's test identities and the domain attestors are
   passed in.
2. `packages/protocol/src/result-lines.ts`: `lineWriters`, `readResultLines`, `lineHolders` and `aboutASkill`. They
   take a transport and ARP's wallets.
3. `build-skill-lines-feed.ts` is a wrapper. It reads the deployment through `x402FeedDeployment` (task 222), whose
   chain, MultiVault, `in context of`, payers and default sponsor are the fields it built by hand. It reads the kept
   requests through `sponsorLineRequests(…).readRefused`, the same `GET /line-request?line=`.
4. `scripts/helpers/line-writers.ts` keeps ARP's wallets, `USES`, the raw `graphql` two measurements use, and the same
   exports as before, now bound to testnet over the new module. No importer changed.
5. Tests: `skill-lines-read.test.ts` and `result-lines.test.ts`, new.

Neither module is exported from the package index. Scripts import them by path, and an export would add them to the
CLI's bundle, which does not use them. The sponsoring service takes the export when it builds a feed.

## Checks

Both feeds were built before and after the change on 2026-12-30:

```
bun run scripts/build/build-skill-lines-feed.ts --out <dir>/13579.json
bun run scripts/build/build-skill-lines-feed.ts --mainnet --out <dir>/1155.json
```

Each pair is identical but its `generated_at`:
- 13579: 20 skills, 21 lines (11 not ARP's tests), 41 skipped.
- 1155: 1 skill, 1 line, 0 skipped.

`bun run scripts/measure/line-writers.ts` gave the same output with the old helper and the new one, its time aside.

`funnel.ts`, `proof-of-work.ts` and `outside-lines.ts` import the helper, and each ran to the end on it (exit 0). Their
output files were deleted, and so was `line-writers.ts`'s: trial runs, not measurements.

`intuition-integrator` read the helper's transport as stricter, and no figure changed:
- An answer with `errors` beside `data` now throws, where the raw fetch kept the partial data.
- A non-OK status throws a `GraphqlError`.
- A body is capped at 8 MiB.

`readResultLines` resolves `because` before the paged read, one more call when there is no line.

Gates:
- `packages/protocol`: lint, and test 2011 of 2016, 4 skipped. The one failure is
  `intuition-source.test.ts`'s dynamic import of the whole index, which ran past its 5 s once again under a full run's
  load (it failed the same way in task 222). It passes alone (33).
- `check:scripts`, and `test:scripts` 58.
- `apps/cli` `packages --check`: unchanged, since nothing new is exported.
- `apps/sponsor`: 337.

## Do not do in this task

- Change a feed's output.
- Export the new modules from the index before a caller needs them.

## Next

Group 3 of `docs/tasks/221`, the agents: task 224.
