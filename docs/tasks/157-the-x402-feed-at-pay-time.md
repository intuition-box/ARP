# Task 157 — The x402 feed, read at pay time

**Status:** complete 2026-12-05 on `task/157-x402-at-pay-time` (from `origin/dev` `d0542846`), verified by `task-verifier` (PASS on the second run), post-mortem `.claude/learning/145-the-x402-feed-at-pay-time.md`. Not run live in Claude Code.
**ADR:** `0209`.
**Post-mortem:** `145`.
**Rules:** `code.md`, `security.md` (no new signing site: the hook reads a public file and signs nothing),
`claims.md`, `workflow.md`. Gates: root `bun install --frozen-lockfile`, `bun run --cwd packages/protocol build`,
root `bun run check`, `bun run test`, `bun run test:scripts`; `apps/cli` `bun test`, `bun run check:node`,
`bun run packages --check`. `apps/web` is not touched in code (one doc under `public/docs/`).
**Required skills:** `arp-contributing`.

## Why

Task 154 shipped the x402 outcomes feed (`https://arp.intuition.box/feeds/x402-outcomes.json`) and a page per
endpoint (`/x402?u=`). An agent about to pay an endpoint never sees either: the facts sit on a page nobody opens at
the moment they matter. The hook already runs on that moment.

## The user's decisions (2026-12-05)

1. The hook downloads the **whole** feed, caches it under `~/.arp`, and matches locally. The URL the person is about
   to pay never leaves the machine.
2. The hook never blocks or asks; it only informs. 3 s budget; on any failure it adds nothing. `ARP_X402=off`
   sends and adds nothing.

## Deliverables

A. **Before the call.** `PreToolUse` on MCP calls (`^mcp__`) and on `Bash` commands that name a URL: every http(s)
   URL in the call's arguments, reduced as a line reduces it (`redactEndpointUrl`, then `normaliseToolUrl`, the
   feed's `endpoint_canonical`), matched against the feed. One closed sentence per matched endpoint for the agent:
   records, worked, failed, no-delivery, buyer-side, refused if the feed counts it, distinct payers, the payee the
   index last checked and when, and the page `https://arp.intuition.box/x402?u=<canonical>`. Nothing when no record.
   The skills-install path (`pre-install.ts`) is unchanged.
B. **When a `402` surfaces.** `PostToolUse` on a `payment_required` call (task 154's parsed terms): facts about each
   `payTo` the `402` asks for, from the feed's records (records paid to it, endpoints, outcomes, payers), and one
   sentence when the `402`'s `payTo` differs from the payee the index last checked for this endpoint. Never a word
   of fraud.
C. **Registration.** Two `PreToolUse` rows in `CLAUDE_HOOKS` (`apps/cli/src/install/edits.ts`): `Bash` filtered by
   `Bash(*http*)`, and `^mcp__`, both waited on with a 5 s timeout, both calling the hook with `--at-pay` so the
   two `Bash` rows never run the same path. `packaging/` regenerated. `apps/cli/CHANGELOG.md` Unreleased entry.
D. **Docs.** `apps/hook/README.md`, `apps/web/public/docs/local-memory.md`, `what-arp-publishes.md`,
   `x402-feed.md`, `try-x402.md`, `skills/arp/SKILL.md` where the agent-facing behaviour changes. The limit, stated:
   a client that pays inside one call never shows the `402` to the agent, so only A applies there.

## Acceptance

- In-process unit tests (bun counts coverage per file at 90 %): URL match and no match, a query value redacted
  before matching, feed fetch failure and timeout, cache reuse with no request, a `304` refresh, `ARP_X402=off`,
  the payee-mismatch sentence. No real network in any test (`ARP_X402_FEED=off` in the test setup).
- The latency a `PreToolUse` adds with a cached feed, measured and reported.
- `task-verifier` PASS.

## Do not do in this task

- Depend on `by_payee` or schema 6 (task 156); accept schemas 5 and 6, read `records` and `by_endpoint`.
- Edit `pre-install.ts` or `x402-feed.ts`.
- Send the URL, the arguments or any part of the call anywhere.
- Block, ask, or return a `permissionDecision`.
