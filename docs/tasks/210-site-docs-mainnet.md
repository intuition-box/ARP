# Task 210 — The site's public docs after the switch to mainnet 1155

**Status:** done 2026-12-23, `task/210-site-docs-mainnet` (396b5e63, b0c61c61), verified on the second pass, post-mortem `.claude/learning/199-site-docs-mainnet.md`. Maxime, 2026-12-23: « oui, lance la révision des docs du site ».
**Evidence ladder:** skill column, declared tier. A reader told where a line is written (mainnet 1155) can find and
check it; nothing moves up a tier by the docs alone.
**Rules:** `claims.md`, `workflow.md`, `ui.md` (copy). Gates: `apps/web` tests and build (the docs are bundled).
**Required skills:** `arp-contributing`, `technical-writing`.

## Deliverables

1. Every page of `apps/web/public/docs/` but `x402-feed.md` (task 211, another session) that states where ARP writes, which sponsor answers, or what the default
   chain is, says what is true since ADR `0241` (2026-12-23): clients write on mainnet 1155 by default; the one hosted
   sponsor, `https://sponsor.arp.intuition.box`, serves 1155 alone with sends on; testnet 13579 is still read with
   `ARP_TARGET=testnet` and has no hosted sponsor.
2. What stays testnet-only is said so, not hidden: the hosted read-only MCP endpoint, `arp_file_category`, the
   ERC-8004 identity flow, the testnet x402 feed (a committed snapshot).
3. A history kept where a page gives one (a dated "before 0.0.17").

## Do not do in this task

- Change code, the CLI, the packaging, or any file outside `apps/web/public/docs/` and this task's records.
- Claim a figure not re-read, or that the hosted content server signs 1155 receipts (not checked).
- Publish anything.

## Check

```
grep -n -i "testnet" apps/web/public/docs/*.md
cd apps/web && bun run test && bun run build
```

## Found while revising (outside this task's files)

- `server.json`, the MCP Registry entry, still sets `ARP_TARGET` to `testnet` by default, described as "until the tester
  round ends". `install.md` says so, since it is what a registry client gets. Fixed on `dev` in b834c40e: the entry
  defaults to `mainnet`, `testnet` still a choice.
- On 1155 the client refuses an x402 line and a new `--domain` with `--parent` before signing
  (`writeAccountLine`, `apps/mcp/src/desktop/loop.ts`), although the hosted service accepts an x402 buyer's line there
  (ADR `0237`). With the 0.0.17 default, the flow on `try-x402.md` therefore writes nothing unless `ARP_TARGET=testnet`
  and a 13579 `ARP_SPONSOR` are set; the page now says so.
