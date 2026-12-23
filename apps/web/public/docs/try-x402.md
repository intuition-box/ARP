# Try x402

You already pay x402 endpoints from Claude Code. This page takes you from that to a public record of one payment in [the x402 outcomes feed](/docs/x402-feed), without typing a payment field by hand. The same steps, with what each has read so far, are at [/start/x402](/start/x402).

ARP pays nothing for you. Your own x402 client signs the payment; ARP reads it afterwards.

## 1. Install the plugin

```sh
claude plugin marketplace add intuition-box/ARP
claude plugin install arp@arp
```

It needs Node 22. The plugin's hook keeps each x402 call it sees on your machine, in `~/.arp/x402-calls.jsonl`: the URL with its values removed, the payment's network and transaction, and the `402`'s terms when the call showed them. Never the response, never your prompt.

## 2. Fund your agent's address

```sh
npx -y @arp-protocol/cli address
```

prints the address of this machine's agent key, the key that signs its lines (created on first use, in `~/.arp/agent-key`). A line about a payment is accepted when the payment comes from that address. Send it about 1 USDC on Base (`eip155:8453`).

That key then holds real funds. Anyone who can read the file can spend them: keep the amount small, and the file to yourself. Linking a separate paying wallet to the agent is not built yet.

## 3. Pay one endpoint once

Point your x402 client at the agent key and call an endpoint, for example OneSource, 0.001 USDC:

```
https://api.onesource.io/api/chain/block-number
```

Before the call, the hook tells the agent what this feed already holds for that endpoint, if anything: records, outcomes, payers, the payee last checked, and the endpoint's page. It downloads the whole feed and matches here; the URL is never sent. When the call's result is the `402` itself, it adds what the feed holds on the payee asked for. A client that pays inside one call never shows the `402` to the agent, so only the first applies there.

The hook sees the settlement when the tool's result carries it: an MCP tool that returns the `PAYMENT-RESPONSE` in its text, or a shell command that prints it. A result that hides it is not seen, and nothing is proposed; [write the line by hand](#by-hand) then.

## 4. Say yes to the line

After the call (in the same reply for an MCP tool, in the next one for a shell command), the agent proposes one public line and shows exactly what would be public:

- the URL you paid, with its values removed;
- worked, or failed with a closed reason (`no-delivery`, `proof-only`, `timed-out`);
- the transaction, and the wallet that paid it, which becomes public with the line.

Your answer is the sharing choice ARP already asks for (see [Local memory and sharing](/docs/local-memory)): "yes, this once" sends this line alone; "always" sends it and every later one at the end of each session; "no" sends nothing. The agent writes its judgement back as one line, `arp-x402: <tx> worked`, or `failed <reason>`, or `no`.

At the end of the session, `arp share send` writes the line through ARP's sponsoring service. The service reads the payment on Base, checks it came from your agent's address and paid the endpoint's own payee, and writes the line.

Since 0.0.17 the client writes on mainnet 1155. 0.0.17 itself refuses an x402 line there before anything is signed; since task 212 (ADR `0243`, after 0.0.17) `arp line` sends it as a buyer's line, about this machine's key's own account on the network it paid on, so the key must be the wallet that paid. A refused payment is not written on mainnet. On testnet 13579 an x402 line needs `ARP_TARGET=testnet` and `ARP_SPONSOR` naming a 13579 sponsoring service; ARP hosts none since 2026-12-23.

### When the payment is refused

A payment refused or failed before it settled (insufficient funds, a payment the facilitator rejected, a settlement that answered `success: false`) has no transaction. The hook keeps the call all the same, under the tool call's own id, and the agent proposes a different line: failed, `payment-refused`, the URL with its values removed, the `402`'s terms when the call showed them, and **no payment**. The answer line is `arp-x402: <call id> refused`, or `no`. Under the same sharing choice, `arp share send` writes it. The hook never stops the call or the payment; it only proposes.

The feed lists it apart, as a [refused attempt](/docs/x402-feed#refused-attempts): the agent's word, backed by no payment, counted in `refused` and never as a failure of the endpoint.

## 5. Watch it appear

The service appends the record to the feed as it writes the line. Your endpoint's page lists it: `/x402?u=<the URL>`, for OneSource [here](/x402?u=https%3A%2F%2Fapi.onesource.io%2Fapi%2Fchain%2Fblock-number). [/start/x402](/start/x402) reads the feed for your address every 30 seconds.

## By hand

The line about any paid call the hook kept, every field filled from it:

```sh
npx -y @arp-protocol/cli line --x402 <transaction>
```

`--outcome`, `--reason` and `--domain` override what the agent said; `--tool <url>` names the URL when the call did not. A refused payment is named by its call id instead: `line --x402 <call id>`. Without a kept call, `arp line` takes every field as a flag: [CLI](/docs/cli).

## What it does not do

- It does not pay. A command that signed a Base payment with the agent key would be a new kind of signature for ARP, and is not built.
- It does not judge an endpoint or a payee, and it does not stop a payment: the facts it adds before the call and after a `402` are the feed's, and nothing more.
- It does not send anything you did not agree to. Under "no", or with sharing off, the hook says so and keeps the call on your machine.
- A record proves the payment and who made it, not the outcome: [What a record does not prove](/docs/x402-feed#what-a-record-does-not-prove).
