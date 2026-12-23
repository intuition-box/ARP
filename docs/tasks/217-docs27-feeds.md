# Task 217 — `docs/27` says which feeds have a 1155 build

**Status:** done 2026-12-23 on `task/217-docs27-feeds`, verified (`.claude/learning/206-docs27-feeds.md`).
**Evidence ladder:** skill column, declared tier. The checklist is brought up to date. The task writes nothing and moves
ARP up no tier.

## Deliverables

1. `docs/27_THE_PASSAGE_TO_MAINNET.md` §1, the « Feed for aggregators » row: the stale « absent » is struck, and the
   row names the two 1155 feeds, their build times and whether each is served.
2. `docs/27` §3, row 7: what the feeds already meet, and what is still missing.

## Checks

```
curl -s https://sponsor.arp.intuition.box/feeds/x402-outcomes.json | jq '{schema, trace, n: (.records | length)}'
for f in x402-outcomes-1155 skill-lines-1155; do echo "$f $(curl -s -o /dev/null -w '%{http_code}' https://arp.intuition.box/feeds/$f.json)"; done
python3 -c "import json;[print(f,(d:=json.load(open(f'apps/web/public/feeds/{f}.json')))['generated_at'],len(d.get('records',d.get('skills',[])))) for f in ['x402-outcomes-1155','skill-lines-1155']]"
```

Read 2026-12-23 at about 17:46 UTC (the sponsor's `generated_at` said 17:46:21Z; this machine's clock ran some minutes behind): the sponsor's feed `arp.x402-outcomes/7`, `eip155:1155`, 0 records; `x402-outcomes-1155 200` and `skill-lines-1155 404` (`main` is at `4cd63cb5`, without task
216). The files: `x402-outcomes-1155` 2026-12-23T12:32:44Z with 0 records, and `skill-lines-1155` 2026-12-23T17:24:06Z
with 0 skills. Row 7's field claims come from the keys of `skills[]`, `lines[]` and `records[]` in the committed files.

## Do not do in this task

- Rebuild a feed or change any code.
- Touch any other row.
