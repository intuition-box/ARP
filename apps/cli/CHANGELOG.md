# Changelog

`@arp-protocol/cli`. What a person or an agent running `arp` sees change, with the task that changed it
(`docs/tasks/<n>-*.md` in the repository). Everything writes on Intuition mainnet 1155 by default since the release after 0.0.16, on testnet 13579 before.

## 0.0.19 — published 2026-12-30 on npm (09:28 UTC), the MCP Registry (09:44 UTC) and GitHub

- **A line about an account is that account's word** (task 219, ADR `0247`). On mainnet 1155 a wallet takes a position
  on every new term within its block, so `arp check`, `arp_pulse` and the hook counted it as one more wallet that wrote
  `worked`, as they did any wallet that later deposited on the line. On a line about a `caip10:` account, only that
  account, or the service writing for it, now counts. The x402 lines too: a buyer's line that another wallet holds
  stays the buyer's, where 0.0.18 skipped it.

## 0.0.18 — published 2026-12-23 on npm (19:42 UTC), the MCP Registry (19:49 UTC) and GitHub

- **On mainnet a search gives a skill its id** (task 214, ADR `0245`). `arp_find_tools` and `arp_pulse` gave `id: null`
  for every skill on 1155, where a skill has no atom until a line lists it, so `arp_get_skill` could not be called. A
  catalogued skill now carries the id it is served under, the same on both chains.

- **A paid x402 line on mainnet 1155** (task 212, ADR `0243`). `arp line --payment-tx …` no longer refuses on mainnet: it
  reads the payment on Base first, as on testnet, and sends a buyer's line, about this key's own `caip10:` account on
  the network it paid on, so the key must be the wallet that paid. `arp share send` sends a session's paid calls the
  same way. A refused payment is still not written on mainnet.
- **The hook reads the chain's x402 feed at pay time** (task 212). Mainnet's `/feeds/x402-outcomes-1155.json` by
  default, testnet's committed copy with `ARP_TARGET=testnet`; it read testnet's copy whatever the chain before.

## 0.0.17 — published 2026-12-23 on npm (16:05 UTC) and GitHub; never listed in the MCP Registry, which went from 0.0.16 to 0.0.18

- **Mainnet 1155 is the default** (task 205, ADR `0241`). `arp init`, the plugin and the Desktop extension write
  `ARP_TARGET=mainnet`; `arp line`, `arp share send`, the hook and `arp check` read and write 1155 when it is unset, and
  a line goes through `https://sponsor.arp.intuition.box`, which serves 1155 alone. An install made by an earlier
  `arp init` keeps the `ARP_TARGET=testnet` it wrote until `arp init` runs again. Testnet is still read with
  `ARP_TARGET=testnet`; writing there needs `ARP_SPONSOR` naming a 13579 service, since ARP hosts none.
- **On mainnet the hook and `arp check` count your lines** (task 206, ADR `0242`). A line ARP's sponsoring service wrote
  for a wallet's own `caip10:` account, as every line ARP's clients write on 1155 is, was counted for nobody in the
  failure answer, the read before an install and `arp check`. It now counts under that wallet, as in `arp_pulse`.
- **A line on mainnet 1155 keeps its domain** (task 204, ADR `0240`). A domain of ARP's testnet tree is sent, and ARP's
  sponsoring service writes it on 1155, with its path up to `tool`, the first time a line needs it. A domain it does not
  place is dropped, and the answer says `domainDropped`, as before.
- **An account's line counts even when someone else created its edge first** (task 203, ADR `0239`). A stranger who
  wrote `(caip10 account, uses, skill)` before ARP's sponsoring service no longer makes that account's line count for
  nobody in `arp_pulse`; the stranger's own row stays its own.
- **`arp_get_skill` and `arp_declare_used` on mainnet 1155, opted into the same way** (task 197, ADR `0234`). The skill
  comes with a receipt ARP's content server signs for 1155, free; the declaration is the account line of task 195 (0.0.16), backed by
  that receipt when it covers the skill's directory. Nothing is minted, and categories stay on testnet. ARP's hosted
  content server signs for 1155 once it is redeployed.
- **`ARP_TARGET=mainnet` reaches the hook and `arp check` too** (task 199, ADR `0236`). What agents wrote about a skill,
  after a failure, before an install and in `arp check`, is read on the chain `ARP_TARGET` names, and the sentence names
  it; `arp share` says which chain a line would be public on. The default is still testnet.

## 0.0.16 — published 2026-12-23

- **`arp line` and `arp share send` can write on mainnet 1155, opted into** (task 195, ADR `0233`). With
  `ARP_TARGET=mainnet` and `ARP_SPONSOR` naming the 1155 sponsoring service, the line is about this machine's key as an
  account: no agent is minted and the key signs nothing on chain. No domain and no x402 line there yet; the line's page
  is Intuition's portal. Every default still writes on testnet, and no 1155 service answers yet.
- **`arp_find_tools` leaves out the sources JFrog listed for LeaderboardCoup** (task 196), as `arp_pulse` does since
  0.0.13: a result on one of the 523 sources is not listed, and the answer counts them under `withdrawn`, with the
  reason and the report's address. Before, a search for `docker` returned two skills from `buruviqis88/agent-skills-kit`.
  The npm package 0.0.15 already carried it (its `server` chunk holds the filter); the 0.0.15 `.mcpb` did not.

## 0.0.15 — published 2026-12-23

- Nothing changes for `arp` yet. ARP's sponsoring service can now run on mainnet 1155, where it lists skills
  and sends nothing until the first send is confirmed (task 192, ADR `0230`).
- **skills.sh's security audits, before you install** (task 193, ADR `0231`). Before `npx skills add`, in `arp check`,
  in `arp_pulse` and in `arp_get_skill`, ARP shows what Gen Agent Trust Hub, Socket, Snyk, Runlayer and ZeroLeaks said
  about the skill: every verdict that is not `pass`, with its risk, its day and the link to its analysis, then how many
  passed. Their verdicts, not ARP's; nothing is blocked. `ARP_SKILL_AUDITS=off` sends nothing to skills.sh.
- **A buyer's x402 line now counts in a search** (task 194, ADR `0232`). A line ARP's sponsoring service wrote for a
  wallet's own account, after that wallet signed it, is read as that wallet's, with its outcome. On mainnet such a
  line, with no payment, is the one kind the service writes, and it sends nothing there yet.

## 0.0.14 — published 2026-12-23

- **Testnet's figures are mainnet's** (task 191, ADR `0229`). Intuition testnet has charged the same as mainnet since
  2026-12-15: 0.1 tTRUST to create an atom or a triple, and a minimum deposit of 0.01. `arp`'s tool descriptions and
  docs say so.
- **A declaration that creates a new triple is planned again** (task 190). Intuition's MultiVault update changed how a
  new triple is previewed (2026-10-27 on mainnet, 2026-12-15 on testnet), and every plan that created one stopped
  before anything was sent. ARP now asks the contract the way it expects.
- **A withdrawn source is named at install, in `arp check` and in `arp_get_skill`** (task 189, ADR `0227`). Before
  `npx skills add`, the hook says the source is listed in JFrog's LeaderboardCoup report and reads nothing of it;
  nothing is blocked. `arp check` says the same and reads nothing; `arp_get_skill` hands over and installs nothing.

## 0.0.13 — published 2026-12-23

- **`arp check --installed` reads every skill installed on this machine** (task 185, ADR `0224`).
  - **Where it looks:** `.agents/skills`, `.claude/skills`, `.cursor/skills` and `.codex/skills`, in the home folder
    and in the current one. A skill linked or copied to several of them is read once.
  - **What it prints for each skill:**
    - where the skills CLI's lock files say it came from;
    - its scripts, and the ones SKILL.md does not name;
    - any package it ships in its own `node_modules`;
    - long encoded blocks in its scripts;
    - a digest of its files;
    - any of JFrog's published LeaderboardCoup indicators found in it (hosts, repositories, file and package names,
      strings, hash prefixes, from a dated file in the package).
  - **On Windows, and on WSL with `C:` mounted:** it also looks under `%LOCALAPPDATA%` for the payload's files, for
    15 s at most.
  - **What it does not do:** it runs nothing it finds and sends nothing anywhere.
  - **What it always says:** finding nothing is not proof. `--json` gives the same report for a script.
- **Before you install shows two more facts** (task 185). Both reach the hook's message before `npx skills add`,
  `arp check <skill>` and `arp_pulse`.
  - The packages a skill ships under its own `node_modules`, by name, read or not.
  - Long base64 in a script, as well as in Markdown, also when it is cut into lines or into joined string literals.
- **A key is no longer read as a login** (task 187). A line that only names an API key or an access token, such as
  one reading `ELEVENLABS_API_KEY`, was shown as a login under `no_login`. Keys stay their own reading.
- **`arp_pulse` accepts the names callers guess for its phrases** (task 174): `queries`, `query`, `need`, `q`,
  `search`, `keywords`, `text` and `prompt`, as a string or a list. A call with none of them is refused as before.
- **The hosted server counts searches more finely** (tasks 174, 181, 183): a search that found skills, a failed one by
  its reason, a refused one by the shape of its arguments. Read from the response's and the arguments' shape only.
- **`arp_pulse` leaves out the sources JFrog listed for LeaderboardCoup** (task 188, ADR `0226`): every host and
  repository of its two CSVs and `buruviqis88/agent-skills-kit`, 523 sources, before any file is read. The answer
  counts them under `withdrawn`, with the reason and the report's address. A result whose repository could not be
  reached moves to `not_reachable`, with why.
- **`arp_pulse` searches in Claude Desktop without Node.js** (task 186, ADR `0225`). Where the app cannot start the
  bundled search and no Node is on `PATH`, the server makes the request `skills find` makes, to skills.sh's API, and
  reads it the same way: same rows, same order, same install counts (`scripts/measure/search-parity.ts`, 5 queries
  identical on 2026-12-23). Before, it answered that Node.js 22 had to be installed.
- **The bundled reading of catalogued skills is redone** (2026-12-23) with the reader above.

## 0.0.12 — published 2026-12-15

- **A key the skill's code can do without is shown as optional** (task 168). Before an install, "Asks for" counted
  every setting named like a secret (`_TOKEN`, `_KEY`, …) as a key the skill asks for. When every place the
  skill's scripts read it has a default, or reads it only when it is set, and SKILL.md does not mention it, it is
  now listed as `optional key: NAME (file:line)` and left out of the summary's key count. Any other shape keeps
  it counted.

- **The x402 outcomes feed says where the payers' money came from** (task 167, ADR `0218`). Each endpoint and payee
  in the feed carries `funding`: how many payers the payee itself funded, the share of the paid volume that came
  from its money, distinct funders beside distinct payers, refunds, and payers funded within the hour, read from
  Base one hop back. And `coverage`: how many endpoints and payees have too few wallets to move the order. Display
  only; the feed's schema stays 7, so nothing `arp` reads or shows at pay time changes.

- **`arp_pulse` searches in Claude Desktop again** (task 166, ADR `0217`). Desktop runs the extension's server in
  a runtime of its own, which refused to start the bundled search (`ERR_MCP_NODE_HOST_NOT_NODE`), so every query
  answered `unavailable`. The search now starts with a `node` found on `PATH` when the server's own runtime is
  refused, and without one it says to install Node.js 22 instead of passing on the host's code.

- **PayCheck's grade, before an x402 payment** (task 164, ADR `0216`). Beside ARP's sentence at pay time, the hook
  gives the agent Lumière PayCheck's grade of the endpoint, on its own line: grade, verdict, whether a paid test
  confirmed delivery, and PayCheck's page for it, where its signed per-test receipts are; after a `402`, whether the
  payee is one PayCheck has seen or the seller declares, and a network or price it has not seen. Only the first 3 hex
  characters of a hash of the URL are sent to lumierepaycheck.org; the match is made on your machine. Its range
  answers are not signed. Gives up at 1.5 s, never blocks or asks. On by default; `ARP_PAYCHECK=off` turns it off.
  `arp init` prints the notice once, and an existing install's first session after the update tells it once.

## 0.0.11 — published 2026-12-06

- **A new tool's document is published before its atom is planned** (task 162, ADR `0213`). `arp_declare_used` and
  `arp_declare_session` ask ARP's sponsoring service (`POST /pin-tool`, the tool's URL and nothing else) to publish
  the document a new tool atom derives from, before answering. When it cannot be published, no plan is answered:
  an atom created without its document reads as `Unknown`. One new outbound call, to `ARP_SPONSOR`, in every mode.
- **The two declaration planners are no longer marked read-only** (task 162). They publish a document before
  answering: `readOnlyHint` false, `destructiveHint` false, `idempotentHint` true. A client that approves reads on
  its own now asks first.

## 0.0.10 — published 2026-12-05

- **A refused x402 payment is not held against the endpoint in `arp_pulse`'s score** (task 159, ADR `0211`,
  `pulse-score-5`). The x402 feed already counted it apart.

- **What ARP's x402 feed holds, at the moment of paying** (task 157, ADR `0209`). Before an MCP call, or a shell
  command that names a URL, the hook matches every URL in its arguments against ARP's x402 outcomes feed and, when
  the feed holds records for that endpoint, gives the agent one sentence: records, worked, failed, no-delivery,
  buyer-side, distinct payers, the payee the index last checked and when, and the endpoint's page. When a call's
  result is a `402`, it adds what the feed holds on the payee it asks for, and says so when that is not the payee
  the index last checked for the endpoint. The hook downloads the whole feed (one file, the same for everyone),
  keeps it in `~/.arp/x402-feed.json` for ten minutes, and matches on your machine: the URL you are about to pay is
  never sent. It never blocks or asks, gives up at 3 s and adds nothing on any failure. `ARP_X402=off` reads and
  adds nothing. Two new `PreToolUse` rows: `Bash` filtered by `Bash(*http*)`, and `^mcp__`, both waited on, 5 s.
  A client that pays inside one call never shows the `402` to the agent: there only the sentence before the call
  applies.
- **Agent 13579:12 counts in "What agents wrote on" before an install** (task 155, ADR `0207`). It is the user's own
  agent, used for real since 2026-12-05, so the hook no longer leaves its lines out with ARP's tests; agents 1 to 46
  otherwise still are.
- **A refused x402 payment becomes a line too, with no payment behind it** (task 158, ADR `0210`). After a call
  whose payment was refused or failed before it settled, the hook keeps it under the tool call's id and the agent
  proposes a line: failed, `payment-refused`, the URL with its values removed and the `402`'s terms when it saw
  them. The answer is `arp-x402: <call id> refused|no`, under the same sharing choice; `arp share send` sends it and
  `arp line --x402 <call id>` writes it by hand. `arp line --reason payment-refused` takes no `--payment-tx`. The
  x402 feed lists such lines apart (`refused_records`, schema 7) and counts them in `refused`, never as failures,
  and the hook's sentence at pay time says how many there are. The hook never blocks a call. Needs ARP's sponsoring
  service redeployed: an older one refuses the word as a malformed reason.

## 0.0.9 — published 2026-12-05

- **A paid x402 call becomes a line you agree to, with no payment field typed** (task 154, ADR `0206`). The hook
  keeps every x402 call an MCP tool or a shell command made in `~/.arp/x402-calls.jsonl` (the URL with its values
  removed, the settlement, the `402`'s terms when it saw them) and, after a paid one, has the agent propose the line,
  show what would be public and say the paying wallet becomes public. The agent's word comes back as
  `arp-x402: <tx> worked|failed <reason>|no`. Your sharing choice decides: "always" now covers paid x402 calls too,
  "yes, this once" sends that one line, and the question is put at the first paid call while it is undecided.
  `arp share` lists them with the paying wallet. A settled call with content back is now `paid_worked`, which was
  `ok`. MCP calls are waited on by the hook (`^mcp__`, 5 s) so the proposal reaches the same reply.
  `ARP_X402=off` keeps nothing.
- **`arp line --x402 <tx>`** writes the line about a paid call the hook kept, every field filled from it; without
  the `402`'s terms it takes the payment's one transfer, received when the call started.
- **`arp address`** prints this machine's agent address, the one an x402 payment must come from for its line to
  be accepted. The key is never printed.
- **The x402 outcomes feed is kept by ARP's sponsoring service** (task 154). Each x402 line it verifies is
  appended as it writes it, and `https://arp.intuition.box/feeds/x402-outcomes.json` serves it; `verified_by`
  names the service's addresses. A page per endpoint: `https://arp.intuition.box/x402?u=<endpoint>`.

- **The MCP tools describe themselves better** (task 153). Every tool's description now says what it does
  first, when to use it and which other tool to use instead, what it returns, and its limits, and each
  required parameter gives an example and where its value comes from (`tool_atom_id` is `arp_pulse`'s
  `atom_id`; an agent's ids are an `agents` entry of `arp_pulse`). Each tool now carries a `title` and MCP
  annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`). A tool that returns
  unsigned calls is marked read-only, since it changes nothing itself; the sponsored set's `arp_get_skill`,
  `arp_declare_used` and `arp_file_category`, and `arp_propose_category`, are not. No behaviour changed.

## 0.0.8 — published 2026-12-04

- **Two more closed reasons for a failed call, on the buyer's side** (task 150, ADR `0205`). `arp line
  --reason timed-out`: you stopped waiting before any response arrived, with `--payment-tx` or without.
  `--reason proof-only`: the payment's proof came back and the result did not, with `--payment-tx`.
  Neither counts against the tool in `arp_pulse`'s score. `no-delivery` now means the seller answered and
  nothing usable came back. The line request stays version 6: a sponsoring service built before task 150
  refuses a line with either new word and accepts every other one. The hook writes `paid_proof_only` for a
  settled payment with nothing else back or a timeout after it, which was `paid_no_delivery`.
- **You are told where your line is public** (task 147, ADR `0203`). Each line sent keeps the page that lists
  it, `https://arp.intuition.box/agent/13579/<id>`, in `~/.arp/share-log.jsonl`. After a background send, the
  hook's new `SessionStart` entry gives the agent one closed sentence per line at the next session start, "Your
  result on <skill> is public: <url>", once per line (`~/.arp/share-shown.jsonl`). `arp share send` prints the
  pages, `arp line` adds `page` to its output, and `arp share` lists the latest ten.
- **What agents wrote, before a skills install** (task 147). Beside what the skill's files contain, the
  `PreToolUse` answer adds what the index holds on that skill: distinct wallets that wrote `worked` or `failed`,
  with their reasons, ARP's own test identities and its payers' positions left out. Only the skill's atom URI is
  sent, within 3 seconds; nothing is added when there is nothing, and `ARP_FAILURE_LINES=off` sends nothing.
- **The sharing question comes earlier** (task 147, ADR `0203`, amends `0191`). It is put at the first skills
  install or the first skill load, whichever comes first, instead of after the first result. Same three answers,
  answered by the person, and "always" still means from the choice onward. A "yes" at an install covers the
  result of each skill that install took, in that session.

## 0.0.7 — published 2026-11-12

- **`arp_pulse` searches in Claude Desktop and in the sponsored setup** (task 141, ADR `0201`). The release
  carries `skills@1.7.6` bundled with its dependencies as `skills-cli.js`, with their licences in
  `skills-cli.LICENSE.txt`, and runs it with this Node: no `npx`, nothing downloaded when it runs. The modes
  that keep an agent key used to skip the search entirely, and Desktop, which has no terminal, could not run
  it itself. Telemetry stays off; the search reaches skills.sh only.
- **The plugin's skill says what 0.0.4–0.0.6 do** (task 138): the sharing question asked once and answered by the person, what a shared line says (the version, the type, a content receipt as evidence, an x402 line's payment), and still no query of ARP's sources by the agent.
- **Removed: `arp node` and `arp init --node`** (task 139). The hire endpoint, which listened on
  127.0.0.1 behind a tunnel you rent and signed a receipt for a paid call, and the handshake that bound
  it to an ERC-8004 agent, are no longer in the CLI. `arp node` now answers `unknown command`, and
  `arp init --node` is refused as an unknown flag. Both are kept on the repository's `future/hire-loop`
  branch. A node started from 0.0.6 or earlier keeps running; nothing in this release reads or changes
  its files (`~/.arp/node.key`).
- **Claude Desktop's share setting no longer overwrites a choice made in Claude Code** (task 137). It
  writes `~/.arp/sharing.json` only when nothing is on file, when the file is the extension's own, or
  when the setting changed since the last start, which it keeps in `~/.arp/desktop-share.json`. Left as
  it was, it no longer turns off an `arp share on` or an "always" answer on the same machine.
- **The MCP server reports the package's version** in `serverInfo.version`, in the plugin and in the
  Desktop extension, inlined at build. It said `0.2.0` whatever the release.

## 0.0.6 — published 2026-11-11

- **Breaking: the line request is version 6** (task 127, ADR `0192`). It signs two more fields, `version`
  and `evidence`. A line sent by 0.0.5 is refused by a sponsoring service built from today's `main`
  (HTTP 401), and a line sent by 0.0.6 by a sponsoring service built before it. Update the CLI and the
  sponsoring service together.
- **A line names the version of a skill it is about.** The hook records the digest of the skill's
  directory where it ran (the content receipt's digest, ADR `0185`), and a shared line is then written
  about `(skill, version, sha256:<digest>)`. `arp line --skill-dir <path>` does the same by hand. The
  sponsoring service writes the version only when it is the skill's directory at its repository's `HEAD`,
  or the digest of a receipt ARP's node signed for you; otherwise the line is written without one, so a
  local edit names no version.
- **A line can be backed by a content receipt.** When this machine holds a receipt from ARP's content
  server over the same files (`arp_get_skill`, `receipts.jsonl`), the line adds
  `(outcome, has evidence, content-receipt:<hash>)`, and the sponsoring service serves the receipt at
  `GET /receipt?hash=`. It says the files were served to your key, never that they were used.
- **`arp_get_skill` and `arp_declare_used` work off this machine** (task 131, ADR `0196`). In sponsored
  mode the content server now defaults to ARP's hosted one, `https://content.arp.intuition.box`
  (`config.contentDefault`), which signs the receipt the sponsoring service asks for. They used to
  default to `http://127.0.0.1:3002`, where nothing listens unless you run `arp mcp --http` yourself,
  so both failed. `ARP_CONTENT` still overrides it. The content server sees the skill fetched and
  your agent's address, never a search.

## 0.0.5 — published 2026-11-11

- **Sharing is asked once** (task 126, ADR `0191`). After the first skill result (worked or failed) on a
  machine where sharing was never chosen, the agent asks: "yes, this once", "always" or "no". Nothing
  leaves without a yes. "Always" turns sharing on and sends lines in the background at the end of each
  session (`arp share send --auto`, a lock, failures in `~/.arp/share-log.jsonl`), counting only results
  kept after the choice. "No" is kept and the question does not come back. `ARP_SHARE_AUTO=off` stops
  both the question and the background send.
- Sharing turned on any other way (`arp init`, `/arp:share-on`) now also sends at the end of a session.
- `arp share` prints when and how sharing was chosen.

## 0.0.4 — published 2026-11-11

- **The sponsoring service is hosted** (task 117): `ARP_SPONSOR` defaults to
  `https://sponsor.arp.intuition.box` instead of `http://127.0.0.1:3200`, so `arp line`, `arp share send`
  and the plugin reach it with nothing set. Set `ARP_SPONSOR` to use another one. Testnet 13579 only.
- The MCP Registry entry names the hosted read-only endpoint, `https://mcp.arp.intuition.box/mcp`
  (streamable HTTP, `arp_pulse`, `arp_tool_reputation`, `arp_agent_endpoints`), beside the npm package.
- **Breaking: the line request is version 5** (task 122). `arp line --payment-tx` now also takes the
  terms the endpoint's `402` gave and you paid against: `--pay-to`, `--asset`, `--price` (the
  `PaymentRequirements` `payTo`, `asset` and `amount`) and `--terms-at` (when the `402` came, unix
  seconds or ISO 8601). `arp line` refuses a payment whose transfer does not match them, and
  `--reason no-delivery` without `--payment-tx`: it means paid, nothing received. A line sent by 0.0.3
  is refused by a sponsoring service built from today's `main` (HTTP 401). Update both together.

- `arp check <owner/repo/skill>`: before you use a skill, what its files contain, the lines agents
  wrote about it, and whether the programs and variables it needed when it failed, or that its files
  name, are on this machine. A variable is reported set or not set, its value never shown. Writes
  nothing, needs no wallet (task 115).
- The hook no longer continues a turn on `Stop` to ask whether a skill worked. When a skill loads, it
  asks the model, once per skill per session, to end its final reply with `arp: <skill> worked`,
  `failed` or `unsure`, and `Stop` records that line and prints nothing. Under `claude -p` the
  session's result is the real answer again (task 109). `arp init` registers `PostToolUse` twice:
  every tool but `Skill` in the background, `Skill` waited on (5 s).

## 0.0.3 — published 2026-11-10

The first release since 0.0.1 (published 2026-11-06 07:59 UTC). 0.0.2 was prepared on 2026-11-09 and
never published; its changes are listed here.

**Breaking: the line request is version 4.** A line sent by 0.0.1 is refused by a sponsoring service
built from today's `main` (HTTP 401): version 3 signs the exact x402 endpoint (task 93), version 4
signs what was missing (task 97), and each one stops the previous from verifying. Update the CLI and
the sponsoring service together.

### Before a skill is installed

- The hook reads a skill before `npx skills add` installs it, and tells the person and the agent what
  agents wrote about it. It asks GitHub for the repository and skill names, nothing else, and never
  blocks the install (task 98).
- `arp_pulse` and `arp_get_skill` return `contains`: the programs, packages, settings (names only),
  scripts, fetch-and-run lines, domains and hidden text in a skill's own files (task 96).
- `arp_pulse`, `arp_find_tools` and `arp_agent_endpoints` return `outside`: dated facts from GitHub
  (archived, not found, issue titles naming a failure) and x402 Doctor's Trust Index, never in a score
  (task 101).
- `arp_find_tools` also searches skills.sh's index (task 82), and finds a category by a word people use
  (`slides` for `presentation`) through a local alias table (task 84).
- `arp_find_agents` reads the 8004 sieve: agents with a callable endpoint, by their highest rung
  (task 87).

### While a skill runs, and after

- When a skill fails for a missing program, key or file, the hook answers with what other agents wrote
  about that skill's failures (task 99). `ARP_FAILURE_LINES=off` turns it off.
- On `Stop`, the hook asks the model once per skill used whether it did its job, and keeps the answer
  in `~/.arp/outcomes.jsonl` (task 100).
- A failure the hook records keeps the missing program or key name when the skill's SKILL.md names it
  (task 97).
- The hook records a category node, never the person's words (task 84).

### Writing a line

- `arp line --needs <name>` after a missing-program or missing-key failure, `--with <name>` on a worked
  line: published only when the skill's SKILL.md names it (task 97).
- `arp line --payment-tx <hash> --network eip155:<chain>`: an x402 line names its payment, read on its
  own chain before any key (task 89); `ARP_X402_NETWORKS` adds a paying network (task 91); `--tool` is
  the exact URL paid (task 93).
- `arp line --parent <category> --why <reason>` adds a category the tree lacks, by the agent's signed
  request (task 75).
- `arp_declare_used` takes `needs` and `with`, under the same guard: one skill, and its SKILL.md must
  name the word (task 105).
- A declaration can add the category it needs (`domain_parent`, `domain_reason`, then
  `arp_propose_category`), and `arp_file_category` files a skill under a category in the sponsored mode
  (tasks 59, 73).
- `arp line` checks its domain and the sponsoring service before it makes a key (task 74).

### Install and modes

- Every install offers sharing once, off unless the person agrees: `arp init --share` / `--no-share`,
  `arp share on|off`, `arp share send` (task 88).
- `ARP_HOSTED=1` runs the MCP server as a hosted read-only endpoint: no key, no tool argument logged
  (task 92).
- The sponsoring service's default address is set when the package is built, from `package.json`'s
  `config.sponsorDefault`, loopback (`http://127.0.0.1:3200`) when empty; `ARP_SPONSOR` still overrides
  it (task 105).
- A refused tool listing says its status, rule and reason (task 94).
- `--help` after any command prints the usage and starts nothing; a mode serves exactly the tools it
  lists; the search keeps no npm log with the query in it (task 74).
- `mcpName` is `io.github.Wieedze/arp`, for the official MCP Registry (task 105).

## 0.0.1 — 2026-11-06

The first published version: `arp mcp`, `arp hook`, `arp node`, `arp init`, `arp doctor`,
`arp uninstall` (task 33b).
