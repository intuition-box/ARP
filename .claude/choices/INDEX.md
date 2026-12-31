# ADR index

**Generated** 2026-12-31 by `scripts/build/build-claude-index.ts`. Do not edit by hand — rerun the script.

243 decisions. Newest last. `choices/README.md` says when to write one.

## Not accepted

Read these before relying on them.

- **0015** (Accepted in part — the trust-provider role is **rejected** by ADR `0046`) — Adopt the canonical Intuition ERC-8004 pattern; ARP publishes as a trust provider
- **0032** (Accepted. One exception since ADR `0215` (2026-12-06): a buyer's x402 line, written by the sponsoring service with no agent, is about the payer's `caip10:` account atom, on purpose and documented as invisible to a reader that starts from an ERC-8004 agent.) — A `uses` edge is a claim about the identity, not a record of the account
- **0041** (Accepted. Amended by `0082` (2026-10-30): a `packages/graphql` read layer goes under it.) — One protocol package, not two, and it is called what it is
- **0045** (Accepted. **Amended by ADR `0092`** (2026-10-30): ARP may host a service that pays or) — the invariant is the request path, not the runtime
- **0046** (Superseded by `0137` (2026-11-05): ARP will compute a score. This still describes what ships until one does.) — ARP scores nobody; it makes staking possible and reads the result
- **0052** (Accepted. **Amended by ADR `0183`** (2026-11-10): a package that ships the MCP server (the Claude Code plugin, the Gemini extension) ships `apps/cli/assets/plugin-skill.md`, which sends the agent to the tools and holds no query; `skills/arp/SKILL.md` stays the procedure for an agent with nothing installed.) — the procedure is the product for the "use" half; the connector is a convenience
- **0057** (Accepted — 2026-10-27, on the user's instruction to close everything open.) — Brand identity v0.3: The Source, Saffron, Archivo + Geist Mono
- **0080** (Accepted. **Amended by ADR `0094`** (2026-10-30): constraint 2 holds for a declaration) — The node signs for what it served, and for nothing else
- **0082** (Accepted. Amends `0041` (a `packages/graphql` under the protocol package).) — Three apps: the MCP server, the agent node and the runtime hook are different programs
- **0083** (Accepted; the v1 format is superseded for new receipts by v2 (ADR `0101`, task 44)) — The hire receipt is EIP-712, names the agent like ERC-8004, and uses the payment as its nonce
- **0087** (Accepted, one point open (below)) — A tool is its package, and its repository is its source
- **0088** (Accepted. Amends the one-word rule of 2026-10-28 (`scripts/seed/seed-domain-tree.ts`,) — A label is one word, unless a compound is necessary
- **0089** (Accepted. Amended by ADR `0145`, 2026-11-06: the Claude Code plugin carries the CLI, so its manifest is no longer thin.) — One installer: one npm package, a thin native manifest per runtime
- **0090** (Accepted. Extended 2026-10-30 by task 33i — see "Extension: captures" at the end.) — What the hook records: outcome and identity, never content or credentials
- **0093** (Accepted. **Renumbered from `0089` on 2026-10-30**: it shared that number with `0089-one-installer-one-package-thin-manifests.md`, which was written first. Commits before the rename cite it as `0089`.) — The probe is not the pulse
- **0094** (Accepted. **Amended 2026-10-30 for testnet**: everything is sponsored. User decision,) — ARP is the directory and the verifier, never the relay; a proof is the condition of a sponsored deposit
- **0095** (Proposed) — The install handshake binds a node key that both the owner and the node sign for
- **0096** (Proposed. **Amended 2026-10-30 for testnet**, after ADR `0094`'s status line recorded) — The sponsoring service sponsors only a proof with a price, and keeps its record on disk
- **0098** (Accepted for point 9 (user decision, 2026-10-30, _« ok option 2 »_); the rest Proposed, reviewed by `contract-reviewer` (PASS, 2026-10-30); ~~one decision open~~ the open decision is **answered: a v2 receipt** (user decision, 2026-10-30, carried out by task 44, ADR `0101`)) — The receipt enforcer verifies the v1 hire receipt as signed, and binds the term through its terms
- **0099** (Deferred (mainnet)) — Sponsorship is a match on the agent's own deposit, paid after it has been held
- **0100** (Proposed) — `/account` revokes through a one-shot delegation, keeps a list, and holds no key
- **0101** (Proposed; the v2 receipt itself is the user's decision (2026-10-30), the shape is this task's) — The hire receipt v2 names the one verifier it is for, and the hirer chooses it
- **0102** (Accepted; the content route on mainnet amended 2026-12-23 by ADR `0234` (below)) — x402 is for mainnet; on testnet consulting ARP is free
- **0113** (Deferred (mainnet port). The user's decision, 2026-11-02: « intéressant mais inutile en) — Who may speak for an agent's identity: trusted writers, the market, then ambiguity
- **0137** (Accepted. Its design is open.) — ARP will compute a score
- **0138** (Accepted. Amended by ADR `0159`, 2026-11-09: a fifth reason, `no-delivery`. Amended by ADR `0205`, 2026-12-04: a sixth and a seventh, `timed-out` and `proof-only`, which weigh nothing in the score.) — A line is written in form B, has a closed reason, and money does not weigh in the score
- **0140** (Accepted; its "writes `worked` never" superseded by `0169` (2026-11-10)) — The hook records a skill's failure, in one file, and writes `worked` never
- **0144** (Accepted. Amended by ADR `0159`, 2026-11-09: a line about an endpoint is sponsored when it names a payment the agent made. Its context's "a server holding an agent key does not run the search package" holds until ADR `0201`, 2026-11-12: such a server runs only the bundled copy.) — A sponsored line asks no proof of use, and its key stays out of the plugin's server
- **0145** (Accepted. Amended 2026-11-06 for the Claude Code plugin, at the end: it no longer goes through `npx`.) — The published CLI carries viem and has no dependency
- **0148** (Accepted (design; nothing built)) — The hire loop reuses x402, ERC-8183 and ERC-8004, and checks the payment at read time
- **0152** (Accepted; §5, §6 and §6's 2026-11-10 amendment reversed by ADR `0197` (2026-11-11: the) — The landing is one camera through a galaxy, and the claim field is on it
- **0154** (Proposed) — Public read pages are dated static snapshots, not a live endpoint
- **0155** (Accepted. Amended by ADR `0161` (2026-11-10): ARP's hosted read-only MCP endpoint receives the words of a caller who chooses it, and keeps none; point 3 holds for everything a person installs.) — A word names a node through a local alias table; the words never leave the machine
- **0159** (Accepted. Amended by ADR `0205`, 2026-12-04: `no-delivery` (point 3) now requires that the seller answered; "paid, nothing back" with the loss on the buyer's side is `timed-out` or `proof-only`. Amended by ADR `0214`, 2026-12-06: point 6's "a wallet other than ARP's stands behind every level" has one exception, a buyer's line, kept on the buyer's signed request when the payer signed it and holds the line's agent (`backed_by: "signature"`). Amended by ADR `0215`, 2026-12-06: that line is about the payer's own `caip10:` account on the network it paid on, not an agent.) — An x402 line names its payment in one more level, and a feed keeps it only when the payment checks
- **0164** (Accepted (the user saw both versions, 2026-11-10; on `feat/95-agent-lines`)) — The agent page leads with lines, and shows no payment yet
- **0169** (Accepted. **Amended by ADR `0179`** (2026-11-10): asked when the skill loads, read at `Stop`, never continuing the turn; points 1, 2, the loop guard and the token cost below are superseded there.) — The model says whether a skill worked, at the end of a turn, once per skill
- **0182** (Accepted (the user approved the design, 2026-11-10)) — Before you install answers the questions a person asks, in the content column
- **0185** (Accepted (the decision). ~~Not built: the code waits for the user's return.~~ **Built by task 127, and amended by ADR `0192`** (2026-11-11): the version hangs from the skill, `(skill, version, sha256:<digest>)`, and the line uses that triple; it is not a level of the line, as item 1 below says.) — A skill's version is the digest of its directory, and a line will carry it
- **0192** (Accepted. Amends ADR `0185` on where the version hangs; the digest stays `0185`'s.) — A line names what its subject is, which version was used, and what backs it
- **0201** (Accepted. Amended by ADR `0217`, 2026-12-09: where the host refuses to start the bundled copy with its own runtime (Claude Desktop, `ERR_MCP_NODE_HOST_NOT_NODE`), it starts with a `node` found on `PATH`, or the search says to install Node.js 22.) — The search package is bundled in the release, and runs beside an agent key
- **0214** (Accepted. Superseded in part by ADR `0215`, 2026-12-06: points 2 to 4 (the agent minted for a buyer) and point 7 (the call outside the MultiVault) are withdrawn, and point 5's subject condition is replaced: the line is about the buyer's own `caip10:` account, and nothing is minted.) — An x402 buyer writes its line with one signature, and ARP gives it an agent
- **0217** (Accepted. Amended by ADR `0225`, 2026-12-23: with no `node` on `PATH` either, the server makes the request `skills find` makes itself.) — The bundled search starts with a `node` on `PATH` where the host refuses its own runtime
- **0222** (Accepted. **Amended by ADR `0251`, task 230:** the list chooses and orders one table, `/x402`'s most called endpoints, stated as the list's; it still moves no ARP order.) — Observed first: ARP shows what is already on the record before any line exists, and lines are added on top
- **0223** (Accepted. **Amended by ADR `0250`, task 229:** the chain read covers 30 days, at most 60 log calls a read. **Amended by ADR `0251`, task 230:** the record is also served on `GET /x402/payee` and `GET /x402/listed`, and the list's 25 most called payees are read in advance. **Amended by ADR `0252`, task 231:** the feed carries the chain reads, keyed by payee.) — The observed record is read off the request, on demand for the chain, and served on the endpoint read only
- **0228** (Accepted; item 1 amended 2026-12-23 (below)) — On mainnet, ARP's sponsoring wallet pays for its users, within 5 TRUST a day
- **0230** (Accepted; item 2 amended 2026-12-23 by ADR `0232` (below)) — The sponsoring service runs on mainnet, skill listings first, sends off until confirmed
- **0232** (Accepted; Consequences amended 2026-12-23 by ADR `0239` (the pre-created edge); item 6 lifted 2026-12-23 by ADR `0240`; item 4 amended by ADR `0242`) — On mainnet a line is about the signer's account, its positions are the service's, and its signature backs it
- **0233** (Accepted; Consequences amended 2026-12-23 by ADR `0234` (below)) — A client writes a mainnet line as its key's account, opted into, through a named sponsor
- **0235** (Accepted; item 3's x402 feed amended 2026-12-23 by ADR `0237`: mainnet has its own feed.) — The web app on either chain: one deployment record per chain, and the switch offered by default
- **0238** (Accepted; its first alternative taken by ADR `0244`; the 1155 file committed by ADR `0246`) — The skill lines feed reads 1155 too, and a wallet's account line is the wallet's
- **0239** (Accepted; a gap in its premise closed by ADR `0242` (an agent's identity atom labelled `caip10:` is refused)) — An account line stands on its subject, not on who created its edge
- **0250** (Accepted. Amends ADR `0223` on the window and the call cap only.) — The observed chain read covers 30 days, the list's own window
- **0251** (Accepted. Amends ADR `0223` on where the observed record is served and when the chain is read, and ADR `0222` on its drift check that a third party's list "moves no order": here the list chooses and orders the 25 endpoints `/x402` shows.) — `/x402` shows the x402 list's most called endpoints, their payees read in advance
- **0252** (Accepted. Amends ADR `0223`, which left the feed file unchanged.) — The x402 feed carries the chain reads of payees, as an added field, schema 7
- **0253** (Accepted. Settles the question task 225 left open (`docs/tasks/225-skill-catalogue-modules.md` lines) — A skill repository is pinned at its own listing time, and a held pin never moves

## All

| # | date | status | decision |
| --- | --- | --- | --- |
| [0001](0001-claude-meta-architecture.md) | 2026-05-19 | Accepted | Claude meta-architecture: rules/skills/agents/learning/choices |
| [0002](0002-hackathon-pivot-metamask-cookoff.md) | 2026-05-19 | Accepted | Hackathon pivot: target MetaMask Dev Cook-Off |
| [0003](0003-metamask-skills-vendored-locally.md) | 2026-05-19 | Accepted | Vendor MetaMask `web3-tools` skills locally into the ARP repo |
| [0004](0004-bear-trap-as-enforcer-reference.md) | 2026-05-19 | Accepted | MetaMask as canonical reference, Bear Trap as supplementary example for enforcers (Task 02b) |
| [0005](0005-intuition-skill-vendored-locally.md) | 2026-05-19 | Accepted | Vendor the `intuition` skill locally + correct the skill name across the architecture |
| [0006](0006-task-01-spec-revision.md) | 2026-06-01 | Accepted | Task 01 spec revised to post-pivot (Bun + Intuition Testnet) |
| [0007](0007-module-registry-gas-target-revision.md) | 2026-06-01 | Accepted | `ModuleRegistry.registerModule` gas target revised from <200k to ~300k |
| [0008](0008-arp-module-uri-coupling-via-intuition-pinning.md) | 2026-06-01 | Accepted | ARP module `schemaURI` and Intuition atom URI are the same Intuition-pinned Thing |
| [0009](0009-smart-account-deploy-via-simple-factory.md) | 2026-06-01 | Accepted | Smart Account deployed via SimpleFactory for Task 03b; Bundler deferred to Task 04b |
| [0010](0010-scope-reanchor-two-layer-reputation-and-track-selection.md) | 2026-06-03 | Accepted | Scope re-anchor: two-layer reputation model + final hackathon track selection |
| [0011](0011-app-test-scope-services-only.md) | 2026-06-03 | Accepted | App test scope: services only, no hooks/components |
| [0012](0012-agent-positioning-via-two-delegations.md) | 2026-06-03 | Accepted | Agent positioning via two delegations (publish + compose) |
| [0013](0013-module-registry-schema-uri-uniqueness.md) | 2026-06-03 | Accepted | ModuleRegistry enforces schemaURI uniqueness |
| [0014](0014-agent-identity-as-caip10-atom.md) | 2026-06-09 | Accepted | Agent identity atom is CAIP-10, not a pinned Thing |
| [0015](0015-adopt-canonical-intuition-erc8004-pattern.md) | 2026-07-23 | Accepted in part — the trust-provider role is **rejected** by ADR `0046` | Adopt the canonical Intuition ERC-8004 pattern; ARP publishes as a trust provider |
| [0016](0016-intuition-writes-move-server-side.md) | 2026-09-16 | Accepted | Intuition writes move server-side; the browser stops pinning |
| [0017](0017-arp-stakes-real-trust-on-mainnet.md) | 2026-09-16 | Accepted | ARP stakes real TRUST on Intuition mainnet |
| [0018](0018-trust-panel-design-and-join.md) | 2026-09-16 | Accepted | The trust panel: one alarm colour, an evidence-weighted score, and a two-edge join |
| [0019](0019-erc8004-connector-surface-deviations.md) | 2026-09-16 | Accepted | `@arp-protocol/erc8004` public-surface deviations from the Task 07 spec |
| [0020](0020-package-local-prettier-config-for-app.md) | 2026-09-16 | Accepted | A package-local Prettier config for `app/` |
| [0021](0021-coverage-follows-evidence.md) | 2026-09-16 | Accepted | Read coverage is total; write coverage follows evidence |
| [0022](0022-repoint-the-router-at-the-active-commitment.md) | 2026-09-16 | Accepted | Re-point the router at the active commitment, retire the narrative check |
| [0023](0023-cohort-listing-reads-the-atom-market-across-every-curve.md) | 2026-09-16 | Accepted | The cohort listing reads the atom market across every curve |
| [0024](0024-a-cohort-row-refuses-an-ambiguous-identity.md) | 2026-09-16 | Accepted | A cohort row refuses an ambiguous identity rather than picking one |
| [0025](0025-no-module-registry-on-mainnet.md) | 2026-09-16 | Accepted | No `ModuleRegistry` on mainnet; domain lives in the graph |
| [0026](0026-import-links-the-agent-to-its-operating-account.md) | 2026-09-16 | Accepted | The import links the agent to its operating account with `same as` |
| [0027](0027-mint-into-the-canonical-registry.md) | 2026-09-16 | Accepted | ARP mints into the canonical ERC-8004 registry, not its own |
| [0028](0028-tab-strip-carries-the-comparison.md) | 2026-09-17 | Accepted | The tab strip carries the comparison, and ARP gets a tab |
| [0029](0029-the-page-states-facts-and-stops-explaining-them.md) | 2026-09-17 | Accepted | The page states facts and stops explaining them |
| [0030](0030-the-use-edge-is-chosen-on-meaning.md) | 2026-10-16 | Accepted | The `use` edge is chosen on meaning, not on publication |
| [0031](0031-claims-carry-their-bounds.md) | 2026-10-16 | Accepted | A claim carries its bounds, or it is not written |
| [0032](0032-the-use-edge-is-a-claim-about-the-identity.md) | 2026-10-16 | Accepted. One exception since ADR `0215` (2026-12-06): a buyer's x402 line, written by the sponsoring service with no agent, is about the payer's `caip10:` account atom, on purpose and documented as invisible to a reader that starts from an ERC-8004 agent. | A `uses` edge is a claim about the identity, not a record of the account |
| [0033](0033-the-hackathon-surface-is-set-aside.md) | 2026-10-17 | Accepted | The hackathon surface is set aside; agents bring their own identity |
| [0034](0034-the-deposit-is-the-attestation.md) | 2026-10-19 | Accepted | The deposit is the attestation |
| [0035](0035-the-agent-stakes-its-own-trust-and-arp-is-not-a-party.md) | 2026-10-19 | Accepted | The agent stakes its own operator's TRUST, and ARP is not a party |
| [0036](0036-an-agent-may-stake.md) | 2026-10-19 | Accepted | An agent may stake. That is what ARP is. |
| [0037](0037-an-agent-session-may-sign-on-testnet.md) | 2026-10-19 | Accepted | An agent session may sign on testnet 13579 with the operator's key |
| [0038](0038-the-write-path-is-a-plan-not-a-transaction.md) | 2026-10-19 | Accepted | The write path is a plan, not a transaction |
| [0039](0039-the-deposit-goes-on-the-edge.md) | 2026-10-19 | Accepted | The deposit goes on the edge, not on the tool's atom |
| [0040](0040-the-cap-bounds-the-amount-not-the-kind.md) | 2026-10-19 | Accepted | The cap bounds the amount, not the kind |
| [0041](0041-one-protocol-package-not-two.md) | 2026-10-19 | Accepted. Amended by `0082` (2026-10-30): a `packages/graphql` read layer goes under it. | One protocol package, not two, and it is called what it is |
| [0042](0042-a-vault-s-assets-are-not-evidence-of-a-stake.md) | 2026-10-19 | Accepted | A vault's assets are not evidence of a stake; its position count is |
| [0043](0043-a-retraction-is-greppable-or-it-is-partial.md) | 2026-10-19 | Accepted | A retraction is greppable, or it is partial |
| [0044](0044-tool-is-the-one-word.md) | 2026-10-20 | Accepted | "Tool" is the one word on screen; two rule lines corrected |
| [0045](0045-the-invariant-is-the-request-path-not-the-runtime.md) | 2026-10-20 | Accepted. **Amended by ADR `0092`** (2026-10-30): ARP may host a service that pays or | the invariant is the request path, not the runtime |
| [0046](0046-arp-scores-nobody.md) | 2026-10-20 | Superseded by `0137` (2026-11-05): ARP will compute a score. This still describes what ships until one does. | ARP scores nobody; it makes staking possible and reads the result |
| [0047](0047-the-mirror-is-a-prerequisite-and-signing-is-a-separate-program.md) | 2026-10-20 | Accepted | the mirror is a prerequisite nobody listed, and signing is a separate program |
| [0048](0048-arp-does-not-mirror-8004-feedback.md) | 2026-10-20 | Accepted | ARP does not mirror ERC-8004 feedback; it reads it beside its own claims |
| [0049](0049-arp-does-not-calibrate.md) | 2026-10-20 | Accepted | ARP does not calibrate, and the positioning says what it does instead |
| [0050](0050-a-css-token-gate.md) | 2026-10-20 | Accepted | a gate for CSS custom properties, because neither existing gate reads a class name |
| [0051](0051-arp-points-and-prices-it-stores-nothing.md) | 2026-10-20 | Accepted | ARP points at things and prices opinions about them; it stores nothing |
| [0052](0052-the-procedure-is-the-product-for-the-use-half.md) | 2026-10-20 | Accepted. **Amended by ADR `0183`** (2026-11-10): a package that ships the MCP server (the Claude Code plugin, the Gemini extension) ships `apps/cli/assets/plugin-skill.md`, which sends the agent to the tools and holds no query; `skills/arp/SKILL.md` stays the procedure for an agent with nothing installed. | the procedure is the product for the "use" half; the connector is a convenience |
| [0053](0053-every-term-is-born-with-a-position.md) | 2026-10-21 | Accepted | Every term is born with a position |
| [0054](0054-a-tool-atom-is-derived-from-its-url.md) | 2026-10-21 | Accepted | A tool's atom is derived from its URL |
| [0055](0055-one-contract-not-five.md) | 2026-10-21 | Accepted | One contract, not five |
| [0056](0056-the-market-on-an-agent-is-on-its-atom-and-the-edge-is-a-receipt.md) | 2026-10-21 | Accepted | the market on an agent is on its atom; the edge is a receipt, not a market |
| [0057](0057-brand-identity-the-source.md) | 2026-10-21 | Accepted — 2026-10-27, on the user's instruction to close everything open. | Brand identity v0.3: The Source, Saffron, Archivo + Geist Mono |
| [0058](0058-the-network-banners-come-off.md) | 2026-10-27 | Accepted | The network banners come off; the warning lives at the signature |
| [0060](0060-arp-records-it-does-not-broker.md) | 2026-10-27 | Accepted | ARP records a use; it does not broker one |
| [0061](0061-the-toggle-governs-writes.md) | 2026-10-27 | Accepted | The chain toggle governs writes, and the chain rides on the quote |
| [0062](0062-one-door-for-your-agent-and-it-mints-on-base.md) | 2026-10-27 | Accepted | One door for your agent, and the mint goes to Base |
| [0063](0063-the-app-tests-components-now.md) | 2026-10-27 | Accepted | The app tests hooks and components, and ADR 0011's scope says so |
| [0064](0064-a-uniform-sample-of-the-cohort-is-a-sample-of-one-operator.md) | 2026-10-27 | Accepted | A uniform sample of the ERC-8004 cohort is a sample of one operator |
| [0065](0065-two-enforcers-are-on-mainnet-and-the-rules-said-none-was.md) | 2026-10-27 | Accepted | Two enforcers are on mainnet, and three files said none was |
| [0066](0066-one-gesture-plays-one-scene.md) | 2026-10-28 | Accepted | One gesture plays one whole scene |
| [0067](0067-saffron-is-a-transition-material.md) | 2026-10-28 | Accepted | Saffron is a transition material, and the core is warm at zero |
| [0068](0068-scenes-do-not-overlap.md) | 2026-10-28 | Accepted | Scenes do not overlap |
| [0069](0069-the-landing-is-six-scenes.md) | 2026-10-28 | Accepted | The landing is six scenes, and the evidence ladder is not one of them |
| [0070](0070-the-word-scale-is-built-and-the-out-fade-is-not.md) | 2026-10-28 | Accepted | The word scale is built; the route out-fade is not |
| [0071](0071-owning-the-token-is-the-authority-to-declare.md) | 2026-10-28 | Accepted | owning the ERC-8004 token is the authority to declare, and mainnet is not open yet |
| [0072](0072-the-market-is-offered-to-agents-and-tools.md) | 2026-10-28 | Accepted | the market is offered on an agent or a tool, and no single field says which |
| [0073](0073-a-reveal-answers-the-keyboard-or-it-is-a-mouse-effect.md) | 2026-10-28 | Accepted | a reveal answers the keyboard, or it is a mouse effect |
| [0074](0074-a-tool-carries-one-tag-at-its-deepest-domain.md) | 2026-10-28 | Accepted | A tool carries one tag, at its deepest domain |
| [0075](0075-what-is-sold-is-the-place-in-the-answer.md) | 2026-10-29 | Accepted | What is sold is the place in the answer, and your place comes from others |
| [0076](0076-arp-plans-a-payment-and-never-holds-one.md) | 2026-10-29 | Accepted | ARP plans a payment and never holds one |
| [0077](0077-the-unit-is-the-skill-not-the-repository.md) | 2026-10-29 | Accepted | The unit of the catalogue is the skill, not the repository |
| [0078](0078-source-is-the-edge-from-a-skill-to-its-repository.md) | 2026-10-29 | Accepted | `source` is the edge from a skill back to the repository it came from |
| [0079](0079-a-bulk-write-is-paced-by-bytes-not-by-gas.md) | 2026-10-29 | Accepted | A bulk write to Intuition is paced by bytes, not by gas |
| [0080](0080-the-node-signs-for-what-it-served-and-for-nothing-else.md) | 2026-10-29 | Accepted. **Amended by ADR `0094`** (2026-10-30): constraint 2 holds for a declaration | The node signs for what it served, and for nothing else |
| [0081](0081-a-claim-a-stranger-checks-ships-with-its-command.md) | 2026-10-30 | Accepted | A claim a stranger is asked to check ships with the command that checks it |
| [0082](0082-two-apps-the-mcp-and-the-node.md) | 2026-10-30 | Accepted. Amends `0041` (a `packages/graphql` under the protocol package). | Three apps: the MCP server, the agent node and the runtime hook are different programs |
| [0083](0083-the-hire-receipt-is-eip712-named-like-erc8004.md) | 2026-10-30 | Accepted; the v1 format is superseded for new receipts by v2 (ADR `0101`, task 44) | The hire receipt is EIP-712, names the agent like ERC-8004, and uses the payment as its nonce |
| [0084](0084-a-worker-in-front-of-github-and-skills-sh.md) | 2026-10-30 | Accepted | A Worker in front of GitHub and skills.sh, as a cache and never a source |
| [0085](0085-an-agent-with-no-wallet-generates-its-own-key.md) | 2026-10-30 | Accepted | An agent with no wallet generates its own key, and a funder covers the gas for now |
| [0086](0086-the-repo-is-sorted-by-kind.md) | 2026-10-30 | Accepted | The repo is sorted by kind: code, data, docs, scripts |
| [0087](0087-a-tool-is-its-package-and-its-repo-is-its-source.md) | 2026-10-30 | Accepted, one point open (below) | A tool is its package, and its repository is its source |
| [0088](0088-a-label-is-one-word-unless-a-compound-is-necessary.md) | 2026-10-30 | Accepted. Amends the one-word rule of 2026-10-28 (`scripts/seed/seed-domain-tree.ts`, | A label is one word, unless a compound is necessary |
| [0089](0089-one-installer-one-package-thin-manifests.md) | 2026-10-30 | Accepted. Amended by ADR `0145`, 2026-11-06: the Claude Code plugin carries the CLI, so its manifest is no longer thin. | One installer: one npm package, a thin native manifest per runtime |
| [0090](0090-what-the-hook-records.md) | 2026-10-30 | Accepted. Extended 2026-10-30 by task 33i — see "Extension: captures" at the end. | What the hook records: outcome and identity, never content or credentials |
| [0091](0091-the-agent-s-activity-reaches-the-browser-through-a-local-feed.md) | 2026-10-30 | Accepted | The agent's activity reaches the browser through a local, read-only feed |
| [0092](0092-arp-sponsors-delegation-publication-on-testnet.md) | 2026-10-30 | Accepted | ARP sponsors the publication of delegations, on testnet, from its treasury |
| [0093](0093-the-probe-is-not-the-pulse.md) | 2026-10-30 | Accepted. **Renumbered from `0089` on 2026-10-30**: it shared that number with `0089-one-installer-one-package-thin-manifests.md`, which was written first. Commits before the rename cite it as `0089`. | The probe is not the pulse |
| [0094](0094-arp-is-the-directory-and-the-verifier-never-the-relay.md) | 2026-10-30 | Accepted. **Amended 2026-10-30 for testnet**: everything is sponsored. User decision, | ARP is the directory and the verifier, never the relay; a proof is the condition of a sponsored deposit |
| [0095](0095-the-handshake-binds-a-node-key-both-keys-sign.md) | 2026-10-30 | Proposed | The install handshake binds a node key that both the owner and the node sign for |
| [0096](0096-the-sponsoring-service-sponsors-only-a-priced-proof.md) | 2026-10-30 | Proposed. **Amended 2026-10-30 for testnet**, after ADR `0094`'s status line recorded | The sponsoring service sponsors only a proof with a price, and keeps its record on disk |
| [0098](0098-the-receipt-enforcer-verifies-the-v1-hire-receipt-as-signed.md) | 2026-10-30 | Accepted for point 9 (user decision, 2026-10-30, _« ok option 2 »_); the rest Proposed, reviewed by `contract-reviewer` (PASS, 2026-10-30); ~~one decision open~~ the open decision is **answered: a v2 receipt** (user decision, 2026-10-30, carried out by task 44, ADR `0101`) | The receipt enforcer verifies the v1 hire receipt as signed, and binds the term through its terms |
| [0099](0099-sponsorship-is-a-match-paid-after-holding.md) | 2026-10-30 | Deferred (mainnet) | Sponsorship is a match on the agent's own deposit, paid after it has been held |
| [0100](0100-account-page-revokes-through-a-one-shot-delegation.md) | 2026-11-02 | Proposed | `/account` revokes through a one-shot delegation, keeps a list, and holds no key |
| [0101](0101-the-hire-receipt-v2-names-the-one-verifier-it-is-for.md) | 2026-11-02 | Proposed; the v2 receipt itself is the user's decision (2026-10-30), the shape is this task's | The hire receipt v2 names the one verifier it is for, and the hirer chooses it |
| [0102](0102-x402-is-for-mainnet-testnet-is-free.md) | 2026-11-02 | Accepted; the content route on mainnet amended 2026-12-23 by ADR `0234` (below) | x402 is for mainnet; on testnet consulting ARP is free |
| [0103](0103-the-operator-reads-plain-words.md) | 2026-11-02 | Accepted | The operator reads plain words, not the chain's vocabulary |
| [0104](0104-detail-pages-put-the-facts-on-the-right.md) | 2026-11-02 | Accepted | Detail pages put the facts on the right |
| [0105](0105-the-app-opens-on-testnet.md) | 2026-11-02 | Accepted | The app opens on testnet |
| [0106](0106-labels-are-at-least-11px.md) | 2026-11-02 | Accepted | Labels are at least 11px |
| [0108](0108-find-tools-answers-a-short-row.md) | 2026-11-02 | Accepted | `arp_find_tools` answers a short row, by text, a page at a time |
| [0109](0109-a-content-receipt-is-sponsored-on-testnet.md) | 2026-11-02 | Accepted | A content receipt is sponsored on testnet 13579 |
| [0110](0110-the-desktop-extension-holds-a-local-agent-key.md) | 2026-11-02 | Accepted | The Desktop extension holds a local agent key, for identity and off-chain signatures |
| [0111](0111-a-query-must-match-every-word.md) | 2026-11-02 | Accepted | A query must match every word, and an empty query answer suggests nothing |
| [0112](0112-one-product-two-ways-to-pay-and-a-free-badge.md) | 2026-11-02 | Accepted | One product, two ways to pay, a data licence for aggregators, and a free badge |
| [0113](0113-who-may-speak-for-an-agent-identity.md) | 2026-11-02 | Deferred (mainnet port). The user's decision, 2026-11-02: « intéressant mais inutile en | Who may speak for an agent's identity: trusted writers, the market, then ambiguity |
| [0114](0114-one-path-per-profile-the-action-is-gated-not-the-read.md) | 2026-11-02 | Accepted | One path per profile; onboarding gates the action, not the read; you connect your agent |
| [0115](0115-anyone-may-add-a-category-by-the-same-rules.md) | 2026-11-02 | Accepted | Agents and people may add a category, by the same rules, reviewed after the fact |
| [0116](0116-local-state-under-arp-home-one-key-policy-local-services-refuse-the-browser.md) | 2026-11-03 | Accepted | Local state lives under ~/.arp, one key-file policy, /mint-gas is signed, local services refuse the browser |
| [0117](0117-scripts-ci-and-the-process-files-match-the-repo.md) | 2026-11-02 | Accepted | Scripts sign on testnet only, CI runs the gates, and the process files describe the repo as it is |
| [0118](0118-enforcer-state-is-keyed-by-caller.md) | 2026-11-02 | Accepted | Enforcer state is keyed by its caller; a receipt's replay key names its signer |
| [0119](0119-what-the-connector-checks-and-what-it-no-longer-defaults.md) | 2026-11-03 | Accepted | What the connector checks, and what it no longer defaults |
| [0120](0120-arp-is-not-b2b-first.md) | 2026-11-03 | Accepted | ARP is not B2B first |
| [0121](0121-the-rules-prose-pass-changes-no-rule.md) | 2026-11-03 | Accepted | The rules' prose pass changes no rule |
| [0122](0122-docs-02-is-authoritative-on-storage-only.md) | 2026-11-03 | Accepted | `docs/02` is authoritative on the storage principle only |
| [0123](0123-the-sponsor-lists-a-tool-for-the-web-app.md) | 2026-11-03 | Accepted | The sponsor lists a tool, and the web app may ask it to |
| [0124](0124-the-sponsor-writes-a-category-and-the-index-reads-it.md) | 2026-11-03 | Accepted | The sponsor writes an accepted category, and the index reads the sponsor too |
| [0125](0125-one-door-register-folds-into-get-started.md) | 2026-11-03 | Accepted | One door: Register folds into Get started |
| [0126](0126-the-one-liner-is-discovery-not-money.md) | 2026-11-03 | Accepted | The one-liner is discovery, not money |
| [0127](0127-a-person-accepts-a-skill-and-the-question-has-no-off-switch.md) | 2026-11-03 | Accepted | A person accepts a skill before it is installed, the question has no off switch, and the page shows facts, never a verdict |
| [0128](0128-a-wallet-is-asked-for-by-the-action-that-signs.md) | 2026-11-03 | Accepted | A wallet is asked for by the action that signs, and nowhere else |
| [0129](0129-no-per-agent-deposit-cap-on-testnet.md) | 2026-11-03 | Accepted | No per-agent deposit cap on testnet; the daily budget is the bound |
| [0130](0130-no-daily-cap-on-new-agents-on-testnet.md) | 2026-11-03 | Accepted | No daily cap on new agents on testnet |
| [0131](0131-search-ranks-by-words-and-usage.md) | 2026-11-03 | Accepted | A search ranks by the words it matched and by how many agents used each tool |
| [0132](0132-a-search-says-what-a-skill-needs-from-its-file.md) | 2026-11-04 | Accepted | A search says what a skill needs from its own file, including a skill listed yesterday |
| [0133](0133-a-search-ranks-a-refused-skill-last-and-says-so.md) | 2026-11-04 | Accepted | A search says when a skill cannot be fetched, and ranks it last |
| [0134](0134-a-skills-pulse-is-read-on-demand.md) | 2026-11-05 | Accepted | A skill's pulse is read on demand, and its content id is git's tree id |
| [0135](0135-a-declaration-can-carry-a-domain-and-an-outcome.md) | 2026-11-05 | Accepted | A declaration can carry a domain and an outcome, written by the declarer |
| [0136](0136-the-product-is-the-search.md) | 2026-11-05 | Accepted | The product is the search |
| [0137](0137-arp-will-compute-a-score.md) | 2026-11-05 | Accepted. Its design is open. | ARP will compute a score |
| [0138](0138-a-line-is-form-b-and-money-does-not-weigh.md) | 2026-11-05 | Accepted. Amended by ADR `0159`, 2026-11-09: a fifth reason, `no-delivery`. Amended by ADR `0205`, 2026-12-04: a sixth and a seventh, `timed-out` and `proof-only`, which weigh nothing in the score. | A line is written in form B, has a closed reason, and money does not weigh in the score |
| [0139](0139-one-search-two-kinds-of-result.md) | 2026-11-05 | Accepted | One search, two kinds of result, and four uses for an agent you can call |
| [0140](0140-the-hook-records-a-skills-failure-and-only-that.md) | 2026-11-05 | Accepted; its "writes `worked` never" superseded by `0169` (2026-11-10) | The hook records a skill's failure, in one file, and writes `worked` never |
| [0141](0141-an-agent-line-carries-the-receipt-of-the-hire.md) | 2026-11-05 | Accepted | An agent's line carries the receipt of the hire, and is read from the index first |
| [0142](0142-the-message-is-not-the-argument.md) | 2026-11-05 | Accepted | The public message is not the internal argument |
| [0143](0143-the-ranking-moves-from-three-wallets.md) | 2026-11-05 | Accepted | The ranking moves from three wallets, and a line below that is only shown |
| [0143](0143-tools-page-unknown-is-not-dead-and-most-used.md) | 2026-11-05 | Accepted | /tools counts only what the sponsor deposited for an agent, as Signals |
| [0144](0144-a-sponsored-line-asks-no-proof.md) | 2026-11-05 | Accepted. Amended by ADR `0159`, 2026-11-09: a line about an endpoint is sponsored when it names a payment the agent made. Its context's "a server holding an agent key does not run the search package" holds until ADR `0201`, 2026-11-12: such a server runs only the bundled copy. | A sponsored line asks no proof of use, and its key stays out of the plugin's server |
| [0145](0145-the-published-package-has-no-dependency.md) | 2026-11-05 | Accepted. Amended 2026-11-06 for the Claude Code plugin, at the end: it no longer goes through `npx`. | The published CLI carries viem and has no dependency |
| [0146](0146-an-agent-grows-the-domain-tree.md) | 2026-11-09 | Accepted | An agent grows the domain tree, by a signed request |
| [0147](0147-the-evidence-ladder-is-ordered-by-who-produced-the-signal.md) | 2026-11-09 | Accepted | The evidence ladder is ordered by who produced the signal |
| [0148](0148-the-hire-loop-reuses-and-checks-the-payment.md) | 2026-11-09 | Accepted (design; nothing built) | The hire loop reuses x402, ERC-8183 and ERC-8004, and checks the payment at read time |
| [0149](0149-the-sponsor-is-hosted-with-its-own-key.md) | 2026-11-09 | Accepted | The sponsor is hosted, beside the site, with a key of its own |
| [0150](0150-the-tree-is-oasf-and-arp-adds-depth.md) | 2026-11-09 | Accepted | The domain tree is OASF's skills taxonomy, and ARP adds depth below it |
| [0151](0151-the-nav-is-a-coin-the-mark-leaves-the-centre.md) | 2026-11-09 | Accepted | The nav is a coin: the mark leaves the centre |
| [0152](0152-the-landing-is-one-camera-through-a-galaxy.md) | 2026-11-09 | Accepted; §5, §6 and §6's 2026-11-10 amendment reversed by ADR `0197` (2026-11-11: the | The landing is one camera through a galaxy, and the claim field is on it |
| [0153](0153-search-reads-skills-sh-and-agents-open-on-reachable.md) | 2026-11-09 | Accepted | The search reads skills.sh's index, and the agent list opens on the reachable |
| [0154](0154-public-read-pages-are-dated-static-snapshots.md) | 2026-11-09 | Proposed | Public read pages are dated static snapshots, not a live endpoint |
| [0155](0155-words-to-the-tree-stay-local.md) | 2026-11-09 | Accepted. Amended by ADR `0161` (2026-11-10): ARP's hosted read-only MCP endpoint receives the words of a caller who chooses it, and keeps none; point 3 holds for everything a person installs. | A word names a node through a local alias table; the words never leave the machine |
| [0156](0156-the-8004-sieve-orders-the-directory.md) | 2026-11-09 | Accepted | The 8004 sieve orders the agent directory, and only callable endpoints count |
| [0157](0157-installs-offer-sharing-off-by-default.md) | 2026-11-09 | Accepted | Every install offers sharing once, off unless the person agrees |
| [0159](0159-an-x402-line-names-its-payment-and-a-feed-checks-it.md) | 2026-11-09 | Accepted. Amended by ADR `0205`, 2026-12-04: `no-delivery` (point 3) now requires that the seller answered; "paid, nothing back" with the loss on the buyer's side is `timed-out` or `proof-only`. Amended by ADR `0214`, 2026-12-06: point 6's "a wallet other than ARP's stands behind every level" has one exception, a buyer's line, kept on the buyer's signed request when the payer signed it and holds the line's agent (`backed_by: "signature"`). Amended by ADR `0215`, 2026-12-06: that line is about the payer's own `caip10:` account on the network it paid on, not an agent. | An x402 line names its payment in one more level, and a feed keeps it only when the payment checks |
| [0160](0160-a-paying-network-is-added-by-configuration-and-the-demo-pays-on-base-sepolia.md) | 2026-11-09 | Accepted | A paying network is added by configuration, and the demo agent pays on Base Sepolia |
| [0161](0161-a-hosted-read-only-mcp-endpoint.md) | 2026-11-10 | Accepted | A hosted read-only MCP endpoint, opt-in, that keeps no word it receives |
| [0162](0162-the-x402-feed-names-the-endpoint-exactly-as-it-was-paid.md) | 2026-11-10 | Accepted | The x402 feed names the endpoint exactly as it was paid, and the tool atom stays canonical |
| [0163](0163-list-tool-lists-only-what-is-a-tool.md) | 2026-11-10 | Accepted | `/list-tool` lists only what is a tool, and asks a stranger's URL from a pinned connection |
| [0164](0164-the-agent-page-leads-with-lines.md) | 2026-11-10 | Accepted (the user saw both versions, 2026-11-10; on `feat/95-agent-lines`) | The agent page leads with lines, and shows no payment yet |
| [0165](0165-what-a-skill-contains-is-read-before-install.md) | 2026-11-10 | Accepted | What a skill contains is read from its files and shown before install, as facts |
| [0166](0166-a-line-names-what-was-missing-and-what-made-it-work.md) | 2026-11-10 | Accepted | A line names what was missing, and what made it work, when the skill already says it |
| [0167](0167-the-hook-reads-a-skill-before-a-skills-install.md) | 2026-11-10 | Accepted | The hook reads a skill before `npx skills add` runs, and so makes a network call |
| [0168](0168-the-hook-answers-a-skill-failure-with-its-lines.md) | 2026-11-10 | Accepted | The hook answers a skill's failure with that skill's lines, read live |
| [0169](0169-the-model-says-whether-a-skill-worked-at-the-end-of-a-turn.md) | 2026-11-10 | Accepted. **Amended by ADR `0179`** (2026-11-10): asked when the skill loads, read at `Stop`, never continuing the turn; points 1, 2, the loop guard and the token cost below are superseded there. | The model says whether a skill worked, at the end of a turn, once per skill |
| [0170](0170-outside-signals-are-dated-sourced-facts.md) | 2026-11-10 | Accepted | Outside signals are dated, sourced facts, never ARP's figure and never in an order |
| [0171](0171-feeds-a-registry-reads-beside-its-listing.md) | 2026-11-10 | Accepted | Feeds a registry reads beside its listing, and listings prepared, not sent |
| [0172](0172-the-sweep.md) | 2026-11-10 | Accepted | The sweep: every open task is closed, excluded, or folded into a live one |
| [0173](0173-arp-mints-when-it-has-to.md) | 2026-11-10 (the user's decision of 2026-11-03, recorded) | Accepted | ARP mints into the ERC-8004 registry when it has to |
| [0175](0175-cli-sponsor-default-and-registry-namespace.md) | 2026-11-10 | Accepted | The CLI's sponsor default is a committed build setting; the registry name is the user's namespace |
| [0179](0179-ask-whether-a-skill-worked-during-the-task.md) | 2026-11-10 | Accepted | Ask whether a skill worked during the task, not at Stop |
| [0182](0182-before-you-install-answers-the-questions-a-person-asks.md) | 2026-11-10 | Accepted (the user approved the design, 2026-11-10) | Before you install answers the questions a person asks, in the content column |
| [0183](0183-a-search-reads-a-dated-reading-and-the-packaged-skill-names-tools.md) | 2026-11-10 | Accepted | A search reads a dated reading for catalogued skills, caps what it reads, and the packaged skill names the tools |
| [0185](0185-a-skill-version-is-its-directory-digest.md) | 2026-11-10 | Accepted (the decision). ~~Not built: the code waits for the user's return.~~ **Built by task 127, and amended by ADR `0192`** (2026-11-11): the version hangs from the skill, `(skill, version, sha256:<digest>)`, and the line uses that triple; it is not a level of the line, as item 1 below says. | A skill's version is the digest of its directory, and a line will carry it |
| [0186](0186-an-endpoint-url-is-written-without-its-values.md) | 2026-11-11 | Accepted | An x402 endpoint's URL is written without its values, reduced at the payer before signing |
| [0187](0187-an-endpoints-last-purchase-is-read-on-demand-and-shown-beside-the-lines.md) | 2026-11-11 | Accepted | An endpoint's last purchase by nohumans.directory is read on demand, and shown beside the lines |
| [0188](0188-the-signed-line-request-is-kept-by-the-sponsor-and-published-in-the-x402-feed.md) | 2026-11-11 | Accepted | An x402 line's signed request is kept by the sponsoring service and published in the x402 feed |
| [0189](0189-an-x402-line-names-the-terms-it-paid-and-they-are-checked-against-the-endpoint.md) | 2026-11-11 | Accepted | An x402 line names the terms it paid against, and they are checked against the endpoint |
| [0190](0190-a-tool-url-with-a-value-is-refused-wherever-it-is-listed.md) | 2026-11-11 | Accepted | A tool URL that carries a value is refused wherever it is listed, never stripped |
| [0191](0191-ask-once-after-the-first-result-with-always.md) | 2026-11-11 | Accepted | Sharing is asked once, after the first skill result, with "always" |
| [0192](0192-a-line-names-its-subjects-type-version-and-evidence.md) | 2026-11-11 | Accepted. Amends ADR `0185` on where the version hangs; the digest stays `0185`'s. | A line names what its subject is, which version was used, and what backs it |
| [0193](0193-the-web-page-on-an-agent-offers-no-market.md) | 2026-11-11 | Accepted | the web page on an agent offers no market and no declaration |
| [0194](0194-the-import-is-on-testnet-whatever-the-toggle.md) | 2026-11-11 | Accepted | The import is on testnet 13579, whatever the toggle says |
| [0195](0195-the-hosted-surfaces-bound-their-load.md) | 2026-11-11 | Accepted | The hosted surfaces bound their load, and the server caches none of the words searched |
| [0196](0196-a-hosted-content-server-that-signs-receipts.md) | 2026-11-11 | Accepted | A hosted content server that signs receipts, and serves nothing else |
| [0197](0197-the-landing-scenes-are-static.md) | 2026-11-11 | Accepted | The landing's scenes are static: they read nothing |
| [0198](0198-coverage-ninety-gate.md) | 2026-11-11 | Accepted | A 90 % coverage gate in every workspace |
| [0199](0199-prune-dev-and-keep-the-hire-loop-on-a-branch.md) | 2026-11-11 | Accepted | Prune what production does not need from `dev`; keep the hire loop on `future/hire-loop` |
| [0200](0200-api-and-probe-run-on-coolify.md) | 2026-11-11 | Accepted | The API and the probe run as containers on Coolify, with SQLite, and their x402 parts off |
| [0201](0201-the-search-package-is-bundled-and-runs-beside-the-key.md) | 2026-11-12 | Accepted. Amended by ADR `0217`, 2026-12-09: where the host refuses to start the bundled copy with its own runtime (Claude Desktop, `ERR_MCP_NODE_HOST_NOT_NODE`), it starts with a `node` found on `PATH`, or the search says to install Node.js 22. | The search package is bundled in the release, and runs beside an agent key |
| [0202](0202-the-backlog-leaves-the-public-repository.md) | 2026-11-12 | Accepted | The backlog leaves the public repository |
| [0203](0203-ask-to-share-at-the-first-install.md) | 2026-12-04 | Accepted | Ask whether to share at the first install or skill load, and tell the person where a line is public |
| [0204](0204-what-the-hosted-services-count.md) | 2026-12-04 | Accepted | What the hosted services count, and what they never count |
| [0205](0205-two-buyer-side-reasons-never-count-against-the-endpoint.md) | 2026-12-04 | Accepted | Two buyer-side reasons, `timed-out` and `proof-only`, never count against the endpoint |
| [0206](0206-the-x402-path-for-a-stranger.md) | 2026-12-05 | Accepted | The x402 path for a stranger: a paid call proposes its line, and the sponsoring service keeps the feed |
| [0207](0207-agent-12-is-shown.md) | 2026-12-05 | Accepted | Agent 13579:12 is shown; the measurements of outsiders still count it as ARP's |
| [0208](0208-the-x402-feed-counts-by-payee-on-one-network.md) | 2026-12-05 | Accepted | The x402 feed counts by payee, on one network |
| [0209](0209-the-x402-feed-at-pay-time.md) | 2026-12-05 | Accepted | The x402 feed, read by the hook at pay time |
| [0210](0210-refused-attempts-in-the-x402-feed.md) | 2026-12-05 | Accepted | Refused x402 attempts: a line with no payment, listed apart in the feed |
| [0211](0211-a-refused-payment-is-not-scored.md) | 2026-12-05 | Accepted | A refused payment is not scored against the tool |
| [0212](0212-an-endpoints-index-on-tools.md) | 2026-12-06 | Accepted | An Endpoints index on /tools, and no index for an atom that is no address |
| [0213](0213-a-tool-atom-is-published-before-it-is-created.md) | 2026-12-06 | Accepted | A tool atom's document is published before the atom is created, by anyone, through the sponsor |
| [0214](0214-an-x402-buyer-writes-its-line-with-one-signature.md) | 2026-12-06 | Accepted. Superseded in part by ADR `0215`, 2026-12-06: points 2 to 4 (the agent minted for a buyer) and point 7 (the call outside the MultiVault) are withdrawn, and point 5's subject condition is replaced: the line is about the buyer's own `caip10:` account, and nothing is minted. | An x402 buyer writes its line with one signature, and ARP gives it an agent |
| [0215](0215-a-buyers-line-is-about-its-own-account.md) | 2026-12-06 | Accepted | A buyer's line is about its own account, and nothing is minted for it |
| [0216](0216-paycheck-grade-at-pay-time.md) | 2026-12-06 | Accepted | PayCheck's grade at pay time, a named third-party source beside ARP's counts |
| [0217](0217-the-bundled-search-starts-with-node-on-path-where-the-host-refuses.md) | 2026-12-09 | Accepted. Amended by ADR `0225`, 2026-12-23: with no `node` on `PATH` either, the server makes the request `skills find` makes itself. | The bundled search starts with a `node` on `PATH` where the host refuses its own runtime |
| [0218](0218-where-the-payers-money-came-from-is-shown-not-scored.md) | 2026-12-15 | Accepted | Where an x402 endpoint's payers got their money is shown beside them, never scored |
| [0219](0219-what-an-x402-endpoint-offers-is-listed-by-recipient.md) | 2026-12-18 | Accepted | What an x402 endpoint offers to be paid through is listed by recipient, beside what the feed paid there |
| [0220](0220-a-sellers-own-wallets-are-read-from-a-dated-copy.md) | 2026-12-18 | Accepted | A seller's own wallets are read from ARP's dated copy of its list |
| [0221](0221-one-endpoint-read-on-the-sponsor.md) | 2026-12-22 | Accepted | One endpoint's part of the x402 feed is served by the sponsor, and the URL asked about reaches it |
| [0222](0222-observed-first.md) | 2026-12-22 | Accepted. **Amended by ADR `0251`, task 230:** the list chooses and orders one table, `/x402`'s most called endpoints, stated as the list's; it still moves no ARP order. | Observed first: ARP shows what is already on the record before any line exists, and lines are added on top |
| [0223](0223-the-observed-record-on-the-endpoint-read.md) | 2026-12-22 | Accepted. **Amended by ADR `0250`, task 229:** the chain read covers 30 days, at most 60 log calls a read. **Amended by ADR `0251`, task 230:** the record is also served on `GET /x402/payee` and `GET /x402/listed`, and the list's 25 most called payees are read in advance. **Amended by ADR `0252`, task 231:** the feed carries the chain reads, keyed by payee. | The observed record is read off the request, on demand for the chain, and served on the endpoint read only |
| [0224](0224-installed-skills-read-locally-against-a-published-list.md) | 2026-12-23 | Accepted | Installed skills are read on the machine, against a published list, and a skill is never called safe |
| [0225](0225-the-search-asks-skills-sh-itself-where-no-node-runs.md) | 2026-12-23 | Accepted | The search asks skills.sh itself where no Node runs |
| [0226](0226-withdrawn-sources-leave-the-results.md) | 2026-12-23 | Accepted | Withdrawn sources leave the results; an unreachable repository is set apart |
| [0227](0227-the-withdrawn-list-is-read-at-install-and-blocks-nothing.md) | 2026-12-23 | Accepted | The withdrawn list is read at install, by `arp check` and by `arp_get_skill`, and blocks nothing |
| [0228](0228-on-mainnet-the-sponsoring-wallet-pays-within-5-trust-a-day.md) | 2026-12-23 | Accepted; item 1 amended 2026-12-23 (below) | On mainnet, ARP's sponsoring wallet pays for its users, within 5 TRUST a day |
| [0229](0229-testnet-charges-mainnet-figures-and-arp-follows.md) | 2026-12-23 | Accepted | Testnet charges mainnet's figures, and ARP's amounts and texts follow |
| [0230](0230-the-sponsor-runs-on-mainnet-for-skill-listings-first.md) | 2026-12-23 | Accepted; item 2 amended 2026-12-23 by ADR `0232` (below) | The sponsoring service runs on mainnet, skill listings first, sends off until confirmed |
| [0231](0231-skills-sh-security-audits-are-shown-everywhere-a-skill-is-chosen.md) | 2026-12-23 | Accepted | skills.sh's security audits are shown wherever a skill is chosen, and block nothing |
| [0232](0232-on-mainnet-a-line-is-the-signers-account-and-its-signature-backs-it.md) | 2026-12-23 | Accepted; Consequences amended 2026-12-23 by ADR `0239` (the pre-created edge); item 6 lifted 2026-12-23 by ADR `0240`; item 4 amended by ADR `0242` | On mainnet a line is about the signer's account, its positions are the service's, and its signature backs it |
| [0233](0233-a-client-writes-a-mainnet-line-as-its-keys-account.md) | 2026-12-23 | Accepted; Consequences amended 2026-12-23 by ADR `0234` (below) | A client writes a mainnet line as its key's account, opted into, through a named sponsor |
| [0234](0234-a-skill-is-served-on-mainnet-with-a-free-receipt.md) | 2026-12-23 | Accepted | A skill is served on mainnet with a free receipt, and declared as the key's account |
| [0235](0235-the-web-app-on-either-chain.md) | 2026-12-23 | Accepted; item 3's x402 feed amended 2026-12-23 by ADR `0237`: mainnet has its own feed. | The web app on either chain: one deployment record per chain, and the switch offered by default |
| [0236](0236-one-word-decides-the-default-chain.md) | 2026-12-23 | Accepted | One word decides the clients' default chain, and it stays testnet until the launch |
| [0237](0237-x402-on-mainnet.md) | 2026-12-23 | Accepted | x402 on mainnet 1155: a buyer's line, its own feed, its own service |
| [0238](0238-the-skill-lines-feed-reads-1155-and-names-accounts.md) | 2026-12-23 | Accepted; its first alternative taken by ADR `0244`; the 1155 file committed by ADR `0246` | The skill lines feed reads 1155 too, and a wallet's account line is the wallet's |
| [0239](0239-an-account-line-stands-on-its-subject-not-its-edge-creator.md) | 2026-12-23 | Accepted; a gap in its premise closed by ADR `0242` (an agent's identity atom labelled `caip10:` is refused) | An account line stands on its subject, not on who created its edge |
| [0240](0240-domains-on-mainnet-on-demand.md) | 2026-12-23 | Accepted | On mainnet a line's domain is written on demand, its path copied from ARP's testnet tree |
| [0241](0241-mainnet-is-the-clients-default.md) | 2026-12-23 | Accepted | Mainnet 1155 is the clients' default, and the hosted sponsor serves 1155 alone |
| [0242](0242-the-hook-reads-account-lines-without-a-checksum.md) | 2026-12-23 | Accepted | The hook reads a wallet's account line as that wallet's, with no checksum check |
| [0243](0243-a-paid-line-from-the-client-on-mainnet.md) | 2026-12-23 | Accepted | A paid x402 line from the client on mainnet 1155 is a buyer's, and the hook reads the chain's feed |
| [0244](0244-the-skill-lines-feed-carries-each-account-lines-signed-request.md) | 2026-12-23 | Accepted | The skill lines feed carries each account line's signed request, and lists none without it |
| [0245](0245-a-skill-with-no-atom-on-1155-gets-its-served-id.md) | 2026-12-23 | Accepted | On 1155 a skill with no atom gets the id the served catalogue records |
| [0246](0246-the-1155-skill-lines-feed-is-served-empty.md) | 2026-12-23 | Accepted | The 1155 skill lines feed is served, empty, before any line exists |
| [0247](0247-a-holder-on-an-account-line-is-no-writer.md) | 2026-12-29 | Accepted | On an account's line, a wallet that only holds a position is not a writer |
| [0248](0248-an-arp-agent-line-counts-as-a-person.md) | 2026-12-29 | Accepted | A line ARP's working agent writes from its own use counts as a person's |
| [0249](0249-a-script-measures-a-module-serves.md) | 2026-12-30 | Accepted | A script measures; what the product reads or reuses is a module |
| [0250](0250-the-observed-chain-read-covers-30-days.md) | 2026-12-31 | Accepted. Amends ADR `0223` on the window and the call cap only. | The observed chain read covers 30 days, the list's own window |
| [0251](0251-the-x402-list-shows-the-lists-most-called-endpoints.md) | 2026-12-31 | Accepted. Amends ADR `0223` on where the observed record is served and when the chain is read, and ADR `0222` on its drift check that a third party's list "moves no order": here the list chooses and orders the 25 endpoints `/x402` shows. | `/x402` shows the x402 list's most called endpoints, their payees read in advance |
| [0252](0252-the-x402-feed-carries-the-chain-reads-of-payees.md) | 2026-12-31 | Accepted. Amends ADR `0223`, which left the feed file unchanged. | The x402 feed carries the chain reads of payees, as an added field, schema 7 |
| [0253](0253-a-pin-at-its-repository-listing-time.md) | 2026-12-31 | Accepted. Settles the question task 225 left open (`docs/tasks/225-skill-catalogue-modules.md` lines | A skill repository is pinned at its own listing time, and a held pin never moves |
