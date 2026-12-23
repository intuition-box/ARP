# 201 — The clients' x402 paths on mainnet 1155

**Task:** `docs/tasks/212-x402-mainnet-clients.md`
**Completed:** 2026-12-23
**Commit:** `1b4cc78e` (branch `fix/x402-mainnet-clients`)
**Verifier verdict:** PASS

## What shipped

- `apps/hook/src/x402-at-pay.ts` — the pay-time feed follows `ARP_TARGET`: `x402-outcomes-1155.json` by default, testnet's copy with `ARP_TARGET=testnet`, none for an unreadable name; `ARP_X402_FEED` still overrides. Test and README.
- `apps/mcp/src/line.ts` — `checkedPayment` (the key-free payment checks, shared by both chains) and `buyerPaymentProblem` (one transfer from the key that pays the terms); `writeLineHere` on 1155 runs both before `agentFor()`, networks from `x402FeedNetworks('main')`.
- `apps/mcp/src/desktop/loop.ts` — `writeAccountLine` signs a buyer's paid request: payment label, redacted URL, terms, empty version and evidence. `payment-refused` and a new domain still refused.
- `apps/sponsor/src/routes/line.ts` — header comment matches the 1155 branch (buyer's paid line taken; agent line and refused payment not).
- `apps/web/public/docs/{x402-feed,try-x402,cli}.md`, `apps/cli/CHANGELOG.md` (Unreleased), `packaging/` regenerated, ADR `0243`.

## Surprises

- STATE row 210 listed `lines.md` as needing its refusal sentence changed by this task. Read 2026-12-23: its sentence names only the `--parent` refusal, which still holds, so nothing there went false.
- `arp share send` reaches the same `writeLineHere`, so the change also turned on paid lines at SessionEnd. The ADR records the retry: a call paid from another wallet is refused again at every SessionEnd.

## Decisions made

- **A paid line on 1155 is a buyer's, signed by the client key, which must be the payer.** The client checks this before asking the service. ADR: `.claude/choices/0243-a-paid-line-from-the-client-on-mainnet.md`.

## Rules touched

- `.claude/rules/security.md` — sufficient: line 53 already names `arp line` and `arp share send` signing on 1155 with a payment (ADR `0237`).
- `.claude/rules/claims.md` — sufficient. The docs say "after 0.0.17, which refuses it". Checked: `v0.0.17:apps/mcp/src/desktop/loop.ts:612` refuses, and `v0.0.17:apps/hook/src/x402-at-pay.ts:115` reads testnet's URL. npm's latest is 0.0.16, and no doc claims 0.0.17 is on npm.

## Suggestions for future tasks

- The 1155 branch of `writeLineHere` has no test, because it reads the chain from a module constant. Inject the chain if this branch grows.
- When a task turns on a client path, check `arp share send`: it calls the same `writeLineHere`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier: a paid x402 call on 1155 can now become a line backed by a Base payment the payer did not write by hand. It moves ARP up no tier today, because no paid line has been sent yet.
