# 205 — The 1155 skill lines feed is committed and served

**Task:** `docs/tasks/216-skill-lines-1155-served.md`
**Completed:** 2026-12-23
**Commit:** uncommitted (branch `task/skill-lines-1155-feed`, off `02fa4cd3`)
**Verifier verdict:** PASS (third round)

## What shipped

- `apps/web/public/feeds/skill-lines-1155.json` — `--mainnet` build, 2026-12-23T17:24:06Z: 0 skills, 0 lines, 0 skipped.
- `apps/web/public/docs/skill-lines-feed.md` — « None is served yet » replaced by the commit date and why it is empty.
- `.claude/choices/0246-the-1155-skill-lines-feed-is-served-empty.md` — new; the user's « Publier vide ».
- `.claude/choices/0238-…` — Status amended, Neutral note struck in place.
- `docs/34` feeds table row and `STATE.md` row 201 updated.

## Surprises

- The first draft wrote "served since 2026-12-23" at three sites, though nothing is served until `main` deploys. Two
  rounds found them: the public doc, ADR 0238's note, then ADR 0238's Status line.
- `docs/34`'s feeds table still said "not served". It was the copy aggregators read, and the first sweep missed it.

## Decisions made

- **Publish the 1155 feed empty** — a fixed URL now beats a 404 until the first line. ADR: `.claude/choices/0246-the-1155-skill-lines-feed-is-served-empty.md`.

## Rules touched

- `.claude/rules/claims.md` — sufficient; check 5 (grep every copy) and "live vs committed" caught all four sites.

## Suggestions for future tasks

- For a static file under `apps/web/public/`, write "committed" with a date and "served once `main` deploys". Never write "served since".
- When a feed's status changes, grep the file name (`skill-lines-1155`) rather than the old sentence, and include `docs/34`'s table.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: a feed of declarations, empty on 1155 today, so it moves ARP up no tier.
