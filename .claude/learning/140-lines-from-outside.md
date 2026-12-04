# 140 — Lines from outside, measured

**Task:** `docs/tasks/152-lines-from-outside.md`
**Completed:** 2026-12-04
**Commit:** uncommitted (branch `task-152-outside-lines`, from `origin/dev` `009a587e`)
**Verifier verdict:** PASS

## What shipped

- `scripts/measure/outside-lines.ts` — reads 13579 only, no key: every `uses`, `in context of` on a `uses`, and
  `has outcome` triple since `--since` (default 2026-11-11), with creator and holders, plus every deposit on a triple
  of those predicates since that date; flags any wallet not in `OURS`, the test identities' list, or a test agent's
  (1..46) on-chain owner or `agentWallet`. Agents past the list's last id are printed, never folded in.
- `data/measurements/outside-lines-2026-12-04T0518.json` — 46 agents (none past 46), 44 wallets treated as ours,
  9 lines (6 `uses`, 3 `has outcome`), 0 outside; 19 deposits, 0 outside.
- `.claude/STATE.md` — header and task row 152.

## Surprises

- The verifier's rerun at 05:21 UTC gave the same 9 lines, 0 outside, 0 of 19 deposits outside; the rerun's file was
  deleted so only the 05:18 file remains.

## Decisions made

- **New script, `line-writers.ts` left alone** — its question (all time, three wallets) differs and its outputs are
  cited by earlier tasks. No ADR.
- **Conservative flag** — a line whose `uses` subject does not parse as a test agent counts as outside, so an
  unrecognised shape surfaces rather than disappears.

## Rules touched

- `.claude/rules/claims.md` — sufficient: the figure ships with its command and a dated output (check 6).
- `.claude/rules/portability.md` — sufficient: chain read from `data/deployments/13579.json`, nothing at module scope
  beyond the script's own config.
- `.claude/rules/code.md` — sufficient; the one `as Hex` cast carries its comment.

## Suggestions for future tasks

- Rerun `outside-lines.ts` before any outreach text says a third-party line exists or does not; extend
  `arp-test-identities.json` (`agents.to`) whenever a new test agent is minted, or the script will list it as past
  the range.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill and hire columns, declared tier: it measures, with a rerunnable command, that no third party has written a
declared line since 2026-11-11, so it does not move ARP up the ladder; it fixes what the outreach texts may say.
