# Task 194 — `/line` opens on mainnet 1155: a line about the signer's account, backed by its signature

**Status:** complete 2026-12-23 on `task/194-line-on-mainnet`; `intuition-integrator` pass with notes (a second deposit on levels the service created, fixed); `task-verifier` FAIL once (ADR 0230 not marked amended, a wrong line range), PASS on the second round; post-mortem `.claude/learning/183-line-on-mainnet.md`. Maxime, 2026-12-23: « oui go pour ouvrir /line sur
mainnet », after deciding against a pre-published catalogue.
**Evidence ladder:** skill column, declared tier. A line is the writer's declared word about a skill; this makes that
tier reachable on mainnet. Nothing is sent, so it moves ARP up no tier today.
**Rules:** `code.md`, `portability.md`, `security.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and
test; `apps/sponsor` lint and test; `apps/mcp` lint and test; `apps/web` `tsc -b`, lint, test, `check:tokens`; `check:scripts`; `apps/cli` test, `check:node`,
`packages --check`.
**Required skills:** `arp-contributing`, `intuition`.

## Deliverables

1. `apps/sponsor/src/routes/line.ts`: on 1155, a line with no agent and no payment, about
   `caip10:eip155:1155:<signer>`, positions in the service's name; agent and x402 lines 403 `chain`.
   `MAINNET_ROUTES` holds `/line`.
2. `apps/sponsor/src/line-requests.ts`: `keepAccount` / `getAccount`; `GET /line-request?line=` serves them.
3. `packages/protocol/src/sponsor/line.ts`: `verifyLineRequest(…, {unpaidAccount})`.
4. `packages/protocol/src/pulse-usage.ts`: a payer-written edge on a `caip10:` account counts as the account's,
   when the caller passes `accountOf` (`arp_pulse`, the site's skill page; not the hook, which imports no dependency).
5. `.claude/rules/security.md` row for the mainnet sponsor; ADR `0232`; README, DEPLOY, `docs/27`; CHANGELOG.

## Do not do in this task

- Send anything on 1155, or set `SPONSOR_MAINNET_SENDS=on`.
- Port a client to 1155, open x402 or agent lines there, write a domain tree there.
- Touch the version, `package.json` or `server.json`.

## Check

```
cd apps/sponsor && bun run test
cd packages/protocol && bunx vitest run test/pulse-usage.test.ts test/sponsor-line.test.ts
```

Which line words exist on 1155, read 2026-12-23 with `multiVaultReads(…).termExists(atomId(stringToHex(label)))`:
`because` and `with` exist; `has outcome`, `worked`, `failed`, `needs`, `has evidence`, `missing-key`,
`missing-program`, `wrong-output`, `no-delivery` do not.
