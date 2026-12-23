# Task 207 — `docs/27` says where the hook, the installer and the sponsor stand after task 205

**Status:** done 2026-12-23 on `task/207-docs27-current`, verified (`.claude/learning/196-docs27-after-205.md`).
**Evidence ladder:** skill column, declared tier. A checklist brought up to date; it writes nothing and moves ARP up
no tier.

## Deliverables

1. `docs/27_THE_PASSAGE_TO_MAINNET.md` §1, rows « Hook and install » and « Sponsor »: what tasks 205 and 206 changed,
   each fact cited to a file and a line, the old wording struck through.
2. §3 row 3: the sentence « the installer and the default target are not ported » struck, with what task 205 did.

## Checks

```
grep -n "ARP_TARGET=testnet\|SPONSOR_CHAIN_ID = 13579\|not ported" docs/27_THE_PASSAGE_TO_MAINNET.md
```

Every hit is struck through or names the date it stopped being true.

## Do not do in this task

- Say the sponsor's sends are on: `SPONSOR_MAINNET_SENDS` is the user's to set, and nothing in the repo records it set.
- Say the content server is redeployed: nothing in the repo records it.
- Touch any other row, or any code.
