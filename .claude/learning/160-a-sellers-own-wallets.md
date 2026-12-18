# 160 — a seller's own wallets, read against an endpoint's payers

**Task:** `docs/tasks/171-a-sellers-own-wallets.md`
**Completed:** 2026-12-18
**Commit:** `b5274ffc` on `task-169-x402-followups`
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/x402-declared.ts` — parse a seller's list whole or not at all, match host and subdomains, count an endpoint's counted payers and volume on it, by label.
- `data/catalogue/x402-declared-wallets.json` + `scripts/build/build-declared-wallets.ts` — ARP's dated copy of APIbase's list (version `2026-11-18.2`, 20 wallets, read 2026-12-18); the refresh writes nothing if a source fails.
- `packages/protocol/src/x402-feed.ts` — `declared` on each `by_endpoint` summary, `null` where no list is known; schema stays 7; note extended.
- `apps/sponsor` — reads the copy once at start (JSON import), Docker allowlist adds the file; no new outbound host.
- `apps/web` — `DeclaredCard` on `/x402?u=`, absent when `null`; `declaredOf` reads the field.
- `scripts/measure/declared-wallets.ts` → `data/measurements/declared-wallets-2026-12-18T1155.json`, the list kept whole beside each wallet's Base USDC history.

## Surprises

- A nonce undercounts an x402 payer: the heartbeat wallets show nonces of 2 to 17 against thousands of USDC transfers out, because the payment is an authorisation someone else submits. "Never sent a transaction" is not "never paid".
- 18 of 20 listed wallets were active before their `listed_since`; the list's date is when it was listed, not when the wallet began.
- publicnode serves Base logs only from about block 58,500,000; the full-history read needed Tenderly's public gateway at 10,000-block spans.

## Decisions made

- **A dated copy, not a live read** — the feed and the sponsor ask no seller; `read_at` says which day's list a figure counts against. ADR: `.claude/choices/0220-a-sellers-own-wallets-are-read-from-a-dated-copy.md`.
- **By endpoint only, `null` is no list** — `by_payee` carries none (a payee can serve several sellers); no card rather than a zero.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Every figure in the task file re-derived from the committed measurement (4 nonce-0, 2 never received, 16 sent, 120,364 out, 8,331 in, 18 before listed, 15 to one address). Phoenix's own counts carry no committed source, as with task 167's commenters; the task says his method is not known.
- `.claude/rules/security.md` — sufficient; the card shows labels and counts, the seller's link is https-only, the sponsor reads a bundled file.

## Suggestions for future tasks

- When a third party's figures are reproduced, commit the comment's URL beside the measurement so the comparison is checkable.
- The card only shows once an APIbase endpoint enters the feed; recheck the shape against a real record then.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, corroborated tier: it sets a seller's own statement of which payers are its traffic beside the 3-wallet floor, and does not move ARP up today because no endpoint of a seller with a list is in the feed, so every `declared` is `null`.
