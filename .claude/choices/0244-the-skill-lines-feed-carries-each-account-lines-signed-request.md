# 0244 — The skill lines feed carries each account line's signed request, and lists none without it

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/213-account-line-requests.md`; ADR `0238`'s first alternative, deferred "not now"

## Context

On 1155 every line ARP's clients write is about a wallet's own `caip10:` account: the sponsoring service writes it and
holds its positions after the wallet signed the request (ADR `0232`, `0233`). The feed named the wallet as the writer on
the strength of that rule, so a reader took the service's word that a wallet signed. The service keeps each request
under the line's outcome level and serves it at `GET /line-request?line=` (ADR `0232`), but `getPulseUsage` returned
no level ids, so the feed could not ask for it (ADR `0238`).

## Decision

1. `getPulseUsage` gives each line its outcome levels' term ids (`PulseLine.levels`) when `levels: true` is passed.
   Opt-in, so no other reader's answer changes.
2. `readAccountLineRequests` (`packages/protocol/src/skill-line-requests.ts`) reads each account line's kept request by
   its outcome level, where the service keeps it (`keepAccount`), and keeps one only when it was signed for the
   feed's chain, verifies under the rule the service applied (`verifyLineRequest`, `unpaidAccount`), and names no agent
   and no payment. An outage throws, and no feed is written.
3. `buildSkillLinesFeed` lists an account line only beside a kept request that matches it: same signer as `writer`,
   same skill, outcome and a reason the line gives. On a form B line the request's domain, trimmed and lower case as the
   service writes it, is the line's; on a form A line the request has none, since the outcome sits on the edge and the
   reader spreads it over the declaration's other domains. The request is carried as `signed_request` (`typed_data`,
   `signature`). A line with none is not listed and is counted in `skipped`.
4. The build reads `ARP_SPONSOR`, or with `--mainnet` 1155's `arp.sponsorUrl`; with neither, no account line is listed.

The schema stays `arp.skill-lines/1`: one field added, none changed meaning, as `account` was in ADR `0238`.

## Alternatives considered

- **Mark an unchecked account line instead of dropping it**: rejected. The x402 feed drops a buyer's line its payer did
  not sign (`packages/protocol/src/x402-feed.ts`, ADR `0237`); one rule for both feeds.
- **Reuse `signedRequestOf`** from the x402 feed: it verifies with the default rule, which refuses a request with no
  agent and no payment, so an account line's request never checks there.
- **Levels on every `PulseLine`**: rejected. The exact-match tests of readers that never use them would change, and the
  hook bundles this module.

## Consequences

**Positive:**
- A reader of the feed recovers the signer of each account line itself.

**Negative:**
- The feed now depends on the service's kept requests: a lost request store hides that store's lines from the feed,
  though they stay on chain and in `arp_pulse`.
- The feed and `arp_pulse` differ by one check: the pulse still counts an account line on the payer rule alone.
- An account that writes on its own `caip10:` atom with its own wallet has no kept request, so its line is not listed,
  though it was before. Latent: ARP's clients sign no transaction on 1155 (ADR `0233`).
- The service keeps the first request per level, so a line that joins several reasons carries the request for one;
  `needs`, `with` and the version are not compared, the version being bound by the level.

**Neutral (worth knowing):**
- Reachability on 2026-12-23: the 1155 build reads 0 skills, 0 lines (`scripts/build/build-skill-lines-feed.ts
  --mainnet`), so no feed changes today.
