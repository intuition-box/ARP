# 202 — The skill lines feed carries each account line's signed request

**Task:** `docs/tasks/213-account-line-requests.md`
**Completed:** 2026-12-23
**Commit:** `c6331652` (with `35e7980b`), branch `task/213-account-line-requests`
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/pulse-usage.ts` — `PulseLine.levels`, the outcome level ids, only with `levels: true`.
- `packages/protocol/src/skill-line-requests.ts` — `readAccountLineRequests` (chain, `verifyLineRequest` with
  `unpaidAccount`, no agent, no payment; a 404 is absent, an outage throws) and `requestMatchesLine` (writer, skill,
  outcome, reason; domain by form).
- `packages/protocol/src/skill-lines-feed.ts` — `signed_request` on every record; an account line without a matching
  kept request is skipped.
- `scripts/build/build-skill-lines-feed.ts` — reads `GET /line-request?line=` from `ARP_SPONSOR` or 1155's `sponsorUrl`.
- `apps/web/public/docs/skill-lines-feed.md`, ADR `0244`, ADR `0238` alternative marked taken; `packaging/` regenerated.

## Surprises

- The first intuition-integrator pass failed on five items. The main one was matching by domain: a form A (sibling)
  line's outcome sits on the edge, and the reader spreads it over the declaration's domains, so the request's domain is
  `""` there. The fix matches by form.
- The sponsor keeps a request under `plan.outcomeTripleId ?? usesId`. The fallback cannot fire, because the request's
  `outcome` is mandatory. So the feed needs no edge-level lookup, and the edge fallback was removed.

## Decisions made

- **Drop, do not mark, an unchecked account line**: same rule as the x402 feed. ADR: `.claude/choices/0244-the-skill-lines-feed-carries-each-account-lines-signed-request.md`.
- **Levels opt-in**: no other reader's answer changes, and `arp_pulse` is untouched. Only the feed build passes
  `levels: true`.

## Rules touched

- `.claude/rules/code.md` — sufficient (the one `as` cast carries its reason).
- `.claude/rules/claims.md` — sufficient. Reachability is stated: the 1155 build reads 0 skills and 0 lines, re-run by
  the verifier on 2026-12-23.

## Suggestions for future tasks

- A merged row is one wallet writing on its own `caip10:` atom plus the sponsor's line. Dropping such a row is latent
  while clients sign nothing on 1155 (ADR `0233`). Revisit it if that changes.
- When a feed consumes a store keyed by an on-chain id, read the writer's keying code (`keepAccount`) before choosing
  which id to look up.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: account lines on 1155 become checkable without ARP's word but stay declarations, and none
exists yet (0 lines, 2026-12-23), so no tier moves today.
