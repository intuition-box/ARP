# 0239 — An account line stands on its subject, not on who created its edge

**Status:** Accepted; a gap in its premise closed by ADR `0242` (an agent's identity atom labelled `caip10:` is refused)
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/203-speaksfor-on-the-subject.md`; ADR `0232` Consequences (the pre-created edge)

## Context

`getPulseUsage` reads a payer's rows on a `uses` edge as the account's when the edge's subject is a checksummed
`caip10:` account atom (`speaksFor`, ADR `0215`, `0232`). It did so only when the edge's **creator** was a payer. A
third party could create `(caip10:…:<address>, uses, skill)` first, for 0.11 TRUST on 1155. The service then wrote its
levels on that edge after the address signed, and they counted for nobody: the creator was not a payer, so the payer's
rows stayed the payer's silence. Intuition deletes nothing, so the account could never get its line counted on that
skill. `arp_pulse`, the site's skill page and the skill lines feed (ADR `0238`) all read through this function.

## Decision

`speaksFor` is set from the subject alone: `accountOf(subject label)`, whoever created the edge. Only the payers' rows
are rewritten to the account, as before. Any other wallet's row, the creator's included, stays its own. The invariant
it rests on is the service's: it writes or deposits on an account subject only after that address signed the line
(ADR `0232` item 1). Who created the edge never carried that invariant.

On such an edge the rows are then **one per writer**: when the account created its own edge, with its own wallet, and
the service later wrote its signed line there, the payer's rows read as the account join the account's own row
(domains, outcomes and lines united) instead of counting the account twice. Two payers' rows join the same way. Found by
the `intuition-integrator` review of this task; the change alone gave `byOutcome: {worked: 2}` for one account.

## Alternatives considered

- **Read `speaksFor` from the kept signed request** (`GET /line-request`), as ADR `0232` suggested: not needed for this
  defect. The service's own rows already carry the invariant. A request check would add a network read to every pulse,
  and `getPulseUsage` returns no level ids to key it by. It stays the way to remove the trust in the service's word
  (ADR `0238`, Alternatives).
- **Have the service refuse to write on an edge it did not create**: rejected. The account would lose the line
  forever, which is what the attacker wanted.

## Consequences

**Positive:**
- A pre-created edge no longer silences an account's line. The attacker's 0.11 TRUST buys only its own row.

**Negative:**
- A payer's position on an account subject is now always read as that account's word, whoever created the edge. That
  holds only while the service keeps its rule of writing there only after a signature.

**Neutral (worth knowing):**
- Reachability, read 2026-12-23 from both graphs (`uses`-labelled triples whose subject label starts `caip10:`): 0 on
  1155; 5 on 13579, all created by one non-ARP wallet, all under a different `uses` atom (`0x3707e587…`, not
  `INTUITION_USES_TERM_ID`), with lower-case labels `buyerOfSubjectLabel` refuses and no payer position. So no existing
  line reads differently.
- The hook's failure read (`failure-lines.ts`) passes no `accountOf` (ADR `0232` item 4) and is unchanged.
