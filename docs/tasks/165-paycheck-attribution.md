# Task 165 — Lumière PayCheck named where people look: a docs section and the install notice

**Status:** complete 2026-12-09 on `dev`, `task-verifier` PASS (second round), post-mortem `.claude/learning/154-paycheck-attribution.md`. Brief from Maxime after Lumière PayCheck's mail of 2026-12-09 ("Paid x402 calls that return nothing"), which he accepted the same day.
**ADR:** none. No behaviour changes: one string the person reads, one docs section moved, and heading anchors that drop accents.
**Rules:** `code.md`, `claims.md` (what ARP says PayCheck is), `workflow.md`. Gates: `packages/protocol` and `apps/hook` PayCheck tests, `apps/cli` install tests, `apps/web` docs tests, plugin regenerated with the CI's bun (1.3.14).
**Required skills:** `arp-contributing`.
**Evidence ladder:** Hire column, and it moves ARP up no tier: it only names the third-party source in a notice and a docs section; PayCheck's grade stays an unsigned outside observation shown beside ARP's feed, never written into ARP's records, counts or score.

## Why

PayCheck read the docs task 164 shipped and found them accurate. It asked for three things so people who use ARP can find where the grades come from:

1. A heading of its own for PayCheck on the x402-feed page, so it shows in the table of contents. It was a paragraph inside "Where it is".
2. Its name in the one-line install notice.
3. A mention of PayCheck, with a link, when ARP announces the release.

## What changes

1. **`apps/web/public/docs/x402-feed.md`.** The PayCheck paragraph becomes the section `## Lumière PayCheck grades`, right after "Where it is". Its facts are unchanged; its first sentence now says it happens when the hook reads the feed at pay time, since it no longer follows that paragraph.
2. **`apps/web/src/services/docs.ts` `headingId`** drops accents before building the id, so the section is `#lumiere-paycheck-grades`, not `#lumi-re-paycheck-grades`. No heading on the site had an accent before this one, so no existing anchor moves. Test added.
3. **Links to the section** from `install.md` and `what-arp-publishes.md`.
4. **The notice** (`PAYCHECK_NOTICE`, `packages/protocol/src/paycheck.ts`), from
   "ARP now also shows PayCheck's grade before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to lumierepaycheck.org. Turn it off with ARP_PAYCHECK=off."
   to
   "ARP now also shows grades from Lumière PayCheck (lumierepaycheck.org) before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to it. Turn it off with ARP_PAYCHECK=off."
   PayCheck's example dropped the sentence on what is sent; it is kept. Same string in the three tests that pin it and in `install.md`. A person who already saw the old notice does not see the new one (the notice file marks it seen); that is fine.
5. **Plugin regenerated** (`apps/cli`: `bun run build`, `bun scripts/packages.ts`) with bun 1.3.14 as in CI: only the notice line changes in `packaging/claude/arp/bin/arp.js` and `hook.js`. Bun 1.4.4 renames thousands of locals; do not regenerate with it.
6. **Release announcement**, not code: when a release carrying this is announced (GitHub release notes, dev.to, X), name "Lumière PayCheck (https://lumierepaycheck.org, @Lumierepck on X)".

`docs/tasks/164-paycheck-at-pay.md` keeps the old wording as what shipped in 0.0.12.

## Do not do in this task

1. The overall reading at pay time with PayCheck as a weighted input. PayCheck agreed on 2026-12-09 under five conditions, for its own task: its line stays exactly as it is, beneath any overall reading; an `avoid` cannot be outweighed (cap it, or say the sources disagree); the weighting is published; the reading is labelled ARP's; no overall reading when PayCheck is the only source with anything to say.
2. A release. This lands on `dev`; the next release carries it.
