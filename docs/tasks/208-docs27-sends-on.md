# Task 208 — `docs/27` says the hosted sponsor's mainnet sends are on

**Status:** done 2026-12-23 on `task/208-sends-on`, verified (`.claude/learning/197-docs27-sends-on.md`).
**Evidence ladder:** skill column, declared tier. A checklist brought up to date; it writes nothing and moves ARP up
no tier.

## Deliverables

1. `docs/27_THE_PASSAGE_TO_MAINNET.md` §1 row « Sponsor »: the sentence task 207 wrote, « the sends stay off until
   `SPONSOR_MAINNET_SENDS=on` is set », struck, with the dated reading that replaces it.

## Checks

```
curl -s -X POST https://sponsor.arp.intuition.box/line -H 'content-type: application/json' -d '{}'
curl -s https://sponsor.arp.intuition.box/ | grep -o '"chainId": *[0-9]*'
```

Read 2026-12-23 15:06 UTC: the first answers `"rule": "signature"`, `"status": "malformed"`, not 503 `mainnet-off`
(`apps/sponsor/src/chain-config.ts:132`); the second `"chainId": 1155`.

## Do not do in this task

- Say a line has been written on 1155: nothing was read that says so.
- Touch any other row, or any code.
