# Task 179 — the x402 pages, redrawn

**Status:** complete 2026-12-22 on `task/179-x402-pages-redesign` (`f66bb1e3`, `ad7e37c2`, `56c20918`, `4bde287b`); `task-verifier` PASS on the second round, post-mortem `.claude/learning/168-the-x402-pages-redrawn.md`. `ui-reviewer` FAIL on the first round (a
five-sentence `Hint`, a payee check attached to the wrong recipient, an inert wrap utility, an address in display type,
the URL three times, two wordings for one empty state), all fixed; PASS on the second. Maxime, 2026-12-22: « dans x402 endpoint faut
revoir tout le front pour que ce soit jolie ».
**Evidence ladder:** hire column (paid x402 calls), observed and declared tiers. No figure changes; what a reader decides
on before paying is now the first thing on the page. It moves ARP up in how readable the observed record is, and moves
no order.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`. Gates: `apps/web` (`tsc -b`, lint, test, `check:tokens`).
**Required skills:** `arp-contributing`.

## Why

The page opened on a generic « x402 endpoint » in display type, the endpoint itself in small mono under it, a nearly
empty content column and seven cards stacked in a narrower column than the rest of the site. The skill page, which
`ui.md` names as the reference, opens on the thing's own name and a « Before you install » section.

## What changed

- `apps/web/src/components/x402/X402Before.tsx`: `X402Head` (a tag, where the thing lives, its name as the title,
  breaking after a slash first) and « Before you pay » in the skill page's frame (`BeforeSection`, `QuestionRow`): one
  line that answers it, then one row per question. For an endpoint: price and how many other offers, payee and its
  check, the calls written through ARP, Coinbase's list, the chain. For a payee: the calls through ARP, the list, the
  chain. One one-sentence `Hint` per page, one on « Through ARP » (what failed counts) and one on « Paid to » (how a
  payee is checked); `QuestionRow` takes an optional `hint`. « Paid to » shows a check only from a record that paid
  that recipient on that network, else « not checked ».
- `apps/web/src/pages/X402EndpointPage.tsx`, `X402PayeePage.tsx`: the title is the endpoint's path (its host above it,
  the full URL no longer repeated) or the payee's full address in mono (`ui.md`: an address is data); the content column leads with « Before you pay », then the
  records; the facts column is the site's width (`minmax(20rem,26rem)` in the full container, as on the skill page) and
  leads with « On the public record ». The « Paid calls » card is gone, its figures in the « Through ARP » row; the
  endpoint page's « Payee » card is gone, its date in the « Paid to » row.
- `apps/web/src/services/x402-endpoint.ts`: `x402EndpointParts` (host and title).
- « 1 records » in the payee page's endpoint list reads « 1 record ». `CountsCard`, left with no caller, is deleted.
- Tests: the page tests read « Before you pay » where they read the removed cards; the price row with more than one
  offer, unread and without an EVM offer; a recipient no checked record paid; `x402EndpointParts`.

## Not done, on purpose

No figure, source, route or order changes. No new card. Saffron is not used.

## Do not do in this task

No change to the feed, the sponsor or the public record's reads.
