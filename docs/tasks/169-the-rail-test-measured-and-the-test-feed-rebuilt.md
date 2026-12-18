# Task 169 — the rail test measured against one hour of Base, and the test feed rebuilt

**Status:** complete 2026-12-18 on `task-169-x402-followups` (`3310f571`, `08ae6815`); `ui-reviewer` and `task-verifier` PASS (second round), post-mortem `.claude/learning/159-the-rail-test-measured-and-the-test-feed-rebuilt.md`. Follow-ups 4 and 5 of task 167, on Maxime's go
("toute", 2026-12-18).
**Evidence ladder:** hire column (paid x402 calls), corroborated tier. It measures how far one rule of the funding block
(ADR `0218`, rule 7) can be trusted and corrects what four sites said of it; the test feed gains the fields the main feed
already had. It does not move ARP up the ladder: it keeps a corroborated-tier display from overstating.
**Rules:** `code.md`, `claims.md` (never a verdict about a sender; cite each name to the page that shows it), `ui.md`
(two `Hint` definitions), `workflow.md`. Gates: `apps/web` (`tsc -b`, lint, test, `check:tokens`), `check:scripts`,
`test:scripts`, `packages/protocol` test (a comment changed).
**Required skills:** `arp-contributing`.

## 1. The rail test, measured (follow-up 4)

Rule 7 calls a funder a rail when it sent USDC to `RAIL_MIN_DESTINATIONS` (50) distinct addresses in the hour before its
transfer to the payer, and four sites said what that catches: "an exchange, a bridge, a pool"
(`packages/protocol/src/x402-funding.ts` rule 7, `apps/web/public/docs/x402-feed.md` rule 7), "an exchange or bridge is
left out" and "such as an exchange" (the two `Hint` definitions in `apps/web/src/components/x402/X402Parts.tsx`). Task
167 checked five Coinbase-tagged wallets and found they send no USDC on Base, which says nothing about the threshold.

`scripts/measure/rail-threshold.ts` reads every USDC `Transfer` log on Base in the hour ending at the head and counts each
sender's distinct destinations. Run 2026-12-18, `data/measurements/rail-threshold-2026-12-18T1104.json`:

- blocks 72,007,614 to 72,009,413 (1,800), 16,196 transfer logs, 3,357 senders, read at `https://base-rpc.publicnode.com`
  in 50-block calls (blocks 72,008,000 to 72,008,049 checked by hand against `https://base.gateway.tenderly.co` the
  same day: the same count at both, so the reader is not truncated; not committed);
- distinct destinations per sender: 1 for 2,681; 2–4 for 466; 5–9 for 108; 10–24 for 74; 25–49 for 16; 50–99 for 9;
  100–249 for 3; none above;
- so **12 senders are rails** by the test.

The 28 senders at 25 or more were named from their basescan.org pages, read 2026-12-18 and committed with the source and
which names were read verbatim in `data/measurements/rail-threshold-labels-2026-12-18.json`; `--join` prints the run
with the names (`bun run scripts/measure/rail-threshold.ts --join data/measurements/rail-threshold-2026-12-18T1104.json
--labels data/measurements/rail-threshold-labels-2026-12-18.json`):

| destinations | basescan name, or verified contract name in parentheses | rail |
| --- | --- | --- |
| 147, 130 | (SafeProxy), (SafeProxy) | yes |
| 122, 79 | an EOA; an EOA delegated by EIP-7702 | yes |
| 80 | Uniswap V4: Pool Manager | yes |
| 75, 68 | (OwnedProxy); an unverified contract | yes |
| 63, 62, 59, 59, 56 | (MetricOmmPool), (UniswapV3Pool), (PancakeV3Pool), (UniswapV3Pool), (CLPool) | yes |
| 49 | KyberSwap: Aggregation Executor Proxy | no |
| 44 | (BaseSettler) | no |
| 40 | Fake_Phishing3124990 (basescan's phishing flag) | no |
| 34 | Relay: Solver | no |
| 33 | (HotWallet) | no |
| 29 | Market Maker | no |

and ten more pools and unverified contracts between 25 and 37.

**What it shows.** The test splits fan-out as built, and fan-out is not a kind of sender. In this hour its 12 rails were six
liquidity pools, two Safe multisigs, a proxy named OwnedProxy, an unverified contract and two externally owned accounts
(one delegated by EIP-7702); it missed a bridge solver, an aggregator's executor and a contract named HotWallet, and no wallet basescan
tags as an exchange sent USDC to 25 or more addresses. So "an exchange, a bridge" was not shown, and a payer funded by a
bridge solver can still be counted as sharing that funder with others. One hour, one chain: the interval on any rate drawn
from 12 senders is wide, and the result is quoted as counts.

**What changed.** The four sites now say what the test catches and cite the run; `RAIL_MIN_DESTINATIONS` is unchanged.
Lowering it to 30 would catch the solver and the hot wallet and also the phishing contract and a market maker; that is
Maxime's decision, and Felix's, to whom the table is for.

## 2. The test feed, rebuilt (follow-up 5)

`https://sepolia.base.org` and `https://base-sepolia-rpc.publicnode.com` answered "pruned history unavailable: requested
57399775, earliest available 59500000" on 2026-12-18, and the test feed's payment is older.
`https://base-sepolia.gateway.tenderly.co` returned its receipt, so the feed was rebuilt with
`ARP_SPONSOR=https://sponsor.arp.intuition.box ARP_X402_RPC_84532=… ARP_X402_LOGS_RPC_84532=…` set to it:
`apps/web/public/feeds/x402-outcomes-test.json`, 1 record, 0 refused, 3 skipped (the same three as on 2026-12-05). The
diff adds only what tasks 163 and 167 added since: `backed_by`, `funding` (one payer, one funder `0xFaEc…3391`, not the
payee, not a rail), `funding_unread`, `coverage` and the note's last two sentences. Task 170 rebuilt it again on the same
day with its `offers`, through the same gateway, and its note on those RPCs in the build script's header is the one kept.

## Do not do in this task

No change to `RAIL_MIN_DESTINATIONS`, the window, the score or the schema. No verdict word about any named sender.
