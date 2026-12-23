# 183 — `/line` opens on mainnet 1155: a line about the signer's account, backed by its signature

**Task:** `docs/tasks/194-line-on-mainnet.md`
**Completed:** 2026-12-23
**Commit:** 1f3db0ac, 680248fe, 22266380 (on `task/194-line-on-mainnet`, from `origin/dev` c075b321)
**Verifier verdict:** PASS (round 2; round 1 failed on two doc sites, below)

## What shipped

- `apps/sponsor/src/routes/line.ts`: on 1155, a line with no agent and no payment about `caip10:eip155:1155:<signer>`, positions in the service's name; agent, x402 and refused-payment lines 403 `chain`.
- `apps/sponsor/src/chain-config.ts`: `MAINNET_ROUTES` holds `/list-tool` and `/line`.
- `apps/sponsor/src/line-requests.ts`: `keepAccount` / `getAccount`, served at `GET /line-request?line=<outcome level>`.
- `packages/protocol/src/sponsor/line.ts`: `verifyLineRequest(…, {unpaidAccount})`, typed data unchanged (v6).
- `packages/protocol/src/pulse-usage.ts`: `speaksFor` / `accountOf`, so a payer-written edge on a checksummed `caip10:` subject counts as that account's. Wired in `apps/mcp` and `apps/web`, not in the hook.
- `.claude/rules/security.md` 1155 row, ADR `0232`, ADR `0230` item 2 marked amended, README, DEPLOY, `docs/27`, CHANGELOG.

## Surprises

- The buyer path from ADR `0215` deposited a second time on levels it had just created, because creating a term already gives the creator its shares. The `intuition-integrator` caught it and 680248fe fixed it: buyer and account lines skip levels that do not exist yet. The testnet buyer test now expects no deposits.
- A first version imported viem into the hook via `pulse-usage.ts`. The CLI's "packaged hook imports no dependency" test caught it, and `accountOf` became a parameter instead of an import.
- Round 1 failed on claims check 5. ADR `0230` item 2 ("skill listings only") was not marked amended, and ADR 0232's line range ("six and twenty") was off at both ends against its own costs: it is 5 to 22.

## Decisions made

- **On 1155 a line is about the signer's `caip10:` account, positions are the service's, the signed request is the proof.** ADR: `.claude/choices/0232-on-mainnet-a-line-is-the-signers-account-and-its-signature-backs-it.md` (amends `0230` item 2).
- **A pre-published catalogue on 1155 was rejected by the user.** A skill gets its atom when a line needs it.

## Rules touched

- `.claude/rules/security.md`: 1155 sponsoring row extended to name the line. Sufficient.
- `.claude/rules/claims.md`: check 5 applied as written. An amended ADR needs its own Status mark, not just the new ADR.

## Suggestions for future tasks

- When a new ADR amends an item of an older one, mark the older one in the same commit (Status line plus strike-through), as ADR `0228` does.
- Derive "N lines a day" ranges from the ADR's own cost list, both ends, before writing them.
- ADR 0232's Consequences list carries known follow-ups: `Account` vs `caip10` atoms, griefing by a pre-created `uses` edge, label-based `accountOf`, readers still bound to 13579. The client port to 1155 must add the 1155 sponsor wallet to the payer list.
- `keepAccount` runs before the sends. If a send reverts, a request stays kept for a level that was never created: harmless, but revisit when the readers are ported.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

It serves the skill column at the declared tier: it makes a writer's declared line reachable on mainnet. It moves ARP up no tier today, because nothing is sent on 1155 and no reader reads that chain yet.
