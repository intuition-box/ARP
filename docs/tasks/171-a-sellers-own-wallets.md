# Task 171 — a seller's own wallets, read against an endpoint's payers

**Status:** complete 2026-12-18 on `task-169-x402-followups` (`b5274ffc`); `ui-reviewer` and `task-verifier` PASS, post-mortem `.claude/learning/160-a-sellers-own-wallets.md`. Follow-up 2 of task 167, on Maxime's go ("toute",
2026-12-18).
**ADR:** `0220`.
**Evidence ladder:** hire column (paid x402 calls), corroborated tier. A seller's published list of its own wallets is a
second party's statement about who the payers are, beside the payments; this shows it next to them. It does not move ARP
up the ladder today: no endpoint of a seller with a list is in the feed (2026-12-18), so every `declared` is `null`.
**Rules:** `code.md`, `claims.md` (the seller's word, cited to its URL and the day read; no verdict), `security.md` (a
third party's addresses shown; the sponsor asks no new host), `ui.md`, `portability.md`, `workflow.md`. Gates:
`packages/protocol`, `apps/sponsor`, `apps/web` (`tsc -b`, lint, test, `check:tokens`), `check:scripts`, `test:scripts`,
`apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Why

APIbase (whiteknightonhorse on dev.to, `usr-27`) publishes the wallets it pays its own endpoints from, so a reader can
subtract them: `https://apibase.pro/policy/test-wallets.json`. Phoenix found it on 2026-12-09 and said three listed
addresses never sent a transaction and two were never funded, and asked for first activity beside each: a listed wallet
with no activity is a label, not a payer. A payer on its seller's list is the seller's own traffic by the seller's word,
stronger than the funding link of task 167 and with no hop.

## What was built

1. `packages/protocol/src/x402-declared.ts`: `parseDeclaredWalletList` (a list whole or `null`), `declaredListFor` (a host
   and its subdomains), `declaredSummary` (counted payers and volume on the list, by label), `withDeclared`,
   `declaredWalletLists` (the catalogue file, a bad list throws).
2. `data/catalogue/x402-declared-wallets.json`: ARP's dated copy, APIbase's list version `2026-11-18.2`, 20 wallets, read
   2026-12-18, hosts `apibase.pro`; `scripts/build/build-declared-wallets.ts` refreshes it and writes nothing when a source
   fails.
3. The feed: each `by_endpoint` summary carries `declared`, or `null` where ARP knows no list for the host. Added field,
   schema stays 7, display only. The build script and the sponsoring service read the copy (the sponsor once at start; its
   Docker allowlist adds the file). ADR `0220` says why a copy and not a live read.
4. The web: "The seller's own wallets" card on `/x402?u=`, after the funding card: payers on the list (k of n), volume
   from the list, payers by label, wallets listed, the seller's list linked with the day read. No card when `null`.
5. Docs: `apps/web/public/docs/x402-feed.md` § The seller's own wallets, `apps/sponsor/README.md`, the build script header.
6. Both feeds rebuilt: `declared: null` on their one endpoint each.

## The list, measured (Phoenix's check)

`scripts/measure/declared-wallets.ts` fetches the list, keeps it whole in the output, and reads for each wallet its nonce,
its USDC balance and every USDC `Transfer` in and out on Base from block 2,797,221 (the first where USDC's address holds
code, by bisection of `eth_getCode`) to 72,012,083, at `https://base.gateway.tenderly.co` in 10,000-block calls
(`https://base-rpc.publicnode.com` serves logs only from about block 58,500,000, 2026-11-17, and asks for a token before).
Run 2026-12-18, `data/measurements/declared-wallets-2026-12-18T1155.json`:

- **4 of 20 never sent a transaction** (nonce 0) **and never sent USDC**: three `team-shop` wallets and one
  `integrator-shop-test`. A nonce counts what the wallet itself submitted: the heartbeat wallets show 2 to 17 against
  thousands of USDC transfers out, because an x402 payment is an authorisation someone else submits.
- **2 of 20 never received USDC**, two of those `team-shop` wallets, and those 2 have no activity at all.
- So Phoenix's "two never funded" is reproduced; his "three never sent a transaction" is four here, nine days later and
  by this script's reading (his method is not known).
- **16 of 20 sent USDC**, 120,364 transfers out between them; 8,331 transfers in.
- **18 of 20 were active before the day the list says they were listed** (first USDC transfer from 2026-03-18 on,
  listed from 2026-10-06). The list's date is when it was listed, not when the wallet began.
- 15 of the 16 wallets that sent USDC sent their first and their latest transfer to one address,
  `0x50EbDa9dA5dC19c302Ca059d7B9E06e264936480`; not named here.

None of these wallets is a payer in ARP's feed on 2026-12-18.

## Acceptance

1. Unit tests: `packages/protocol/test/x402-declared.test.ts` (parse, refusal of a half list, host match, summary,
   `withDeclared`, the feed, the committed catalogue), the route test in `apps/sponsor/test/service.test.ts`, two page tests
   in `apps/web/src/pages/X402EndpointPage.test.tsx`; the whole-summary expectations of the feed tests gain `declared`.
2. Gates green (above).
3. The measurement, committed with its script.

## Do not do in this task

No score, `SCORE_VERSION` or 3-wallet change; no verdict word; no live read of a seller's server by the feed or the
sponsor; no `declared` on `by_payee`; no first-activity field in the feed.
