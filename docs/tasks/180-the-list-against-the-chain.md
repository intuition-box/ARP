# Task 180 — the x402 list against the chain

**Status:** complete 2026-12-22 on `task/180-list-vs-chain` (`1998918a`, `9adc5bdb`); `task-verifier` FAIL on the first
round (an uncited specification, ten payees generalised to the list, three wordings), all fixed, PASS on the second;
post-mortem `.claude/learning/169-the-list-against-the-chain.md`. Maxime's « ok continue » on the open question left by
task 175: why Coinbase's x402 list counts 3.8 to 35 times the transfers seen on chain.
**Evidence ladder:** hire column, observed tier. It says what one observed source measures and what it does not, so a
reader weighs the list's figures for what they are. It moves no order.
**Rules:** `claims.md`, `code.md`, `workflow.md`, `portability.md` (Base mainnet reads, no transaction). Gate:
`check:scripts` (the script is in `scripts/`, outside every other gate).
**Required skills:** `arp-contributing`.

## What changed

- `scripts/measure/x402-observed.ts`: per payee, the schemes and networks its resources accept, the prices they ask it,
  the mean transfer on chain, the list's calls per transfer and its payers per chain payer.
- `data/measurements/x402-observed-2026-12-22T1857.json`: one run, 2026-12-22 18:57 UTC, blocks 72,582,102 to
  73,878,102, 52,483 resources listed.
- `.claude/choices/0222-observed-first.md`: a dated amendment with the result.
- `apps/web/public/docs/x402-feed.md`: one sentence after the 3.8-to-35 figure.

## Result

For the ten payees, batching and another network are ruled out by measurement (one of the ten also accepts Solana) and
other USDC by reasoning; two of the three single-price payees have a mean transfer equal to their price, the third a
lower one. For those ten, the list's calls are not payments settled on Base and its payers are not wallets seen paying
there; what it counts is not stated by Coinbase. Details and figures: ADR `0222`, amendment.

## Not done, on purpose

No cause is asserted for the gap. Nothing on the site's cards or in the sponsor changes. The earlier sentences (« the
list does not say how it counts », « 3.8 to 35 » for the 15:47 run) stay: they remain true.
