<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/brand/arp-lockup-dark.svg" />
  <img src="../../docs/design/brand/arp-lockup-light.svg" height="40" alt="ARP" />
</picture>

# ARP hook

Records which tools your agent actually used, as the runtime saw them. This record is what a
declaration is built from later.

It runs after every tool call (`PostToolUse` and `PostToolUseFailure`) and appends one line to
`.arp/session.jsonl` for each skill or MCP call.

The recording makes no network call. It writes locally and nothing else. The answers below read the
network, each on its own event:

**Before a skills install it reads GitHub.** On `PreToolUse`, when the agent is about to run
`npx skills add` (or `bunx`, `pnpm dlx`, `yarn dlx`, `npm exec`, any version of `skills`), it reads
up to three of the skills that install would take, within six seconds, and shows you and the agent
what their files contain: programs, keys, scripts, fetch-and-run lines, domains, hidden text. Facts,
never a verdict, and it blocks nothing (`src/pre-install.ts`, ADR `0167`). What reaches GitHub is
the repository and skill names already in the command. `GITHUB_TOKEN` or `GH_TOKEN` raises GitHub's
limit of 60 requests an hour when set. A source that is not on GitHub is named and not read.

**After a skill fails it reads the Intuition graph.** On `PostToolUseFailure`, when a command a
skill asked for fails because a program, a key or a file is missing, it reads that skill's lines
from the Intuition graph (testnet 13579) and hands them to the agent beside the error, such as
`2 wallets wrote failed · because missing-program (2) · needs ffmpeg (2)`. It sends the skill's
atom, a hash of its public address, which tells the index that skill failed but not why, and never
the command, its output or your words. Once per session, skill and reason, within three seconds,
silent when it fails. `ARP_FAILURE_LINES=off` stops it (ADR `0168`).

**It asks the model during the task.** When a skill loads, once per skill in the session, it asks
the model to end its final reply with one line, `arp: <skill> worked`, `failed` or `unsure`. On
`Stop` it reads that line and writes the answer to `~/.arp/outcomes.jsonl`. No network, and no extra
turn: `Stop` prints nothing. A reply without the line records nothing (ADR `0169`, ADR `0179`).

**It asks once whether to share, and starts the sending.** While `~/.arp/sharing.json` does not exist,
the first skills install from GitHub or the first skill with a public source to load, whichever comes
first, carries one more request: in that reply the agent asks the person whether to share that skill's
result when it is known, "yes, this once", "always" or "no", and ends its reply to the answer with
`arp-share: once`, `always` or `no` (task 147, ADR `0203`; until then the question waited for a first
`worked` or `failed`). `Stop`
reads it from a later message of the same session, never the one that asked, and writes
`sharing.json` with the date and how it was chosen. The question is put once per machine. On
`SessionEnd`, with sharing on or a "yes, this once" from that session, it starts
`arp share send --auto` detached and returns at once: that program, not the hook, reaches the
sponsoring service, takes a lock and writes what happened to `~/.arp/share-log.jsonl`. The hook
finds it beside itself (`arp.js` in the plugin, `cli.js` under `arp hook`), in `send.json` beside
it (written by `arp init`), or in `ARP_CLI`. `ARP_SHARE_AUTO=off` stops the question and the sending
(`src/share-ask.ts`, ADR `0191`).

**It tells the person where a line is public.** Each send keeps the agent page that lists the line in
`~/.arp/share-log.jsonl`. On `SessionStart` the hook reads the rows not yet told and answers with one
closed sentence per row, "Your result on <skill> is public: <url>", for the agent to pass on; a row
told goes to `~/.arp/share-shown.jsonl` and is never told again. No network (`src/published.ts`,
task 147).

**Before a skills install it adds what agents wrote.** Beside what the skill's files contain, it
reads the index for each skill the install names (at most three), within 3 seconds, sending only
the skill's atom URI, and adds the count of distinct wallets that wrote `worked` or `failed`, ARP's
own tests and its payers left out. Nothing is added when there is nothing; `ARP_FAILURE_LINES=off`
stops the read (`src/pre-install.ts`, task 147).

**At pay time it reads ARP's x402 feed** (task 157, ADR `0209`, `src/x402-at-pay.ts`). On `PreToolUse` of an MCP
call, or of a shell command that names a URL (both rows run the hook with `--at-pay`), it reduces every http(s) URL
in the call's arguments the way a line does (`redactEndpointUrl`, then `normaliseToolUrl`) and looks it up in ARP's
x402 outcomes feed. When the feed holds records for that endpoint, the agent gets one sentence: records, worked,
failed, no-delivery, buyer-side, refused when the feed counts it, distinct payers, the payee the index last checked
and when, and `https://arp.intuition.box/x402?u=<endpoint>`. On `PostToolUse` of a call whose result is a `402`, it
adds what the feed's records hold on each `payTo` asked for, and one sentence when none is the payee the index last
checked for the endpoint: it states the difference and nothing more.

What it reads, and what never leaves: one `GET` of the **whole** feed,
of the chain `ARP_TARGET` names: `https://arp.intuition.box/feeds/x402-outcomes-1155.json` on mainnet, the default,
or `https://arp.intuition.box/feeds/x402-outcomes.json`, testnet's committed copy; the same file for everyone, kept in `~/.arp/x402-feed.json` and
asked again at most every ten minutes with its `ETag` and `Last-Modified`. Only a call whose arguments name an
http(s) URL reads it. The URL about to be paid, the arguments and the `402` are matched here and never sent. It
never blocks or asks; it gives up at 3 s and adds nothing on any failure. `ARP_X402=off` reads and adds nothing;
`ARP_X402_FEED` names another feed URL, or `off`. A client that pays inside one call never shows the `402` to the
agent, so there only the sentence before the call applies. `scripts/measure/hook-at-pay-latency.ts` times the packaged
hook with a cached feed; its run of 2026-12-05 (`data/measurements/hook-at-pay-latency-2026-12-05T1600.json`, Node
22.21.1, WSL2, 25 runs each) gives medians of 49.5 ms for a matched URL, 53.1 ms for a call with no URL and 41.9 ms for
the install path, Node's start included: the match is inside the run-to-run spread.

**PayCheck's grade, beside it** (task 164, ADR `0216`, `src/paycheck.ts`). The same rows ask Lumière PayCheck for its grade of each URL the call names, at most three, in parallel with the feed read. Only the first 3 hex characters of the SHA-256 of the URL, in PayCheck's canonical form (lowercase scheme and host, no query, no fragment, no trailing slash), are sent, in `GET https://lumierepaycheck.org/v1/range/{prefix}`: not the URL, the full hash, a wallet, an amount or an agent id, and nothing but what any HTTPS request carries (your IP address, the runtime's default User-Agent). PayCheck answers with every endpoint it grades in that range (50 and 59 in the two ranges read on 2026-12-06), and the match is made on your machine. Each answer, or its failure, is kept five minutes in `~/.arp/paycheck-ranges.json`, so one machine asks about one prefix at most once in five minutes. PayCheck's line comes after ARP's sentence, its own: grade, verdict, `delivery`, and its page `https://lumierepaycheck.org/e?url=<canonical>`; after a `402`, the payee comparison and each rule PayCheck's client applies (a payee neither seen nor declared, a network never seen, a price above the highest seen by more than 2%), stated and attributed. Its range answers are not signed. 1.5 s budget inside the 3 s; any failure adds nothing. `ARP_PAYCHECK=off` sends and adds nothing (an http(s) origin there replaces PayCheck's, for tests); `ARP_X402=off` turns off both. At the first `SessionStart` after the update the agent is told once to give the person the notice `arp init` prints at install, marked in `~/.arp/paycheck-notice.json`.

## Install

```bash
arp init         # copies the hook to ~/.arp/bin and registers it, backing up your settings first
arp uninstall    # removes it
```

By hand: `cd apps/hook && bun run build`, then point its events in `.claude/settings.json` (`Stop`, `SessionEnd`, `SessionStart`, the `Skill` and `^mcp__` rows of `PostToolUse`, without `async`, and the two `PreToolUse` rows that pass `--at-pay`) at
`apps/hook/dist/arp-hook.js`. The exact snippet is in
[Running the node](../../docs/22_RUNNING_THE_NODE.md#the-hook--appshook).

## What it writes, and what it never writes

Per call: the tool, the outcome (`ok`, `tool_error`, `auth`, `timeout`, `unreachable`, and for
x402 `payment_required`, `payment_refused`, `paid_worked`, `paid_proof_only`, `paid_no_delivery`), the status code, the duration and
the size of the response.

The x402 outcomes (task 125, task 150). `payment_required` is the `402` that opens every x402 call, and
is not a failure: whether it was then paid is the next line of that tool in the session.
`payment_refused` is a payment refused or failed before it settled (insufficient funds, a rejected
payment, `Settlement failed`). `paid_proof_only` and `paid_no_delivery` are written only when the call's own payload holds
a settlement (`success: true`, a network, a transaction): `paid_proof_only` when nothing else came back
(the content is blank, or the call timed out), `paid_no_delivery` when the call failed otherwise.
Claude Code passes an MCP result's content and not its `_meta`, where x402's MCP transport puts the
settlement, so there it is seen only when the tool writes it in its result; otherwise a paid call
that failed is `tool_error`. `paid_worked` is a settlement with content back, which was `ok` until task 154; the
hook does not judge the content.

**A paid call becomes a proposed line** (task 154, ADR `0206`, `src/x402-call.ts`). Every x402 call an MCP tool or a
shell command made goes to `~/.arp/x402-calls.jsonl`: the URL with its values removed (from the `402`'s
`resource`, the call's `url` argument, or the one URL of a shell command), the outcome, and for a paid one the
settlement's network, transaction and payer, and the `402`'s terms (`payTo`, `asset`, amount, when) from the same
result or from the `payment_required` of the same endpoint within ten minutes before. When neither holds them the
row says why, and `arp share send` takes them from the payment itself. After a paid call the hook hands the model
the line it could write, what would be public and that the paying wallet becomes public, and asks for one closed
line back, `arp-x402: <tx> worked|failed <reason>|no`, read on `Stop` into `~/.arp/x402-answers.jsonl`. The sharing
choice decides whether it is sent, and the question is put here too while it is undecided. `ARP_X402=off` keeps
nothing.

**So does a refused payment** (task 158, ADR `0210`). A `payment_refused` call settled nothing: its row is keyed by
the tool call's id (`refused:<id>`), its terms are those of the network the refusal names, else of the `402`'s one
network, and the hook proposes failed, `payment-refused`, with no payment. The answer is
`arp-x402: <call id> refused|no`; `arp share send` and `arp line --x402 <call id>` write it. The hook never blocks the
call. No network: the hook reads what the payload showed. Lines before 2026-11-11 may say `payment`, which held
all three.

**Never** the response itself, the arguments or the error text, because those can hold a key or a
file. A URL is stripped of its query, credentials and anything that looks like a token. The first
time it runs, it writes a `.gitignore` in `.arp/` so the log is never committed by accident.

A payload it cannot read exits cleanly and writes nothing, so the hook never blocks a tool call. On
`Stop` it never continues the turn.

```bash
bun test     # from apps/hook
```
