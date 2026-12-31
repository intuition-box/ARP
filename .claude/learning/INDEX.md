# Post-mortem index

**Generated** 2026-12-31 by `scripts/build/build-claude-index.ts`. Do not edit by hand — rerun the script.

225 entries, one per completed task. Written by `task-verifier` on a pass.

| # | task | verdict | entry |
| --- | --- | --- | --- |
| [01](01-project-setup.md) | `docs/tasks/01-project-setup.md` | PASS | # 01 — Project setup (post-pivot) |
| [02](02-contract-mvp.md) | `docs/tasks/02-contract-mvp.md` | PASS | # 02 — Module Registry contract |
| [03](03-caveat-enforcers.md) | `docs/tasks/02b-caveat-enforcers.md` | PASS | # 03 — Caveat enforcers (Task 02b) |
| [04](04-deploy-and-seed.md) | `docs/tasks/03-deploy-and-seed.md` | PASS (with notes | Deploy and seed (Task 03) |
| [05](05-smart-account-integration.md) | `docs/tasks/03b-smart-account-integration.md` | PASS | Smart Account + Delegation SDK Integration |
| [06](06-agent-identity-and-compose.md) | `docs/tasks/04b-agent-identity-and-compose.md` | PASS | Agent identity + tool composition UI |
| [07](07-agent-autonomous-positioning.md) | `docs/tasks/04c-agent-autonomous-positioning.md` | PASS | Agent autonomous positioning under bounded delegation |
| [08](08-pin-writes-server-side.md) | `docs/tasks/06-pin-writes-server-side.md` | PASS | Restore the Intuition write path, server-side only |
| [09](09-erc8004-connector.md) | `docs/tasks/07-erc8004-connector.md` | PASS | `@arp-protocol/erc8004`: the source-neutral ERC-8004 read connector |
| [10](10-agent-trust-panel.md) | `docs/tasks/08-agent-trust-panel.md` | PASS (second pass; first pass failed on dead surface) | The agent trust panel, with a live mainnet stake control |
| [11](11-agent-directory-full-cohort.md) | `docs/tasks/10-agent-directory-full-cohort.md` | PASS (second pass; first pass held on an open `ui-reviewer` gate, not on code) | The agent directory lists the whole cohort |
| [12](12-import-existing-erc8004-agent.md) | `docs/tasks/11-import-existing-erc8004-agent.md` | PASS | Import an existing ERC-8004 agent |
| [13](13-agent-panel-tabs.md) | `docs/tasks/12-agent-panel-tabs.md` | PASS (second pass; first pass held on an open `ui-reviewer` gate, not on code) | Tabs on the agent panel, one per provider |
| [14](14-strip-the-panel-copy.md) | `docs/tasks/15-strip-the-panel-copy.md` | PASS | Strip the panel's copy down |
| [15](15-strict-is-off-in-the-app.md) | `docs/tasks/18-strict-is-off-in-the-app.md` | PASS | `strict` is off in the app |
| [16](16-make-the-testnet-rig-faithful.md) | `docs/tasks/24-make-the-testnet-rig-faithful.md` | PASS | Make the testnet rig faithful |
| [17](17-the-agent-sdk.md) | `docs/tasks/16-the-agent-sdk.md` — half 1 only; half 2 split out to `docs/tasks/25` | PASS | The connector an agent declares through (half 1) |
| [18](18-the-tool-surface.md) | `docs/tasks/23-the-tool-surface.md` | PASS | The tool surface |
| [19](19-the-external-verifier.md) | `docs/tasks/17-the-external-verifier.md` | PASS | The external verifier |
| [20](20-arp-serves-the-content-and-signs-the-access.md) | `docs/tasks/31-arp-serves-the-content-and-signs-the-access.md` | PASS | ARP serves the content and signs the access |
| [21](21-two-apps-the-mcp-and-the-node.md) | `docs/tasks/32-two-apps-the-mcp-and-the-node.md` | PASS | Three apps over two packages: mcp, node, hook |
| [22](22-the-landing-is-a-scene-sequence.md) | `docs/tasks/29-the-landing-is-a-scene-sequence.md` | PASS | The landing is a scene sequence, not a long page |
| [23](23-one-installer-33a.md) | `docs/tasks/33-one-installer.md` (sub-task 33a only; 33b–33h not started) | PASS (second pass; the first failed on the three items under Surprises) | Task 33a: the hook sees what each runtime sends |
| [24](24-one-installer-33b.md) | `docs/tasks/33-one-installer.md` (sub-task 33b only; 33c–33h not started) | PASS (second pass; the first failed on five stale sentences, none in the code) | Task 33b: `@arp-protocol/cli`, built for Node |
| [25](25-the-activity-bar.md) | `docs/tasks/36-the-activity-bar.md` | PASS (second run; the first failed on 3 findings plus a missing STATE | The activity bar: what the agent triggered, and what it declared |
| [26](26-one-installer-33c.md) | `docs/tasks/33-one-installer.md` §4 33c | PASS, on the second pass | One installer, 33c: `arp init`, `arp uninstall`, `arp doctor` |
| [27](27-one-installer-33i-capture.md) | `docs/tasks/33-one-installer.md` §4 33i. Capture tooling only. Per-runtime adapters wait on real captures from the user. | PASS, on the second pass | One installer, 33i (first half): `arp hook --capture` and `arp init --capture` |
| [28](28-one-installer-33d-claude-gemini.md) | `docs/tasks/33-one-installer.md` §33d (first part; Codex deferred) | PASS (third pass) | One installer, 33d first part: Claude Code plugin and Gemini extension |
| [29](29-proven-and-declared.md) | `docs/tasks/42-proven-and-declared.md` | PASS (second pass) | Proven and declared: two figures, read from the sender of each deposit |
| [29](29-coherence-audit-28d.md) | `docs/tasks/28-coherence-audit.md` (entry 43) | PASS (second pass; the first draft's check did not print what the entry said) | Coherence audit, entry 43: `/agent` step 5 pointed at a deleted script |
| [30](30-the-activity-bar-verified.md) | `docs/tasks/36-the-activity-bar.md` (the "Review of `f5d1c84` and `79ad7ea`" section) | PASS | The activity bar, review of f5d1c84 and 79ad7ea (36v) |
| [31](31-the-receipt-enforcer.md) | `docs/tasks/43-the-receipt-enforcer.md` | PASS | The receipt enforcer: "no signed receipt, no deposit", held by a contract |
| [32](32-the-install-handshake.md) | `docs/tasks/39-the-install-handshake.md` | PASS (second pass; the first failed on ADR `0095` §7's griefing costs) | The install handshake: a rented tunnel, and the node bound to its ERC-8004 token |
| [32](32-the-sponsoring-service.md) | `docs/tasks/40-the-sponsoring-service.md` (built with `docs/tasks/37` 37b, 37c) | PASS (second pass) | The sponsoring service: a proven deposit, paid by ARP, owned by the agent |
| [33](33-the-account-page.md) | `docs/tasks/35-the-account-page.md` | PASS (second run; the first returned a five-item punch list) | The account page: delegations and settings |
| [34](34-hire-receipt-v2.md) | `docs/tasks/44-hire-receipt-v2.md` | PASS (second pass; the first returned a four-item punch list) | Hire receipt v2: the receipt names the contract that verifies it |
| [35](35-the-activity-bar-chain-facts.md) | `docs/tasks/36-the-activity-bar.md` (section "Amended 2026-11-02 — every agent, from the indexer") | PASS (second pass; first FAIL on 3 items) | The activity bar, amended: every agent, from the indexer (36, 2026-11-02) |
| [36](36-the-redesign-from-references.md) | `docs/tasks/46-the-redesign-from-references.md` (§3 only; 46b–46f proposed, not started) | PASS | The redesign from references, 46a: `/tools` pages its list |
| [37](37-the-redesign-from-references.md) | `docs/tasks/46-the-redesign-from-references.md` (row 46d in §4) | PASS (second pass; first FAIL on an unrecorded user choice) | The redesign from references, 46d: `/register` offers two tiles |
| [38](38-plain-words.md) | `docs/tasks/47-plain-words.md` | PASS (first pass; ui-reviewer FAIL round 1, PASS round 2) | Plain words: the operator does not read the chain's vocabulary (47) |
| [39](39-the-redesign-from-references.md) | `docs/tasks/46-the-redesign-from-references.md` (row 46b in §4) | PASS (first pass; `ui-reviewer` FAIL round 1 on 4 stale comments, PASS round 2) | The redesign from references, 46b: the agent page takes the skill page's layout |
| [40](40-the-redesign-from-references.md) | `docs/tasks/46-the-redesign-from-references.md` (row 46e in §4) | PASS (`ui-reviewer` PASS with 4 advisories, 2 acted on) | The redesign from references, 46e: the id lookup moves into the `/agents` search |
| [41](41-the-redesign-from-references.md) | `docs/tasks/46-the-redesign-from-references.md` (row 46c in §4) | PASS on round 2 (round 1 FAIL: a retraction landed in one place of two) | The redesign from references, 46c: `/activity` splits Yours from Everyone |
| [42](42-the-journeys.md) | `docs/tasks/48-the-journeys.md` | PASS on round 2 | The journeys: what a visitor meets, and the conventions they expect |
| [43](43-lean-search.md) | `docs/tasks/49-lean-search.md` | PASS on round 2 (round 1 FAIL: one live defect, three claim errors, one uncommented cast, vacuous tests) | Lean search: more tools found, fewer tokens spent |
| [44](44-the-installer-meets-real-runtimes.md) | `docs/tasks/38-the-installer-meets-real-runtimes.md` | PASS (second pass; first pass FAIL on the task file and two code nits) | The installer meets real runtimes (part A, Claude Code) |
| [45](45-discovery-without-a-command-45c.md) | `docs/tasks/45-discovery-without-a-command.md` §45c | PASS (second pass; first pass FAIL on three written claims and two uncommented casts) | Discovery without a command (45c, measure before promising) |
| [46](46-quiet-search.md) | `docs/tasks/51-quiet-search.md` | PASS on the second pass | A quieter search: every word must match |
| [47](47-when-memory-falls-short.md) | `docs/tasks/52-when-memory-falls-short.md` | PASS on round 2 | When memory falls short: does ARP find a skill Claude does not know? |
| [48](48-desktop-walks-the-loop.md) | `docs/tasks/50-desktop-walks-the-loop.md` | PASS on round 2 | Claude Desktop walks the loop, and an outside user pays nothing |
| [49](49-claude-code-demo.md) | `docs/tasks/55-claude-code-demo.md` | PASS (second pass; the first failed on four stale sites) | The Claude Code demo: a fetched skill the runtime can invoke, paid by the sponsor |
| [50](50-the-whole-skill.md) | `docs/tasks/57-the-whole-skill.md` | PASS (second pass | The whole skill: its directory, under one receipt, for a runtime that can run it |
| [51](51-what-a-skill-needs.md) | `docs/tasks/56-what-a-skill-needs.md` | PASS (second pass; first pass FAIL on claims) | What a skill needs, shown to the agent before it picks one |
| [52](52-audit-cleanup.md) | `docs/tasks/60-audit-cleanup.md` | PASS | the audit cleanup |
| [53](53-the-prose-pass-against-the-positioning.md) | `docs/tasks/27-strip-the-ai-slop.md` — step 1 re-run, steps 4 and 5; step 6 dropped | PASS on the second run | The prose pass, judged against the positioning |
| [54](54-one-path-per-profile.md) | `docs/tasks/53-one-path-per-profile.md` | PASS on the second pass | One path per profile, from the landing |
| [55](55-one-door.md) | `docs/tasks/62-one-door.md` | PASS (second pass; first FAIL on a misplaced docstring and an ADR sentence the redirect contradicted) | One door: Register folds into Get started |
| [56](56-review-before-install.md) | `docs/tasks/61-review-before-install.md` (A, C, D, E; B deferred by the user) | PASS (second round; round 1 FAIL) | Review before install: a pinned version, a page of facts, and a human who accepts |
| [56](56-the-pulse.md) | `docs/tasks/63-the-pulse.md` | PASS (fourth pass; the fourth checked only the third pass's three edits and the gates they touch) | The pulse: what a skill implies, and what agents wrote about it |
| [57](57-the-delegation-register.md) | `docs/tasks/37-the-delegation-register.md` (sub-task 37c only) | PASS | The delegation register, 37c turned on |
| [57](57-the-signal.md) | `docs/tasks/66-the-signal.md` | PASS (third pass; the second and third checked only the changed sites) | The signal: what a line on chain is worth to the next search |
| [58](58-usage-columns.md) | `docs/tasks/58-usage-columns.md` | PASS (second round; round 1 FAIL | /tools' Usage column filled, and a repository's skills shown on its row |
| [58](58-the-positioning.md) | `docs/tasks/69-the-positioning.md` | part 1, PASS on the fourth pass, which checked only the two edits the third pass asked for | The positioning, parts 1 and 2: what ARP says in public |
| [59](59-the-field-memory.md) | `docs/tasks/68-the-field-memory.md`, phases 1 to 4. Phases 5 and 6 are not started and are out of this close. | PASS on the fourth pass | The field memory: a failure the hook sees, read back at the next search |
| [60](60-the-agent-pulse.md) | `docs/tasks/65-the-agent-pulse.md` | PASS (second pass; the first failed on seven items, all closed), and PASS again on §§8 and 9 and the two merges of `feat/pulse` | The agent pulse: the same walk for agents, with a second party |
| [60](60-tools-page-sponsor-filter.md) | no task file; the spec is `.claude/choices/0143-tools-page-unknown-is-not-dead-and-most-used.md` | PASS, after earlier FAILs | /tools counts only what the sponsor deposited for an agent |
| [61](61-a-false-line.md) | `docs/tasks/71-a-false-line.md`, and `docs/tasks/70-the-local-package.md` items 1 and 3 | PASS (second pass; the first failed on six blocking and five minor items, all closed), and PASS on §5 at its second reading (the first failed on four blocking and two minor items, all closed) | A false line, and a line the plugin can write |
| [61](61-tools-page-signals-and-wallets.md) | no task file; the spec is `.claude/choices/0143-tools-page-unknown-is-not-dead-and-most-used.md` | PASS, after one FAIL of 12 items: stale wording, gate wording, test names, and no RepoPage wallets test | /tools says Signals, not Usage, and shows the wallets behind it |
| [62](62-the-local-package.md) | `docs/tasks/70-the-local-package.md` | PASS, at the second reading | The whole package, working locally |
| [63](63-the-docs.md) | `docs/tasks/72-the-docs.md` | PASS (second round; first round failed on one visible `docs/NN` link text) | The docs on the site |
| [64](64-the-tree-grows.md) | `docs/tasks/73-the-tree-grows.md` | PASS | The domain tree grows from the agents |
| [65](65-the-public-site.md) | `docs/tasks/74-the-public-site.md` | PASS (round 3) | The public site, and everything around it |
| [66](66-a-line-adds-its-domain.md) | `docs/tasks/75-a-line-adds-its-domain.md` | PASS | A line adds the domain it names |
| [67](67-the-ladder.md) | `docs/tasks/76-the-ladder.md` | PASS (round 2; round 1 FAIL on six claims items) | The evidence ladder, ordered by who produced the signal |
| [68](68-the-hire-loop.md) | `docs/tasks/77-the-hire-loop.md` | PASS (round 2; round 1 FAIL on two scope items and four claims items) | The hire loop, as a concept |
| [69](69-the-sponsor-hosted.md) | `docs/tasks/78-the-sponsor-hosted.md` | PASS (round 2) | The sponsor, hosted beside the site |
| [70](70-the-tree-on-oasf.md) | `docs/tasks/79-the-tree-on-oasf.md` | PASS (round 2; round 1 failed on six claims items) | The domain tree on OASF |
| [71](71-the-nav-coin.md) | `docs/tasks/80-the-nav-coin.md` | PASS (round 3; round 1 FAIL on unported tests, a stale README status, a duplicate CSS rule; round 2 FAIL on a numbering clash) | The nav: the coin |
| [72](72-the-landing-galaxy.md) | `docs/tasks/81-the-landing-galaxy.md` | PASS (round 3) | The landing: one camera through the registry |
| [73](73-enough-to-test.md) | `docs/tasks/82-enough-to-test.md` | PASS (round 2; round 1 FAIL on one claim and uncommented casts) | Enough to test |
| [74](74-the-8004-sieve.md) | `docs/tasks/87-the-8004-sieve.md` (written as task 83, renumbered at rebase) | PASS on round 2 | The 8004 sieve: separate the agents that exist from the ones that answer |
| [75](75-words-to-the-tree.md) | `docs/tasks/84-words-to-the-tree.md` | PASS (round 2) | Words to the tree |
| [76](76-no-limits-page.md) | `docs/tasks/85-no-limits-page.md` | PASS | The docs have no Limits page |
| [77](77-share-at-install.md) | `docs/tasks/88-share-at-install.md` (built as task 86, renumbered by the coordinating session) | PASS (round 2) | Installs offer sharing |
| [79](79-x402-failure-feed.md) | `docs/tasks/89-x402-failure-feed.md` | PASS | The x402 failure feed |
| [80](80-x402-end-to-end.md) | `docs/tasks/91-x402-end-to-end.md` | PASS | The x402 failure loop, end to end on Base Sepolia |
| [81](81-a-hosted-read-only-mcp-endpoint.md) | `docs/tasks/92-a-hosted-read-only-mcp-endpoint.md` | PASS (round 2; round 1 failed on one unqualified copy of the words claim) | A hosted read-only MCP endpoint |
| [82](82-x402-feed-exact-endpoint.md) | `docs/tasks/93-x402-feed-exact-endpoint.md` | PASS | The x402 feed names the endpoint exactly as it was paid |
| [83](83-list-tool-only-tools.md) | `docs/tasks/94-list-tool-lists-only-tools.md` | PASS (second pass; the first failed on two items, below) | `/list-tool` lists only what is a tool |
| [84](84-the-agent-page-reads-lines.md) | `docs/tasks/95-the-agent-page-reads-lines.md` | PASS (second run; the first failed on the task file, a missing ui re-review and untested loupe behaviour) | The agent page reads lines |
| [85](85-what-a-skill-contains.md) | `docs/tasks/96-what-a-skill-contains.md` | PASS (second pass; first failed on two ADR claims) | What a skill contains, shown before install and on the site |
| [86](86-a-line-names-what-was-missing.md) | `docs/tasks/97-a-line-names-what-was-missing.md` | PASS (first pass) | A line names what was missing, and what made it work |
| [87](87-a-check-before-a-skill-is-installed.md) | `docs/tasks/98-a-check-before-a-skill-is-installed.md` | PASS | a check before a skill is installed |
| [88](88-the-map-answers-at-failure-time.md) | `docs/tasks/99-the-map-answers-at-failure-time.md` | PASS (round 2; round 1 failed on two claims errors) | The map answers at failure time |
| [89](89-the-model-says-it-worked.md) | `docs/tasks/100-the-model-says-it-worked.md` | PASS (second run; the first failed on two stale inventories and one ADR wording) | The model says whether a skill worked |
| [90](90-outside-signals.md) | `docs/tasks/101-outside-signals.md` | PASS | Outside signals as dated, sourced facts |
| [91](91-be-read-where-agents-are.md) | `docs/tasks/102-be-read-where-agents-are.md` | PASS (first pass) | Be read where agents already are |
| [92](92-the-sweep.md) | `docs/tasks/103-the-sweep.md` | PASS (second pass; the first returned a six-item punch list) | The sweep: close or exclude every open task |
| [93](93-the-site-gaps.md) | `docs/tasks/104-the-site-gaps.md` | PASS (first pass) | The site's open gaps |
| [94](94-cli-0.0.3.md) | `docs/tasks/105-cli-0.0.3.md` | PASS | Prepare `@arp-protocol/cli` 0.0.3 |
| [96](96-small-leftovers.md) | `docs/tasks/107-small-leftovers.md` | PASS (first pass) | Small leftovers: the atom size limit, the plugin's icon, stale defect rows |
| [97](97-live-hook-defects.md) | `docs/tasks/108-live-hook-defects.md` | PASS (second pass; the first failed on one stale site, `docs/22:107`) | Two defects the live test found in the hook |
| [98](98-ask-during-the-task.md) | `docs/tasks/109-ask-during-the-task.md` | PASS | Ask whether a skill worked during the task, not at Stop |
| [99](99-two-defects-from-108.md) | `docs/tasks/110-two-defects-from-108.md` | PASS | Two defects task 108's live run found |
| [101](101-before-you-install.md) | `docs/tasks/112-before-you-install.md` | PASS | Before you install: the contents panel answers the questions a person asks |
| [102](102-fewer-requests-per-search.md) | `docs/tasks/113-fewer-requests-per-search.md` | PASS (second pass; the first failed on four claims, no code) | One search makes far too many requests |
| [103](103-every-install-route.md) | `docs/tasks/114-every-install-route.md` | PASS | Every way to install ARP, listed in one place |
| [104](104-the-hol-adapter.md) | `docs/tasks/115-the-hol-adapter.md` (A and B only; C, D, E wait for the user's return) | PASS (second pass; first failed on two one-line items) | The HOL adapter, deliverables A and B |
| [105](105-the-deploy.md) | `docs/tasks/117-the-deploy.md` | PASS (second round) | The deploy: site, sponsor, MCP endpoint and demo seller on Coolify |
| [106](106-x402-test-feed.md) | `docs/tasks/118-x402-test-feed.md` | PASS | A separate x402 test feed for Base Sepolia |
| [107](107-an-endpoint-url-without-its-values.md) | `docs/tasks/119-an-endpoint-url-without-its-values.md` | PASS | An x402 endpoint's URL is written without its values |
| [108](108-an-endpoints-last-purchase.md) | `docs/tasks/120-an-endpoints-last-purchase.md` | PASS (fourth pass | An endpoint's last purchase, checked by nohumans.directory, beside ARP's lines |
| [109](109-the-payer-signed-the-line.md) | `docs/tasks/121-the-payer-signed-the-line.md` | PASS (second round) | A reader can check that an x402 line was signed by the wallet that paid |
| [110](110-an-x402-payment-went-to-the-endpoint.md) | `docs/tasks/122-an-x402-payment-went-to-the-endpoint.md` | PASS (second round) | An x402 line's payment went to the endpoint, for its price |
| [111](111-a-tool-url-without-its-values.md) | `docs/tasks/123-a-tool-url-without-its-values.md` | PASS | A tool URL is never listed with a value in it |
| [112](112-the-dev-server-reads-the-source.md) | `docs/tasks/124-the-dev-server-reads-the-source.md` | PASS | What runs from the checkout reads `packages/protocol/src`, not a stale `dist/` |
| [113](113-a-402-is-not-a-refusal.md) | `docs/tasks/125-a-402-is-not-a-refusal.md` | PASS (second pass; the first failed on two doc sites) | The hook tells x402's first 402 from a refusal, and a refusal from paid with nothing back |
| [114](114-ask-once-to-share.md) | `docs/tasks/126-ask-once-to-share.md` | PASS (second pass; the first failed because "always" published every result already kept) | Ask once whether to share, with "always" |
| [115](115-a-line-names-type-version-evidence.md) | `docs/tasks/127-a-line-names-type-version-evidence.md` | PASS (sections 1 to 3; section 4 and the 13579 write deferred, as the task file records) | A line names what its subject is, which version was used, and what backs it |
| [116](116-the-agent-page-is-for-reading.md) | `docs/tasks/128-the-agent-page-is-for-reading.md` | PASS (round 2) | The agent page is for reading |
| [117](117-the-import-after-a-mint.md) | `docs/tasks/129-the-import-after-a-mint.md` | PASS (round 2; round 1 failed on missing tests and an uncited third-party claim) | The import after a mint |
| [118](118-load-on-the-hosted-surfaces.md) | `docs/tasks/130-load-on-the-hosted-surfaces.md` | PASS (second pass; the first failed on one claim and flagged one gate defect) | The hosted surfaces under a crowd |
| [119](119-a-hosted-content-server.md) | `docs/tasks/131-a-hosted-content-server.md` | PASS (second pass; the first failed on three stale doc copies) | A hosted content server |
| [120](120-the-install-page-says-what-runs.md) | `docs/tasks/132-the-install-page-says-what-runs.md` | PASS (round 2) | The install page says what runs today |
| [121](121-the-landing-scenes-are-static.md) | `docs/tasks/133-the-landing-scenes-are-static.md` | PASS | The landing's scenes are static: they read nothing |
| [122](122-arp-as-a-signal-generator.md) | `docs/tasks/134-arp-as-a-signal-generator.md` | PASS | ARP as a signal generator, for an external adapter |
| [123](123-the-desktop-extension-is-built-here.md) | `docs/tasks/135-the-desktop-extension-is-built-here.md` | PASS | The Claude Desktop extension is built here |
| [124](124-coverage-ninety.md) | `docs/tasks/136-coverage-ninety.md` | PASS (round 2) | Coverage ninety |
| [125](125-desktop-share-and-server-version.md) | `docs/tasks/137-desktop-share-and-server-version.md` | PASS | Desktop's share setting stops overwriting, and the server names its version |
| [126](126-the-skills-say-what-0-0-6-does.md) | `docs/tasks/138-the-skills-say-what-0-0-6-does.md` | PASS (second pass; the first failed on three sentences) | The skills say what CLI 0.0.4 to 0.0.6 does |
| [127](127-prune-dev-keep-the-hire-loop.md) | `docs/tasks/139-prune-dev-keep-the-hire-loop.md` | PASS (second pass; first FAIL on ` | Prune what production does not need; keep the hire loop on `future/hire-loop` |
| [128](128-api-and-probe-on-coolify.md) | `docs/tasks/140-api-and-probe-on-coolify.md` | PASS | The API and the probe on Coolify |
| [129](129-the-search-package-is-bundled.md) | `docs/tasks/141-the-search-package-is-bundled.md` | PASS (second round; the first failed on the record, not the code) | The search package is bundled, so `arp_pulse` searches in Claude Desktop |
| [130](130-the-backlog-leaves-and-a-short-readme.md) | `docs/tasks/142-the-backlog-leaves-and-a-short-readme.md` | PASS (second pass; the first failed on three README claims and the ADR index) | The backlog leaves the public repository, and a short README for users |
| [131](131-tools-hides-tests-per-edge.md) | `docs/tasks/143-tools-hides-tests-per-edge.md` | PASS (second pass; the first failed on the evidence-ladder tier, "observed" instead of "declared") | /tools hides ARP's own test identities per edge, as the atom page does |
| [132](132-atom-page-excludes-sponsor-position.md) | `docs/tasks/144-atom-page-excludes-sponsor-position.md` | PASS (round 2) | a tool's page does not count the sponsor's opening position as a support |
| [133](133-the-share-card-is-the-current-landing.md) | `docs/tasks/145-the-share-card-is-the-current-landing.md` | PASS (round 2) | The share card is the current landing |
| [134](134-check-a-line.md) | `docs/tasks/146-check-a-line.md` | PASS (round 2) | Check a line: a yes or a no anyone can link to, and a link to each line |
| [135](135-an-engagement-loop.md) | `docs/tasks/147-an-engagement-loop.md` | PASS | An engagement loop: the question earlier, the index at install, the page after a send |
| [136](136-found-by-agents.md) | `docs/tasks/148-found-by-agents.md` | PASS | Found by agents |
| [137](137-the-funnel-is-counted.md) | `docs/tasks/149-the-funnel-is-counted.md` | PASS | The funnel is counted |
| [138](138-two-buyer-side-reasons.md) | `docs/tasks/150-two-buyer-side-reasons.md` | PASS | Two buyer-side reasons, never held against the endpoint |
| [139](139-the-signal-generator-spec-completed.md) | `docs/tasks/151-the-signal-generator-spec-completed.md` | PASS (round 2) | The signal-generator spec, completed for the adapter's author |
| [140](140-lines-from-outside.md) | `docs/tasks/152-lines-from-outside.md` | PASS | Lines from outside, measured |
| [141](141-the-tool-descriptions-directories-score.md) | `docs/tasks/153-the-tool-descriptions-directories-score.md` | PASS | the tool descriptions directories score |
| [142](142-the-x402-path-for-a-stranger.md) | `docs/tasks/154-the-x402-path-for-a-stranger.md` | PASS | The x402 path, end to end, for someone who isn't us |
| [143](143-show-agent-12.md) | `docs/tasks/155-show-agent-12.md` | PASS | Agent 13579:12 is shown |
| [144](144-x402-by-payee.md) | `docs/tasks/156-x402-by-payee.md` | PASS | The x402 feed by payee, and a page per payee |
| [145](145-the-x402-feed-at-pay-time.md) | `docs/tasks/157-the-x402-feed-at-pay-time.md` | PASS (second run; the first failed on uncommitted latency figures and the ladder tier) | The x402 feed, read at pay time |
| [146](146-refused-attempts-in-the-x402-feed.md) | `docs/tasks/158-refused-attempts-in-the-x402-feed.md` | PASS | Refused attempts in the x402 feed |
| [147](147-refused-payment-not-scored.md) | `docs/tasks/159-refused-payment-not-scored.md` | PASS (second pass) | A refused payment is not scored against the tool |
| [148](148-the-x402-feed-for-services.md) | `docs/tasks/160-the-x402-feed-for-services.md` | PASS (second pass) | The x402 feed for the services that read it |
| [149](149-an-endpoints-index-on-tools.md) | `docs/tasks/161-an-endpoints-index-on-tools.md` | PASS | An Endpoints index on /tools |
| [150](150-a-tool-atom-is-never-unknown.md) | `docs/tasks/162-a-tool-atom-is-never-unknown.md` | PASS | A tool atom is never Unknown |
| [151](151-an-x402-line-without-installing-arp.md) | `docs/tasks/163-an-x402-line-without-installing-arp.md` | PASS (second round; the first failed on one uncommitted measurement) | An x402 line without installing ARP |
| [152](152-a-buyers-line-is-about-its-own-account.md) | `docs/tasks/163-an-x402-line-without-installing-arp.md`, section "Amendment: B2, the buyer's own account" | PASS (second pass; the first failed on the gate and the ADR header listed below) | A buyer's line is about its own account (task 163, amendment B2) |
| [153](153-paycheck-at-pay.md) | `docs/tasks/164-paycheck-at-pay.md` | PASS (second run | PayCheck's grade at pay time, as a named source beside ARP's counts |
| [154](154-paycheck-attribution.md) | `docs/tasks/165-paycheck-attribution.md` | PASS (second run | Lumière PayCheck named where people look: a docs section and the install notice |
| [155](155-pulse-searches-in-claude-desktop.md) | `docs/tasks/166-pulse-searches-in-claude-desktop.md` | PASS, with the user's ` | `arp_pulse` searches when Claude Desktop runs the server |
| [156](156-where-the-payers-money-came-from.md) | `docs/tasks/167-where-the-payers-money-came-from.md` | PASS on the second run | Where an x402 endpoint's payers got their money, and the feed's coverage |
| [157](157-an-optional-setting-is-not-a-key.md) | `docs/tasks/168-an-optional-setting-is-not-a-key.md` | PASS on the first run | A setting the code can do without is not shown as a key |
| [158](158-what-an-endpoint-offers-by-recipient.md) | `docs/tasks/170-what-an-endpoint-offers-by-recipient.md` | PASS on the first run | What an x402 endpoint offers to be paid through, by recipient |
| [159](159-the-rail-test-measured-and-the-test-feed-rebuilt.md) | `docs/tasks/169-the-rail-test-measured-and-the-test-feed-rebuilt.md` | PASS (second run) | the rail test measured against one hour of Base, and the test feed rebuilt |
| [160](160-a-sellers-own-wallets.md) | `docs/tasks/171-a-sellers-own-wallets.md` | PASS | a seller's own wallets, read against an endpoint's payers |
| [161](161-coverage-by-activity.md) | `docs/tasks/172-coverage-by-activity.md` | PASS | coverage by activity: the paid calls and the money below the wallet floor |
| [162](162-one-endpoint-read.md) | `docs/tasks/173-one-endpoint-read.md` | PASS | one endpoint's part of the x402 feed, for a check before a payment |
| [163](163-the-hosted-search-counted.md) | `docs/tasks/174-the-hosted-search-counted-and-accepted.md` | PASS (second pass; the first failed on two code comments that overclaimed) | the hosted search is counted right, and accepts the names callers guess |
| [164](164-observed-first.md) | `docs/tasks/175-observed-first.md` | PASS (second pass; the first failed on one figure) | Observed first: the premise amended, and what the public x402 record already says, measured |
| [165](165-observed-on-the-endpoint-read.md) | `docs/tasks/176-observed-on-the-endpoint-read.md` | PASS (second round) | What the public record says, on one endpoint's read |
| [166](166-observed-on-the-endpoint-page.md) | `docs/tasks/177-observed-on-the-endpoint-page.md` | PASS (second round) | The public record, on the endpoint's page |
| [167](167-observed-on-the-payee-page.md) | `docs/tasks/178-observed-on-the-payee-page.md` | PASS (first round) | The public record, on a payee's page |
| [168](168-the-x402-pages-redrawn.md) | `docs/tasks/179-the-x402-pages-redrawn.md` | PASS (second round) | The x402 pages, redrawn |
| [169](169-the-list-against-the-chain.md) | `docs/tasks/180-the-list-against-the-chain.md` | PASS (second round) | The x402 list against the chain |
| [170](170-why-a-search-failed.md) | `docs/tasks/181-why-a-search-failed.md` | PASS | Why a hosted search failed |
| [171](171-two-small-defects.md) | `docs/tasks/182-two-small-defects.md` | PASS (round 2) | two small known defects closed |
| [172](172-why-a-search-was-refused.md) | `docs/tasks/183-why-a-search-was-refused.md` | PASS | Why a hosted search was refused |
| [173](173-two-stale-defects.md) | `docs/tasks/184-two-stale-defects.md` | PASS (second pass; the first failed on a detached JSDoc) | Two known defects closed: one stale, one `as any` |
| [174](174-leaderboardcoup.md) | `docs/tasks/185-leaderboardcoup.md` | PASS | LeaderboardCoup: is what I installed touched, and what is in this skill |
| [175](175-search-without-node.md) | `docs/tasks/186-search-without-node.md` | PASS (second pass; the first failed on field sanitisation) | `arp_pulse` searches without Node.js |
| [176](176-login-not-a-key.md) | `docs/tasks/187-login-not-a-key.md` | PASS | a key is not a login |
| [177](177-withdrawn-sources.md) | `docs/tasks/188-withdrawn-sources.md` | PASS | JFrog's sources withdrawn from the results |
| [178](178-withdrawn-at-install.md) | `docs/tasks/189-withdrawn-at-install.md` | PASS | The withdrawn list at install, in `arp check` and in `arp_get_skill` |
| [179](179-preview-triple-create.md) | `docs/tasks/190-preview-triple-create.md` | PASS (third round) | Why `previewTripleCreate` reverts on 1155, and its callers fixed |
| [180](180-testnet-charges-mainnet-figures.md) | `docs/tasks/191-testnet-charges-mainnet-figures.md` | PASS (second round) | Testnet charges mainnet's figures: the sponsor's amounts and every text follow |
| [181](181-sponsor-two-chains.md) | `docs/tasks/192-sponsor-two-chains.md` | PASS (second round) | The sponsoring service runs on either chain: mainnet 1155 opens skill listings first |
| [182](182-skill-audits.md) | `docs/tasks/193-skill-audits.md` | PASS | skills.sh's security audits, wherever a skill is chosen |
| [183](183-line-on-mainnet.md) | `docs/tasks/194-line-on-mainnet.md` | PASS (round 2; round 1 failed on two doc sites, below) | `/line` opens on mainnet 1155: a line about the signer's account, backed by its signature |
| [184](184-clients-on-mainnet.md) | `docs/tasks/195-clients-on-mainnet.md` | PASS (second round; the first returned five items, all fixed in the amended commit) | The clients write a line on mainnet 1155, opted into |
| [185](185-find-tools-withdrawn.md) | `docs/tasks/196-find-tools-withdrawn.md` | PASS | `arp_find_tools` leaves out the withdrawn sources |
| [186](186-skill-receipts-on-mainnet.md) | `docs/tasks/197-skill-receipts-on-mainnet.md` | PASS (second pass; the first failed on `docs/27:21`, claims | A skill is served on mainnet 1155 with a free receipt, and declared as the key's account |
| [187](187-the-web-app-on-either-chain.md) | `docs/tasks/198-the-web-app-on-either-chain.md` | PASS (second pass; the first failed on stale wording only) | The web app on either chain, and everything follows the switch |
| [188](188-mainnet-ready.md) | `docs/tasks/199-mainnet-ready.md` | PASS (second pass; the first failed on two small items) | Mainnet 1155 ready as the clients' default, the default unchanged |
| [189](189-x402-on-mainnet.md) | `docs/tasks/200-x402-on-mainnet.md` | PASS (second pass; the first failed on a stale snapshot) | x402 on mainnet 1155: a buyer's line, its own feed, its own service |
| [190](190-skill-lines-mainnet.md) | `docs/tasks/201-skill-lines-mainnet.md` | PASS | The skill lines feed on mainnet 1155 |
| [191](191-gitattributes.md) | `docs/tasks/202-gitattributes.md` | PASS (second pass; the first failed on a claim error) | GitHub's language bar shows the code, not the bundles |
| [192](192-speaksfor-on-the-subject.md) | `docs/tasks/203-speaksfor-on-the-subject.md` | PASS (second pass; the first failed on a comment citing task 202) | An account line stands on its subject, not on who created its edge |
| [193](193-domains-on-demand.md) | `docs/tasks/204-domains-on-demand.md` | PASS | Domains on mainnet 1155, on demand |
| [194](194-mainnet-default.md) | `docs/tasks/205-mainnet-default.md` | PASS (second pass; the first failed on claims | Mainnet 1155 the clients' default, for 0.0.17 |
| [195](195-hook-account-lines.md) | `docs/tasks/206-hook-account-lines.md` | PASS (second round; first round failed on the evidence-ladder sentence only) | The hook, the pre-install read and `arp check` count account lines |
| [196](196-docs27-after-205.md) | `docs/tasks/207-docs27-after-205.md` | PASS | `docs/27` says where the hook, the installer and the sponsor stand after task 205 |
| [197](197-docs27-sends-on.md) | `docs/tasks/208-docs27-sends-on.md` | PASS | `docs/27` says the hosted sponsor's mainnet sends are on |
| [198](198-x402-feed-doc-host.md) | `docs/tasks/209-x402-feed-doc-host.md` | PASS | The x402 feed page names the sponsor that serves 1155 |
| [199](199-site-docs-mainnet.md) | `docs/tasks/210-site-docs-mainnet.md` | PASS (second pass; the first failed on three items) | The site's public docs after the switch to mainnet 1155 |
| [200](200-x402-feed-page-mainnet.md) | `docs/tasks/211-x402-feed-page-mainnet.md` | PASS (second pass; the first failed on two items) | The x402 feed page, read against mainnet |
| [201](201-x402-mainnet-clients.md) | `docs/tasks/212-x402-mainnet-clients.md` | PASS | The clients' x402 paths on mainnet 1155 |
| [202](202-account-line-requests.md) | `docs/tasks/213-account-line-requests.md` | PASS | The skill lines feed carries each account line's signed request |
| [203](203-ids-on-1155.md) | `docs/tasks/214-ids-on-1155.md` | PASS | On mainnet 1155 a search gives a catalogued skill the id it is served under |
| [204](204-docs27-search-and-content.md) | `docs/tasks/215-docs27-search-and-content.md` | PASS | `docs/27` says a search and the content server answer on 1155 |
| [205](205-skill-lines-1155-served.md) | `docs/tasks/216-skill-lines-1155-served.md` | PASS (third round) | The 1155 skill lines feed is committed and served |
| [206](206-docs27-feeds.md) | `docs/tasks/217-docs27-feeds.md` | PASS (second pass) | `docs/27` says which feeds have a 1155 build |
| [207](207-first-line-1155.md) | `docs/tasks/218-first-line-1155.md` | PASS (second round) | The first line on 1155, and the feed that shows it |
| [208](208-line-writer-is-subject.md) | `docs/tasks/219-line-writer-is-subject.md` | PASS | On an account's line, only the account and its payer are writers |
| [209](209-two-doc-debts.md) | `docs/tasks/220-two-doc-debts.md` | PASS (second pass) | Two debts left by post-mortems 203 and 207 |
| [210](210-scripts-audit.md) | `docs/tasks/221-scripts-audit.md` | PASS (second pass; first pass failed on 4 items) | What each file under `scripts/` is for, and what moves out of it |
| [211](211-x402-modules.md) | `docs/tasks/222-x402-modules.md` | PASS (second pass; the first failed on an untested `agentRegistryReads`) | The x402 group: what the feed and the observed read need, as modules |
| [212](212-lines-modules.md) | `docs/tasks/223-lines-modules.md` | PASS | The lines group: the skill lines feed's read and the result lines' reads, as modules |
| [213](213-agents-modules.md) | `docs/tasks/224-agents-modules.md` | PASS | The agents group: the registration document, the registry's population and the sieve's reading, as modules |
| [214](214-skill-catalogue-modules.md) | `docs/tasks/225-skill-catalogue-modules.md` | PASS | The skill catalogue's files, as modules |
| [215](215-builders-modules.md) | `docs/tasks/226-builders-modules.md` | PASS | The other catalogue builders, as modules |
| [216](216-site-assets.md) | `docs/tasks/227-site-assets.md` | PASS (second run; the first failed on one dated claim) | The site's assets: why their two builders stay scripts |
| [217](217-test-only-scripts.md) | `docs/tasks/228-test-only-scripts.md` | PASS (second run; the first failed on the evidence-ladder tier) | The two scripts only tests import: one function moves, the rest stays |
| [218](218-x402-observed-30-days.md) | `docs/tasks/229-x402-observed-30-days.md` | PASS (second run; the first failed on four wordings, none in the code) | The observed chain read covers 30 days |
| [219](219-x402-list.md) | `docs/tasks/230-x402-list.md` | PASS (second run; the first failed on the ADR chain and three wordings, none in the code) | `/x402` shows something: a field for any endpoint, and the x402 list's most called |
| [220](220-x402-feed-observed.md) | `docs/tasks/231-x402-feed-observed.md` | PASS (second pass; the first failed on three claims) | The x402 feed carries what ARP read on chain about payees |
| [221](221-unpinned-skills.md) | `docs/tasks/232-unpinned-skills.md` | PASS (second pass; the first failed on an unrecorded decision that contradicted task 225) | The ten catalogued repositories with no pin get one |
