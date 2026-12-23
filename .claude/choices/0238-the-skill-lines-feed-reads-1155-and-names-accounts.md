# 0238 — The skill lines feed reads 1155 too, and a wallet's account line is the wallet's

**Status:** Accepted; its first alternative taken by ADR `0244`; the 1155 file committed by ADR `0246`
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/201-skill-lines-mainnet.md`; `docs/27` §3 row 7 (the feed for aggregators)

## Context

`scripts/build/build-skill-lines-feed.ts` read testnet 13579 only (task 102, ADR `0171`). Since tasks 194, 195 and
197 ARP's clients write their lines on mainnet 1155. Each of those lines is about the signer's own account,
`caip10:eip155:1155:<address>`, and ARP's sponsoring service creates every edge and holds every position there in its
own name (ADR `0232`). The feed left out every edge a payer created, so on 1155 it would have kept none of them.
`arp_pulse` already reads such a line as the account's (`pulse-usage.ts` `accountOf`, ADR `0215`, `0232`); the feed
did not pass that rule.

## Decision

1. **`--mainnet` builds the feed from 1155** into `apps/web/public/feeds/skill-lines-1155.json`, the x402 feed's naming
   (`x402-outcomes-1155.json`, ADR `0237`). 13579 keeps `skill-lines.json`. Same schema, `arp.skill-lines/1`. The payers
   are the record's: on 1155 the sponsor alone, since 1155 has no ARP deployer. `in context of` comes from `arp.lines`.
2. **Both chains pass `accountOf`** (`buyerOfSubjectLabel`'s payer), as `arp_pulse` does. A line the service wrote about
   a checksummed `caip10:` account is that address's: `writer` is the address, and a new field, `account`, carries the
   label. Such a line is no longer counted in `skipped` as an unreadable agent label. `account` is set only on the row
   whose writer is that address: anyone can write on a `caip10:` atom, and a stranger's row there keeps its own writer
   and gets no `account` (the pulse credits the account only on a payer's row, `pulse-usage.ts:338`).
3. **`account` is added to `/1`, not a `/2`.** It is one new field, `null` on every record that existed, and no field
   changed meaning. A reader that ignores it reads what it read before.
4. **A skill whose lines all name a version is found.** Such a line's object is `(skill, version, sha256:<digest>)`,
   which the index returns as `object: null`, so the edge scan never saw the skill. It now reads `object_term.triple`
   and takes its subject when the predicate is `version` (ADR `0192`). The hook names a version whenever the skill's
   directory is on disk, so the first lines on 1155 may be all versioned. Latent: 0 versioned `uses` edges on either
   chain on 2026-12-23 (the intuition-integrator's `triples_aggregate` read).
5. **The feed takes the label rule as `arp_pulse` does**, and reads no signed request. The service writes on such a
   subject only after the address signed, and keeps the request at `GET /line-request`. The feed does not check it.

## Alternatives considered

- **Read and verify each account line's signed request**, as the x402 feed does on 1155 (ADR `0237`): ~~not now.~~ done by ADR `0244` (task 213).
  `getPulseUsage` returns no level ids, and `GET /line-request?line=` is keyed by the outcome level, so it needs a
  change to the shared reader. This is the same open item as reading `speaksFor` from the kept request (`STATE.md`).
  Until then the feed and the pulse stand on the same rule.
- **A `/2` schema**: rejected. No field changed meaning. The committed consumers that read the subject
  (`scripts/measure/signal-reference-score.ts:68`, `scripts/helpers/funnel.ts:49`) read `agent`, which an account line
  leaves `null` as before; `arp-usage.ts` does not read it.
- **Read 13579's domain tree for 1155's domains**: rejected. A tree is ARP's reading on the chain it is written on,
  and 1155 refuses a line with a domain for now (ADR `0232` item 6), so there is nothing to place yet.

## Consequences

**Positive:**
- The first account line written on 1155 appears in a feed an aggregator can read, under its writer.
- The testnet feed counts buyer account lines on skills the same way the pulse has since ADR `0232`. On 2026-12-23
  there were none, so the rebuilt testnet file did not change for that reason.

**Negative:**
- An account line in the feed is backed by the service's word that the address signed, not by a check in the feed.

**Neutral (worth knowing):**
- Built from 1155 on 2026-12-23: 0 skills, 0 lines, 0 skipped. Nothing has been sent on 1155. ~~No file was committed,
  and nothing serves `/feeds/skill-lines-1155.json` yet.~~ Committed by ADR `0246` (task 216), served once `main` is deployed.
- Nothing in `apps/web/src` fetches either file; nginx serves them as static files under `/feeds/`.
