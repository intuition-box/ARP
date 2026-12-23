# 0240 — On mainnet a line's domain is written on demand, its path copied from ARP's testnet tree

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/204-domains-on-demand.md`. The user, 2026-12-23, asked how to open domains on 1155:
« À la demande (Recommandé) », against publishing the whole tree up front or not now.

## Context

ADR `0232` item 6 refused a domain on 1155: ARP's domain tree exists only on testnet 13579, so `isCategory` answered
false there. Read 2026-12-23 with `readDomainTree` and ARP's attestors: 244 nodes under `tool` on 13579, at depths
1 (14), 2 (76) and 3 (153); on 1155 the tree holds `tool` alone, and no atom carries `is a sub-domain of`. A line with
no domain cannot be placed by a search. Skills already get their atom on 1155 only when a line needs one (ADR
`0232`, Alternatives); the user chose the same for domains.

## Decision

1. **On 1155 `/line` accepts a domain that ARP's testnet tree places** (`domainReferenceGraph`, 13579's graph, read
   through ARP's attestors like any tree). A domain that tree does not place is refused with 422 `unknown_domain`.
   No proposer chooses an edge: every edge written is the reference's.
2. **The service writes the domain's path up to the first node 1155's tree reaches** (`planDomainPath`,
   `packages/protocol/src/declare/domain-path.ts`): the predicate's atom when it is missing, each missing ancestor's
   atom, and each missing `(child, is a sub-domain of, parent)` edge top down, each with cost + `minDeposit`. The
   domain's own atom is the line's plan's, as on testnet. The path calls go **after** the line's own calls, so the
   domain's atom exists before its edge, and the call indices the x402 feed reads stay the line's.
3. **An edge that exists with no position of the service's is backed** with one deposit, because the index reads
   positions, not creators (ADR `0124`). Two differences from `planCategory`'s `backing`, both deliberate: only the
   service's own position is asked, since on 1155 no other attestor holds any; and the deposit is the line route's
   `depositAmount`, which its ledger already counts, not `minDeposit`.
4. **Everything counts against the same ledger**: the line's value includes the path and its deposits, within 5 TRUST
   per UTC day (ADR `0228`), and sends stay off until the user turns them on.
5. **The clients send the domain on 1155** (`writeAccountLine`). On `unknown_domain` they write the line without it and
   say `domainDropped`, as they did before: a 1155 service older than this task refuses every domain that way.
6. **A new category is still filed on testnet only.** `arp_file_category` stays refused on 1155.

## Alternatives considered

- **Publish the whole tree on 1155 up front**: rejected by the user. 243 nodes × about 0.22 TRUST, about 54 TRUST,
  roughly eleven days at the cap, for nodes most of which no line may ever name.
- **Leave 1155 lines without a domain**: rejected by the user. A search could not place them.
- **Let a line's writer choose the parent on 1155**, as `planCategory` does on testnet: not now. Copying the reviewed
  tree keeps 1155's identical to 13579's where it exists, and a new category goes through testnet's review first.

## Consequences

**Positive:**
- A line on 1155 names where it belongs, and the pulse, the site and the skill lines feed read its domain there.
- ARP pays only for the nodes lines use.

**Negative:**
- The first line in a new branch pays for it. At mainnet's costs read 2026-12-23 (`getAtomCost` 0.100000000001,
  `getTripleCost` 0.100000000002, `minDeposit` 0.01): about 0.22 TRUST per new node, plus 0.11 once for the predicate.
  The first line naming a depth-3 domain on today's empty tree adds about 0.66 TRUST of path, the predicate included
  (two ancestors' atoms, three edges), to the domain's own atom
  and context triple, which the line already paid with a domain.
- 1155's tree follows 13579's as it is when the line is written. A node later moved on testnet is not moved on 1155.

**Neutral (worth knowing):**
- The client sends the domain word as given; testnet's client resolves a free word to a node first. On 1155 a word
  that is not a node's label is refused and dropped.
- 1155's tree reaches what the service writes because its wallet, `0x77939A4c…`, is in `ARP_DOMAIN_ATTESTORS`
  (`packages/protocol/src/arp/attestors.ts`). A mainnet sponsor with a key of its own must be added there, or the
  paths it writes stay invisible to every reader.
- Two first lines naming the same new branch at once plan the same edge, and the second's send reverts; the next line
  plans only what is missing.
- Nothing has been sent: the 1155 service is not hosted and its sends are off.
