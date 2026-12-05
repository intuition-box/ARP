# 145 — The x402 feed, read at pay time

**Task:** `docs/tasks/157-the-x402-feed-at-pay-time.md`
**Completed:** 2026-12-05
**Commit:** `c238b8a7` (with `94cc049d`, `1265d1ae`, `6e6e6bdc`), branch `task/157-x402-at-pay-time`
**Verifier verdict:** PASS (second run; the first failed on uncommitted latency figures and the ladder tier)

## What shipped

- `packages/protocol/src/x402-at-pay.ts` — pure: URL key (`redactEndpointUrl` then `normaliseToolUrl`), feed view (schemas 5 and 6), endpoint, payee and payee-change sentences.
- `packages/protocol/src/declare/tool-url.ts` — `normaliseToolUrl` moved out of `tool-thing.ts` (re-exported) so the dependency-free hook can import it.
- `apps/hook/src/x402-at-pay.ts` — whole-feed download, `~/.arp/x402-feed.json`, 10-min TTL, ETag/Last-Modified, 3 s budget; `atPayContext` (PreToolUse `--at-pay`), `after402Context` (PostToolUse on a `402`).
- `apps/hook/src/hook.ts` — routes PreToolUse on `--at-pay`; joins task 154's proposal with the 402 facts.
- `apps/cli/src/install/edits.ts` — two PreToolUse rows (`Bash(*http*)`, `^mcp__`), 5 s, `--at-pay`; `packaging/` regenerated.
- `scripts/measure/hook-at-pay-latency.ts` + `data/measurements/hook-at-pay-latency-2026-12-05T1600.json` — medians 49.5 ms matched+cached, 53.1 ms no URL, 41.9 ms install path (Node 22.21.1, WSL2, 25 runs, loaded machine).
- Docs: `apps/hook/README.md`, `docs/22` (snippet, paragraph, fifth request site, grep), four `apps/web/public/docs/*.md`, `skills/arp/SKILL.md`, CLI CHANGELOG.

## Surprises

- The first latency figures (37/33 ms) came from a scratchpad script; once committed and re-run on a loaded machine they were 49.5/53.1 ms. A number not committed with its script was not even stable.
- The proposed ladder answer named an "x402 column" and "corroborated"; neither exists or holds (`docs/32:54`, feed holds 1 record by 1 ARP test identity).

## Decisions made

- **Whole feed, matched locally; facts only; `--at-pay` flag separates the two Bash rows; `normaliseToolUrl` moved, not copied; endpoint figures read from `by_endpoint`.** ADR: `.claude/choices/0209-the-x402-feed-at-pay-time.md`.

## Rules touched

- `.claude/rules/claims.md` — sufficient; "commit the script, not the number" caught the latency figures.
- `.claude/rules/code.md`, `security.md` — sufficient; no new signing site.

## Suggestions for future tasks

- Write latency measurements as `scripts/measure/*.ts` from the start, never in the scratchpad.
- x402 payment tasks sit in the hire column (post-mortem 142 precedent); the ladder has no x402 column.
- When a doc counts request sites, update the count when adding one (`docs/22`).

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (a paid call), observed tier: the records it surfaces are payments read on their own chain, not written by the payer; it does not move ARP up the ladder, because it adds no record and no wallet, it puts the existing observed records (today 1 record, 1 ARP test identity) in front of the paying agent before it pays.
