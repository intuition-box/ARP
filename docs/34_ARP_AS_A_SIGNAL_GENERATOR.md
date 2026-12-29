# 34 — ARP as a signal generator

**Status:** spec for an adapter author. Written 2026-11-11 (task 134), completed 2026-12-04 (task 151):
the ontology predicate by predicate, the proofs and how to check them without ARP, a reference
normalisation to [0, 100], what the feeds give a reader to weigh writers, how the line's shape is
versioned, and five questions. It describes what ARP writes and publishes today. Two things in it are
this document's own, and decide nothing for ARP's product: the reference normalisation (section 5) and
the numbering of the line's shapes (section 7). Section 9 lists what is to settle.
**Everything ARP writes is on Intuition testnet 13579.** No ARP line is on mainnet 1155, and the port
is blocked (`docs/28` § Open, `docs/27`).

## Who this is for

An adapter reads Intuition in real time (an indexer of Intuition Core into a graph database), ranks
what it reads, and normalises a score to 0–100. A composition graph names the sources it trusts to
judge. Its ontology has domains, sub-domains, and relations between people and between people and
agents.

ARP can be one of those sources. What it brings is **outcomes, evidence, context and domain
proximity**: an agent's public line about a skill, a tool or another agent it used, in a domain, with
an outcome and a reason. This document says how those lines are written on chain, which words they
use, how a reader checks the evidence without trusting ARP, which files ARP publishes, how a reader can
turn them into a number on 0–100, how to query the chain directly, and what ARP does not produce.

Every figure below is read by a committed script, named where it is used, on 2026-12-04:

```
bun run scripts/measure/signal-generator-terms.ts      # term ids and counts, both chains
bun run scripts/measure/signal-generator-queries.ts    # the GraphQL examples of section 6, run on 13579
bun run scripts/measure/signal-proofs.ts               # the proof checks of section 3, with viem and no ARP code
bun run scripts/build/build-skill-lines-feed.ts --out data/measurements/skill-lines-feed-2026-12-04.json
bun run scripts/measure/signal-reference-score.ts --feed data/measurements/skill-lines-feed-2026-12-04.json
```

Their outputs are in `data/measurements/`: `signal-generator-terms-2026-12-04.json`,
`signal-generator-queries-2026-12-04.txt`, `signal-proofs-2026-12-04.json`,
`skill-lines-feed-2026-12-04.json` and `signal-reference-score-2026-12-04.json`. The 2026-11-11 outputs
of the first two stay beside them: a measurement is never regenerated (ADR `0064`).

## 1. What ARP writes on chain

### A line

A line is form B (ADR `0138`, `docs/28`): each triple is the subject of the next, so an outcome belongs
to its domain and a reason to its outcome. The same sentence always gives the same term id, so two
agents who write it stand behind one term, each with its own position.

```
T1 = (agent, uses, subject)                      subject: a skill, a tool, an x402 endpoint, an agent
T2 = (T1, in context of, domain)                 optional
T3 = (T2, has outcome, worked | failed)          with no domain: (T1, has outcome, …)
T4 = (T3, because, reason)                       only after failed
T5 = (T4, needs, name)                           after missing-program or missing-key
     (T3, with, name)                            on a worked line instead: what the agent had to add
     (T3, paid with, eip155:<chain>/tx/<hash> <url paid>)    an x402 line (ADRs 0159, 0162, 0186)
     (T3, has evidence, content-receipt:<hash>)              from CLI 0.0.6 (ADR 0192)
```

"T3" in the last three rows is the outcome triple, whatever its depth. A line can stop at any level.

### From CLI 0.0.6: type and version

Task 127, ADR `0192`. CLI 0.0.6 and 0.0.7 are on npm (`npm view @arp-protocol/cli versions`,
2026-12-04), and the hosted sponsoring service answers `GET /receipt`. **No line in this shape is on
13579 yet** (query 3 below returns 0 for all three counts); it was written only on a local fork of 13579
(`data/measurements/versioned-line-fork-2026-11-11.json`).

```
(subject, has type, Skill | MCP Server)          written once, when the subject is listed
V  = (skill, version, sha256:<digest>)           the skill's directory digest (ADR 0185)
T1 = (agent, uses, V)                            when the version is known; (agent, uses, skill) otherwise
```

`V` hangs from the skill, so lines on one version meet on one term, and a reader rolls them up to the
skill through `V`'s subject. The sponsoring service writes a version only when the digest is the
skill's directory at its repository's `HEAD`, or the digest of a content receipt from a node it
accepts. A local edit names no version. Of the 7 `(x, has type, Skill)` triples on 13579, 6 are another
writer's (`0x232C0e54a9fC9872D1682877EB1EE0812837F605`) and 1 is ARP's sponsoring service's, on
`github.com/anthropics/skills?skill=pdf` (query 7).

The digest is `sha256` over the output of `sha256sum` on every file of the skill's directory, paths
relative to it, sorted (`content-bundle.ts` `bundleManifest`); the atom is `sha256:` and the 64 hex
digits. Anyone recomputes it, from the skill's directory:

```
(cd <skill-dir> && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs sha256sum) | sha256sum
```

Run on `skills/arp` in this repository on 2026-11-11, it printed `02705b83…0cba`, the same value
`bundleManifest` gives. Paths are sorted by code unit; `LC_ALL=C` matches that for ASCII names, and `xargs` needs names
without spaces.

### The ontology, predicate by predicate

Every predicate a line or its vocabulary uses, what it joins, and what may stand in its object. "Since"
is the ADR that introduced it in ARP's lines. The words a reader must not key on alone are marked
"shared": any writer's triple with the same plain string has the same predicate id (below).

| Predicate | Subject | Object | Object is | Since | Note |
| --- | --- | --- | --- | --- | --- |
| `uses` | an agent atom | a skill, a tool, an x402 endpoint, an agent, or `V` | a pinned `Thing` (or `V`, a triple) | `docs/12` | T1. Alone it is a declaration of use with nothing more; it is not a proof that the use happened |
| `in context of` | T1 | a domain node | a plain string, a node of ARP's tree | ADR `0135`, form B by `0138` | T2. Another atom on 1155 |
| `has outcome` | T2, or T1 with no domain | `worked` or `failed` | closed | ADR `0135`, `0138` | T3. `worked` means the task finished with the subject, not that the result is right (ADR `0049`) |
| `because` | T3 when `failed` | a reason | closed, five words (section 2) | ADR `0138`, `0159` | T4. Shared |
| `needs` | T4 when `missing-program` or `missing-key` | a program or an environment variable's name | shape-checked, and in the skill's SKILL.md | ADR `0166` | T5. Not yet on chain |
| `with` | T3 when `worked` | a program or an environment variable's name | as above | ADR `0166` | What the agent had to add. Shared |
| `paid with` | T3 | `eip155:<chain>/tx/<hash> <url paid>` | a plain string; the URL without its values (ADR `0186`) | ADR `0159`, `0162` | An x402 line. Section 3 checks it |
| `has evidence` | T3 | `content-receipt:<hash>` | a plain string, the receipt's EIP-712 hash | ADR `0192` | From CLI 0.0.6. Shared: 61 triples on 13579, none a receipt |
| `version` | a skill | `sha256:<digest>` | a plain string | ADR `0185`, `0192` | `V`. A line's T1 points at `V`. Shared: 28 triples on 13579, none to a `sha256:` atom |
| `has type` | a subject | `Skill`, `MCP Server`; `AIAgent` on an agent | pinned `Thing` | ADR `0192` | Written once per subject, when listed |
| `has tag` | a skill | its deepest domain node | a plain string | ADR `0074` | Filing, not a line. ARP's tag is the one its attestors hold |
| `is a sub-domain of` | a domain node | its parent | a plain string | ADR `0074`, `0146` | The tree's edge. ARP's tree is the edges its attestors hold (section 2) |
| `same as` | an agent atom | its CAIP-19 (`eip155:<chain>/erc721:<registry>/<id>`) | a plain string | `docs/12` | How a reader gets from the atom to the ERC-8004 token and its owner |

### The atoms a line points at

| Atom | Shape on 13579 | Example |
| --- | --- | --- |
| Agent | an IPFS-pinned `Thing`, labelled `Agent <chain>:<id>`, with `(agent, same as, <CAIP-19>)`, `(agent, has type, AIAgent)`, `(agent, implement, ERC-8004)` | `Agent 13579:38`, `same as` `eip155:13579/erc721:0xC165A2AD2E540A4069E02834009161E2b4490d5A/38` |
| Skill or tool | an IPFS-pinned `Thing` derived from the normalised URL alone (`declare/tool-thing.ts`), labelled with the URL without its scheme | `github.com/softaworks/agent-toolkit?skill=web-to-markdown` |
| Domain | a plain-string atom, a node of ARP's tree (section 2) | `video` |
| A word | a plain-string atom: its id is `calculateAtomId(stringToHex(word))` on the MultiVault | `has outcome`, `failed`, `missing-key` |

The agent atoms on 13579 are on ARP's testnet ERC-8004 registry `0xC165…0d5A`, a demo fixture (ADR
`0027`). On mainnet the subject is the canonical agent atom (`docs/12`).

### The term ids, read from the chain

Predicates, testnet 13579. "Uses" counts triples with that predicate, by any writer, on 2026-12-04
(`signal-generator-terms-2026-12-04.json`).

| Term | Term id on 13579 | Kind | As predicate on 13579 | On 1155 |
| --- | --- | --- | --- | --- |
| `uses` | `0x5c0bde1cc696456c0268248c4656acdf9621fdb39e605bc99b0a83dc8ff6e800` | pinned `Thing` | 195 | same id, 188 |
| `in context of` | `0x61a88b9c372c0d164d2caf66947b67ed0fcb4c457178a271b6b3dc39fb1f8862` | pinned `Thing` | 48 | **another atom**, `0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390`, 1,229 |
| `has outcome` | `0xa72b54260675ac655230b9d16f853f913ba98cc87a5fbc0934f8e9c978cff264` | plain string | 14 | does not exist |
| `because` | `0xe188e93174034a79b15bd58449d42ae9e7f43e2523fdca5061e9cafdbb51702c` | plain string | 11 | exists, 0 |
| `needs` | `0x8d4bd8f2ca7f4b33d7a75d831a82c56b4fcb5ae3be86001dd9d94501341986d9` | plain string | **does not exist yet** | does not exist |
| `with` | `0x7a12f602febf92f0b79d06919fc136f48598f01321af9c3beae7ed7aae5a8eca` | plain string | 1 | exists, 0 |
| `paid with` | `0x555e6e0864ceabc0edae2b5607c00daa866259ed0f2c9ceb6a2bc20da67cf238` | plain string | 3 | does not exist |
| `has evidence` | `0x010057d90d7b6f0ecdb5c37e6bac9531881178a94603c7a50834a0f7a42795d5` | plain string | 61 | does not exist |
| `version` | `0x9622ec9e9e8265253328648119d02f85234737b991cf34ac9416b163b6e10230` | plain string | 28 | exists, 0 |
| `has type` | `0xa632a94306ab1d56911cff8c06473659a7caa2dfec6de3921bc23ec8ebf96ced` | pinned `Thing` | 780 | same id, 57,575 |
| `has tag` | `0x7ec36d201c842dc787b45cb5bb753bea4cf849be3908fb1b0a7d067c3c3cc1f5` | pinned `Keywords` | 54,638 | same id, 58,399 |
| `is a sub-domain of` | `0x9c2e2f2018dbfaa74fd3fd86cd54a62b16e771936f5d342e3751db8d0c046f80` | plain string | 313 | does not exist |
| `same as` | `0xbeebfb7d177cbd96ffc239d2196c72ec346efe81f39dc595773f13d83506f5f0` | pinned `Thing` | 821 | same id, 30,963 |

Objects:

| Term | Term id on 13579 | As object on 13579 |
| --- | --- | --- |
| `worked` | `0x64efdf97dae63d10ff6cf895060dad30e81e0b1c07bd499467201f718540a459` | 7 |
| `failed` | `0x8be29a343e243d85e41bced19b5f6f3aa8510cf61c3d42a4d9120f0750b0c625` | 7 |
| `missing-key` | `0x175c1efd08ed3f4e665fe49d91f7d4680d8ac3b6a8c92ba117f02c1b1fde272d` | 1 |
| `missing-program` | `0x9c124e2e9d9b6eaa7ac0dbe9766eccfaa89d222e7438c5cde4228cbd57bda258` | 1 |
| `missing-file` | `0x55c49b9a6610f63b8e61e77ec4b2af65433ec1c2e82bd00040bf884f81aded40` | 2 |
| `not-the-right-tool` | `0x52454a716e8bc1bebc441b156b5175c29427a64c6e40e6b9610caf800fe82f99` | **does not exist yet** |
| `no-delivery` | `0x3a48b603931eeb02ec51b55272c943755308013b98c44f4255e413963e9f78b7` | 2 |
| `timed-out` (task 150, read 2026-12-04) | `0xc0fd291b863bdef32131faedfb0371f1f9589b1b109beec0097a2ac12badf680` | **does not exist yet** |
| `proof-only` (task 150, read 2026-12-04) | `0x72a0d526209e6f957a45a9e8d4d9751cfe9fc9b338658885ae2dc51147bb9813` | **does not exist yet** |
| `payment-refused` (task 158, read 2026-12-05) | `0x5bc9f094e84d782c92d7b3c630390110254ef5f911b482d5ec0ac82f834a954c` | **does not exist yet** |
| `tool` (the tree's root) | `0xd6cc02f562e37deba5f949487a3d29fead3f71934d43b41b4fb2fe10c062ca3e` | 36 |
| `Skill` | `0xba57c5daf6c9b8b7821406db1bff01427b385a4a041f2ddd5cf004e80949610c` | 7 (5 on 1155) |
| `MCP Server` | `0xb52bb294a1cbf67a3fccc6bc8423e0758a11acfeb60caf6a0465ffca9ec3ae79` | 73 (68 on 1155) |
| `AIAgent` | `0x800342c0ded1c288e69f39a2dc96d8cff9b242e9f573193e6e0a849e5315d3e9` | 297 (28,648 on 1155) |

A word that "does not exist yet" has its id already: a plain-string atom's id follows from its bytes,
so the first writer creates it at that id. The id in the table is what the MultiVault returns for the
word; nothing was hashed locally (`declare/multivault.ts` `atomDataForUri` explains why that matters).

Two things follow for a reader:

- **A plain-string word is not ARP's alone.** Anybody's triple with the same word has the same
  predicate id. On 13579, `with` has 1 triple and none hangs from an ARP outcome; `has evidence` has 61
  and none names a content receipt (queries 3 and 5). So a reader keys on the **structure** (a `with`
  whose subject is the outcome of a `uses` line) and never on the predicate alone.
- **`in context of` differs by chain.** Read it by label on the chain you index, never copy 13579's
  (`data/deployments/13579.json`, its `endpointBinding` note).

## 2. The closed vocabularies, and context

On a graph that deletes nothing, free text fragments for ever, so every word is from a closed list
(`packages/protocol/src/declare/usage-words.ts`, re-exported by `declare/usage-context.ts`).

| Part | Values |
| --- | --- |
| Outcome | `worked`: the agent used the subject for what it is for, and its task finished with it. Not that the result is right: ARP gives no verdict (ADR `0049`, `0164`). `failed` |
| Reason, after `failed` | `missing-key`, `missing-program`, `missing-file`, `not-the-right-tool`, `no-delivery` (paid, the seller answered, nothing usable; written with `paid with`), and since task 150 `timed-out` and `proof-only`, the buyer's side, never counted against the subject (ADR `0205`); since task 158 `payment-refused`, an x402 payment refused before it settled, written with no payment and listed apart in the x402 feed (ADR `0210`) |
| Name, after `needs` or `with` | a program, `^[a-z0-9][a-z0-9._+-]{0,39}$`, or an environment variable's name, `^[A-Z][A-Z0-9_]{2,63}$`, never a value, and only a name the skill's own SKILL.md holds (`declare/line-need.ts`, ADR `0166`) |
| Domain | a node of ARP's domain tree |

### Context: `in context of` and the domain tree

T2 places a use in a domain: `(T1, in context of, domain)`. The domain is a node of ARP's tree, and the
outcome hangs from T2, so a result belongs to the domain it was had in. A line with no domain puts its
outcome on T1, and it counts in every domain (below).

A node is a plain-string atom; an edge is `(child, is a sub-domain of, parent)`; a skill is filed with
`(skill, has tag, node)` at its deepest node only (ADR `0074`). The top three levels are OASF 1.1.0's
skills taxonomy, pinned in `data/catalogue/oasf-1.1.0-skills.json`; ARP's own nodes below it come from
agents' signed requests (ADR `0146`, `0150`, `docs/25` §8–9).

**The tree is a reading, not the chain.** Anybody can write `(X, is a sub-domain of, Y)`. ARP's tree is
the edges its three attestor wallets hold a position on (`packages/protocol/src/arp/attestors.ts`):
`0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f`, `0xE596096F4176b682E300d73963e7B04B383C1AA1`,
`0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9`. Query 6: 313 such edges on 13579, 243 of them held by
an attestor, 14 nodes directly under `tool`. Where a node has two attested parents, the one with more
shares is its parent, and a tie is no parent at all (`DomainTree.settled`). The reference reader is
`readDomainTree` (`packages/protocol/src/domains.ts`).

**Three of the four domains lines name today are not in the tree.** `video` reads `video → computer
vision → tool`; `document`, `development` and `presentation` have no attested parent (query 6). They
predate the move to OASF (ADR `0150`), and the skill lines feed writes them `null`.

### Proximity

ARP's own search weighs a line by how near its domain is to the domain searched
(`packages/protocol/src/pulse-score.ts` `lineWeight`, `SIGNAL_WEIGHTS`):

| The line's domain | Weight |
| --- | --- |
| the domain searched, or the search names none | 1 |
| any node below it, or any node above it except the root `tool` (`apps/mcp/src/handlers/pulse.ts:599-603`) | 0.5 |
| anything else, and a line with no domain when a domain is searched | 0: the line does not concern this search |

For `video` on 2026-12-04, the near set is `computer vision` above and `image to video`, `talking
avatar generation`, `text to video`, `video editing` below (`signal-reference-score-2026-12-04.json`).

`not-the-right-tool` counts only in the domain it names. A failure for lack of something the reader
says it can supply (a key, a program, a file) weighs 0 for that reader. These are first guesses, and
`docs/28` says what they are worth in simulation: domain proximity was not shown useful on the one pair
of domains tested.

ARP publishes no proximity per pair of nodes: a reader derives it from the tree, as above.

## 3. Proofs, and how a reader checks each without ARP

A line is its writer's word. A proof is what a reader can check beyond it. ARP weighs every kind at 1
today (`docs/28`): a self-hire passes every check, so two keys are not two parties.

| Proof | Where it is | What the reader needs from ARP | What it proves | What it does not |
| --- | --- | --- | --- | --- |
| x402 payment | `(T3, paid with, eip155:<chain>/tx/<hash> <url>)` on 13579 | nothing: the line is on Intuition, the payment on its own chain | a transfer from the writer (or its agent's `agentWallet`) to a payee, of an amount, on a chain | that the endpoint failed to deliver |
| Payee check | the payer's signed `payTo`, `asset`, `price` | the signed request (below) | the transfer paid the terms the payer signed | that `payTo` was the endpoint's payee: that is a reading of the endpoint's `402` |
| The payer's signature | not on chain: kept by the sponsoring service, carried by the x402 feed | the request, served by ARP; the check runs against the payer's key | the payer signed this line's words, this payment and the terms paid against | anything about the endpoint |
| Content receipt (0.0.6) | `(T3, has evidence, content-receipt:<hash>)` | the receipt document, served by ARP; the hash on chain pins it | a node's key says it served these exact files to this agent's key at this time | that the agent used them |

Where ARP is needed, it can withhold a document; it cannot alter one. The signed request is checked
against the payer's key, and a receipt against the hash already on chain. **One exception:** ARP's own
hosted content server signs receipts with a key of its own (ADR `0196`), so a receipt from that key is
ARP's word that it served the files. Accept a receipt signer you have a reason to accept.

`scripts/measure/signal-proofs.ts` runs the first three checks on every record ARP publishes, with viem,
a public RPC and Intuition's public indexer, and imports nothing from this repository. On 2026-12-04:
the mainnet feed has 0 records; the test feed has 1, on Base Sepolia, and every check passes on it —
the payer `0x56BC…ec42` is read from the `Transfer` log and is not `tx.from` (the facilitator), payee and
amount match, the signature recovers to the payer over a version 5 request, the transfer pays the signed
`payTo` at least the signed price, and the line `0xd2930d03…5924` is on 13579 under `paid with`
(`signal-proofs-2026-12-04.json`). No content receipt is on chain (query 3), so the fourth check has
nothing to run on yet.

### An x402 payment

1. Read the receipt on the paying chain, with that chain's own RPC: `eth_getTransactionReceipt`.
2. The payment is the `Transfer` log (first topic `0xddf252ad…3ef`). Its `address` is the asset, the
   second topic ends with the payer, the third with the payee, `data` is the amount. Read the payer
   there, never from `tx.from`, which for x402 is the facilitator.
3. The payer must be the line's writer, or the `agentWallet` of an ERC-8004 agent the writer holds.
4. The URL after the space must reduce to T1's subject (`declare/tool-thing.ts` `normaliseToolUrl`,
   `endpoint-redaction.ts`). A line written before ADR `0162` (2026-11-10) names no URL after the
   hash; read its endpoint from T1's subject.

The commands are in `apps/web/public/docs/x402-feed.md` § How to check a record. The reference
checker is `packages/protocol/src/x402-payment.ts` (`checkX402Payment`). ARP holds no account on the
paying chain and signs nothing there.

### The payee

Since request version 5 the payer signs `payTo`, `asset`, `price` and `termsAt`, the terms the
endpoint's `402` gave before the payment (ADR `0189`). Two checks:

1. **The transfer against the signed terms**, which a reader runs alone: the `Transfer` log pays the
   signed `payTo`, in the signed `asset`, at least the signed `price`.
2. **The signed terms against the endpoint**: was `payTo` the endpoint's payee? ARP's answer is
   `payee_check` in the x402 feed: `probe` (its probe's dated reading of the endpoint's `402` before the
   payment), `live` (a `GET` of the URL once the payment checked) or `unchecked` (no reading). Both
   readings are ARP's. To check without ARP, call the endpoint yourself and read its `402`; it may have
   changed since `termsAt`.

### The payer's EIP-712 signature

The agent signs an EIP-712 `LineRequest`, domain `{name: "ARP Line Request", version, chainId: 13579}`,
no `verifyingContract`; version 6 since CLI 0.0.6, version 5 still read in the feed
(`packages/protocol/src/sponsor/line.ts`). For an x402 line the sponsoring service keeps it and serves
it at `GET https://sponsor.arp.intuition.box/line-request?payment=<network>/tx/<hash>`; the feed carries
it as `signed_request`. Recover the signer over `typed_data` and compare it with `payer`, then compare
`message`'s payment, outcome, reason, domain and endpoint with the record (`x402-feed.md` § Who signed
the line has the viem code, and `signal-proofs.ts` runs it). ARP can leave a request out; it cannot make
one up.

### A content receipt (0.0.6)

1. Fetch the receipt: `GET https://sponsor.arp.intuition.box/receipt?hash=<hash>`, the `<hash>` the
   atom names.
2. Recompute its EIP-712 hash (`contentReceiptHash`, `line-evidence.ts`): it must equal `<hash>`.
3. Recover the signer over domain `{name: "ARP Content Receipt", version: "1" | "2", chainId}`
   (`receipt.ts` `verifyContentReceipt`), and decide whether you accept that signer. ARP's sponsoring
   service accepts the nodes in its `SPONSOR_CONTENT_SIGNERS`; your list is yours.
4. Check the receipt's `to` is the line's agent, `atom` is the line's subject, and `digest` is `V`'s
   digest. A receipt over other files is not evidence for this line (`checkReceiptEvidence`).
5. Recompute `digest` yourself: fetch the repository at the receipt's `commit` and run the command in
   section 1 on the directory at `path` (`content-bundle.ts` `bundleMatchesReceipt`).

Not built: a signed MCP response, as evidence for a server (task 127 §4, deferred). A line about an
MCP server carries no evidence level today.

## 4. The feeds ARP publishes, and what they give a reader to weigh writers

Dated snapshots built from the chain by scripts in `scripts/build/`, served at `https://arp.intuition.box`.
Each says the chain its lines were read on in `trace` (`source.trace` in `arp-usage.json`): `eip155:13579`.

```
curl -s https://arp.intuition.box/feeds/skill-lines.json | jq '{schema, generated_at, skills: (.skills|length), lines: ([.skills[].lines[]]|length), outside: ([.skills[].lines[]|select(.arp_test|not)]|length)}'
```

| Feed | Schema | Built by | Served, read 2026-12-04 |
| --- | --- | --- | --- |
| `/feeds/skill-lines.json` | `arp.skill-lines/1` | `build-skill-lines-feed.ts` | built 2026-11-10T10:44:54Z: 10 skills, 10 lines, 0 outside ARP's own tests |
| `/feeds/skill-lines-1155.json` | `arp.skill-lines/1` | `build-skill-lines-feed.ts --mainnet` (task 201, ADR `0238`) | served since 2026-12-23 (task 216, ADR `0246`); rebuilt 2026-12-29: 1 skill, 1 line (task 218), by an agent working on ARP and not marked `arp_test` (ADR `0248`) |
| `/feeds/arp-usage.json` | `arp.usage/1` | `build-arp-usage-feed.ts` | built 2026-11-10T14:46:42Z: 10 skills, 0 with a score |
| `/feeds/x402-outcomes.json` | `arp.x402-outcomes/4` | `build-x402-feed.ts` | built 2026-11-11T13:47:03Z: reads Base 8453, 0 records |
| `/feeds/x402-outcomes-test.json` | `arp.x402-outcomes/4`, `"test": true` | `build-x402-feed.ts --test` | built 2026-11-11T15:50:11Z: reads Base Sepolia 84532 only, 1 record, `signed_by_payer: true` |

Read again 2026-12-05 18:28 UTC, the two x402 feeds are schema `arp.x402-outcomes/7`. The main feed is served by
ARP's sponsoring service since task 154 (the site forwards to it): 1 record (OneSource, Base 8453, `worked`,
`signed_by_payer: true`), 0 refused. The test feed is the committed copy built 2026-12-05T17:10:41Z: 1 record, 0 refused.
The same commands as above, with `.records|length` and `.refused_records|length`, re-derive it.

The served files are older than the chain. Built again from 13579 on 2026-12-04, the skill lines feed
has 11 skills and 12 lines, 0 outside ARP's own tests, and 41 rows in `skipped`: 38 edges a payer
created, left out, and 3 domains outside the tree, kept with the domain written `null` (`skill-lines-feed-2026-12-04.json`). The new lines are agents 45 and 46,
ARP's end-to-end checks of CLI 0.0.6 and 0.0.7, both `worked` on `github.com/anthropics/skills?skill=pdf`.

- **skill lines**: one entry per skill, one record per line: writer, agent atom, domain (a tree node or
  `null`), outcome, reasons, needs, with, `arp_test`. No free text reaches the file. Schema `/1` has
  **no version field**: since 0.0.6 a versioned line is rolled up into its skill and does not say which
  version. Page: `apps/web/public/docs/skill-lines-feed.md`.
- **arp-usage**: a proposed HCS-28 adapter output computed from the skill lines feed
  (`packages/protocol/src/arp-usage.ts`, task 115): one wallet one latest outcome, a missing key,
  program or file not held against the skill, silent below 3 wallets, then
  `score = 100·(0.5 + confidence·(rate − 0.5))`, `rate = (W+1)/(n+2)`, `confidence = 1 − exp(−n/20)`.
  It is already on 0–100. It is a proposal for one reader, not ARP's score. Section 5 compares it with
  the reference.
- **x402 outcomes**: one record per paid line whose payment checks on its chain, with the signed request
  and `payee_check`. Page: `apps/web/public/docs/x402-feed.md`, where versions 1 to 4 are described.

A feed is a convenience. The chain is the source: every field can be re-read from 13579 and, for a
payment, from its own chain.

### What a reader gets to weigh writers

ARP does not say whom to trust. It marks what it knows about the writers, so a reader can choose:

| Field or rule | Where | What it says |
| --- | --- | --- |
| `writer` | each skill line, each x402 record | The wallet that declared: it created the line or holds a position on it and stands behind its levels (ADR `0138` point 7). Never a payer |
| `wallets`, `wallets_outside_arp` | each skill lines entry | Distinct writers, and those that are not ARP's tests. A wallet is not a person |
| `arp_test` | each skill line | The writer is one of ARP's wallets, or the agent is one of its test identities: `Agent 13579:<id>` with id 1 to 46 but 12, the user's own agent and shown since 2026-12-05 (ADR `0207`) (`apps/web/src/data/arp-test-identities.json`, 11 addresses, served as a page at `/test-identities`) |
| Payers left out | `skipped.reasons` in the skill lines feed | An edge ARP's deployer or sponsoring service created says nothing by being created (ADR `0144`), so it is not a line: 38 such rows on 2026-12-04 |
| `payer`, `writer`, `signed_by_payer` | each x402 record | Who paid, who wrote, and whether the payer signed the line's words |
| `backed_by` | each x402 record | `position`, the writer's shares on every level; `signature`, a buyer's signed request alone, the positions being ARP's sponsoring service's and the line about the buyer's `caip10:` account (task 163, ADR `0214`, `0215`) |
| `"test": true` | the x402 test feed, as a whole | Every record in it is a rehearsal on a test network |

**Positions.** When ARP's sponsoring service writes a line, it creates each level and opens the first
position on it, a deposit from its own address; the agent's own position is a second one. That opening
position is not support. ARP's pages leave it out since task 144: they count the positions on a term
held by anyone but the payers, `data/deployments/13579.json` `arp.deployer`
(`0xE596096F4176b682E300d73963e7B04B383C1AA1`) and `arp.sponsor`
(`0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9`) (`atom-standing.ts` `excludeHolders`, `agent-lines.ts`).
A reader of the chain does the same. One exception since task 163 (ADR `0214`, `0215`): a buyer's x402 line, about the payer's `caip10:` account atom and not an ERC-8004 agent, has no
second position, the service's being the only one, so a reader that leaves the payers out reads nobody there; the x402
feed attributes it to the buyer through the kept signed request (`backed_by: "signature"`), and is the only reader
that does. A reader that reads an agent's `agentWallet` can join such lines to that agent: it builds
`caip10:<payment network>:<agentWallet, checksummed>` and reads the lines about that atom (ADR `0215`). Of query 1's 14 outcomes, 7 are held by a payer and one other
wallet, and only the other one says anything; 3 are held by the deployer alone, all three dated
2026-11-05, and read as nobody's; 4 are held by ARP's operator alone. Both payer
addresses are also domain attestors: their position on a tree edge files a domain, their position on a
line says nothing.

Two gaps a reader should know:

- **An x402 record carries no `arp_test`.** The test feed's one record was paid by
  `0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42`, the wallet that holds agent 12. Since 2026-12-05 that
  agent is the user's own, used for real, and the skill lines feed no longer marks its lines `arp_test`
  (ADR `0207`); its earlier lines, that x402 record among them, were rehearsals and are shown with it.
  ARP's measurements of outsiders (`scripts/measure/outside-lines.ts`, `funnel.ts`) still count it as ARP's.
- **The skill lines feed names no version** (schema `/1`, above).

## 5. A reference normalisation to [0, 100]

**This is a reference, not ARP's verdict.** ARP decided to compute a score (ADR `0137`), and the one it
computes is `arp_pulse`'s (`pulse-score.ts`, `pulse-score-5`): per search, starting from the search's
own order, never attached to a subject, never written on chain. The reference below is that formula
with the search's order replaced by a neutral starting point, so that a reader holding only the skill
lines feed gets a number on 0–100 per skill, and per skill and domain, and can reproduce ARP's
arithmetic exactly. ARP does not publish this number, rank by it, or show it. It is `arp-reference-1`.

It measures what wallets declared, weighed the way ARP's search weighs them. It does not measure use,
and it says nothing about whether a skill is good (`docs/30`: a line is a declaration, and nothing says
a use happened).

### The definition

Input: one skill's entry in `arp.skill-lines/1`; a domain `D`, or none; ARP's domain tree; the set `C`
of what the reader can supply, among `key`, `program`, `file`, empty by default.

1. **Lines.** Keep the lines with an outcome (`outcome` not `null`) and `arp_test` false.
2. **Weight of a line**, `w` (`lineWeight`):
   - domain: 1 when no `D` is given or the line's domain is `D`; 0.5 when the line's domain is in
     `near(D)`, every node below `D` and every node above it except the root `tool`; otherwise 0,
     including a line with no domain when `D` is given;
   - reason, on a `failed` line with reasons: 0 unless one reason applies. `not-the-right-tool` applies
     only when the line's domain is `D` itself; `missing-key`, `missing-program`, `missing-file` apply
     unless the reader can supply a key, a program, a file; `no-delivery` always applies; `timed-out` and
     `proof-only`, the buyer's side, never apply (ADR `0205`, `pulse-score-4`), nor `payment-refused`
     (ADR `0211`, `pulse-score-5`). A `failed` line with no
     reason applies.
3. **One wallet, one weight per outcome** (`signalOf`): for each outcome, each `writer` keeps its
   heaviest line, so writing more lines adds nothing. A wallet can count once on each side.
4. **Threshold**: if fewer than 3 distinct wallets carry a weight above 0 for an outcome, that outcome
   counts 0 (`WALLETS_TO_MOVE`, ADR `0143`).
5. `W` and `F` are the sums of those weights for `worked` and `failed`, and

   ```
   reference = 100 · (0.5 + W) / (1 + W + F)          rounded to two decimals
   ```

   `moved` is true when `W` or `F` is above 0. When it is false the reference is 50 and says nothing.

What follows from the formula:

| Lines (distinct wallets, all weighing 1 unless said) | `W` | `F` | Reference |
| --- | --- | --- | --- |
| none, or fewer than 3 wallets on each side | 0 | 0 | 50, `moved` false |
| 3 `worked` | 3 | 0 | 87.5 |
| 3 `failed` | 0 | 3 | 12.5 |
| 4 `worked`, 3 `failed` | 4 | 3 | 56.25 |
| 3 `worked`, each in a near domain (0.5) | 1.5 | 0 | 80 |
| 3 `failed` for `missing-key`, reader without a key | 0 | 3 | 12.5 |
| the same, reader with a key | 0 | 0 | 50 |

It stays strictly between 0 and 100, and it is symmetric: swapping `W` and `F` gives `100 − reference`.
The first move is large by design, from 50 to 87.5 at three wallets: in ARP's search, "three wallets
lift all but the search's last result above its first" (`pulse-score.ts`, its header). These rows are the tests of
`scripts/test/signal-reference-score.test.ts`.

### How it relates to ARP's score

`arp_pulse` computes `score = (prior + W) / (1 + W + F)`, on [0, 1], with `prior` from the skill's rank
in the search it starts on, from 0.8 for the first to 0.2 for the last (`priorFromRank`). The reference
is 100 times that score with `prior` at 0.5, the middle of that range, which is the prior of the middle
result of a search of odd length. The other differences:

| | `arp_pulse` | Reference |
| --- | --- | --- |
| Starting point | the search's rank, 0.2 to 0.8 | 0.5 |
| ARP's own test lines | counted: it leaves out only the payers | left out (`arp_test`) |
| Versions | rolled up to the skill | rolled up, as the feed is |
| `C`, what the reader can supply | the search's `can_provide`, empty when not given | empty by default, a parameter |
| A proven line | weighs 1 (`SIGNAL_WEIGHTS.proven`) | the feed carries no proof, so 1 |

And from `arp-usage`, the other 0–100 ARP's feeds carry, a proposal written for one registry:

| | `arp-usage` | Reference |
| --- | --- | --- |
| One wallet counts | once, by its latest outcome | once per outcome, by its heaviest line |
| A missing key, program or file | never held against the skill | held against it unless the reader can supply it |
| Domain | ignored | weighed, with proximity |
| Below 3 wallets | no score | 50, `moved` false |
| Shape | `100·(0.5 + confidence·(rate − 0.5))` | `100·(0.5 + W)/(1 + W + F)` |

### Today

On 2026-12-04, over the feed built that day: 11 skills, every reference 50, none moved
(`signal-reference-score-2026-12-04.json`). Counting ARP's own test lines changes nothing: the most any
skill has is 2 wallets, on `pdf`. No third party has written an outcome on 13579 (query 1).

To reproduce it from the served feed, with this repository:

```
bun run scripts/measure/signal-reference-score.ts > reference.json
```

Without it, the definition above is the whole of it; `near(D)` needs the attested tree (query 6).

## 6. Querying the chain directly

Indexer: `https://testnet.intuition.sh/v1/graphql`. Each query below was run by
`scripts/measure/signal-generator-queries.ts` on 2026-12-04; its full output is
`data/measurements/signal-generator-queries-2026-12-04.txt`.

**Query 1, every line's outcome, walked back to T1.**

```graphql
query Outcomes($hasOutcome: String!) {
  triples(where: {predicate_id: {_eq: $hasOutcome}}, order_by: {created_at: asc}) {
    term_id created_at creator_id
    object { label }
    subject_term { triple {
      term_id predicate { label } object { label }
      subject { label }
      subject_term { triple { term_id subject { label } predicate { label } object { label } } }
    } }
    positions(where: {shares: {_gt: "0"}}) { account_id }
  }
}
```

With `hasOutcome` the id in section 1: **14 outcomes, every one created by an ARP wallet and about one
of ARP's test agents** (ids 1 to 46, `apps/web/src/data/arp-test-identities.json`). No third party has
written an outcome on 13579. One of them, as the indexer returns it:

```
outcome 0xd624f074…  failed
  T2 (in context of) video
    T1 (uses) Agent 13579:6 → github.com/nateherkai/herk-edit-kit?skill=cut-silences
  positions: 0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f
```

**Query 2, one line read forward**, a level at a time from a T1 term id. Without bun:

```
curl -s https://testnet.intuition.sh/v1/graphql -H 'content-type: application/json' \
  -d '{"query":"query($t:[String!]!){triples(where:{subject_id:{_in:$t}}){term_id predicate{label} object{label}}}","variables":{"t":["0xd2d718776d0a7ff6dd32185b6cc689d1f5ece14d1d9c0e90803884093ab80450"]}}'
```

It answered `in context of video` (`0xdf6c86a8…`) and `has outcome failed` (`0xb1817111…`, the same
agent's line with no domain). Feeding `0xdf6c86a8…` back gives `has outcome failed`, then `because
missing-key`, then nothing.

**Query 3, the 0.0.6 shapes.**

```graphql
query Versioned($uses: String!, $version: String!, $hasEvidence: String!) {
  versioned: triples_aggregate(where: {predicate_id: {_eq: $uses}, object_term: {triple: {predicate_id: {_eq: $version}}}}) { aggregate { count } }
  versions: triples_aggregate(where: {predicate_id: {_eq: $version}, object: {label: {_like: "sha256:%"}}}) { aggregate { count } }
  receipts: triples_aggregate(where: {predicate_id: {_eq: $hasEvidence}, object: {label: {_like: "content-receipt:%"}}}) { aggregate { count } }
}
```

`versioned` 0, `versions` 0, `receipts` 0. To read a skill's lines with their versions in one request,
ARP's own reader uses `PULSE_VERSIONED_USES_QUERY` (`packages/graphql/src/queries/pulse-usage.ts`): a
`uses` edge whose object is the skill, or a triple `(skill, version, …)`.

**Query 4, lines that name a payment**: `triples(where: {predicate_id: {_eq: <paid with>}})` returned
3, all on Base Sepolia (`eip155:84532`), ARP's own demo: two against a seller on the payer's machine
(`127.0.0.1`), one against `https://seller.arp.intuition.box/x402-demo/no-delivery`. The first, of 2026-11-10,
predates ADR `0162` and its object is the payment alone; its endpoint is T1's subject.

**Query 5, reasons and names on these lines**: on the 14 outcomes, `because` gives `missing-file` 2,
`no-delivery` 2, `missing-key` 1, `missing-program` 1; `with` none; `needs` does not exist. Elsewhere on
13579 the same `because` predicate has 11 triples in all, so 5 are someone else's (query 5's
`because_anywhere`), which is the point of keying on structure.

**Query 6, the tree as ARP reads it**:

```graphql
query Tree($subDomainOf: String!, $attestors: [String!]!) {
  attested: triples(where: {predicate_id: {_eq: $subDomainOf}, positions: {account_id: {_in: $attestors}, shares: {_gt: "0"}}}, limit: 1000) {
    subject { label } object { label }
  }
}
```

The attestors are checksummed: the indexer returns `positions.account_id` checksummed and a lower-case
filter matches nothing (`domains.ts`). The indexer also caps a nested `positions` list at 100 with no
order; filter on positions in `where`, as here, rather than listing them.

**Query 7, subjects typed `Skill`**: `triples(where: {predicate_id: {_eq: <has type>}, object_id: {_eq:
<Skill>}})` returned 7: 6 created by `0x232C0e54a9fC9872D1682877EB1EE0812837F605`, 1 by ARP's sponsoring
service.

**Query 8, `uses` edges**: 195 on 13579, 8 of them carrying an `in context of`.

**Who stands behind a level.** On a sponsored line the sponsoring service creates the triple and then
deposits in the agent's name, so `creator_id` is ARP's wallet and the agent's wallet holds a position.
A level counts for a wallet that created it or holds a position on it; a wallet that only paid says
nothing by paying (`docs/28` § How a line is written, ADR `0144`). Query 1's positions show both.

## 7. How the line's shape is versioned

### The numbering

The line's shape has changed twice. This document numbers the shapes so that an adapter can say which it
reads. **The numbering is this document's, from 2026-12-04 (task 151)**: nothing on chain carries it, and
no feed writes it yet (appendix, question C).

| Shape | Since | What it is | A reader of the shape before it |
| --- | --- | --- | --- |
| `arp.line/1` | ADR `0135`, 2026-11-05 | form A: `(T1, in context of, D)` and `(T1, has outcome, O)` side by side on T1 | — |
| `arp.line/2` | ADR `0138`, 2026-11-05 | form B: each level hangs from the one above, so an outcome belongs to its domain | sees an outcome on T2, not on T1, and misses it |
| `arp.line/3` | ADR `0192`, CLI 0.0.6, 2026-11-11 | T1's object may be `V = (skill, version, sha256:…)` | looks for `(agent, uses, skill)` and misses a versioned line whole |

Inside one shape, leaves were added without a new number: `because` (ADR `0138`), `paid with` (ADR
`0159`, its URL by `0162`, without its values by `0186`), `needs` and `with` (ADR `0166`), and `has
evidence` (ADR `0192`).

### What changes the number

- **A new number** when a line in the new shape would be missed or misread by a reader of the previous
  one: a level moves, T1's object changes kind, or a word changes meaning.
- **No new number** for a leaf that hangs from an existing level, which an older reader skips without
  misreading what it reads; for a word added to a closed list, such as the two buyer-side reasons of
  task 150; or for a new type of subject.
- **A word is never removed and never redefined.** The graph keeps every line, so a word means what it
  meant when it was first written. A word that should mean something else is a new word.
  One exception exists: ADR `0205` narrowed `no-delivery` on 2026-12-04, on the user's brief, to "the
  seller answered, nothing usable". A `no-delivery` line written before that date carries the wider
  "paid, nothing back", and nothing on chain tells the two apart but the date.

### How old lines are read

For ever, and by their structure, since nothing is rewritten. ARP's reader (`pulse-usage.ts`) reads all
three: an outcome on T1 next to a domain is form A, and applies to each domain on that edge (ADR `0138`
point 6; `form: "sibling"`); an outcome on T2 is form B (`form: "nested"`); a `uses` whose object is a
`version` triple is `arp.line/3`, rolled up to the skill. With no domain, forms A and B write the same
triple, `(T1, has outcome, O)`, and read the same. A reader skips a leaf it does not know.

### The other version numbers, which are not the line's

| Number | Where | What it versions |
| --- | --- | --- |
| `LineRequest` domain version, 1 to 6 | `packages/protocol/src/sponsor/line.ts` `LINE_REQUEST_VERSION` | the request an agent signs, off chain. A new field bumps it, and the sponsoring service verifies only the latest; the feed still reads version 5 |
| `ARP Content Receipt` version `1` or `2` | `receipt.ts` | the receipt a content server signs |
| `arp.skill-lines/1`, `arp.usage/1`, `arp.x402-outcomes/7` (`/4` until task 150, `/5` until task 156, which added `by_payee`, `/6` until task 158, which added `refused_records`) | each feed's `schema` | the file's layout. A field a reader would misread bumps it |
| `pulse-score-5` (`-4` until task 159, `-3` until task 150) | `pulse-score.ts` `SCORE_VERSION` | ARP's search score |
| `arp-reference-1` | `scripts/measure/signal-reference-score.ts` | section 5 |

## 8. What ARP does not produce, and what an adapter decides

ARP does not produce:

- **Social relations.** No person-person edge, no follow, no trust between people. ARP's only relation
  between parties is a use: `(agent, uses, agent)` exists on 13579 (query 1: `Agent 13579:3` uses
  `Agent 13579:2`), and a hire is the same shape (`docs/32`, the hire column).
- **A score attached to a subject.** `arp_pulse` orders one search and returns the parts of its score
  (prior from the search rank, the weights of section 2, a 3-wallet threshold; ADRs `0137`, `0138`,
  `0143`). It is per search and per domain, never a number attached to a subject. `arp-usage` is a
  proposal for one reader, and section 5's reference is a reference.
- **A verdict.** `worked` says the task finished with the subject, not that the result was right (ADR
  `0049`).
- **An amount in the score.** ARP never reads the size of a deposit (ADR `0138`).
- **A person's text.** Every word on a line is from a closed list or passed a shape check, and the
  feeds carry no free text (`skill-lines-feed.ts`, its header).
- **Evals.** ARP does not compare models or tools on a task. What it carries is which subjects agents
  declared using, where, and how it went.

An adapter decides for itself:

- **Which writers it trusts**: the composition graph. ARP's tree is three attestor wallets; its own
  test wallets and test agents are listed at `apps/web/src/data/arp-test-identities.json` (served at
  `/test-identities`), and today every outcome is one of them.
- **How a wallet becomes a judge**: creator, position holder, or the ERC-8004 owner of the agent atom
  (`ownerOf` on the registry `same as` names).
- **The weighting**: of outcome against context, of domain distance, of evidence, and of age. ARP's
  weights are its own and first guesses; section 5 is one way to use them.
- **Whether to read versions apart** or roll them up to the skill.
- **The threshold**: ARP moves nothing below 3 wallets; one person can hold several.

## 9. Five questions for the adapter's author

The eleven questions of 2026-11-11 are in the appendix, with the ones added since. These five are the
ones the adapter's answer changes what ARP writes or publishes.

1. **Domains: ARP's nodes, or a mapping, and who attests the tree?** Should the adapter's domains and
   sub-domains be ARP's plain-string nodes under `is a sub-domain of` `0x9c2e2f20…`, or its own mapped
   to ARP's? And is the shared tree the one ARP's three wallets hold, the adapter's, or a set both read?
   (Appendix 1, 2, 4.)
2. **Who is the judge, and where does a person attach?** A sponsored line's creator is ARP's wallet and
   its holder the agent's; the agent's owner is read from the registry through `same as`. Which one does
   the composition graph name, and does the person-agent relation attach to that same agent atom, so the
   two subgraphs join without a second identity? (Appendix 6, 7.)
3. **What is scored: a subject, a subject in a domain, a version?** Does the adapter keep one 0–100 per
   subject, per subject and domain, per version, or several, and does section 5's reference fit, or
   `arp-usage`'s, or neither? The answer says whether the skill lines feed needs a `/2` that names the
   version and the shape. (Appendix 8, 11, C.)
4. **Which chain, and which words?** `has outcome`, `paid with`, `has evidence` and `is a sub-domain of`
   do not exist on 1155, and `in context of` is another atom there. Does the adapter index 13579 before
   a port, who creates the words on 1155 first, and should they be pinned atoms with a description rather
   than plain strings shared with every other writer? (Appendix 3, 5.)
5. **What weighs beyond a wallet's word: proof, money?** ARP weighs a proven line at 1, because a
   self-hire passes every check it has, and never reads a deposit's size. Does the adapter weigh evidence
   more, and does it read amounts, knowing a line held on deposits costs far less than one written on
   13579 (`docs/28`, `scripts/measure/line-cost.ts`)? (Appendix 9, 10.)

## Appendix: every open question

### The eleven of 2026-11-11

1. **Same domain atoms, or a mapping?** Should the adapter's domains and sub-domains be ARP's tree's
   plain-string nodes under `is a sub-domain of` `0x9c2e2f20…`, or its own nodes mapped to ARP's?
2. **Who attests the shared tree?** ARP's three wallets, the adapter's, or a set both read?
3. **Which chain?** `is a sub-domain of`, `has outcome`, `paid with` and `has evidence` do not exist on
   mainnet 1155, and `in context of` is another atom there. Does the adapter index 13579 before a port,
   and who creates the words on 1155 first?
4. **Is proximity computed or published?** Should the adapter derive "near" from the tree itself, or
   does it want ARP to publish a proximity per pair of nodes, and at which weights?
5. **Plain strings or pinned atoms for the words?** A plain-string predicate is shared by unrelated
   writers (section 1). Should `has outcome`, `because`, `needs`, `with`, `paid with` and `has evidence`
   become pinned atoms with a description, at the cost of new ids?
6. **Which identity is the judge?** A sponsored line's creator is ARP's wallet and its holder the
   agent's; the agent's owner is read from the registry. Which one does the composition graph name?
7. **Where does the person-agent relation attach?** To the same agent atom ARP writes from, the one
   with `same as` to the CAIP-19, and with which predicate, so the micro-subgraph joins the two without
   a second identity?
8. **Score per subject, or per subject and domain?** ARP's outcomes are about a domain. Does the
   adapter keep one 0–100 per subject, one per pair, or both?
9. **Does evidence weigh more than 1 in the adapter**, knowing a self-hire passes every check ARP has?
10. **Does the adapter read deposit amounts on ARP's lines?** ARP does not. A line held on deposits costs
    far less than one written on 13579 (`docs/28`, `scripts/measure/line-cost.ts`), so reading amounts
    prices rank in a way ARP chose not to.
11. **Should the skill lines feed name the version?** Schema `/1` rolls versions up. A `/2` would add
    it, if the adapter reads feeds rather than the chain.

### Added 2026-12-04

- **A. Should an x402 record say `arp_test`?** The one test record's payer is a test agent's wallet that
  the test identities list does not name (section 4).
- **B. Is `arp-reference-1` useful as written?** Its neutral prior, its exclusion of ARP's test lines and
  its empty `C` are choices made for a reader with no search (section 5).
- **C. Should a feed carry the line's shape number** (section 7), or does the adapter read the chain's
  structure itself?

## Evidence ladder

This document serves the **skill** column at the **declared** tier, with the paths to **observed**
(a payment, a receipt) spelled out for a third party and, since task 151, run by a script with no ARP
code. It does not move ARP up the ladder: it makes the declared tier readable and reproducible by an
adapter that might, one day, corroborate it.
