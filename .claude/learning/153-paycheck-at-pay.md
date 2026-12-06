# 153 — PayCheck's grade at pay time, as a named source beside ARP's counts

**Task:** `docs/tasks/164-paycheck-at-pay.md`
**Completed:** 2026-12-06
**Commit:** `380689b9` (branch `task/164-paycheck-at-pay`)
**Verifier verdict:** PASS (second run. The first failed on three items: the live run had no committed script; no test had the feed answering while PayCheck failed; a malformed `ARP_PAYCHECK` threw)

## What shipped

- `packages/protocol/src/paycheck.ts` — pure: PayCheck's canonical URL, SHA-256 key, 3-char prefix, range parse, match, the four rules (avoid, network, payee seen or declared, price +2%), the attributed sentence, the notice.
- `apps/hook/src/paycheck.ts` — the range read: 1.5 s, at most 3 URLs, 5-min per-prefix cache in `~/.arp/paycheck-ranges.json` (failures cached too), `ARP_PAYCHECK=off`, notice once at `SessionStart`.
- `apps/hook/src/x402-at-pay.ts`, `published.ts`, `hook.ts` — PayCheck in parallel with the feed read, its own block after ARP's, inside the 3 s bound.
- `apps/cli/src/install/commands.ts` — `arp init` prints the user's notice once and marks it.
- `scripts/measure/paycheck-live.ts` → `data/measurements/paycheck-live-2026-12-06T1355.json` — one live `GET /v1/range/cb5`, and the script exits non-zero if anything other than a 3-character prefix is sent. Re-run by the verifier: `onlyPrefixSent: true`.
- ADR `0216` (amends `0209`), docs `x402-feed.md`, `local-memory.md`, `what-arp-publishes.md`, `install.md`, `docs/22`, hook README, CHANGELOG 0.0.12.

## Surprises

- The live API differed from the brief in four places (a network rule, a 2% price tolerance, the payee rule per network plus `declaredPayTo`, extra fields). The task file records them, and the live API won.
- The first live record was produced by an uncommitted script. Post-mortem 145 had the same failure with a latency figure, the same week.
- A malformed env origin threw before either read. That cost ARP's own sentence, not only PayCheck's. The fix is the same pattern as `feedUrlOf`.

## Decisions made

- **PayCheck's canonical form, not ARP's, for this lookup only** — both sides must hash the same string. ADR `0216` §2.
- **Cache a failed prefix 5 minutes** — keeps under PayCheck's 60/min without retry storms. ADR `0216` §6.
- **Of several 402 offers, compare the first that fires a rule** — a mismatch is never hidden. ADR `0216` §4.
- The user's three decisions (exact notice, link always shown, shown beside ARP's records) are in the task file.

## Rules touched

- `.claude/rules/claims.md` — sufficient; "commit the script, not the number" caught the live run again.
- `.claude/rules/code.md` — sufficient (validate at boundaries: env origin).
- `.claude/rules/security.md` — sufficient; no new signature site (nothing signed or verified).

## Suggestions for future tasks

- A live third-party measurement starts as a script under `scripts/measure/` that asserts the privacy property it claims. Write the script first, then cite its output.
- When a second source joins an existing hook output, test the failure of the new source with the old source answering, and assert the output equals the old-only output.
- Any env value parsed with `new URL` in the hook must fall back, never throw: the route's catch drops every sentence.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (a paid x402 call), and it moves ARP up no tier: PayCheck's grade is a third party's observation, unsigned in the range answer, shown to the agent beside ARP's feed and never written into ARP's records, counts or score. It is a deliberate side channel while ARP's hire column holds one observed record (task file, Why §5).
