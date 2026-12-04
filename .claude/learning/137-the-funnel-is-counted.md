# 137 — The funnel is counted

**Task:** `docs/tasks/149-the-funnel-is-counted.md`
**Completed:** 2026-12-04
**Commit:** `c768a718` (work), close commit by the caller
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/node/daily-counts.ts` — `DailyCounts` (per UTC day, 30 days, names gated by the service's own `isName`, throws otherwise; memory or a file rewritten whole via tmp + rename) and `statsResponse` (`public, max-age=300`).
- `apps/mcp/src/stats.ts`, `server.ts` — hosted only (`ARP_HOSTED=1`): `sessions`, `calls.<tool>` for the three served tools, `calls.unknown`, `pulse.results|none|failed` read from the answer's shape; `GET /stats`. Local server: `/stats` is the info document.
- `apps/mcp/src/content-server.ts` — `requests`, `receipts_signed`, `refused`, `failed`; totals only.
- `apps/sponsor/src/routes/stats.ts`, `ledger.ts` `spentOn` — paid per kind derived from the ledger (no second write); route answers as `<route> <status>[ <rule>]` in `/data/sponsor-stats.json`.
- Dockerfiles set `ARP_STATS_FILE` and create `/data`; `apps/web/DEPLOY.md` documents the optional volume and the `curl` checks.
- `scripts/measure/funnel.ts` + `scripts/helpers/funnel.ts` + test; first output `data/measurements/funnel-2026-12-04T0505.json` (three `/stats` "not answered", lines 14 ARP's / 0 third-party).
- Tests: `hosted.test.ts` new `/stats` privacy test beside the kept "logs none of a caller's arguments"; content-server and sponsor `/stats` tests; `node-daily-counts.test.ts`.

## Surprises

- The verifier's first `apps/mcp` and `packages/protocol` runs each failed one test (an unrelated load-time test in mcp); both reran clean (641/641, protocol exit 0). Treated as load flake, not this change.

## Decisions made

- **Counts are names from closed sets, enforced by a throwing gate** — structural, not a convention. ADR: `.claude/choices/0204-what-the-hosted-services-count.md`.
- **Content server counts totals, not per skill** — a per-skill daily count joins with the public declaration timeline. ADR `0204`.
- **Sponsor's paid figures read the ledger** — `docs/02` one canonical source; only refusals (in no ledger) are counted beside it. ADR `0204`.
- **File on an optional `/data` volume** — amends ADR `0161` condition 2 for counts only; noted in `0161`.

## Rules touched

- `.claude/rules/security.md` — sufficient (no new signature site).
- `.claude/rules/code.md` — sufficient; casts carry comments.
- `.claude/rules/claims.md` — sufficient; first output names chain, date and window, and "not answered" is never zero.

## Suggestions for future tasks

- After the user adds the Coolify volumes and redeploys, rerun `scripts/measure/funnel.ts` and commit the second output; until then every step but lines is null.
- `sessions` counts `initialize`, not people; never quote it as users.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Agent and skill columns, observed tier as an instrument (service-side counts nobody writes by hand), measuring where callers drop out before a declared line; it adds no evidence itself, so it does not move ARP up the ladder, but it locates why third-party lines stay at 0 of 14.
