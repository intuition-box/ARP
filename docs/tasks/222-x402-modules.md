# Task 222 — The x402 group: what the feed and the observed read need, as modules

**Status:** done 2026-12-30 on `task/222-x402-modules`, verified (`.claude/learning/211-x402-modules.md`).
**Evidence ladder:** hire column (paid x402 calls), observed tier. It does not move ARP up. It puts the readers the
observed work needs where the sponsoring service can call them, under tests.

## Why

Group 1 of `docs/tasks/221` (ADR `0249`). `scripts/build/build-x402-feed.ts` builds three served feeds, and it held
four pieces of logic of its own:
- which deployment each feed reads;
- an agent's keys in ARP's registry;
- the sponsoring service's kept requests;
- an endpoint's `402`.

`scripts/build/build-declared-wallets.ts` held the refresh of the sellers' wallet lists.
`scripts/measure/x402-observed.ts` read Base's `Transfer` logs with a reader of its own, beside the sponsor's
`readX402ChainObserved`.

## Deliverables

1. `packages/protocol/src/arp/x402-feed-deployment.ts`: `x402FeedDeployment` (the three feeds' deployments, from the
   records passed in) and `x402FeedPath`. It names chains, so it is under `src/arp/`.
2. `packages/protocol/src/x402-feed-sources.ts`, no chain named:
   - `agentRegistryReads` and `erc8004AgentKeys`;
   - `sponsorLineRequests`;
   - `x402OffersOfEndpoint`.
3. `packages/protocol/src/x402-declared.ts`: `refreshDeclaredWalletLists`.
4. `readX402ChainObserved` takes an optional `head`, so payees read in turn share one window.
5. The three scripts are reduced to wrappers. The two builders read arguments and write files. The measurement still
   reads Coinbase's list itself, because no module reads its quality figures, and it reads the chain through
   `readX402ChainObserved`, with no cap on calls.
6. Tests:
   - `x402-feed-sources.test.ts` and `x402-feed-deployment.test.ts`, new. `agentRegistryReads` is tested against a
     local JSON-RPC server, as `x402FundingReads` is;
   - a `refreshDeclaredWalletLists` block in `x402-declared.test.ts`;
   - a `head` test in `x402-observed.test.ts`.

## Checks

The three feeds were built before and after the change, at about 15:00 and 15:05 UTC on 2026-12-30:

```
bun run scripts/build/build-x402-feed.ts --out <dir>/main.json
bun run scripts/build/build-x402-feed.ts --mainnet --out <dir>/1155.json
ARP_X402_RPC_84532=https://base-sepolia.gateway.tenderly.co ARP_X402_LOGS_RPC_84532=https://base-sepolia.gateway.tenderly.co \
  bun run scripts/build/build-x402-feed.ts --test --out <dir>/test.json
```

Each pair is identical once its read times are set aside (`generated_at`, `offers_read_at`): 1 record on the main
feed, 0 on 1155, 1 on the test feed.

`bun run scripts/measure/x402-observed.ts --top 2 --days 1` ran on the new reader, over blocks 77,222,703 to
77,265,903. Its file was deleted: a trial run, not a measurement.

Two differences in the measurement, read by `intuition-integrator`, neither changing a figure:
- Its RPC client is `x402FundingReads`'s, which retries 3 times with viem's delay, where it used its own client with
  4 retries 2 s apart. A long run against PublicNode stops a little sooner on a rate limit.
- The shared reader halves a range on more providers' "too many results" wordings than "exceeds max results", so
  it reads ranges the old reader failed on.

`build-declared-wallets.ts` was not run, because a run rewrites `data/catalogue/x402-declared-wallets.json` with
today's date. Its logic is covered by the new tests.

Gates:
- `packages/protocol`: lint, and test 2000 (2,004 with 4 skipped), after the `agentRegistryReads` tests the
  verifier asked for. `intuition-source.test.ts` once timed out at 5 s under load; it passes alone (33).
  `intuition-integrator` read 98.7% lines and 92.19% branches.
- `apps/sponsor`: 337.
- `check:scripts`, and `test:scripts` 58.
- `apps/cli`: bun test 130, `check:node`, and `packages --check`. `arp.js` gains 115 lines, because the index exports
  the new modules.
- `apps/hook`: 260.
- `apps/web` `tsc -b` and `apps/mcp` `tsc --noEmit`.

## Not done here, and why

- **`demo/x402-fake-seller.ts` and its Dockerfile.** The hosted demo seller runs from
  `scripts/demo/x402-seller.Dockerfile`. Moving it to `apps/seller` changes the path Coolify builds from, which only
  the user can change. The user decides.

## Do not do in this task

- Change a feed's output.
- Start the observed work (30 days, other networks, the advance read, the feed's observed part, the list's column).
  That is the next tasks.

## Next

Group 2 of `docs/tasks/221`, the lines and usage feeds: task 223.
