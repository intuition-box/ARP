# 211 — The x402 group: what the feed and the observed read need, as modules

**Task:** `docs/tasks/222-x402-modules.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/222-x402-modules`)
**Verifier verdict:** PASS (second pass; the first failed on an untested `agentRegistryReads`)

## What shipped

- `packages/protocol/src/arp/x402-feed-deployment.ts` — `x402FeedDeployment`, `x402FeedPath`: which record each of the three feeds reads; under `src/arp/` because it names chains
- `packages/protocol/src/x402-feed-sources.ts` — `agentRegistryReads`, `erc8004AgentKeys`, `sponsorLineRequests`, `x402OffersOfEndpoint`, no chain named
- `packages/protocol/src/x402-declared.ts` — `refreshDeclaredWalletLists`
- `packages/protocol/src/x402-observed.ts` — `readX402ChainObserved` takes an optional `head`
- `scripts/build/build-x402-feed.ts`, `scripts/build/build-declared-wallets.ts`, `scripts/measure/x402-observed.ts` — wrappers
- tests: `x402-feed-sources.test.ts`, `x402-feed-deployment.test.ts` (new), blocks in `x402-declared.test.ts`, `x402-observed.test.ts`

## Surprises

- The measurement's own log reader was replaced by the sponsor's: 3 retries instead of 4, and more "too many results" wordings halved. No figure changes (intuition-integrator).
- `intuition-source.test.ts` times out at 5 s under full-suite load; it passes alone. Untouched by this task.

## Decisions made

- **Records passed in, not imported** — `x402FeedDeployment` takes the deployment records as arguments so the package imports no data file. No ADR; follows ADR `0249`.
- **Demo seller not moved** — its Coolify build path is the user's to change.

## Rules touched

- `.claude/rules/code.md` — sufficient; "every public function has a unit test" caught a thin viem wrapper left untested on the first pass.
- `.claude/rules/portability.md` — sufficient.

## Suggestions for future tasks

- A moved RPC wrapper gets the local JSON-RPC server test its siblings have (`x402FundingReads`), in the same commit.
- Groups 2 to 5 of ADR `0249`: build the affected feeds before and after, and compare them with read timestamps excluded, as this task did.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier; it does not move ARP up, because it moves the readers the observed work needs into the package under tests and ships no new record.
