# Task 211 — the x402 feed page, read against mainnet

**Status:** done 2026-12-23, `6dbcde15`, verified, post-mortem `.claude/learning/200-x402-feed-page-mainnet.md`. Maxime, 2026-12-23: « oui fais la relecture complète de x402-feed.md », after task 209
corrected the host and its post-mortem (198) listed the rest of the page.
**Evidence ladder:** hire column, observed tier. It says on which chain each x402 record, query and example stands,
and moves ARP up no tier: it changes what the site says, not what is recorded.
**Rules:** `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `apps/web/public/docs/x402-feed.md`, every chain-specific sentence against ADR `0241` and the code on `dev`:
   - the two files, one per chain: `x402-outcomes-1155.json` live from `sponsor.arp.intuition.box`, no record on
     2026-12-23; `x402-outcomes.json` testnet's committed copy, one record (OneSource, 2026-12-04);
   - the hook reads `x402-outcomes.json`, testnet's copy (`apps/hook/src/x402-at-pay.ts:48`);
   - `arp line` with a payment writes on testnet only; on 1155 it refuses (`apps/mcp/src/desktop/loop.ts`,
     `writeAccountLine`), and a paid line there is a buyer's;
   - the record example's request domain is version 6, chain 1155; `line_id` is on `trace.chain`;
   - the jq, `/x402/endpoint` and GraphQL examples name the chain they read, and their dated runs the chain they ran on;
   - refused attempts are testnet only; a buyer's line is written on 1155;
   - "as for every record in the feeds today" (a `null` `signed_request`) removed: the testnet record carries one.

## Do not do in this task

- Edit any other page under `apps/web/public/docs` (task 210 revises them).
- Change the hook's feed URL: code, and the hook's session's.

## Check

```
grep -n "13579\|testnet" apps/web/public/docs/x402-feed.md
jq -c '.records[] | {endpoint_canonical, sr: (.signed_request|type)}' apps/web/public/feeds/x402-outcomes.json
curl -s https://arp.intuition.box/feeds/x402-outcomes-1155.json | jq -c '{trace, n: (.records|length)}'
grep -n "X402_FEED_URL =" apps/hook/src/x402-at-pay.ts
grep -n "an x402 line is not written on mainnet yet" apps/mcp/src/desktop/loop.ts
```

Every `13579`/`testnet` hit names testnet on purpose. The testnet record's `signed_request` is an `object`; the mainnet
feed's trace is `eip155:1155`.
