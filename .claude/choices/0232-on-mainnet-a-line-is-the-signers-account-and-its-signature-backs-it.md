# 0232 — On mainnet a line is about the signer's account, its positions are the service's, and its signature backs it

**Status:** Accepted; Consequences amended 2026-12-23 by ADR `0239` (the pre-created edge); item 6 lifted 2026-12-23 by ADR `0240`; item 4 amended by ADR `0242`
**Date:** 2026-12-23
**Triggered by:** task 194. The user, 2026-12-23: « oui go pour la 192, caip10 et reçus gratuits », « le coté a mettre
en avant cest surtout les skills aujourdhui », « le x402 update viendras apres », then, asked whether to pre-publish a
catalogue on 1155, « pouruqoi publier cette liste sur intuition ? » and « oui go pour ouvrir /line sur mainnet ».
Amends ADR `0230` item 2 (only `/list-tool` was open on 1155).

## Context

On testnet a line is about an ERC-8004 agent ARP minted, and its positions are the agent's holder's: the service
deposits in the holder's name, which needs the holder's one `approve` (gas from `/gas`). On mainnet ARP holds no
registry (ADR `0025`), and an `approve` would need gas sent to any address that asks.

A buyer's x402 line (ADR `0215`) already has the other shape: no agent, about the payer's `caip10:` account atom,
positions in the service's name, the signed request kept as the proof. But the pulse did not count it: a level only
the service holds stood for nobody (`pulse-usage.ts`, `payers`, ADR `0144`), so the outcome of such a line was not read.

Measured 2026-12-23, read only, on 1155: of the line words, only `because` and `with` exist; `has outcome`, `worked`,
`failed` and the reasons do not. The first line creates them (`prepareUsageContext`), at 0.100000000001 TRUST each
plus the 0.01 minimum deposit.

## Decision

1. **On 1155 `POST /line` is open for one shape**: no agent, no payment, not a refused payment. The line is about the
   signer's account, `caip10:eip155:1155:<checksummed address>` (`buyerSubjectLabel`), created if missing. An agent
   line or an x402 line answers 403 `rule: "chain"`. The x402 lines come later (the user).
2. **The positions are the service's**, as a buyer's. Nothing is approved, no gas is sent, and the account signs
   nothing on chain: it signs the EIP-712 line request, off chain.
3. **The signed request is kept** under the line's outcome level and served at `GET /line-request?line=<id>`, because
   the signature is the only thing that says the account wrote the line. A reader recovers the signer itself.
4. **The pulse reads such a line as the account's** (`pulse-usage.ts`, `speaksFor`): a `uses` edge a payer wrote whose
   subject is a checksummed `caip10:` account atom stands for that account, and its levels count under the account's
   address. The service writes on such a subject only after that address signed. **This also applies to testnet
   buyer lines** (ADR `0215`), whose outcomes the pulse did not count until now.
   The reader passes the rule in (`accountOf`, `buyerOfSubjectLabel`'s payer): `arp_pulse` and the site's skill page
   do. ~~The hook's failure read (`failure-lines.ts`) does not, because the hook must start with no dependency
   installed and the checksum check needs one; there such a line still stands for nobody.~~ **Since ADR `0242`
   (task 206) it does**, with a viem-free rule that needs no checksum.
5. **The verifier accepts an unpaid account line only when asked** (`verifyLineRequest(…, {unpaidAccount: true})`),
   which the service does on 1155 alone. The typed data does not change: the request stays version 6.
6. ~~**A domain is refused on 1155 for now**: no domain tree exists there, so `isCategory` answers false and the line is
   refused with 422. A line with no domain is written.~~ **Lifted 2026-12-23 by ADR `0240`** (task 204): a domain ARP's testnet tree places is
   accepted, and the service writes its path on 1155 on demand.
7. **Content receipts as evidence are free on 1155**, as on testnet (ADR `0109`): the route checks a receipt's chain,
   and a receipt for 1155 from an accepted node is accepted with no price. No node signs one for 1155 yet.

## Alternatives considered

- **The account holds its positions**, as on testnet: rejected. It needs gas sent to any address (a faucet within the
  cap) and the client's key signing an `approve` on mainnet.
- **Pre-publish a catalogue of about 20 skills** (`docs/27` §3 row 2): rejected by the user. The search is skills.sh's;
  a skill gets its atom when a line needs it, via `/list-tool`, so ARP pays only for skills somebody used. A plan read
  on 1155 the same day also showed the install ranking unsafe to choose from: three entries were one repository.
- **Leave the pulse alone and show such lines in a feed only**: rejected, a skill line nobody's search counts is not a
  line.

## Consequences

- A line on 1155 costs, read 2026-12-23 (`getAtomCost` 0.100000000001, `getTripleCost` 0.100000000002, `minDeposit`
  0.01): 0.11 per term it creates, so about 0.22 TRUST for an account's worked line on a listed skill with no domain
  (the `uses` triple and the outcome level), 0.11 more for a new account's atom, about 0.44 more when the skill is
  listed first (`/list-tool`: its atom, its repository's, `source`, `has type`), about 0.22 more for a version that is
  new (its digest atom and the version triple), and once the missing words. A term the service creates gives it its
  shares, so it deposits `SPONSOR_DEPOSIT_WEI` only on a level that existed before and that it does not hold (fixed in
  this task after the `intuition-integrator` review: the buyer path of ADR `0215` paid twice). Within 5 TRUST a day,
  that is between about five lines (0.99 each: a new account, a new listing, a new version) and twenty-two (0.22
  each), before the words missing on 1155 are paid once.
- ARP's wallet holds every mainnet line's positions. They are ARP's TRUST, not the writer's.
- **The account atom is a `caip10:` string atom**, the spelling most of 1155's 16,200 `Caip10` atoms use. 1155 also
  holds about 20,000 `Account` atoms whose data is the bare address: a reader starting from one of those does not reach
  ARP's lines. Not a defect; a join for later.
- ~~**A third party can make one account's line on one skill count for nobody**: by creating `(caip10:…:V, uses, skill)`
  itself, before the service does. The edge's creator is then not a payer, and Intuition deletes nothing. It costs the
  attacker the triple (0.11) and ARP the levels written after it. Not a forgery: the attacker's edge counts as its own.
  Reading `speaksFor` from the kept signed request instead of the edge's creator would close it; left for when the
  readers are ported.~~ **Closed 2026-12-23 by ADR `0239`** (task 203): `speaksFor` comes from the subject, not the
  edge's creator, so the payer's rows on a pre-created edge are the account's and the stranger keeps only its own.
- `accountOf` reads the subject's `label`, which an IPFS atom can set to anything. It holds because the service only
  writes on a subject whose id is the label's `stringToHex`; a reader that checks the id as well would not need that.
- **Nothing reads 1155 yet**: `apps/mcp` and `apps/web` read 13579, so "the pulse counts a mainnet line" is true of the
  code, not yet observed. Clients still sign for 13579 with an agent; the client port is its own task, and its payer
  list must hold the 1155 sponsor wallet.
