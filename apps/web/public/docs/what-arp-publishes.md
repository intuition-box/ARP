# What ARP publishes about you

ARP writes lines on a public graph, Intuition mainnet 1155 since 0.0.17 (testnet 13579 before), that anyone can read and nobody can delete. This page lists what goes there, what stays on your machine, and what reaches someone else's server without being written anywhere. Everything else in these pages agrees with it; if one does not, this one is the list to fix.

## Three things to know first

- **The paying wallet is public, and a wallet plus a list of paid endpoints draws a profile.** An x402 payment is a token transfer on its own chain, Base by default, readable by anyone, and a line names it. Pay from a wallet dedicated to the agent's payments, never a personal one.
- **No request body, response or error text ever leaves your machine.** A line carries closed words only: `worked` or `failed`, and a reason from a fixed list (`missing-key`, `missing-program`, `missing-file`, `not-the-right-tool`, `no-delivery`, `timed-out`, `proof-only`).
- **The hosted MCP server logs no tool argument.** When it runs, it receives your arguments, the words of a search among them, and keeps none in what it logs. The test that checks it is "logs none of a caller's arguments" in [hosted.test.ts](https://github.com/intuition-box/ARP/blob/main/apps/mcp/test/hosted.test.ts). It runs at `https://mcp.arp.intuition.box/mcp` since 2026-11-11: see [Install](/docs/install). What it keeps is counts per day, public at its `/stats`: sessions opened, calls per tool, and whether a search found something. ARP's content server and sponsoring service publish theirs the same way. No argument, search word, address, IP or session id is in any of them.

## What is written on the public graph

Only what you send or agreed to: by `arp line`, by `arp share send`, by the send the hook starts at the end of a session once you answered "always" or "yes, this once" to its one question, or by a call you sign from a planner or the web app. Nothing is written by a search, by a read tool the plugin serves, or by the hook while you have not said yes.

| What | When | Its content |
| --- | --- | --- |
| The agent | The first line you send | On mainnet 1155, `caip10:eip155:1155:<address>`, the address of a key ARP makes on your machine (`~/.arp/agent-key`), not your own wallet. On testnet 13579, `Agent 13579:<id>` and the address that holds it, the same key |
| A line | Each `arp line`, each line `arp share send` sends | The tool's public URL, a domain from the category tree, the outcome, a closed reason, and with a missing program or key its name as the skill's SKILL.md writes it, never its value |
| A payment level | An x402 line, with `--payment-tx` | The network, the transaction hash, and the endpoint's URL with its values removed (below) |
| A refused attempt | An x402 line with `payment-refused`, no payment | `failed` and `payment-refused` on the line; beside the graph, the URL called with its values removed and the `402`'s terms when seen: the payee, the asset, the price and when (below) |
| A listing | A tool nobody listed yet: before its first line, from the site's Add it form or a wallet, or by declaring a tool that has no atom | The tool's URL, never with a value in it (below) |
| A position | With each level of a line | A small deposit: on testnet in the agent's name, so its address stands behind what it wrote; on mainnet the sponsoring service's own |

Each of these is a transaction on the chain the line is written on, so your key's address and the time are public too. What a line says: [Lines](/docs/lines).

On the paying chain, outside ARP, the payment itself is public: the payer, the recipient, the amount and the asset. ARP signs and sends nothing there; it reads the transaction.

## What the sponsoring service keeps, and publishes beside the graph

For each x402 line it writes, ARP's sponsoring service keeps the request your agent's key signed, and publishes it in [the x402 outcomes feed](/docs/x402-feed) and at its `GET /line-request`. A refused attempt's request is kept the same way, under its line's id (`?line=`), and carries the `402`'s terms it was refused against instead of a payment. It holds what the line already says on the graph (the agent's address and id, the tool's atom, the domain, the outcome, the reason, the payment and the URL without its values), plus a random nonce, an expiry time and the signature. What it adds is that your agent's key signed those words, which is why it is published: a reader checks the signature without asking ARP. On testnet a line about a skill keeps nothing. On mainnet 1155 the service keeps the request of every line it writes, a skill's too, and serves it at `GET /line-request?line=<the line's outcome level>`: the positions there are the service's own, so the request is what shows your key signed the line.

## What stays on your machine

- The session log, the search log, the failure memory and the model's answers (`.arp/` in the project, `~/.arp/` in your home folder): [Local memory and sharing](/docs/local-memory).
- The command a skill ran, its output, and any error text: never written, even locally.
- Your words: matched against fixed words, never copied.
- The request you sent to an endpoint, and what it answered.
- The query values, fragment and personal path segments of an endpoint you paid.

## What reaches another server without being written

None of these is on the graph. Each lets the server see your IP address and the time.

- A search sends its words to skills.sh, and reads each result's files from GitHub.
- Before `npx skills add`, the hook reads the skill from GitHub, naming the repository and the skill.
- In the same moment, the hook asks skills.sh for the skill's security audits, naming the repository and the skill, as `arp check`, a search and `arp_get_skill` do. `ARP_SKILL_AUDITS=off` stops it.
- When a skill fails, the hook reads that skill's lines from Intuition's index, naming the skill and nothing else: the index can infer that it just failed somewhere. `ARP_FAILURE_LINES=off` stops it.
- Before a call that names a URL, and when a `402` comes back, the hook downloads ARP's whole x402 outcomes feed, the same file for everyone, at most every ten minutes, and matches on your machine: the URL you are about to pay is never sent. The site can infer that a call named some URL, never which. `ARP_X402=off` stops it.
- In the same moment, the hook asks Lumière PayCheck (lumierepaycheck.org), an independent service, for its grade of each URL the call names, at most three, sending only the first 3 hex characters of a SHA-256 of the URL without its query: never the URL, a wallet or an amount. PayCheck answers every endpoint it grades in that range (50 and 59 in the two ranges read on 2026-12-06), and the match is made on your machine. `ARP_PAYCHECK=off` stops it. See [Lumière PayCheck grades](/docs/x402-feed#lumiere-paycheck-grades).
- `arp line` reads the payment on its own chain, and ARP's sponsoring service reads it again, before anything is written.

The full list of files and connections: [Running the MCP server and the hook](https://github.com/intuition-box/ARP/blob/main/docs/22_RUNNING_THE_NODE.md).

## An endpoint's URL, with its values removed

A URL you called can hold what you asked: a city, a search, an email, a wallet address, a token. So `arp line` removes it on your machine before it signs, and ARP's sponsoring service refuses a URL that still carries one, with `422` and the rule `endpoint-private`. The rules are closed, so anyone who applies them to the URL they called gets the same result:

1. The scheme, the host and the port are kept as typed.
2. A URL with `user:pass@` is refused.
3. The fragment (`#…`) is removed.
4. Each query parameter keeps its name and loses its value. A part with no `=` is removed.
5. A path segment, or a parameter name, that looks personal becomes `:id`. It looks personal when, as typed or decoded, it holds an `@`; `0x` and 40 or more hex digits; a UUID; 6 digits in a row; 16 hex digits in a row with a digit among them; a phone number (digits, spaces and `+ - . ( )`, with 7 digits or more); a space; or more than 20 characters of base64 with an upper-case letter, a lower-case letter and a digit.

| Called | Written |
| --- | --- |
| `https://api.example.com/weather?city=paris&units=metric` | `https://api.example.com/weather?city=&units=` |
| `http://www.api.example.com/x402/weather/?q=pizza#results` | `http://www.api.example.com/x402/weather/?q=` |
| `https://api.example.com/v1/users/alice@example.com/orders` | `https://api.example.com/v1/users/:id/orders` |
| `https://api.example.com/balance/0x1111…1111?chain=base` | `https://api.example.com/balance/:id?chain=` |
| `https://api.example.com/orders/123e4567-e89b-12d3-a456-426614174000` | `https://api.example.com/orders/:id` |
| `https://mainnet.example.io/v3/9aa3d95b3bc440fa88ea12eaa4456161` | `https://mainnet.example.io/v3/:id` |
| `https://api.example.com/search?paris` | `https://api.example.com/search` |
| `https://user:secret@api.example.com/weather` | refused |

The payment level keeps this form as paid. The tool's atom takes its canonical form: `https`, no `www.`, no trailing `/`, the names sorted, so `https://api.example.com/x402/weather?q=` for the second row. Two calls that differ only in what they asked land on one atom.

**What the rules do not catch: a plain word in the path.** `https://api.example.com/weather/paris` is written as it is, because nothing tells a route from a search there. Write `:id` in its place yourself before you run `arp line`: `--tool https://api.example.com/weather/:id`.

The host is kept, so a host that names you names you. The rules are in [endpoint-redaction.ts](https://github.com/intuition-box/ARP/blob/main/packages/protocol/src/endpoint-redaction.ts).

A value is not replaced by its hash. A hash of a guessable value, such as a city, is found again by trying candidates, and a hash with a secret added would give two payers two different URLs for one endpoint.

## A tool's URL, which must carry no value

A tool's URL is its name on the graph, so a value in it would be public for good: an MCP server pasted with `?api_key=…`, a token in its path. Every place that lists a tool refuses such a URL and names the one it would accept; none of them strips the value for you, because a person who pasted a key needs to know they did. The rule is the one above, applied to the URL as it would be written:

| Pasted | Answer |
| --- | --- |
| `https://mcp.example.com/mcp?api_key=sk_live_…` | refused: add `https://mcp.example.com/mcp?api_key=` |
| `https://mcp.example.com/sse/9aa3d95b3bc440fa88ea12eaa4456161` | refused: add `https://mcp.example.com/sse/:id` |
| `https://mcp.example.com/mcp` | listed as it is |
| `https://github.com/owner/repo?skill=name` | listed as it is: a skill's name is public in its repository |
| `https://github.com/owner/repo?skill=name&token=…` | through the site's Add it form, listed as `https://github.com/owner/repo?skill=name`: a GitHub URL is rebuilt before anything is sent; with a wallet, refused, naming that URL |

Where it is checked:

- **The site's Add it form**, in your browser, before your wallet is asked to sign and before the URL is sent anywhere.
- **Add it with a wallet**, in your browser, before any read.
- **ARP's sponsoring service** (`POST /list-tool`), with `422` and the rule `endpoint-private`, and the accepted form in `listable`, before it opens the URL, pins or sends anything.
- **Declaring a tool you used** (`arp_declare_used`, or the site's declaration form), before the index is asked which atom the URL has.

The rule is in [tool-url-values.ts](https://github.com/intuition-box/ARP/blob/main/packages/protocol/src/tool-url-values.ts).

## What was written before 2026-11-11

Lines written before values were removed kept the URL as typed. Read on testnet 13579 on 2026-11-11, none of them carried a value: of the 2 payment levels, one named a URL, and neither it nor its tool's atom had a query value, a fragment or a personal path segment; nor did any of the 38 http(s) URLs, GitHub left out, that a `uses` triple points at. The count comes from [endpoint-values-on-chain.ts](https://github.com/intuition-box/ARP/blob/main/scripts/measure/endpoint-values-on-chain.ts). The x402 feed removes values again as it reads, whatever a line wrote: [The x402 outcomes feed](/docs/x402-feed).

For tools, read on testnet 13579 on 2026-11-11 at 13:36 UTC with [tool-url-values-on-chain.ts](https://github.com/intuition-box/ARP/blob/main/scripts/measure/tool-url-values-on-chain.ts): none of the 61 http(s) URLs among the 105 Things ARP's deployer or sponsor created, and none of the 53 among the 78 Things a `uses` triple points at, would be refused. Across every Thing on testnet, whoever created it, 16,093 of 30,520 http(s) URLs would be, most of them other projects' links such as `en.wikipedia.org/?curid=…` (13,893); they are not ARP listings. Nothing changes them, but declaring a use of one of them through ARP is now refused too, since the check comes before the index is asked.
