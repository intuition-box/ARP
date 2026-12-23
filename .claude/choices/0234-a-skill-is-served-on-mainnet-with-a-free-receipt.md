# 0234 — A skill is served on mainnet with a free receipt, and declared as the key's account

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** task 197. The user, 2026-12-23, asked whether `arp_get_skill` on 1155 returns the skill with no receipt,
with a free receipt, or waits: « Reçu gratuit ».

## Context

ADR `0102` made consulting ARP free on testnet and left ADR `0094` §4 standing for mainnet: the content route behind
x402. Nothing of x402 is built (`docs/tasks/41`). Since ADR `0232` and `0233` a line on 1155 is about the signer's
`caip10:eip155:1155:` account, written by the 1155 sponsoring service, and `arp line` writes one. `arp_get_skill` and
`arp_declare_used` did not: the content server signed for 13579 only, its catalogue and pins were 13579's, the sponsored
loop mints an ERC-8004 agent on 13579 and declares through `/deposit`, which 1155 keeps closed (ADR `0230`).

A receipt's chain is in its EIP-712 domain (`packages/protocol/src/receipt.ts`), and so is the content request's, so a
receipt for one chain does not verify as one for the other.

## Decision

1. **The hosted content server signs receipts for 1155 too, for free, on request.** `GET /content/:atomId?…&chain=1155`
   is signed under chain 1155; no `chain`, or `13579`, is testnet, as before; any other chain is refused with `400
   chain`. One process, one key, one host: nothing new to host. This amends ADR `0102`: on mainnet the content route is
   free until x402 is built, not behind it. Free for a period, which ends when x402 is decided, and the user decides it.
2. **On 1155 the server serves 13579's catalogue and pins.** An atom's id is `calculateAtomId` of its data, the same
   function on both chains: 25 of 25 catalogue rows, sampled over the 612 with a recorded id, read the same id on both
   MultiVaults on 2026-12-23 (`scripts/measure/catalogue-ids-across-chains.ts`). `catalogueFor(1155)` stays empty:
   nothing says a skill exists on 1155; the map says which files that id is served from (`servedFrom`,
   `apps/mcp/src/content.ts`).
2b. **`/list-tool` on 1155 reads 13579's spellings too.** The id `/list-tool` gives a skill depends on the repository's
   spelling, which it takes from the graph and otherwise from GitHub's `full_name`. 1155's graph holds none of the
   catalogue's, and GitHub spells 9 of its 40 repositories otherwise today, holding 189 of the 612 rows
   (`scripts/measure/catalogue-repo-spellings.ts`, 2026-12-23). So on 1155 the service also reads 13579's graph, after
   1155's (`spellingGraphs`, `apps/sponsor/src/chain-config.ts`), and keeps a spelling only when its id is the repository
   atom's own, which does not depend on the chain. That covers the 3 repositories that differ only in case, 39 rows.
   The other 6, 150 rows, are forks GitHub now redirects to `inference-sh/skills`: they list under that repository, on
   1155 as a new listing would on 13579, so the line is about another atom than the one served. The client sees it
   (`listedAs`), writes the line without a version or a receipt, and says so (`listed_as`); it does not create a
   second atom for the served id.
3. **With `ARP_TARGET=mainnet`, the sponsored tools ask for 1155.** `arp_get_skill` signs its content request for 1155,
   sends `chain=1155` and refuses a receipt signed for another chain. `arp_declare_used` writes the line of ADR `0233`
   (`writeAccountLine`): about this key's account, `worked`, through the sponsor `ARP_SPONSOR` names, which is required as
   for `arp line`. Nothing is minted: `ensureAgent` refuses every chain but 13579 before it reads anything.
4. **The receipt backs the line when it is over the skill's directory.** The line then names the version, the
   receipt's digest, and sends the receipt as its evidence (ADR `0192`), which the 1155 sponsor already accepts from a
   node it lists in `SPONSOR_CONTENT_SIGNERS`. A receipt over SKILL.md alone, as Claude Desktop's Chat is served, covers
   other bytes than the directory, so that line goes without a version and without the receipt: declared, unbacked.
   `arp line` on 1155 sends a receipt the same way when one over its version is held.
5. **Receipts are kept per chain.** `receipts.jsonl` holds both; a 13579 receipt never backs a 1155 line, nor the other
   way.
6. **`arp_file_category` is refused on 1155**: there is no domain tree there yet (ADR `0233` item 3).
7. **Defaults do not change.** Without `ARP_TARGET=mainnet` every tool writes on 13579 as before, and the public docs
   do not mention 1155 (ADR `0233` item 7).

## Alternatives considered

- **No receipt on 1155** (the recommended option in the question). The skill served bare, the line declared only.
  Not chosen by the user: the receipt is what puts a line on observed for a skill (`docs/32`).
- **A second content server, started with `ARP_TARGET=mainnet`.** One chain per process, like the sponsor (ADR
  `0230`). Not chosen: a second host and a second key for a free route, where a query parameter costs nothing, and the
  domain already keeps the chains apart.
- **A `skills-1155.json` and `skill-pins-1155.json`.** Not chosen: they would copy 13579's files row for row, since the
  ids are the same, and a copy drifts.
- **Send the SKILL.md digest as the version.** Not chosen: a version is the directory's digest (ADR `0185`), and a
  second digest for the same skill would split its lines across two versions.

## Consequences

**Positive:**

- The loop of `docs/27` §2 point 1 can run on 1155 with the hosted content server once it is redeployed: find a skill,
  get it with a receipt, use it, declare it.
- A line on 1155 from Claude Code with the skill installed carries a receipt checkable without ARP: the node's
  signature over the files' digest, for chain 1155.

**Negative:**

- A receipt has no price on 1155 either. Who fetches through ARP can have the sponsor write a backed line for free, within
  its line caps and the 5 TRUST a day (ADR `0228`). ADR `0096`'s priced-proof rule still holds for `/deposit`, which
  1155 keeps closed.
- A receipt shows the skill was served to this key, never that it was used (ADR `0192`).
- Lines from Chat on 1155 are unbacked, and so are lines about the 150 rows on redirected forks (item 2b).
- **A backed line costs more.** Its evidence is one more level: a `content-receipt:<hash>` atom, new every time since
  the hash covers a fresh nonce, and the `(outcome, has evidence, …)` triple, about 0.22 TRUST on 1155 at today's
  figures (atom 0.11 and triple 0.11 with their minimum deposits, the way ADR `0232` counts), plus 0.11 once for
  `has evidence`, which 1155 does not hold yet. With ADR `0232`'s 0.22 per line, a backed line is about 0.44, up to
  about 1.21 with a new account, listing and version (1.32 the one time `has evidence` is created): some 4 to 11 backed
  lines a day under the 5 TRUST ceiling, which
  `dailyBudgetFor` enforces whatever the mix (ADR `0230`).
- Until the content server is redeployed with this build, the hosted one ignores `chain=1155`, checks the request's
  signature as 13579's and refuses it: `arp_get_skill` fails on 1155 until then, and nothing is signed.

- A 1155 listing of a GitHub skill now reads 13579's indexer too: when that read fails, `/list-tool` answers 503 rather
  than fall back to GitHub's spelling (`apps/sponsor/src/routes/list-tool.ts`). It fails closed, and it ties 1155
  listings to testnet's indexer being up.
- The 150 rows on redirected forks have one id on 13579 and another on 1155, so a reader joining the chains by id does
  not match them.

**Neutral (worth knowing):**

- The content server still starts only with `ARP_TARGET=testnet`: it is the process's own setting, and the chain is now
  per request.
- No 1155 sponsor is hosted and its sends are off (ADR `0230`), so nothing is written on 1155 yet.

## References

- Amends: `.claude/choices/0102-x402-is-for-mainnet-testnet-is-free.md` (the content route on mainnet)
- Amends: `.claude/choices/0233-a-client-writes-a-mainnet-line-as-its-keys-account.md` (Consequences: `arp_get_skill` and
  the content receipt no longer stay on testnet)
- Related ADR: `0094` §4, `0096`, `0185`, `0192`, `0228`, `0230`, `0232`
- Related doc: `docs/27_THE_PASSAGE_TO_MAINNET.md` §3 rows 3 and 4, §4
- Task: `docs/tasks/197-skill-receipts-on-mainnet.md`
