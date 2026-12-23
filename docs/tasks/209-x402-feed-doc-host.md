# Task 209 — the x402 feed page names the sponsor that serves it

**Status:** done 2026-12-23, commit `ce02ea71`, verified, post-mortem `.claude/learning/198-x402-feed-doc-host.md`. Maxime, 2026-12-23: « corrige la page x402-feed.md ».
**Evidence ladder:** hire column, observed tier. It corrects where a reader fetches the 1155 x402 feed, and moves ARP
up no tier: it changes what the site says, not what is recorded.
**Rules:** `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/web/public/docs/x402-feed.md`: the 1155 feed is served by `https://sponsor.arp.intuition.box`, which serves
   1155 alone (ADR `0241`); testnet's feed is the committed copy, with no hosted service behind it. The planned
   `sponsor-mainnet.arp.intuition.box` (ADR `0237`), never deployed and deleted on Coolify on 2026-12-23, is no longer
   named. Post-mortem 194 listed this page as a follow-up.

## Do not do in this task

- Rewrite ADRs or post-mortems that name `sponsor-mainnet`: they are the record.
- Touch `nginx.conf`, which already forwards `/feeds/x402-outcomes-1155.json` to `sponsor.arp.intuition.box`.

## Check

```
grep -rn "sponsor-mainnet" apps/web/public apps/web/src apps/web/nginx.conf apps/web/DEPLOY.md README.md
grep -n "x402-outcomes" apps/web/nginx.conf
```

The first prints nothing; the second shows `/feeds/x402-outcomes-1155.json` forwarded to `sponsor.arp.intuition.box`
and no forward for `/feeds/x402-outcomes.json`.
