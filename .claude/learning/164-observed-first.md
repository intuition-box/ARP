# 164 — Observed first: the premise amended, and what the public x402 record already says, measured

**Task:** `docs/tasks/175-observed-first.md`
**Completed:** 2026-12-22
**Commit:** `dd07e68a`, fixes in `983c3cdd` (branch `task/175-observed-first`)
**Verifier verdict:** PASS (second pass; the first failed on one figure)

## What shipped

- `.claude/choices/0222-observed-first.md` — D1 and D2: the observed record shown first, lines on top; the mechanism unchanged.
- `docs/12_THE_IDEA.md`, `docs/30_THE_POSITIONING.md` — one dated amendment each, nothing removed.
- `scripts/measure/x402-observed.ts` — reads Coinbase's x402 discovery list (every page) and the Base USDC `Transfer` logs to its top payees. Read-only.
- `data/measurements/x402-observed-2026-12-22T1547.json` — the first run.
- `data/measurements/funnel-2026-12-22T1525.json`, `outside-lines-2026-12-22T1525.json` — the runs the ADR cites, committed on the second pass.

## Surprises

- A range was written from memory of nine of the ten rows: "19 to 495 each, and one a single wallet". It contradicted itself, and it reached the ADR and docs/12 while the task file had it right ("1 to 495").
- The ADR cited the funnel and outside-lines figures by script only. Their dated runs were uncommitted in the main checkout, so the figures in an append-only ADR could not have been re-derived.
- The list's call figures run 3.8 to 35 times the on-chain transfers per payee. The cause is unknown. One candidate cause the first draft missed: a resource that accepts several networks counts calls paid elsewhere.

## Decisions made

- **Observed first, lines on top** — what ARP shows before any line exists comes from records nobody wrote by hand. ADR: `.claude/choices/0222-observed-first.md`.
- **D2 is a measurement, not a feature** — no figure reaches `/x402/endpoint`, the feed, the hook or the site in this task.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 5 (grep the number, read every hit) and "commit the script, not the number" are what caught both defects.

## Suggestions for future tasks

- When stating a range from a measurement file, compute the min and max with a one-liner over the JSON instead of reading rows.
- An ADR that cites a dated run commits that run in the same task, and names it by file next to the figure.
- Before a later task surfaces these figures, check how many top resources accept more than one network. The JSON does not record it yet.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The hire column (paid x402 calls) at the observed tier, reached from Base USDC transfer logs and a third party's dated list: records nobody wrote by hand. It moves ARP up in what it can know about an endpoint before any line exists, and moves no order.
