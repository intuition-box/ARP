# Task 152 — Lines from outside, measured

**Status:** done 2026-12-04, branch `task-152-outside-lines`, to the orchestrator. Task 152, post-mortem `140`, no
ADR, allocated by the orchestrator. Closing note at the end.
**Rules:** `code.md`, `claims.md`, `workflow.md`, `portability.md` (reads 13579 only).
**Required skills:** `arp-contributing`.

## Why

The user's brief of 2026-12-04, §3.1: x402 Doctor (Fizzl), x402station and Wellknown are each waiting for real
lines. Before saying "the feed is still empty" to any of them, measure, with a committed script, how many lines on
testnet 13579 since 2026-11-11 come from a wallet that is neither ARP's nor the user's own, and name them.

`scripts/measure/line-writers.ts` counts every `has outcome` line and every `uses` edge since the beginning and
treats three wallets as ours. It cannot answer "since a date", and it does not know the test identities' owners or
agent wallets, so a line by agent 12's key (`0x56BC…ec42`, the x402 end-to-end run) would not be recognised as the
user's.

## What changes

- `scripts/measure/outside-lines.ts` (new; `--since YYYY-MM-DD`, default `2026-11-11`). Reads, holds no key:
  - ARP's registry on 13579 (`totalAgents`, then `ownerOf` and `getAgentWallet` for every agent);
  - every triple created since the date whose predicate is `uses`, `in context of` (kept only on a `uses` edge,
    so an endpoint binding is not counted) or `has outcome`, with its creator and every holder;
  - every deposit since the date on a triple of those predicates, since a wallet can stand behind an older line.
  - What it treats as ARP's or the user's: `OURS` from `scripts/helpers/line-writers.ts` (the operator key, which
    is the user's own, the deployer, the hosted sponsor), every address in
    `apps/web/src/data/arp-test-identities.json`, and the owner and `agentWallet` of each test agent (ids 1 to 46),
    read on chain now. Agent 12's owner is `0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42`, the key the x402
    end-to-end run signed with. Agents minted after id 46 are printed with their owner, never folded in silently.
  - A line is outside when one of its wallets is none of those, or its agent is not a test agent.
- `data/measurements/outside-lines-2026-12-04T0518.json`: the dated output (ADR `0064`).

`line-writers.ts` is left as it is: its output files are cited by earlier tasks and its question (all time, three
wallets) is a different one.

## Result, testnet 13579, run 2026-12-04 05:18 UTC

```
bun run scripts/measure/outside-lines.ts
```

- 46 agents on ARP's registry, all in the test range; none minted since id 46.
- 44 wallets treated as ARP's or the user's (the file lists each with its role).
- 9 lines since 2026-11-11 (6 `uses`, 3 `has outcome`, 0 `in context of`), **0 outside**. 19 deposits on a line
  since that date, **0 by or for a wallet outside**.
- The 9, by agent: agent 12, the x402 test line on `seller.arp.intuition.box/x402-demo/no-delivery` (`uses` and
  `has outcome failed`, 2026-11-11); agents 43, 44, 45, 46 on `anthropics/skills?skill=pdf` (four `uses`, two
  `has outcome worked`, 2026-11-11 and 2026-11-12, the end-to-end checks of tasks 131, 135 and 141); agent 10 on
  `coreyhaines31/marketingskills?skill=video` (`uses`, 2026-11-12).

So no wallet outside ARP's and the user's own has written a line, or deposited on one, since 2026-11-11. The
main x402 feed (`/feeds/x402-outcomes.json`, Base 8453) holds no record, consistent with this.

## Checked

- Root `bun run check` (scripts typecheck over `tsconfig.scripts.json`, which includes `scripts/measure/`; tokens;
  contrast): exit 0. `bun run test:scripts`: 43 pass, 0 fail. No test covers a measurement script, as for the
  other scripts in `scripts/measure/`; the output file is the check, and the script reruns.

## Do not do in this task

- Pay anything, sign anything, or write a line. The "first payer" test on Base mainnet is the user's (brief §3.2):
  its step-by-step is in the private business-dev repository, and the changes it proposes to
  `scripts/demo/x402-e2e.ts` are a proposal, not done here.

## Evidence ladder

Skill and hire columns, tier 1 (declared): the script measures whether any third party has written a declared line
at all since 2026-11-11, and the answer is none. It does not move ARP up the ladder; it states, with a command a
stranger can rerun, that every line is still ARP's or its founder's, which is what the outreach texts may say.

## Closing note

Verified by `task-verifier` (see post-mortem `.claude/learning/140-lines-from-outside.md`).
