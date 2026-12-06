# 0209 — The x402 feed, read by the hook at pay time

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** `docs/tasks/157-the-x402-feed-at-pay-time.md`, the user's decisions of 2026-12-05

> **Amended 2026-12-06 by ADR `0216`** (task 164): the same rows also ask Lumière PayCheck, a third party, for its
> grade of each URL, sending a 3-character prefix of a hash of the URL. Decision 1's "nothing about the call is sent"
> now reads "nothing about the call is sent to ARP"; the URL itself is still never sent, to anyone.

## Context

Task 154 (ADR `0206`) made ARP's x402 outcomes feed and a page per endpoint. Neither reaches an agent at the moment
it is about to pay. The hook already runs there: on `PreToolUse` for a skills install (ADR `0167`), on `PostToolUse`
for every MCP call since task 154. ADR `0155` forbids sending what the person typed; the URL an agent is about to pay
can carry a search word, an email or a key (ADR `0186`).

## Decision

1. **The whole feed, matched locally** (the user's decision 1). The hook downloads
   `https://arp.intuition.box/feeds/x402-outcomes.json` whole, keeps it in `~/.arp/x402-feed.json` for ten minutes,
   then asks again with `If-None-Match` and `If-Modified-Since`. Every http(s) URL in the call's arguments is reduced
   with the functions a line uses (`redactEndpointUrl`, then `normaliseToolUrl`) and looked up in the copy's
   `endpoint_canonical`. Nothing about the call is sent.
2. **Facts, never a verdict** (the user's decision 2). One sentence per endpoint or payee the feed holds, as
   `additionalContext`; no `systemMessage`, no `permissionDecision`, no question. 3 s budget; any failure adds
   nothing. `ARP_X402=off` reads and adds nothing. A `402` whose payees do not include the payee the index last
   checked for the endpoint gets one sentence stating the two addresses and the date, and no judgement.
3. **The endpoint's figures are the feed's own `by_endpoint`**, so the hook, the feed and `/x402?u=` never disagree;
   the payee facts are counted from `records` (`by_payee`, schema 6, task 156, is not read). Schemas 5 and 6 are
   accepted. ARP's own test records are not left out, as the page does not leave them out.
4. **Two `PreToolUse` rows carry `--at-pay`**: `Bash` filtered by `Bash(*http*)`, and `^mcp__`, waited on, 5 s. The
   flag routes them in `hook.ts`, so a command that matches both `Bash` rows (`npx skills add https://…`) runs the
   install path once and the x402 path once.
5. **`normaliseToolUrl` moved to `declare/tool-url.ts`**, dependency-free, re-exported by `tool-thing.ts`. The hook
   ships without viem (ADR `0145`) and `tool-thing.ts` imports it; a second copy of the function was the
   alternative, and two copies of a canonical form drift.
6. **`ARP_X402_FEED`** names another feed URL, or `off`. The test setup sets `off`, so no test reaches the site.

## Alternatives considered

- **Ask the site per endpoint (`?u=`)** — sends the URL about to be paid; rejected by the user's decision 1.
- **One `Bash` row with no `if`** — Node would start on every shell command, waited on.
- **The same command on both `Bash` rows** — whether Claude Code runs two rows with one command string once or
  twice, and with which `if`, was not checked; the flag makes the answer not matter.
- **Use the stale cache when the network fails** — more often useful, but against "on any failure, add nothing".
- **Count the endpoint's outcomes from `records`** — a second copy of `x402EndpointSummaries`, which sits in
  `x402-feed.ts` beside viem; reading `by_endpoint` keeps one.

## Consequences

**Positive:**
- An agent learns what other payers recorded about an endpoint before it pays, with no request that names it.
- A changed payee is stated at the `402`, the one moment it can still matter.

**Negative:**
- Every MCP call now waits for Node's start before it runs. `scripts/measure/hook-at-pay-latency.ts`, 2026-12-05
  (`data/measurements/hook-at-pay-latency-2026-12-05T1600.json`, Node 22.21.1, WSL2, 25 runs each): medians 53.1 ms
  with no URL, 49.5 ms with a matched URL and a cached feed, 41.9 ms on the install path; the match is inside the
  spread (min 39.2, max 80.7 over the two `--at-pay` cases).
- The site sees one download per ten minutes of calls that name a URL, so it can infer that some URL was named.
- A client that pays inside one call never shows the `402` to the agent: only the sentence before the call applies.
- An exact key: `?city=` and `?city=&key=` are two endpoints, as in the feed.

**Neutral (worth knowing):**
- Today the feed holds one record, by an ARP test identity, so the hook adds a sentence for one endpoint.

## References

- Related rule: `.claude/rules/security.md` (no new signing site), `.claude/rules/claims.md`
- Related doc: `apps/hook/README.md`, `docs/22_RUNNING_THE_NODE.md`, `apps/web/public/docs/x402-feed.md`
- Related ADR: `0145`, `0155`, `0167`, `0186`, `0203`, `0206`
