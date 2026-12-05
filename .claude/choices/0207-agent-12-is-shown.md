# 0207 — Agent 13579:12 is shown; the measurements of outsiders still count it as ARP's

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** the user's decision, 2026-12-05, `docs/tasks/155-show-agent-12.md`

## Context

Since task 74 the site hides every line about agents 13579:1 to 46 on ARP's registry, the range in
`apps/web/src/data/arp-test-identities.json`, because they were ARP's rehearsals. Agent 12 is in that range. It is
held by `0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42`, the agent key on the user's own machine, and from
2026-12-05 the user uses ARP with it for real. Its lines were hidden like any rehearsal.

The user decided that agent 12's lines are shown on the site, and accepted that its earlier test lines (the demo
seller's `x402-demo/no-delivery`, the OneSource payment of 2026-12-04) become visible with them. Agents 1 to 46
are otherwise still hidden.

## Decision

`arp-test-identities.json` keeps the range and gains `agents.shown`, a list of `{id, why}` inside it that are not
hidden. It holds one entry, 12. Every **display** surface reads it: the site's filter
(`apps/web/src/services/test-identities.ts`, `isHiddenAgent` and `hiddenCaip19s`), the `/test-identities` page,
which prints the exception with its reason, the hook's "What agents wrote on" before an install
(`withoutTests` in `packages/protocol/src/failure-lines.ts`, with an optional `agents.shown`), and the public skill
lines feed (`buildSkillLinesFeed`'s `testAgents.shown`, so agent 12's lines are no longer `arp_test` and its wallet
counts in `wallets_outside_arp`).

The measurements (`scripts/measure/outside-lines.ts`, `scripts/measure/funnel.ts` with `scripts/helpers/funnel.ts`,
`scripts/measure/signal-generator-queries.ts`) keep agent 12 out, because they count wallets that are neither
ARP's nor the user's own.

## Alternatives considered

- **Narrow the range to 13–46 and list 1–11 separately.** Two ranges for one exception, and the measurements would
  have to rebuild the old range to keep 12 out. Rejected.
- **Remove 12 from the list for every consumer.** The measurements would then count the user's own agent as an
  outsider, which is the error task 152 was written to avoid. Rejected.

## Consequences

**Positive:**
- The user's real use shows on the site, in the hook and in the feed, from the same file that says so on
  `/test-identities`.

**Negative:**
- Agent 12's rehearsal lines, written before 2026-12-05, are shown as well: the list works per agent, not per date.
  The user accepted this.
- `wallets_outside_arp` in the feed now counts `0x56BC…ec42`, which is the user's own wallet: "outside ARP" there
  means "not ARP's tests", and the measurements are where outsiders are counted.

**Neutral (worth knowing):**
- The committed snapshot `apps/web/public/feeds/skill-lines.json` (built 2026-11-10) was not rebuilt by this task. A
  rebuild on 2026-12-05 (`bun run scripts/build/build-skill-lines-feed.ts --out <a scratch file>`) gave 13 skills and
  14 lines, 4 of them not `arp_test`, all four by agent 12.
- `/test-identities` serves the file itself, so a reader sees the exception and its reason.

## References

- Related rule: `.claude/rules/claims.md`
- Related doc: `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` (`arp_test`)
- Related task: `docs/tasks/74-the-public-site.md`, `docs/tasks/152-lines-from-outside.md`
