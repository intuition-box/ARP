# Task 215 — `docs/27` says a search and the content server answer on 1155

**Status:** done 2026-12-23 on `task/215-docs27-search`, verified (`.claude/learning/204-docs27-search-and-content.md`).
**Evidence ladder:** skill column, declared tier. A checklist brought up to date; it writes nothing and moves ARP up
no tier.

## Deliverables

1. `docs/27_THE_PASSAGE_TO_MAINNET.md` §1, rows « Finding a tool or a skill » and « Getting a skill, with a receipt »:
   the stale wording struck, the dated readings beside it.

## Checks

```
curl -s https://content.arp.intuition.box/ | grep -o '"id":1155[^}]*'
```

Read 2026-12-23 17:04 UTC: `"id":1155,"name":"Intuition","ask":"?chain=1155","price":"free"`. The search readings are
task 214's (`docs/tasks/214-ids-on-1155.md`).

## Do not do in this task

- Restate the count of skill atoms on 1155: it was not measured again.
- Touch any other row, or any code.
