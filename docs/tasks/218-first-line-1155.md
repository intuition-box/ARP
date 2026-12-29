# Task 218: the first line on 1155, and the feed that shows it

**Status:** done 2026-12-29 on `task/218-first-line-1155`, verified (`.claude/learning/207-first-line-1155.md`, ADR `0248`).
**Evidence ladder:** skill column, declared tier. This is the first declaration on mainnet 1155, from a wallet that
signed it, so ARP's skill column goes from none to one declaration on mainnet.

## What was done

1. On 2026-12-29, with the user's go in session (« oui go pour la ligne avec arp line »), I found
   `plannotator/write-better` through `arp_pulse` on 1155, using the published 0.0.18 and `ARP_TARGET=mainnet`. Its
   three skills.sh audits pass, and its files ask for no key or script. I read its SKILL.md at its source and used it
   to rewrite `apps/web/public/docs/skill-lines-feed.md` « Where it is ».
2. I wrote the line with `arp line --tool "https://github.com/plannotator/write-better?skill=write-better" --outcome worked`,
   using a client key of its own, address `0x28D99C806850024a753E9604554D5279f1baF284`. The key was never read into
   this session. It signs only an EIP-712 request, and the hosted sponsor wrote and paid. Edge
   `0xff469da3e582e2e6cf5e2a0f2ac1ef9cea3b61d6ff71b5492c57f1f2fc2725c4`, level
   `0xe91748525691312e06d4dc292ca0b403e52ae3962a8410742fc30c720c6d90e7`, 5 transactions. The sponsor first
   refused with a GitHub 401. The user replaced its `GITHUB_TOKEN` on Coolify.
3. I rebuilt `apps/web/public/feeds/skill-lines-1155.json` on top of task 219: 1 skill, 1 line, 0 skipped.
4. `docs/27` row 26 and the `docs/34` feeds table now describe the 1155 feed as it is, and say who wrote the line.
5. ADR `0248`: the line is not `arp_test` and counts as an outside wallet. This was the user's decision, and every count of it names ARP's agent.

## Checks

```
bun run scripts/build/build-skill-lines-feed.ts --mainnet          # 1 skills, 1 lines (1 not ARP's tests), 0 skipped
ARP_TARGET=mainnet npx @arp-protocol/cli@0.0.18 check "https://github.com/plannotator/write-better?skill=write-better"
curl -s "https://sponsor.arp.intuition.box/line-request?line=0xe91748525691312e06d4dc292ca0b403e52ae3962a8410742fc30c720c6d90e7"
```

`arp check` on 0.0.18 still says « 2 wallets wrote worked ». The fix is task 219, which reaches the CLI only with the
next release.

## Do not do in this task

- Write another line, or a line about a skill that was not used.
- Mark this line `arp_test`: it records a real use.
