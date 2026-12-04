# Task 151 — the signal-generator spec, completed for the adapter's author

**Status:** done 2026-12-04, task-verifier PASS round 2, post-mortem `.claude/learning/139-the-signal-generator-spec-completed.md`; on `dev`.
orchestrator. No ADR (below).
**Rules:** `claims.md` (every figure has its command, every query re-run), `workflow.md`,
`portability.md`; `docs/30` for what may be said about a score.
**Required skills:** `arp-contributing`.

## Why

`docs/34` (task 134, 2026-11-11) describes what ARP writes for an external adapter that indexes
Intuition, ranks, and normalises to 0–100. ARP undertook to complete the write-format spec with that
adapter's side within three weeks. What it still lacked: the ontology stated predicate by predicate;
proofs written as "how to check without ARP" and actually run that way; a number on 0–100 the adapter
can reproduce from a feed, tied to ARP's own score; what the feeds give a reader to weigh writers; how
the line's shape is versioned; and the eleven open questions brought down to the five that matter.

## Deliverables

1. `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md`, completed:
   - §1: the ontology, predicate by predicate, with `version` and `has evidence` (ADR `0192`), and every
     term id and count re-read on 2026-12-04;
   - §2: context: `in context of`, the domain tree and its tie rule, proximity, with the near set of
     `video` read that day; task 150's two buyer-side reasons referenced, not named;
   - §3: payment, payee check, payer signature, content receipt — what a reader needs from ARP for each,
     what it proves and what not, and the result of running the checks with no ARP code;
   - §4: the feeds re-read, a fresh build of the skill lines feed, and what they give a reader to weigh
     writers: distinct wallets, `arp_test`, payers left out, the sponsor's opening position (task 144);
   - §5: `arp-reference-1`, a reference normalisation to [0, 100] from `pulse-score-3`, defined step by
     step, with worked rows, its relation to `arp_pulse` and to `arp-usage`, and today's values. Stated
     as a reference, not ARP's verdict (ADR `0137`, `docs/30`);
   - §7: the line's shape numbered `arp.line/1` to `/3`, what bumps it, how old lines are read, and the
     other version numbers that are not the line's;
   - §9 and the appendix: five questions, the eleven of 2026-11-11 kept, three added.
2. `scripts/measure/signal-reference-score.ts` and its test `scripts/test/signal-reference-score.test.ts`:
   the reference, computed with `pulse-score.ts`'s own `signalOf` and `scoreFrom`.
3. `scripts/measure/signal-proofs.ts`: the proof checks of §3 on every x402 record ARP publishes, with
   viem, public RPCs and Intuition's indexer, importing nothing from this repository.
4. Outputs, `data/measurements/`: `signal-generator-terms-2026-12-04.json`,
   `signal-generator-queries-2026-12-04.txt`, `signal-proofs-2026-12-04.json`,
   `skill-lines-feed-2026-12-04.json`, `signal-reference-score-2026-12-04.json`.
5. `CLAUDE.md`'s directory-map line for `docs/34`.

## Do not do in this task

- Name the adapter's side, cite the meeting notes, or point to the private repository: this repository is
  public. Its requirements are paraphrased.
- Change a shape, a word, a weight, a feed or ARP's score. A gap found goes in the appendix as a question.
- Publish the reference number anywhere, or rank by it.
- Write on chain, on either network.

## Why no ADR

The two things the document defines are for a reader outside ARP and change nothing ARP runs: the
reference is `pulse-score-3`'s formula with its one search-dependent input set to the middle of its own
range, and its other parameters are stated and tested; the shape numbering labels what ADRs `0135`,
`0138` and `0192` already decided, and nothing writes it. If either becomes binding (a feed writes it, or
ARP publishes the number), that is a decision and gets an ADR.

## Verification

- Every script runs, and every figure in `docs/34` is in their output or in a command quoted beside it.
- Root `bun run check` (scripts typechecked by `tsconfig.scripts.json`, the web's token and contrast
  checks) and `bun run test:scripts`.
- `task-verifier`.
