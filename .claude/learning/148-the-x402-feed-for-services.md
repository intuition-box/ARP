# 148 — The x402 feed for the services that read it

**Task:** `docs/tasks/160-the-x402-feed-for-services.md`
**Completed:** 2026-12-05
**Commit:** `c07a9cb0`, fix `61444398` (branch `docs/160-x402-feed-for-services`)
**Verifier verdict:** PASS (second pass)

## What shipped

- `apps/web/public/docs/x402-feed.md` — "One payee, one endpoint, with curl and jq": both commands also read `refused_records`, a refused attempt's `null` fields are explained, the schema 5 / redeploy paragraph is replaced by a dated run against the live schema 7 feed.
- `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` — a dated read of both x402 feeds at schema 7 beside the 2026-12-04 table.
- Outreach drafts in the private business-dev repository, not sent. Nothing private in this repository.
- `.claude/STATE.md` — a duplicate task 154 row removed.

## Surprises

- First pass failed on one fact: the run was dated 18:40 UTC, later than the commit (18:27:51 UTC). It was likely a time-zone or rounding slip, and it sat at two sites. The verifier re-ran both commands live at 18:28 UTC; the output matched the doc, so only the time changed.

## Decisions made

- nothing notable (docs only, no ADR).

## Rules touched

- `.claude/rules/claims.md` — sufficient. "Run the command before you write it down" covers the run's timestamp too; copy the time from `date -u` at the run rather than writing it afterwards.

## Suggestions for future tasks

- When a doc dates a live run, paste `date -u` from the same shell as the command, and check that it is earlier than the commit.
- A jq recipe that unions `records` and `refused_records` needs `(.pay_to // "")` before `ascii_downcase`: a refused attempt with no terms has `pay_to` `null`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, tier observed (each record has a settlement tx read on Base, not written by hand). It does not move ARP up by itself: the feed holds one record, from ARP's own agent. It lowers the cost for an outside reader, which corroborated would need.
