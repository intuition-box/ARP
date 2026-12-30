# Task 221 — What each file under `scripts/` is for, and what moves out of it

**Status:** done 2026-12-30 on `task/221-scripts-audit`, verified (`.claude/learning/210-scripts-audit.md`, ADR `0249`).
**Evidence ladder:** hire column (paid x402 calls), observed tier. It does not move ARP up: it is groundwork for the
observed work, which reads Base before a line exists.

## Why

The user, 2026-12-30: logic that the product reuses, or that produces a file the product serves, should not live in
a measurement script. It belongs in functions, helpers, services and libs under `packages/`, with tests behind it.
`code.md`'s rule on OOP stays as it is (the user's decision the same day): a class when there is state (a client, a
cache), a function otherwise.

`scripts/` sits outside every coverage gate (`code.md`). What a script holds is checked by `check:scripts` (types) and
by the nine tests under `scripts/test/`, and nothing else.

## Deliverables

1. `scripts/measure/scripts-audit.ts`: classifies every `.ts` and `.mjs` file under `scripts/`, read-only, from the
   files themselves, and lists the other files there unread.
2. `data/measurements/scripts-audit-2026-12-30T1457.json`: the run this file quotes. `…T1453.json` is the first
   run, which saw no templated or joined path and is kept as it was (ADR `0064`).
3. ADR `0249`: what stays a script and what moves.
4. The groups below, each one a later task, in this order.

## What the run found

```
bun run scripts/measure/scripts-audit.ts
```

Run 2026-12-30 14:57 UTC by the local clock, which runs a few minutes behind. It reads the 178 `.ts` and `.mjs` files
outside `scripts/test/`, and the 9 tests:

| class      | files | meaning                                                                          |
| ---------- | ----- | -------------------------------------------------------------------------------- |
| `shared`   | 13    | another script imports it                                                        |
| `serves`   | 21    | it writes a committed file that `apps/` or `packages/` reads, or the site serves |
| `tested`   | 2     | only a test imports it                                                           |
| `one-shot` | 142   | none of these                                                                    |

It lists 10 other files under `scripts/` and does not read them. Classified by hand:
- `demo/x402-seller.Dockerfile` (and its `.dockerignore`) runs `bun run scripts/demo/x402-fake-seller.ts`: the hosted
  demo seller, `https://seller.arp.intuition.box`. A script that runs in production. Group 1.
- `deploy/deploy.sh` writes `data/deployments/<chainId>.json`, which the product reads. A deployment is a script by
  nature, run once per contract, and its record is the output (`security.md`). It stays.
- `build/brand-assets.py` writes `apps/web/public/favicon.svg`, which the site serves. Group 4, with `og-image.ts`.
- `deploy/send-plan-in-waves.sh`, `measure/npx-kill.sh`, `measure/plugin-start.sh` and `measure/oasf-classifier/`
  (`prep.py`, `classify.py`, `run.sh`): measurements or a one-off send. They stay.

Checked by hand, beside the run:
- No file of `apps/` or `packages/` imports `scripts/`. The two imports of a `scripts/` path in `apps/cli` are
  `apps/cli/scripts/`, its own build.
- CI runs no script under `scripts/` except through `check:scripts` and `test:scripts`.
- So a `serves` script runs by hand, and what it writes reaches users once `main` deploys. The demo seller is the one
  script that runs as a service.
- Duplication with `packages/` under another name is not visible to the run. For example,
  `scripts/measure/x402-observed.ts` reads Base's `Transfer` logs with its own `logsTo`, where
  `packages/protocol/src/x402-observed.ts` has `readX402ChainObserved`. Each group's task reads its own files for
  this.
- The reader lists count a file that names the output's file name, a comment included. Every `serves` row has at
  least one reader outside a comment (the verifier checked all of them on the first run).

## The groups, in order

Each group is one task: move the logic, keep the script as a wrapper, add the tests, and change no output byte.

1. **x402**:
   - `build/build-x402-feed.ts` (three served feeds): the deployment shape, `agentKeys`, the signed-request reader and
     `offersOf`.
   - `build/build-declared-wallets.ts`.
   - `measure/x402-observed.ts`, to import `readX402ChainObserved` in place of its own reader.
   - `demo/x402-fake-seller.ts` and its Dockerfile. It is a running service, so whether it becomes `apps/seller` is
     decided in that task.

   The observed work (30 days, other networks, the advance read, the feed's observed part, the list's column) builds
   on this group.
2. **Lines and usage feeds**:
   - `build/build-skill-lines-feed.ts` and `build/build-arp-usage-feed.ts`.
   - `helpers/line-writers.ts`, which 6 scripts import.
3. **Agents**:
   - `build/build-agent-sieve.ts` and `build/build-agent-sieve-feed.ts`.
   - `measure/agent-sieve.ts`, which a build imports.
   - The helpers `erc8004-population.ts` (7 importers), `registration-document.ts`, `plan-identity-atom.ts` and
     `send-plan.ts`.
   - `seed/rig-registration-files.ts`.
4. **Catalogue builders and site assets**:
   - The 13 `build-*` files: `build-skill-*`, `build-repo-facts`, `build-outside-signals`, `build-pulse-readings`,
     `build-leaderboardcoup-iocs` and `build-withdrawn-sources`.
   - `seed/record-skills-catalogue.ts`, which writes `data/catalogue/skills-<chainId>.json`, read by the MCP server
     and `apps/api`.
   - `build/og-image.ts` (`og.png`) and `build/brand-assets.py` (`favicon.svg`).
5. **Imported by tests only**: `measure/discovery-eval.ts` and `measure/signal-reference-score.ts`. A module if the
   product calls it, a script otherwise.

What stays a script: the `one-shot` files, a measurement each, re-run to re-derive a figure (ADR `0064`). Where one re-implements a package function, its group's task makes it import that function.
`helpers/shapes.ts` holds types that 17 scripts import and no product file needs, so it stays.

## Do not do in this task

- Move any file. Each group above is its own task.
- Change `code.md`.

## Next

Group 1, x402: task 222.
