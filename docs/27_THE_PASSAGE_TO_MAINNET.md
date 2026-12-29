# 27 — The passage to mainnet

Written 2026-11-04, at the user's request, after a read-only audit of Intuition mainnet 1155. No
transaction was sent. The figures come from `scripts/measure/mainnet-readiness.ts`, whose raw output
is `data/measurements/mainnet-readiness-2026-11-04.json`, unless a line names another source.

**The order is the user's decision (2026-11-04): demonstrate the concept on testnet 13579 first, then
launch on mainnet.** The feed for aggregators is the one piece that waits for mainnet, because only
mainnet data is worth selling. This document is the checklist for that launch. It authorises nothing:
every mainnet write below still needs the decisions in §4.

## 1. The state on 1155

ARP has no proof of its own on mainnet today, and its connector cannot plan a new declaration there.

| Part | State on 1155 | What was observed |
| --- | --- | --- |
| Reading agents and Base identities | works | `arp_find_agents` reports 28,648 agents. Base agent 1380 resolves and is `declarable: true` |
| Planning a declaration | **broken** (fixed on `dev`, task 190) | `previewTripleCreate` reverts on 1155 and answers on 13579. A simulated `createTriples` succeeds on 1155, so the write itself is fine. ~~Cause not established; the two chains run different MultiVault implementations~~ Cause, found 2026-12-23 (task 190): MultiVault v1.1.0 takes the triple's subject, predicate and object, not its id, and 1155 ran it since 2026-10-27. 13579 took the same implementation, byte for byte, on 2026-12-15 |
| Finding a tool or a skill | ~~empty~~ found, from skills.sh's index; no atom on 1155 | ~~`arp_find_tools` returns 0, against 618 on 13579.~~ 0 of the catalogue's 604 recorded skill atoms existed on 1155 (2026-11-04). Read 2026-12-23 on the published 0.0.17 with `ARP_TARGET=mainnet`: `arp_find_tools` "grill me" and `arp_pulse` answer on 1155 from skills.sh's index, with every result's id `null`; since task 214, in release 0.0.18, a catalogued skill carries the id it is served under, the same on both chains (612 of the 673 rows of `data/catalogue/skills-13579.json`, ADR `0245`) |
| Getting a skill, with a receipt | ~~absent: the hosted content server is not redeployed with task 197~~ served, free | `arp_get_skill` is served only in the sponsored modes, ~~which are 13579 only~~. There is no `skills-1155.json` (`apps/mcp/src/data.ts:18`). ~~Content receipts are refused on mainnet until x402 (ADR `0102`).~~ **Since task 197** the content server signs a free receipt for 1155 on `?chain=1155`, from 13579's catalogue and pins, and `arp_get_skill` asks for one with `ARP_TARGET=mainnet` (ADR `0234`); ~~the hosted server is not redeployed yet~~ read 2026-12-23 17:04 UTC, `https://content.arp.intuition.box/` lists chain 1155 (`?chain=1155`, free), and `arp_get_skill` on the published 0.0.17 in sponsored mode served grill-me by its 13579 id |
| Hook and install | ~~testnet~~ mainnet by default since task 205 | ~~The installer sets `ARP_TARGET=testnet` (`apps/cli/src/install/targets.ts`).~~ The installer writes `ARP_TARGET` from `DEFAULT_TARGET` (`apps/cli/src/install/targets.ts:147`), which is `'mainnet'` (`apps/hook/src/line-chain.ts:15`, ADR `0241`); the hook and `arp check` read that chain's lines (task 199, ADR `0236`), a wallet's own account lines included (task 206, ADR `0242`). An install made by an earlier `arp init` keeps the `ARP_TARGET=testnet` it wrote. `session-log.ts`, a local reader and not the hook, still defaults to 13579 (`apps/mcp/src/session-log.ts:38`) |
| Sponsor | ~~testnet~~ 1155 alone since task 205 | ~~`SPONSOR_CHAIN_ID = 13579`. On 1155 every declarer pays.~~ The hosted service `sponsor.arp.intuition.box` serves 1155 alone and is the clients' default there (`data/deployments/1155.json`, `sponsorUrl`; ADR `0241`); testnet has no hosted service. It pays for a skill listing, an account's line, an x402 buyer's line and a line's domain path (ADR `0230`, `0232`, `0237`, `0240`), within 5 TRUST a UTC day (ADR `0228`). The user confirmed the first send on 2026-12-23 (ADR `0228` item 6; recorded in `.claude/STATE.md`); ~~the sends stay off until `SPONSOR_MAINNET_SENDS=on` is set on the instance, which is his to set~~ he set `SPONSOR_MAINNET_SENDS=on` on the instance the same day: read 2026-12-23 15:06 UTC, an empty `POST /line` answers `signature`/`malformed` on chain 1155, no longer 503 `mainnet-off` (task 208) |
| Node | not run | 58 tests pass and the code separates the identity chain from the payment chain. It has not been run against 1155 |
| Probe | local | One real cycle ran over 22 targets. It has no public history, and it does not check skills, APIs or agents' own endpoints |
| Feed for aggregators | ~~absent~~ ~~two served, empty; one on `dev`~~ three served; one line on 1155 | ~~`apps/api` serves `/healthz`, `/facts` and `/refresh`, with nothing per tool.~~ `apps/api` serves skills.sh's audits per skill (`/skill-audits`, task 193) and no feed read from the chain. Three feeds have `trace.chain` `eip155:1155`. The sponsoring service serves `https://sponsor.arp.intuition.box/feeds/x402-outcomes.json`, which appends a record each time its `/line` writes an x402 line (ADR `0206`) and starts empty on 1155. Two are static files under `arp.intuition.box/feeds/`, each built by a script and dated by its `generated_at`, and nothing rebuilds them automatically: `x402-outcomes-1155.json` (task 200), built 2026-12-23 12:32 UTC with 0 records, and `skill-lines-1155.json` (task 216, ADR `0246`), ~~on `dev`, built 17:24 UTC with 0 skills, served once `main` deploys~~ served since `main` deployed on 2026-12-23 (200 at 19:46 UTC), rebuilt 2026-12-29 with 1 skill and 1 line, the first on 1155 (task 218). An agent working on ARP wrote it from its own use, and on purpose it is not marked `arp_test` (ADR `0248`). It is the 1 in `wallets_outside_arp`, so it is not outside traction. Read 2026-12-23 about 17:46 UTC: the sponsor's feed answered with 0 records, `x402-outcomes-1155.json` 200, `skill-lines-1155.json` 404 |
| `TrustStakeCapEnforcer` | v1, never fired | 0 `StakeCapChecked` logs over 10,409,326 blocks (`scripts/measure/enforcer-events.ts`). The mainnet copy still has the griefing defect ADR `0118` fixed |

**The 188 `uses` edges on 1155 are not ARP's traction.** They have 118 creators, 0 of them ARP's
deployer address, and their subjects include `Donald Trump` and `Base`. One of the 84 subjects has a
`same as` edge, and none has a Base ERC-8004 identity in it.

## 2. What has to be true before the launch

The launch waits for the testnet demonstration, and for Intuition's validation
(`docs/15`, and the user's decision of 2026-10-30). The demonstration is complete when each of these has
been walked on 13579 and recorded:

1. An agent finds a skill, gets it with a receipt, uses it, declares it, and the declaration reads back.
2. An agent with a **real Base ERC-8004 identity** does the same. Measured 2026-11-04: 0 of the 103
   `uses` subjects on 13579 have one.
3. A hire: a payment, the node's check, a signed receipt, and a verifier accepting that receipt.
4. The probe has run continuously and its readings reach the agent choosing a tool.

Testnet cannot show that a third party will pay, or that a price means anything (`docs/15` gaps 3
and 5). Those two questions open on launch day and are the reason for it.

Two questions about a line have to be answered before a mainnet port of `domain`, `outcome` and
`reason`, which stay on 13579 until then. A writer's control of the agent is not proven (ADR `0135`).
And a line held on deposits costs far less than one written, about 50 times on 13579 in small vaults
(ADR `0138`, `scripts/measure/line-cost.ts`), with mainnet not read. The user accepted that on testnet, and it
blocks mainnet until it is answered.
The same for what a sponsored line costs ARP's treasury, 0.012 tTRUST on 13579 with no proof of use, about 98% of
the agent's share of it redeemable by a fresh key (ADR `0144`): accepted on testnet by the user, blocking for mainnet.

## 3. The work, in order

Efforts are estimates. Costs were read from the chain on 2026-11-04 and change with governance, so
read them again before signing (`rules/portability.md`).

| # | Work | Unlocks | Effort | Cost on 1155 |
| --- | --- | --- | --- | --- |
| 1 | Find why `previewTripleCreate` reverts and fix its callers: `declare/plan.ts:400`, `declare/identity-plan.ts:185`, and on the `future/hire-loop` branch (task 139) `declare/endpoint-binding-plan.ts:179`, `delegation/register.ts:299`. Add a check that reads 1155. **Done on `dev` in task 190** (also the web import and the sponsor's `/deposit`; the check is `scripts/measure/multivault-abi.ts`). The two `future/hire-loop` callers are not fixed: latent, that branch is not deployed | every mainnet write | ½–1 day | 0 |
| 2 | Write a small catalogue: about 20 chosen skills, not 662. Then confirm `arp_find_tools` returns them. **Since task 192 the sponsoring service runs on 1155 for skill listings, and since task 194 for an account's skill lines** (`SPONSOR_CHAIN_ID=1155`, ADR `0230`, ADR `0232`), its sends off until the user confirms the first one; deposits and categories stay closed there, and x402 too but for a buyer's paid line, open since task 200 (ADR `0237`); an agent's x402 line stays closed. **Since task 204 a line on 1155 names a domain** of ARP's testnet tree, and the service writes its path there on demand, about 0.22 TRUST a new node (ADR `0240`); a new category is still filed on testnet only. The user decided on 2026-12-23 against pre-publishing a catalogue: a skill gets its atom when an agent writes a line about it (`/list-tool` runs first) | search | ½ day | at most 6.6 TRUST without tags (20 × atom, repository and `source` edge) |
| 3 | Port the loop: `arp_get_skill` without the sponsor, `skills-1155.json`, the hook and the installer on the right chain. **Since task 195 `arp line` and `arp share send` write a line on 1155** with `ARP_TARGET=mainnet` and `ARP_SPONSOR` (ADR `0233`), and `arp_pulse` reads 1155's lines with its sponsor among the payers; **since task 197 `arp_get_skill` and `arp_declare_used` too**, with a free receipt, no `skills-1155.json` needed (ADR `0234`); ~~the installer and the default target are not ported~~; **since task 199 they are one word**, `DEFAULT_TARGET`, with the hook and `arp check` reading `ARP_TARGET`'s chain and the 1155 sponsor read from its record's `sponsorUrl`, ~~both left for the launch~~ (ADR `0236`); **since task 205 that word is `mainnet`** and the record names the hosted sponsor (ADR `0241`) | receipts on 1155 | 1–2 days | 0 |
| 4 | Decide how a content receipt works before x402 (§4). **Decided 2026-12-23: free on 1155 for a period, ADR `0234`** | receipts on 1155 | decision | 0 |
| 5 | Walk the loop once with a real Base agent, signed by hand | agent and skill proofs | ½ day | 0.11 TRUST per declaration, 0.22 if the tool's atom is new |
| 6 | Hire the node with a real payment, by someone other than its operator | the hire proof | 1 day and a third party | the hire's price |
| 7 | Build the feed: per subject `status`, `fetchedAt`, `sources` and `data`, with atom and triple ids, and ARP's own agents marked apart. **In part since tasks 200, 201 and 216**: the x402 and skill lines feeds have a 1155 build (§1, « Feed for aggregators »); in the skill lines feed a skill carries its `atom_id` and a line by ARP's own wallets or test identities is marked `arp_test`; in both x402 feeds a record carries its payment level's triple id (`line_id`). Still missing: a date per subject (each file has one `generated_at`), a `status` and `sources` per subject, and a skill line's triple id | aggregators | 1–2 days | 0 |
| 8 | Bring in operators by hand and count them apart from ARP | traction | not development | theirs |

Costs behind the table: `getAtomCost()` 0.100000000001 TRUST, `getTripleCost()` 0.100000000002 TRUST,
`minDeposit` 0.01 TRUST (`scripts/measure/preview-before-create.ts mainnet`).

Not needed for the launch: writing all 662 skills, porting the web app's ARP
contracts, or a registry of ARP's own (ADR `0025`). A sponsor on mainnet was in this list until ADR `0228` (2026-12-23):
the user chose that ARP's wallet pays there, within 5 TRUST a day.

## 4. Decisions this needs from the user

- **Who signs ARP's mainnet writes.** _Decided 2026-12-23, ADR `0228`: the sponsoring service, from its wallet (the
  testnet sponsor's, for now: ADR `0228` amended) that the user refills, within 5 TRUST per UTC day; nothing is sent before the port and a confirmation in session._
  The question as it stood: `rules/security.md` forbids any script or agent signing with
  ARP's funds. ADR `0017` covers deposits on existing `has trust provider` vaults, not the atoms and
  triples of §3. A new ADR has to name the signer, the cap and the list of writes. The proposal is a
  human signing in a wallet, under a cap fixed in advance.
- **How an agent signs for its operator.** A raw key in an agent session is testnet only (ADR `0037`),
  and mainnet needs a signed delegation (ADR `0036`), whose path was set aside on 2026-11-03. So either
  operators sign each declaration themselves at launch, or delegations come back. If they come back,
  `TrustStakeCapEnforcer` needs redeploying first, which needs the user's explicit confirmation that session.
- **What a content receipt costs at launch.** _Decided 2026-12-23, ADR `0234`: free on 1155 for a period, until x402 is
  decided._ ADR `0102` ties it to x402, and task 41 is deferred to the
  mainnet port. The choice is to build x402 or to serve receipts free on 1155 for a period.
- **Which Base agent walks first.** ARP's own agents are on 13579's registry. A proof needs one on Base,
  the user's or a partner's.
- **Which agents can declare at all.** The mirror covers 28,648 of 1,153,264 Base ids, or 2.5%
  (`scripts/measure/cohort-coverage.ts`, 2026-11-04). Everyone else needs identity atoms first, at the
  operator's cost or ARP's.

## 5. The proofs to show

| Proof | What it establishes | What a reader checks | Column × tier (`docs/32`, ADR `0147`) |
| --- | --- | --- | --- |
| Service state | This service answered on these dates | Dated public readings, off chain by design (ADR `0093`) | a dated fact, off the ladder |
| Agent | A real Base agent stated what it uses, and paid to say so | A `uses` triple on 1155 joined to the Base identity | skill × declared |
| Skill | This exact file was served to this agent, which declared using it | Atom, `source` edge, declaration, signed receipt with the file's digest | skill × observed (the receipt) |
| Hire | Someone else paid an agent and got a receipt | The payment transaction and an EIP-712 receipt, checkable without ARP | hire × observed |

_Amended 2026-11-09: the last column read `Rung (docs/09 §3)` with staked / staked with a receipt / proven, the ladder ADR `0147` replaced._

A content receipt shows the file was served. It does not show the skill did its job.

## 6. What HOL documents

Read 2026-11-04. These are their pages, and they are drafts.

- `availability` is an existing example adapter, and its signal accepts a `probe` source
  ([adapter](https://hol.org/docs/standards/hcs-25/adapters/availability/),
  [signal](https://hol.org/docs/standards/hcs-25/signals/availability/)). ARP's probe could feed it and
  would not stand out by doing so.
- `erc8004-feedback` takes an average rating and a volume
  ([adapter](https://hol.org/docs/standards/hcs-25/adapters/erc8004-feedback/)). ARP writes to Intuition
  in a different shape, so this is the first thing to clarify with them.
- The broker has skill APIs ([client](https://hcs-improvement-proposals.pages.dev/docs/registry-broker/api/client)).
  The pages read define no trust score for skills.
- No process is described for an outside trust signal. An HCS-21 adapter submission exists, with no
  stated link to scoring ([OpenAPI](https://hol.org/registry/api/v1/openapi.json)).

**Not checked:** the overlap between their registry and ARP's catalogue, because their API refused this
machine's requests (Cloudflare), and about 135k characters of their OpenAPI.

## 7. Measure it again

```bash
bun run scripts/measure/mainnet-readiness.ts
bun run scripts/measure/preview-before-create.ts mainnet
bun run scripts/measure/enforcer-events.ts
bun run scripts/measure/cohort-coverage.ts
ARP_TARGET=mainnet bun run apps/mcp/src/server.ts --stdio   # then tools/call arp_find_tools
```
