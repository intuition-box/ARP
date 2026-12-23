# 0204 — What the hosted services count, and what they never count

**Status:** Accepted
**Date:** 2026-12-04
**Triggered by:** the user, 2026-12-04 (« fais tout ça »: measure the funnel), task 149 (`docs/tasks/149-the-funnel-is-counted.md`)

## Context

On 2026-12-04 ARP could see only the end of its funnel: the result lines on chain, of which no third
party had written one (`scripts/measure/funnel.ts`, reading them through `scripts/helpers/line-writers.ts`: 14 of 14 ARP's own on testnet 13579,
`data/measurements/funnel-2026-12-04T0505.json`). Whether nobody arrives, or people arrive and stop
at the search, at the content fetch or at the identity, nothing said. The hosted services saw each
step and kept nothing about it.

Two rules bound what they may keep. ADR `0155` point 3 and the user's standing rule (« je ne veux
jamais récupérer le texte de l'utilisateur ») keep a person's words off ARP. ADR `0161` lets the
hosted MCP endpoint receive a caller's words on condition that it keeps none, logs no request and no
body, and writes none to disk. And `docs/02`'s storage principle: one canonical source per datum, no
dual write. The sponsoring service already records every spend in its ledger.

## Decision

Each hosted service answers **`GET /stats`**: per UTC day, for the last 30 days, counts and nothing
else. JSON, no authentication, `Cache-Control: public, max-age=300`. No authentication because it
holds no personal data: a count per day cannot say who asked, what was asked, or when within the day.

**What is counted.**

| service | counts per UTC day |
| --- | --- |
| MCP endpoint (`ARP_HOSTED=1` only) | `sessions` (each `initialize`), `calls.<tool>` for `arp_pulse`, `arp_tool_reputation`, `arp_agent_endpoints`, `calls.unknown` for any other name, and `pulse.results`, `pulse.none`, `pulse.failed` |
| content server | `requests`, `receipts_signed`, `refused` (4xx), `failed` (5xx) |
| sponsoring service | `paid`: per ledger kind, `transactions` not reverted and `writes` (one per request that paid), **derived from the ledger**; `answered`: each spending route's answers as `<route> <status>[ <rule>]` |

**What is never counted.** No tool argument, search word, atom id, agent address, URL, payment,
nonce, IP, user agent or session id, on any service. This is structural, not a convention: every
count's name passes the service's own `isName` before it is counted, and a name it refuses throws
(`DailyCounts`, `packages/protocol/src/node/daily-counts.ts`). The MCP endpoint counts a tool by its
name only when it is one of the three served, so a caller's text never becomes a name; the
sponsor's `rule` is a closed word of its own code, kept only when it matches `^[a-z][a-z0-9-]{0,39}$`.
A local server, the one a person installs, counts nothing: counting runs only under `ARP_HOSTED=1`.

**The content server counts totals, not per skill.** An atom id is public catalogue data, but a
count per skill per day, on days with one or two fetches, can be joined with the public declaration
timeline: it would say that somebody fetched a given skill on a given day and did not declare it.
The funnel needs how many receipts were signed, not which.

**The sponsor's paid counts come from the ledger.** The ledger is the one record of what was paid
(`apps/sponsor/src/ledger.ts`), so `GET /stats` reads its day index (`spentOn`) and writes nothing
for it; it reaches back over the ledger's whole history from the first deploy. A refusal spends
nothing and writes nothing in the ledger, so the route answers are the one thing counted beside it,
in `/data/sponsor-stats.json` (`SPONSOR_STATS`), on the volume the sponsor already has. A category
request's nonce row is a replay guard with no transaction and is not counted.

**Storage: a file when a volume is there, memory otherwise.** The MCP endpoint and the content
server were stateless containers. Their images now set `ARP_STATS_FILE=/data/mcp-stats.json` and
`/data/content-stats.json`, and create `/data` owned by their user. With a Coolify volume on `/data`
the counts survive a redeploy; without one the file is in the container and is lost with it, which
is the in-memory case. The file is rewritten whole at most every 2 s and on `SIGTERM`, so a killed
process loses at most that much counting. Every `/stats` answer says `since` (when counting began)
and `kept` (`file` or `memory`), so a short window is never read as a quiet month. Only 30 days are
kept.

This amends ADR `0161` condition 2 for one case: the hosted endpoint now writes to disk, and what it
writes is counts per day under names of its own. It still logs no request, no body and no argument.

## Alternatives considered

- **Memory only for the MCP endpoint and the content server.** Coolify redeploys from `main` on
  every merge, so the counts would restart at each one and a 30-day window would rarely hold 30
  days. The file costs one volume and nothing when it is absent.
- **Count per skill on the content server.** Rejected above: re-identifying in combination with the
  public declarations, and not needed for the funnel.
- **Write the sponsor's spends to the stats file as well.** A second copy of what the ledger holds,
  which `docs/02` forbids, and one that would start empty where the ledger has history.
- **A per-caller or per-session key (hashed IP, session id) to count distinct callers.** Distinct
  callers is the figure the funnel would most like, and it is the one that needs an identifier. Not
  kept; the funnel says each step is not split between ARP's tests and anybody else's.
- **Authentication on `/stats`.** Nothing in it needs protecting, and a reader outside ARP can check
  the funnel's figures for themselves.

## Consequences

**Positive:**
- `scripts/measure/funnel.ts` prints one dated funnel, sessions → searches → content receipts →
  identities → lines, from the three `/stats` and the chain.
- The sponsor's paid counts reach back over its whole ledger the day it is deployed.

**Negative:**
- Only the lines are split between ARP's own tests and third parties (on chain, by agent). The steps
  before them count ARP's own walks with everybody's, and nothing here can separate them.
- `sessions` counts `initialize` requests: a client that re-initialises counts twice, one that never
  does counts zero. It is not a count of people.
- Two Coolify steps for the user: a volume on `/data` for the MCP endpoint and for the content
  server. Without them the counts work and restart at each redeploy.

**Neutral (worth knowing):**
- The hosted test `logs none of a caller's arguments` holds, and a new test sends the same words
  through `initialize` and every tool and asserts none is in `/stats`.
- `/stats` on a server that is not hosted is its info document, as any other `GET` path.

## References

- Related rule: `.claude/rules/security.md`, `.claude/rules/claims.md`
- Related doc: `docs/02_ARCHITECTURE.md` (the storage principle), `apps/web/DEPLOY.md`
- Related ADR: `.claude/choices/0155-words-to-the-tree-stay-local.md`, `.claude/choices/0161-a-hosted-read-only-mcp-endpoint.md`, `.claude/choices/0196-a-hosted-content-server-that-signs-receipts.md`
- Post-mortem: `.claude/learning/137-the-funnel-is-counted.md`

## Amendment, 2026-12-22 (task 181)

The MCP endpoint's row above is out of date: since task 174 it also counts `pulse.invalid`, and since task 181
`pulse.failed.unavailable`, `pulse.failed.error` and `pulse.failed.unreadable`, with `pulse.failed` their total. The
list that is counted is `MCP_COUNT_NAMES` in `apps/mcp/src/stats.ts`; read it there. Each name is classified from the
response's JSON shape and never from the query.

Since task 183 (2026-12-23) `pulse.invalid` is also split, by the shape of the call's `arguments`: `pulse.invalid.empty`,
`pulse.invalid.not_object` and `pulse.invalid.no_phrase`, with `pulse.invalid` their total. Only the type and whether the
object has a key are read, never a key's name or a value.
