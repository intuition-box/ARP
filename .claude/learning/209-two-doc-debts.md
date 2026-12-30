# 209 — Two debts left by post-mortems 203 and 207

**Task:** `docs/tasks/220-two-doc-debts.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/220-two-doc-debts`)
**Verifier verdict:** PASS (second pass)

## What shipped

- `apps/mcp/src/content.ts` (comment and 404 reason), `apps/mcp/src/session-log.ts`, `apps/mcp/src/handlers/declare.ts`, `packages/protocol/src/session.ts`, `packages/protocol/test/session.test.ts` — the unrecorded-atom count re-measured and re-dated: 61 of 673 rows on 13579, 612 recorded, 2026-12-30; local keccak 0 of 673.
- `apps/web/public/docs/skill-lines-feed.md` — `wallets_outside_arp` defined; it says who did not rehearse, not who is a stranger to ARP (ADR `0248`).
- `packaging/claude/arp/bin/arp.js` — regenerated; it bundles the 404 reason.

## Surprises

- The catalogue grew from 662 to 673 rows while the unrecorded count stayed at 61. The same 61 also appears in the repo as the untagged / no-category count (`docs/20:62`, `untagged-skills.ts:8`, ADR `0115`), which is a different population. A grep for "61 of 662" alone would have merged the two.

## Decisions made

- **The other "662" sites left as they are** — each states another dated measurement (layouts, servability, tags, receipts, seeding).
- **No figure in the field definition** — the first pass wrote "on 1155 its 1" undated beside line 9's dated count; the verifier failed it (claims.md checks 2 and 5) and the figure was dropped from the definition.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 5's "read every hit" was what separated the two 61s.

## Suggestions for future tasks

- A field definition in a feed doc should carry no live value; the dated snapshot paragraph holds it, so a rebuild changes one site.
- Before re-dating a count, check that the same number does not appear at other sites as a different count.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. It re-dates a catalogue figure and defines a feed field so that ARP's own agent is not read as an outside writer. Nothing moves up.
