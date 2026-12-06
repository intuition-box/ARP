# 0216 — PayCheck's grade at pay time, a named third-party source beside ARP's counts

**Status:** Accepted
**Date:** 2026-12-06
**Triggered by:** `docs/tasks/164-paycheck-at-pay.md`, the user's decisions of 2026-12-06. Amends ADR `0209`.

## Context

ADR `0209` gives the agent, before a paid call, what ARP's x402 feed holds on the endpoint. On 2026-12-06 the feed
holds one record, so for almost every endpoint the hook says nothing. Lumière PayCheck, a third party, monitors x402
endpoints, pays some of them, and grades each one; it serves a private range lookup in the way of Have I Been Pwned's
password range API (`https://lumierepaycheck.org/docs/private-checks`, read 2026-12-06). ADR `0155` forbids sending
what the person typed, and ADR `0209` promises the URL about to be paid is never sent.

## Decision

1. **A second read at pay time, from a third party, in parallel with the feed's.** For each URL a call names, at most
   three, the hook sends `GET https://lumierepaycheck.org/v1/range/{prefix}`, where `prefix` is the first 3 hex
   characters of the SHA-256 of the URL in **PayCheck's** canonical form (lowercase scheme and host, no default port,
   no credentials, no query, no fragment, no trailing slash but the root). That prefix is the only thing sent. The
   range's answer is matched on the machine. The URL is still never sent: ADR `0209`'s sentence stays true.
2. **PayCheck's canonical form is not ARP's.** `endpoint_canonical` keeps a query's names (ADR `0186`); PayCheck drops
   the query. The lookup uses PayCheck's, so both sides hash the same string; ARP's records keep their own.
3. **Its own line, named, never merged** (the user's decision with PayCheck). After ARP's sentence: grade, verdict and
   always `delivery`, so `caution` does not read as a warning, and always the link to PayCheck's page for the endpoint
   (the user's decision 2), where its signed per-test receipts are. Shown even when ARP's feed holds records (the
   user's decision 3). Nothing for an endpoint not in the range, `insufficient_data` or `free`. Never in
   `SCORE_VERSION`, the feed, a line or any count.
4. **After a `402`, PayCheck's client's own rules, applied here, stated as facts.** An `avoid` verdict (in the line's
   head), a network never seen, a payee neither seen on that network nor declared by the seller (skipped for
   `per_request` sellers and when PayCheck holds none), an amount above the highest seen by more than 2%. Each is one
   attributed sentence; "possible hijack", PayCheck's client's phrase, is not used. Of several offers, the first that
   fires a rule is compared, so a mismatch is never hidden behind an offer that matches.
5. **Reimplemented, not shipped.** `packages/protocol/src/paycheck.ts`, pure, imported by path (ADR `0145`); PayCheck's
   client was read, never bundled.
6. **Bounded and rate-kept.** 1.5 s inside the 3 s at-pay budget; any failure adds nothing. Each prefix's answer, or
   its failure, is kept five minutes in `~/.arp/paycheck-ranges.json` (PayCheck's own `max-age=300`), so one machine
   asks about one prefix at most once in five minutes, under PayCheck's 60 requests a minute per IP.
7. **On by default, with a notice** (the user's decision 1). `arp init` prints it once at install and writes
   `~/.arp/paycheck-notice.json`; an install that predates it gets it once at its first `SessionStart`, through the
   agent, as `published.ts`'s sentence is. `ARP_PAYCHECK=off` sends and adds nothing; `ARP_X402=off` turns off both.

## Alternatives considered

- **Ship PayCheck's client** — third-party code at pay time, and a dependency the published hook does not carry.
- **Send the full hash or the URL** (`POST /v1/check-payment`) — adds the sanctions screen, but sends the payment.
- **Off by default** — the user chose on, with the notice and the switch.
- **Show PayCheck only when ARP's feed holds nothing** — rejected by the user: two sources, two lines.
- **Retry a failed prefix at once** — a down or rate-limiting PayCheck would be asked on every call.

## Consequences

**Positive:**
- An agent gets a graded, tested view of most paid endpoints before it pays, while ARP's feed is nearly empty.
- The link leads to signed receipts, so the grade can be checked rather than believed.

**Negative:**
- A third party now sees an IP address, a time and 3 hex characters, one range of 4,096, for calls that name a URL,
  including URLs that are not x402 (a `Bash` command with `http` in it). It can infer that some URL in that range was
  named here.
- PayCheck's range answers are not signed: a compromised or wrong answer would put a wrong grade in the agent's
  context, attributed to PayCheck.
- A notice told through the agent at `SessionStart` depends on the agent relaying it.

**Neutral (worth knowing):**
- The live API differed from the brief in four places, listed in the task file; the live API won.
- No new signature site (`security.md`): nothing is signed or verified.

## References

- Related rule: `.claude/rules/security.md`, `.claude/rules/claims.md`, `.claude/rules/code.md`
- Related doc: `apps/web/public/docs/x402-feed.md`, `apps/web/public/docs/local-memory.md`,
  `apps/web/public/docs/what-arp-publishes.md`, `docs/22_RUNNING_THE_NODE.md`, `apps/hook/README.md`
- Related ADR: `0145`, `0155`, `0186`, `0209`
- Measurement: `scripts/measure/paycheck-live.ts`, its run of 2026-12-06 in
  `data/measurements/paycheck-live-2026-12-06T1355.json`: one `GET https://lumierepaycheck.org/v1/range/cb5`, header
  `accept: application/json`, no body, for a call naming `https://2s.io/api/aviation/taf?station=KJFK`; 1,051 ms cold.
