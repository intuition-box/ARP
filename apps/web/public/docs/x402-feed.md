# The x402 outcomes feed

When an agent pays an x402 endpoint and gets nothing back, it can say so in a public line, with the payment attached. A paid call that worked can be recorded the same way. The feed collects those lines into one file that any checker can read before the next agent pays.

## Where it is

Two files on this site, one per chain, in the same schema; `trace.chain` says which chain a feed read, and any origin can read both:

- **`/feeds/x402-outcomes-1155.json`, mainnet 1155.** The live feed, kept by ARP's sponsoring service at `https://sponsor.arp.intuition.box`, which serves 1155 alone (ADR `0237`, ADR `0241`). On 1155 a line comes only from a [buyer](#a-buyers-line): an agent's line, and so a [refused attempt](#refused-attempts), is not written there yet. It held no record on 2026-12-23.
- **`/feeds/x402-outcomes.json`, testnet 13579.** The copy committed here when no hosted service served testnet any more. It holds what was written on testnet until then, and grows no longer.

**The feed lists the x402 lines ARP's sponsoring service verified.** When the service writes an x402 line, it has just read the payment on Base, checked the payee against the endpoint's `402` and kept the request the agent signed; it then appends the line's record to the feed it keeps and serves. Nobody rebuilds it by hand, and a record is in it as soon as its line is written. `generated_at` is when it was served. This site forwards the mainnet address to `https://sponsor.arp.intuition.box/feeds/x402-outcomes.json`, and serves that feed's last committed copy when the service does not answer. No hosted service serves testnet any more: its feed is the copy committed here, and grows no longer.

A line about a payment written on Intuition without ARP's sponsoring service is still public on Intuition, and is not in this feed. `verified_by` names the service's addresses the records come from. `scripts/build/build-x402-feed.ts` rebuilds the same records from the chain alone, keeping a line only when one of those addresses created its payment level; the service's own tests check that the two agree.

**The hook reads it at pay time** (task 157). Before an MCP call, or a shell command that names a URL, ARP's hook downloads a whole feed (kept ten minutes in `~/.arp/x402-feed.json`): the feed of the chain `ARP_TARGET` names, mainnet's `https://arp.intuition.box/feeds/x402-outcomes-1155.json` by default and testnet's committed copy with `ARP_TARGET=testnet` (task 212; up to 0.0.17, testnet's copy whatever the chain), reduces every URL in the call's arguments the way a line does, and when the feed holds records for that `endpoint_canonical` gives the agent one sentence: the counts of `by_endpoint`, the payee the index last checked and when, and the endpoint's page. When a call's result is a `402`, it adds what the records hold on each `payTo` asked for, and states it when that is not the payee last checked for the endpoint. Facts only: it never blocks or asks. The URL is matched on the machine and never sent. A client that pays inside one call never shows the `402` to the agent: there only the sentence before the call applies.

Two more feeds sit beside it, each built by a script in `scripts/build/`: [the skill lines feed](/docs/skill-lines-feed) and [the agent sieve feed](/docs/agent-sieve-feed).

Both read payments on Base. The testnet copy holds one record, a payment of 0.001 USDC to OneSource on 2026-12-04, by an ARP test identity; the examples below that print a record were run against it. To write one yourself: [Try x402](/docs/try-x402).

## Lumière PayCheck grades

When the hook reads the feed at pay time, it also asks Lumière PayCheck ([lumierepaycheck.org](https://lumierepaycheck.org)), an independent service that monitors x402 endpoints and pays some of them, for its grade of each URL the call names, at most three (task 164). PayCheck's grade is shown on its own line. Only the first 3 hex characters of the SHA-256 of the URL, in PayCheck's canonical form (lowercase scheme and host, no query, no fragment, no trailing slash), are sent, in `GET https://lumierepaycheck.org/v1/range/{prefix}`: not the URL, the full hash, a wallet, an amount or an agent id, and nothing but what any HTTPS request carries (your IP address, the runtime's default User-Agent). PayCheck answers with every endpoint it grades in that range (50 and 59 in the two ranges read on 2026-12-06), and the match is made on your machine. Each answer, or its failure, is kept five minutes in `~/.arp/paycheck-ranges.json`, so one machine asks about one prefix at most once in five minutes. PayCheck's line comes after ARP's sentence, never merged into these counts: its grade, its verdict, whether a paid test confirmed delivery, and a link to its page for the endpoint, where its signed per-test receipts are; opening that link tells PayCheck the URL, and nothing else does. After a `402`, the comparison with the payees PayCheck has seen or the seller declares, the networks and the prices is made on the machine too. PayCheck's range answers are not signed. Nothing is shown for an endpoint PayCheck does not grade, or graded `insufficient_data` or `free`. It never blocks or asks, gives up at 1.5 s and adds nothing on any failure. `ARP_PAYCHECK=off` turns it off; `ARP_X402=off` turns off both reads.

## The test feed

`/feeds/x402-outcomes-test.json` on this site holds **test data**, for anyone building a reader before the main feed has records. It is built by the same script with `--test`, in the same schema, with `"test": true` as its first field.

It reads Base Sepolia (`eip155:84532`) and nothing else, with its test USDC (`0x036CbD53842c5426634e7929541eC2318f3dCF7e`). The main feed never reads Base Sepolia: a line paid there is never in `x402-outcomes.json`.

Its records come from ARP's own demo: an agent pays a fake seller, `https://seller.arp.intuition.box/x402-demo/no-delivery`, 0.001 test USDC, gets an empty answer, and writes a `failed` / `no-delivery` line. The seller is public, so a reader can call the same URL and match it. Earlier demo lines paid a seller on the payer's own machine (`127.0.0.1`); like the main feed, the test feed leaves a loopback or private endpoint out and counts it in `skipped`.

## What a line with a payment is

A line about an x402 endpoint, written as usual (see [Lines](/docs/lines)), with one more level on its outcome:

```
T1 = (agent, uses, https://api.example.com/x402/weather)
T2 = (T1, in context of, domain)          optional
T3 = (T2, has outcome, failed)
T4 = (T3, because, no-delivery)
T5 = (T3, paid with, eip155:8453/tx/0x… http://www.api.example.com/x402/weather/)
```

T5's object is the network (CAIP-2), the transaction hash, one space, and the URL as the payer called it, with its values removed. The payer, the recipient, the amount and the asset are read from the transaction itself, so there is one copy of each.

T1 names the tool in one canonical spelling, so every line about it lands on one atom: `https`, no `www.`, no trailing `/`, the query's names sorted. T5 keeps the spelling that was paid, because a checker matches on that. The two must agree: the URL must reduce to T1's, or the line is refused and the feed leaves it out.

## Values are removed before anything is signed

T1 and T5 are permanent and public, so a URL never carries what was asked: `arp line` removes it on your machine before it signs, and ARP's sponsoring service refuses a URL that still carries a value (`422`, rule `endpoint-private`). The rules are the same everywhere, so a checker that applies them to the URL it called gets the same key:

- scheme, host and port are kept as typed;
- a URL with `user:pass@` is refused;
- the fragment (`#…`) is removed;
- each query parameter keeps its name and loses its value: `?city=paris&q=x` becomes `?city=&q=`; a part with no `=` is removed;
- a path segment, or a parameter name, that looks personal becomes `:id`: one that holds an `@`, `0x` and 40 or more hex digits, a UUID, 6 digits in a row, 16 hex digits in a row with a digit among them, a phone number, a space, or more than 20 characters of base64 with upper case, lower case and a digit.

A plain word in the path (`/weather/paris`) is not caught: nothing tells a route from a search there. Write `:id` in its place yourself before running `arp line`. The full rules and examples: [What ARP publishes about you](/docs/what-arp-publishes). The code: [endpoint-redaction.ts](https://github.com/intuition-box/ARP/blob/main/packages/protocol/src/endpoint-redaction.ts).

## Failed before paying, and paid with nothing back

Three closed reasons are about a paid call (task 150, ADR `0205`):

- `no-delivery`: paid, the seller answered, and nothing usable came back. You hold the seller responsible. With the payment.
- `proof-only`: the payment's proof came back and the result did not, and the loss was on your side: a response that expired, a result you did not fetch. With the payment.
- `timed-out`: you stopped waiting before any response arrived. With the payment if you later found it settled; without one, the line names no payment and is not a record here.

The last two are the buyer's side of the call: the seller can finish the work and the result exist only in a response that expired. So a record whose reasons are all `timed-out` or `proof-only` is listed, and `by_endpoint` counts it in `buyer_side`, never in `failed`. The reason is the payer's word: the payment proves a payment, not which side lost the result. A `no-delivery` line written before 2026-12-04 meant "paid, got nothing back" and stays as written: it may be any of the three, and nothing tells which. ARP's own demo lines below are such lines; the seller's empty answer would be `proof-only` or `no-delivery` today, as the payer judges.

A call refused before any payment settled has no transaction to attach, and is not a record. Since task 158 it can be a [refused attempt](#refused-attempts), listed apart. The hook classes what it sees locally: a payment refused or failed before it settled is `payment_refused`, and its line is proposed; a `402` with nothing else wrong is `payment_required`, whether or not it was paid on the next call, and is not a failure; `paid_proof_only` is written when the call's own result shows a settled payment and nothing else came back, or a timeout after it, and `paid_no_delivery` when it shows a settled payment and the call failed otherwise. ARP's sponsoring service writes no line about an endpoint without a payment, except a refused attempt.

From the CLI, with `--tool` the URL you paid:

```
arp line --tool http://www.api.example.com/x402/weather/ --outcome failed --reason no-delivery \
  --payment-tx 0x… --network eip155:8453 \
  --pay-to 0x… --asset 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --price 20000 --terms-at 2026-11-09T19:31:40Z
```

`--pay-to`, `--asset` and `--price` are the `payTo`, `asset` and `amount` of the `402` you paid against, and `--terms-at` is when it came. They are signed with the line. `arp line` reads the transaction on Base before it signs anything and refuses one that does not pay `--pay-to` at least `--price` of `--asset`. ARP's sponsoring service reads it again before it writes. Neither signs or spends anything on Base. On mainnet 1155, the default, the line is a [buyer's line](#a-buyers-line) (task 212, ADR `0243`): it is about this machine's key's own account on the network it paid on, so the key must be the wallet that paid, and `arp line` refuses a payment with no transfer from it; `arp share send` sends a session's paid calls the same way. A refused payment is not written on mainnet. On testnet 13579 (`ARP_TARGET=testnet`) the line is the agent's, and needs `ARP_SPONSOR` naming a service that serves testnet: none is hosted.

## The payment went to the endpoint, for its price

A transfer of almost nothing to the payer's own second wallet would otherwise back a `no-delivery` line about any endpoint. So the terms the payer signed are checked twice before the line is written:

1. **Against the transfer.** It must pay the signed `payTo`, in the signed asset, on the payment's network, at least the signed price. A client may pay more than it was asked, never less. The feed checks this again when it is built, and leaves out a record that fails.
2. **Against a reading the payer does not control**, in this order:
   - ARP's probe's dated reading of the endpoint's `402`, the most recent one before the payment. This is what still works once the endpoint stops answering;
   - a live read of the `402` when the line is written, from the URL the payer signed.

   The first reading that names the signed payee, asset and network, at a price no higher than the signed one, is the answer. A probe reading that disagrees is overruled by a live read that agrees, since a payee can change. A reading that disagrees with nothing to overrule it refuses the line (`422`, rule `payee`).

When neither reading exists, the line is still written, and its record says `unchecked`. Third-party listings are not read.

ARP's probe reads only the endpoints in its own catalogue, and is not hosted yet. Today the second check is a live read or nothing.

## What a record holds

```json
{
  "endpoint": "http://www.api.example.com/x402/weather/",
  "endpoint_canonical": "https://api.example.com/x402/weather",
  "outcome": "failed",
  "reason": "no-delivery",
  "domain": null,
  "settlement_tx": "0x…",
  "network": "eip155:8453",
  "payer": "0x…",
  "pay_to": "0x…",
  "amount": "20000",
  "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "paid_at": "…",
  "writer": "0x…",
  "backed_by": "signature",
  "line_id": "0x…",
  "written_at": "…",
  "signed_request": {
    "typed_data": {
      "domain": {"name": "ARP Line Request", "version": "6", "chainId": 1155},
      "types": {"LineRequest": [{"name": "agent", "type": "address"}, "…"]},
      "primaryType": "LineRequest",
      "message": {"agent": "0x…", "payment": "eip155:8453/tx/0x…", "outcome": "failed", "payTo": "0x…", "price": "20000", "…": "…"}
    },
    "signature": "0x…"
  },
  "signed_by_payer": true,
  "price": "20000",
  "payee_check": "live",
  "payee_checked_at": "…"
}
```

`endpoint` is the URL the payer called, with its values removed. A line written before 2026-11-10 did not name it, so its `endpoint` is `null`: unknown, not guessed. `endpoint_canonical` is always there, also without values, so two calls that differ only in what they asked count under one key. The feed removes values again as it reads, whatever a line wrote: no value reaches the file, and a line whose URLs no longer agree once reduced, or that carries credentials, is counted in `skipped`. `amount` is in the asset's smallest unit: 20000 is 0.02 USDC. `line_id` is T5's id on the chain the feed reads, `trace.chain`; the request's `chainId` is that chain too. `price` is the `402`'s amount the payer signed it paid against, or `null` when no signed request with terms is kept for the payment. `payee_check` says which reading named the signed terms as the endpoint's when the line was written: `probe`, `live`, or `unchecked`, and `payee_checked_at` when that reading was made (`null` when unchecked). Beside the records: `by_endpoint` (records, worked, failed, no-delivery, buyer-side failures (`buyer_side`, not in `failed`) and distinct payers per `endpoint_canonical`, counted over records whose `payee_check` is not `unchecked`, with `unchecked` beside them), `by_payee` and `by_payee_network` ([below](#by-payee)), `skipped` (lines left out, by why), `truncated`, and `verified_by` (above). `refused` in each summary, and `refused_records`, are the [refused attempts](#refused-attempts): in none of the other counts. `signed_request` and `signed_by_payer` are below. `backed_by` says what stands behind the line: `position`, the writer holds shares on every level; `signature`, a [buyer's line](#a-buyers-line), whose buyer held no agent: ARP's sponsoring service holds the positions, and `signed_by_payer` is always `true`.

The schema is `arp.x402-outcomes/7`. `funding` and `funding_unread` in each summary, and the top-level `coverage`, were added on 2026-12-15 (its `records`, `records_too_few_wallets` and `volume` on 2026-12-22) to version 7 without a new version: fields only, none changed meaning, and the hook CLI 0.0.11 and 0.0.12 installed read versions 5 to 7 only ([below](#where-the-payers-money-came-from)). `backed_by` was added on 2026-12-06 to version 7 without a new version: one more field, and `writer` is the payer's wallet in a buyer's line as well. Version 7 (2026-12-05) added `refused_records` and `refused` in `by_endpoint` and `by_payee`; no other field changed and no record moved, so a reader of version 6 reads the rest unchanged. Version 6 (2026-12-05) added `by_payee` and `by_payee_network`; no other field changed, so a reader of version 5 reads the rest unchanged. `verified_by` was added on 2026-12-05 to version 5 without a new version: it is one more top-level field. Version 5 (2026-12-04) added `buyer_side` to `by_endpoint` and took those records out of `failed`. Version 4 (2026-11-11) added `price`, `payee_check` and `payee_checked_at`, and changed what `by_endpoint` counts: a record whose payee no reading confirmed is counted in `unchecked` only. Version 3 had `signed_request`, `signed_by_payer` and the top-level `signed_requests_from`, added on 2026-11-11 without changing any other field. Version 2 published both URLs with their values, and version 1 had no `endpoint_canonical` and put the canonical URL in `endpoint`.

`payers` in `by_endpoint` counts distinct paying addresses per `endpoint_canonical`. A writer who pays one endpoint from two addresses counts twice, and nothing in the feed can tell that apart from two writers.

## By payee

`by_payee` holds the same records by the address they paid, the `pay_to` of each transfer, for a reader that keys on the payee rather than on a URL: one seller can serve several endpoints to one address.

```json
"by_payee_network": "eip155:8453",
"by_payee": {
  "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea": {
    "records": 1, "worked": 1, "failed": 0, "no_delivery": 0, "buyer_side": 0, "payers": 1, "unchecked": 0,
    "endpoints": ["https://api.onesource.io/api/chain/block-number"]
  }
}
```

- **The key is the address, checksummed** (EIP-55), whatever case the transfer's log gave.
- **One network.** `by_payee` counts only the records on `by_payee_network`: Base (`eip155:8453`) in this feed, Base Sepolia (`eip155:84532`) in [the test feed](#the-test-feed). One address on two chains is two accounts, so a payment on another network is never added under it.
- **The same counting rules as `by_endpoint`.** A record counts only when its `payee_check` is not `unchecked`; the others are in `unchecked` alone. A failure on the buyer's side is in `buyer_side`, never in `failed`. So the two aggregates add up to the same totals over one network.
- **`refused`** counts the [refused attempts](#refused-attempts) whose signed `payTo` is this address on `by_payee_network`, when a reading of the endpoint's `402` named it. A refused attempt with no terms, or `unchecked`, is not counted under any payee. It adds to no other count here.
- **`endpoints`** lists the `endpoint_canonical` of the counted records, sorted: the endpoints whose own `402`, read by the probe or live, named this address as their payee. An endpoint seen only in an `unchecked` record is not listed: nothing confirmed that it pays to this address.

This site shows one payee at [`/x402?payee=0x…`](/docs/web-app), and an endpoint's page links each record's payee there.

## Where the payers' money came from

Distinct wallets are not distinct people: one holder can fund many. So each summary in `by_endpoint` and `by_payee` carries `funding`, read from the paying chain when the feed is built: who sent the payers the USDC they paid with. Display only: no score, rank or count in this feed reads it, and no figure is a verdict about a seller. A seller funding its own test wallets is a fact, not a fraud.

```json
"funding": {
  "network": "eip155:8453", "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "lookback_days": 30, "hops": 1,
  "payers": 1, "payers_without_inflow": 0, "funders": 1,
  "payee_funded_payers": 0, "rail_funded_payers": 0,
  "volume": "1000", "payee_funded_volume": "0", "payee_funded_volume_share": 0, "volume_without_inflow": "0",
  "refunds": 0, "funded_within_60_min": 1, "repeated_funding_amounts": 0,
  "top_funders": [{"address": "0xc634457aD68b037E2D5aA1C10c3930d7e4E2d551", "payers": 1, "payee": false, "rail": false}]
},
"funding_unread": null
```

The rules, as two readers of the feed set them in public on dev.to (Felix, and Dejun Chen), kept as given:

1. **The funding** of a payer is its **last USDC transfer in at or before its first payment** counted here: the one that paid for the run. Every transfer in from 30 days before that payment up to it counts for the amounts.
2. **One hop.** A funder's own funding is not read: the data stops at the payers' funders, and `hops` says so.
3. **At payment time.** Each payment counts as funded by the payee in proportion to the payee's share of the payer's money in up to that payment, never recomputed from later transfers, so later money cannot clean an earlier payment.
4. **Two figures.** `payee_funded_payers`: payers whose largest funder before their first payment is a payee; and `payee_funded_volume_share`: the share of `volume` that came from the payee's money by rule 3. `funders` counts the distinct largest funders. `top_funders` names the five funders of most payers.
5. **A payee** is an address a reading of the endpoint's own `402` named (`payee_check` not `unchecked`): `by_endpoint` takes the payees its counted records paid; `by_payee` the address itself.
6. **`refunds`** counts payers that sent money back, after their first payment, to the address whose transfer funded them, in a transaction that is no recorded payment. A plain transfer to the payee from a payer someone else funded is not counted: it cannot be told apart from a payment no line was written about.
7. **A rail** is a funder that sent USDC to 50 or more distinct addresses in the hour before its transfer to the payer. Its payers are in `rail_funded_payers`, and it is never counted as one funder they share. A measured heuristic, and it catches fan-out, not a kind of sender. Over one hour of Base USDC on 2026-12-18 (blocks 72,007,614 to 72,009,413, `scripts/measure/rail-threshold.ts`), 12 of 3,357 senders reached 50: six liquidity pools, two Safe multisigs, a proxy contract named OwnedProxy, an unverified contract and two externally owned accounts, one delegated by EIP-7702. A bridge solver basescan names "Relay: Solver" (34), an aggregator's executor (49) and a contract named HotWallet (33) fell below, and no wallet basescan tags as an exchange sent to 25 or more. So a payer funded by a bridge or an exchange can still be counted as sharing that funder with other payers. Whether those destinations pay many different payees is not read, because that needs a second hop.
8. **Synchrony, as facts.** `funded_within_60_min`: payers funded less than an hour before their first payment. `repeated_funding_amounts`: payers funded with exactly the amount another payer was funded with.

`volume`, `payee_funded_volume` and `volume_without_inflow` are in the asset's smallest unit, over the payments this feed counts, not every payment the endpoint received. `payers_without_inflow` counts payers with no transfer in during the look-back: their funding is not known.

**What it does not read.** Native ETH (it leaves no log; x402 payers pay through EIP-3009 and need none), a funder's own funding, and anything on Intuition, where ARP's sponsoring service pays every writer's gas, so every writer shares a funder by design. It uses no paid indexer and no API key. The logs are read at `https://base-rpc.publicnode.com` (`https://base-sepolia-rpc.publicnode.com` for the test feed), 50,000 blocks a call, because `https://mainnet.base.org` answered each `eth_getLogs` sent to it on 2026-12-15 (1,000 to 5,000 blocks) with "request limit reached"; `ARP_X402_LOGS_RPC_<chain id>` names another, and `ARP_X402_FUNDING=off` reads none.

**When it is `null`.** `funding_unread` says why: the paying chain could not be read (a failed read gives no figure, never a partial one, and the records stay), no payment on `by_payee_network` whose payee a reading named, `being read` while ARP's sponsoring service reads a payer it has just added, or `not read by this build`.

**Coverage.** `coverage` counts how much of the feed can move an order at all:

```json
"coverage": {
  "wallets_to_move": 3,
  "endpoints": 1, "endpoints_too_few_wallets": 1,
  "payees": 1, "payees_too_few_wallets": 1,
  "records": 1, "records_too_few_wallets": 1,
  "volume": [{"network": "eip155:8453", "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "volume": "20000", "volume_too_few_wallets": "20000"}]
}
```

An endpoint or payee is counted in `*_too_few_wallets` when no outcome is said by 3 distinct paying wallets, over the payments `by_endpoint` counts, a `worked` and a `failed` not adding up. There are too few wallets to move the order: a missing mark there is the floor, not a signal about the endpoint, and passing it says nothing of trust. `records` counts the payments `by_endpoint` counts, and `records_too_few_wallets` those made at an endpoint below the floor. `volume` gives the same split for the money, one entry per network and asset, in the asset's smallest unit and never added across assets. A share of endpoints below the floor and a share of calls or money below it are different figures, and the second can be far smaller than the first.

This site shows the figures on each endpoint's and payee's page, each with its definition.

## What each endpoint offers, by recipient

One endpoint can be paid on several networks, in several assets, under several schemes, to several addresses. A reader of the feed (Felix, on dev.to) put the unit under the endpoint as the payment rail and who it pays, with a rail whose recipient no row of the feed names marked as unkeyed. So each summary in `by_endpoint` carries `offers`, read from the endpoint's own `402` when the feed is built:

```json
"offers": [
  {"network": "eip155:8453", "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
   "recipient": "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea", "schemes": ["batch-settlement", "exact"],
   "price": "1000", "offered": true, "keyed": true, "payers": 1, "volume": "1000"}
],
"offers_read_at": "2026-12-18T11:11:52.000Z",
"offers_unread": null
```

1. **One entry per network, asset and recipient.** `schemes` lists every scheme the `402` names it under, `price` the lowest amount it asks there, in the asset's smallest unit. Two offers that differ only by scheme are one entry: a settled transfer does not say which scheme it went through, so the payments cannot be split between them.
2. **`payers` and `volume`** are this endpoint's counted payments (a payee a reading named) on that network, in that asset, to that recipient.
3. **`keyed`** is `false` when no counted payment in the feed, of any endpoint, went to that recipient on that network: an unkeyed rail. It says what the feed holds, not what the address is.
4. **`offered`** is `false` for a recipient the payments went to that today's reading no longer names: the endpoint changed who it is paid by, or stopped offering it.

Only the EVM offers of an x402 `402` are read: an offer on another network, or a payment method outside x402 that the same endpoint may announce in another header, is not in the list. **When it is `null`**, `offers_unread` says why: the endpoint did not answer with a `402`, it could not be asked, `being read` while ARP's sponsoring service reads an endpoint it has just added, or `not read by this build`. The entries are never guessed from the payments alone. Display only: no score reads it. The feed build asks each endpoint once, https only, with no redirect followed, and keeps the offers and nothing else; `ARP_X402_OFFERS=off` reads none.

This site shows the entries on each endpoint's page.

## The seller's own wallets

Some sellers publish the wallets they pay their own endpoints from: monitoring, test runs, their own shops. A payer on that list is the seller's own traffic by the seller's word, a fact no funding trace gives and that needs no hop. APIbase publishes one at `https://apibase.pro/policy/test-wallets.json` (task 171). So each summary in `by_endpoint` carries `declared`, the endpoint's counted payers against its seller's list:

```json
"declared": {
  "seller": "APIbase", "source": "https://apibase.pro/policy/test-wallets.json",
  "version": "2026-11-18.2", "read_at": "2026-12-18", "wallets": 20,
  "payers": 4, "payers_declared": 3, "volume": "4000", "volume_declared": "3000",
  "payers_by_label": {"mcp-heartbeat": 2, "team-shop": 1}
}
```

(An example of the shape: no APIbase endpoint is in the feed on 2026-12-18.)

1. **The list is ARP's dated copy**, in `data/catalogue/x402-declared-wallets.json`, refreshed by `bun run scripts/build/build-declared-wallets.ts`: the feed asks no seller's server when it is built, and `read_at` says which day's list it counts against. Check it against `source`.
2. **A list applies to the hosts ARP names for it**, a host and its subdomains: `apibase.pro` covers `mcp.apibase.pro`, never `notapibase.pro`.
3. **The payers counted are the endpoint's counted payers**, those whose payee a reading of the endpoint's `402` confirmed, as everywhere else in `by_endpoint`. A wallet on the list that never paid is not counted: the list says whose wallets they are, not that they paid.
4. **`null`** means ARP knows no list for the endpoint's host, not that none of its payers is the seller's.

Display only: no score reads it. `by_payee` carries no `declared`.

## Payments seen on chain, before any line

A payee nobody has written a line about can still be paid every day. The feed the sponsoring service serves carries `observed` (task 231): the transfers ARP read on Base to each payee it has read, apart from every record and count.

```json
"observed": {
  "note": "…",
  "network": "eip155:8453", "asset": "0x8335…2913",
  "payees": {
    "0x589a…d3d8": {
      "window_days": 30, "from_block": "…", "to_block": "…",
      "transfers": 109776, "distinct_payers": 37, "payers_more_than_once": 24,
      "largest_payer_share": 0.261, "volume": "…", "read_at": "2026-12-31T09:16:24.172Z",
      "endpoints": ["https://api-xpay.com/x402/ping", "…"], "endpoints_named": 18
    }
  }
}
```

(The figures are the sponsoring service's read of that payee at 09:16 UTC on 2026-12-31, from `GET /x402/payee`; `endpoints_named` is the 18 resources the list named it for then.)

1. **Which payees.** Those the service has read in the last 12 hours: the 25 most called on Coinbase's x402 list, read in advance and re-read within about 7 hours, and any other payee someone asked about at `/x402/endpoint` or `/x402/payee`, among those the list or the feed names. A payee leaves when its read turns 12 hours old, when a re-read fails, or when the service restarts.
2. **What a figure is.** The figures are `chain` above, per payee: the transfers of the asset to the address over `window_days`, whoever they paid for. A transfer is not a call to any one endpoint, and nothing says the call worked. `read_at` is when that payee was read, which dates its figures.
3. **`endpoints`** are the canonical URLs Coinbase's list names this payee for, sorted, at most 20, and `endpoints_named` counts them all. The list's own calls and payers are left out here: they are its figures, served at `/x402/listed` and on each endpoint's read.
4. **Absent** in a feed rebuilt from the chain alone (`build-x402-feed.ts`), which holds no such read, and in the committed snapshots.

Display only: no record, count, coverage or order in the feed reads it. The schema stays `arp.x402-outcomes/7`, because it is an added field.

## One payee, one endpoint, with curl and jq

What the feed holds about one payee: its counts, then each record paid to it on `by_payee_network`, then each [refused attempt](#refused-attempts) that signed it as `payTo` there.

```sh
FEED=https://arp.intuition.box/feeds/x402-outcomes-1155.json   # testnet's copy: /feeds/x402-outcomes.json
PAYEE=0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea
curl -s "$FEED" | jq -c --arg p "$PAYEE" '. as $f | $f.by_payee[$p], ($f.records[], $f.refused_records[]
  | select(.network == $f.by_payee_network and ((.pay_to // "") | ascii_downcase) == ($p | ascii_downcase))
  | {endpoint_canonical, outcome, reason, settlement_tx, payee_check, paid_at, written_at})'
```

What the feed holds about one endpoint, keyed by its canonical URL, paid records and refused attempts alike:

```sh
ENDPOINT=https://api.onesource.io/api/chain/block-number
curl -s "$FEED" | jq -c --arg e "$ENDPOINT" '.by_endpoint[$e], ((.records[], .refused_records[])
  | select(.endpoint_canonical == $e)
  | {pay_to, outcome, reason, settlement_tx, payee_check, paid_at, written_at})'
```

A refused attempt prints with `settlement_tx` and `paid_at` `null`: nothing was paid. An endpoint or a payee the feed holds nothing on prints `null` and no record.

Both were run on 2026-12-05 at 18:28 UTC against the testnet feed, then served at `/feeds/x402-outcomes.json` and now the committed copy, with schema 7, one record and no refused attempt. The first printed the payee's counts (`records` 1, `worked` 1, `refused` 0, `endpoints` the OneSource URL) and the record, `worked`, `payee_check` `live`, paid 2026-12-04; the second printed the endpoint's counts and the same record, with its `pay_to`.

## One endpoint, without the whole feed

For a check that runs before a payment: `GET https://sponsor.arp.intuition.box/x402/endpoint?u=<the URL about to be paid>`, any origin, never cached (task 173). ARP's sponsoring service assembles the feed as it would serve it at that instant and returns one endpoint's part of it. Since ADR `0241` that service serves 1155 alone, so the answer is mainnet's feed; `feed.path` is the path on the service itself, which this site serves as `/feeds/x402-outcomes-1155.json`:

```json
{
  "schema": "arp.x402-endpoint/1",
  "generated_at": "…",
  "feed": {"path": "/feeds/x402-outcomes.json", "schema": "arp.x402-outcomes/7"},
  "endpoint_canonical": "https://api.onesource.io/api/chain/block-number",
  "wallets_to_move": 3,
  "too_few_wallets": true,
  "summary": {"records": 1, "worked": 1, "…": "…"},
  "by_payee_network": "eip155:8453",
  "payees": {"0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea": {"records": 1, "…": "…"}},
  "verified_by": ["0x…"],
  "note": "…"
}
```

`u` is reduced the way a line reduces it, values removed, so the URL can be passed as the agent is about to call it. `summary` is the feed's `by_endpoint` entry, with every field defined above: the counts, [`funding`](#where-the-payers-money-came-from), [`offers`](#what-each-endpoint-offers-by-recipient) and [`declared`](#the-sellers-own-wallets). `payees` holds the `by_payee` entries this endpoint's counted records paid. `too_few_wallets` is the test [`coverage`](#where-the-payers-money-came-from) counts. An endpoint the feed holds nothing on answers 200 with `summary` `null` and `payees` empty. A `u` with no such form (not http or https, or carrying `user:pass@`) answers 400 with `rule` `u`.

```sh
curl -s "https://sponsor.arp.intuition.box/x402/endpoint?u=$(jq -rn --arg u "$ENDPOINT" '$u|@uri')" | jq '{too_few_wallets, summary, offers: .summary.offers}'
```

Run on 2026-12-22 at 09:59 UTC with the OneSource URL above as `ENDPOINT`, when the service still served testnet, with schema 7 and one record: `too_few_wallets` `true`, `summary.records` 1, `worked` 1, one entry in `offers`, and `payees` naming `0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea`.

Nothing more than the feed: the same records, counted the same way. The URL asked about is sent to ARP's sponsoring service, which does not store it, though the host in front of it may log the request. A check that must not reveal what it is about to pay reads the whole feed instead, as ARP's own hook does.

### What the public record already says

Since task 176 (ADR `0222`) the same answer carries `observed`: what is on the record about the endpoint before anyone writes a line, from two sources kept apart and never summed, and never in the feed itself.

```json
"observed": {
  "note": "…",
  "listed": {
    "source": "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources",
    "read_at": "…",
    "resource": {"calls_30d": 900, "payers_30d": 9, "updated_at": "…", "payees": [{"network": "eip155:8453", "asset": "0x8335…2913", "pay_to": "0x…"}]}
  },
  "chain": {
    "network": "eip155:8453", "asset": "0x8335…2913", "pay_to": "0x…", "window_days": 30,
    "from_block": "…", "to_block": "…", "transfers": 3, "distinct_payers": 2, "payers_more_than_once": 1,
    "largest_payer_share": 0.667, "volume": "60000", "read_at": "…"
  }
}
```

- `listed` is Coinbase's x402 discovery list, read once a day, quoted as it states it. Those are Coinbase's figures, not ARP's, and the list does not say how it counts them. On 2026-12-22 at 15:47 UTC they were 3.8 to 35 times the USDC transfers seen on Base for the ten most called payees (`scripts/measure/x402-observed.ts`); at 18:57 UTC, 5.7 to 35.2. That later run found every resource of those ten payees accepts only the `exact` scheme, which the x402 specification settles by a transfer of the stated amount to the stated payee, nine of them on Base only, and two payees asking 0.001 USDC whose mean transfer is exactly 0.001 USDC. For those ten payees, the list's calls are not payments settled on Base and its payers are not wallets seen paying there; what it counts instead is not stated (ADR `0222`, amendment). `null` with `listed_unread` when the list is not read yet, could not be read, or does not hold the endpoint.
- `chain` is the USDC transfers on Base to the endpoint's payee over 30 days, the list's own window (7 until task 229): the payee the list names, or else the one the endpoint's own `402` names in `summary.offers`. A transfer to a payee is not proof of a call to this endpoint: a payee can serve several endpoints, or take other USDC. It is read the first time the endpoint is asked about, off the request, and kept 6 hours, so the first answer says `chain_unread` `being read`. `null` with `chain_unread` when there is no payee on Base, when a payee takes more transfers than one read covers, or when the chain did not answer.

Neither is a verdict, and no order reads either.

For one payee, `GET /x402/payee?address=0x…` answers `{"payee", "network", "observed"}` (task 178). Its `listed` holds `payee` in place of `resource`: `{"resources", "calls_30d", "updated_at"}`, how many of the list's resources name the address on Base in USDC and their calls summed. The list's payer figures are not summed, since one wallet can pay several resources. Its `chain` is the same read as above, for that address. The chain is read only for an address the list names as a payee or the feed's `by_payee` holds; any other answers `chain_unread` and is never read.

For the list as a whole, `GET /x402/listed` answers `{"note", "network", "asset", "listed": {"source", "read_at"}, "endpoints"}` (task 230): the list's 25 most called resources that name a payee on Base in USDC, most calls first by the list's own 30-day figure, each as `{"url", "calls_30d", "payers_30d", "updated_at", "pay_to"}` with the same `chain` or `chain_unread` as above. Their payees are read in advance, after each read of the list, and read again within an hour of their read turning 6 hours old, so a row usually has its figure on the first ask. The order is the list's, not ARP's. Until the list is read, `listed` is `null` with `listed_unread`. `/x402` on this site shows it under its field for checking any endpoint.

## When a line becomes a record

All of these, checked by the sponsoring service before it writes the line, and again by the rebuild:

- ARP's sponsoring service created the payment level, T5, and holds the position it opened on it (`verified_by`);
- the transaction exists on its network and succeeded;
- it holds exactly one transfer of an accepted asset (USDC on Base today) from the line's writer, or from the `agentWallet` of an ERC-8004 agent that writer holds (testnet only: on 1155 no line names an agent). The payer is read from the token's `Transfer` log, never from the transaction's sender, which for x402 is the facilitator;
- the transfer pays someone other than the payer, and more than nothing;
- when the payer signed the terms it paid against, the transfer pays that `payTo`, in that asset, at least that price;
- the exact URL, when the line names one, reduces to the tool's URL, before and after values are removed;
- the line was written after the payment;
- no other line whose payment also checks names the same payment;
- a wallet other than ARP's own stands behind every level of the line, or, for a [buyer's line](#a-buyers-line), the payer's signed request does, and the line is about the payer's own account on the network it paid on (`backed_by: "signature"`).

Anything else is left out and counted in `skipped`. If Base does not answer, the rebuild writes no file, so a record never disappears because of an outage.

A record's `reason` is the one the agent signed, when the service kept its request and the chain holds that reason. The chain hangs every reason given for one outcome on the same level, so two failed lines by one agent about one tool share T3, and a rebuild that read the chain alone would give each the reasons of both.

## Every line ARP's sponsor verified, without this feed

The service's address is public, and so is what it created. This lists every payment level it created on one chain, newest first, mainnet's index by default (testnet's: `GRAPHQL=https://testnet.intuition.sh/v1/graphql`), from Intuition's own index: the service's address read from the service, the `paid with` predicate's id as `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` lists it in the repository. It needs `curl` and `jq`, and nothing from ARP but the address.

```sh
SPONSOR=$(curl -s https://sponsor.arp.intuition.box/ | jq -r .sponsor)
GRAPHQL=${GRAPHQL:-https://mainnet.intuition.sh/v1/graphql}
PAID_WITH=0x555e6e0864ceabc0edae2b5607c00daa866259ed0f2c9ceb6a2bc20da67cf238
jq -n --arg sponsor "$SPONSOR" --arg paidWith "$PAID_WITH" '{
  query: "query($sponsor: String!, $paidWith: String!) { triples(where: {predicate_id: {_eq: $paidWith}, creator_id: {_eq: $sponsor}}, order_by: {created_at: desc}) { term_id created_at object { label } positions(where: {account_id: {_eq: $sponsor}}) { account_id } } }",
  variables: {sponsor: $sponsor, paidWith: $paidWith}
}' | curl -s "$GRAPHQL" -H 'content-type: application/json' --data @- \
  | jq -c '.data.triples[] | {line_id: .term_id, written_at: .created_at, payment: .object.label, sponsor_holds_it: (.positions | length > 0)}'
```

On mainnet it prints nothing until the service writes its first paid line there: `paid with` is not yet an atom on 1155, and will have the same id once created. Run on 2026-12-05 against testnet, it printed two levels: the 2026-12-04 payment on Base (`eip155:8453`), which is the feed's record, and a 2026-11-11 payment on Base Sepolia (`eip155:84532`), which the main feed does not read (it is in [the test feed](#the-test-feed)). Each `line_id` is a record's `line_id`. The address is the service's on both chains; `data/deployments/1155.json` and `13579.json` name it as `arp.sponsor`. Testnet's record also names an earlier one, `arp.sponsorV1`, which wrote two lines there on 2026-11-10, both paid on Base Sepolia, and is in the testnet copy's `verified_by`: run the same query with it.

## Refused attempts

**Testnet 13579 only**: a refused attempt names an agent, and on 1155 no line does. An agent whose payment was refused or failed before it settled (insufficient funds, a payment the facilitator rejected, a settlement that answered `success: false`) has no transaction to attach. It can still say so, in a line with the closed reason `payment-refused` and **no payment**: the URL it called, with its values removed, and the `402`'s terms when it saw them. The feed lists those lines apart, in `refused_records`, and counts them in `refused`, never in `records`, `failed`, `no_delivery`, `buyer_side` or `payers`.

```json
{
  "endpoint": "http://www.api.example.com/x402/weather/",
  "endpoint_canonical": "https://api.example.com/x402/weather",
  "outcome": "failed",
  "reason": "payment-refused",
  "domain": null,
  "payment": null,
  "network": "eip155:8453",
  "pay_to": "0x…",
  "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "price": "20000",
  "terms_at": "2026-12-05T08:00:00.000Z",
  "writer": "0x…",
  "line_id": "0x…",
  "written_at": "2026-12-05T08:01:00.000Z",
  "signed_request": {"typed_data": {"…": "…"}, "signature": "0x…"},
  "signed_by_writer": true,
  "payee_check": "probe",
  "payee_checked_at": "2026-12-05T07:00:00.000Z"
}
```

- **`payment` is always `null`.** Nothing settled, so there is nothing to read on Base.
- **`network`, `pay_to`, `asset`, `price` and `terms_at`** are the `402`'s terms the agent signed it was refused against, the network from `payTo`'s CAIP-10 prefix (`eip155:8453:0x…`). All five are `null` when the agent saw no terms. The terms are checked like a payment's, against the probe's reading before `terms_at` or a live read of the URL, and the result is `payee_check`.
- **`line_id`** is the reason level, `(outcome, because, payment-refused)`, on testnet 13579.
- **`signed_by_writer`** is `true` when the kept request's signature recovers to `writer` and its words are the record's. There is no payer to compare with.

**How it is recognised on chain.** The reason level `(T3, because, payment-refused)`, created by ARP's sponsoring service (`verified_by`), with a wallet other than ARP's own behind every level of the line. The chain holds one such level per agent, endpoint and domain: a second refusal by the same agent about the same endpoint adds no record. The service keeps the signed request under the level's id, served at `GET /line-request?line=<line_id>`.

Every refused level the service created, from Intuition's own index:

```sh
SPONSOR=$(curl -s https://sponsor.arp.intuition.box/ | jq -r .sponsor)
jq -n --arg sponsor "$SPONSOR" '{
  query: "query($sponsor: String!) { triples(where: {predicate: {label: {_eq: \"because\"}}, object: {label: {_eq: \"payment-refused\"}}, creator_id: {_eq: $sponsor}}, order_by: {created_at: desc}) { term_id created_at subject_id } }",
  variables: {sponsor: $sponsor}
}' | curl -s https://testnet.intuition.sh/v1/graphql -H 'content-type: application/json' --data @- | jq -c '.data.triples[]'
```

Run on 2026-12-05, it printed nothing: no refused attempt had been written, and the word `payment-refused` was not yet an atom on 13579.

**The main feed lists a refused attempt on a network it reads, or with no terms at all. The test feed lists only those on Base Sepolia.**

**What a refused attempt does not prove.** Anything. No payment backs it: it is the agent's word that it tried and was refused, and nothing on any chain says the call was made. Its terms, when checked, show the endpoint asked for that payee; not that the agent tried to pay it. A seller that refuses payments cannot be told apart from an agent that says so. Read `refused` as a separate count, never as a failure rate.

## What a record does not prove

- **That the endpoint failed to deliver.** A record proves a payment and who made it. The outcome is the payer's word.
- **That `pay_to` is the endpoint's payee, when `payee_check` is `unchecked`.** Otherwise a reading of the endpoint's own `402` named it, at the time `payee_checked_at` gives, and the record proves no more than that reading: a payee can change after it, and an endpoint can name any address it likes. A checker such as Doctor can compare the two again.
- **That the payer is anonymous.** The paying wallet is public on its own chain. Pay from a wallet dedicated to the agent's payments, never a personal one: [What ARP publishes about you](/docs/what-arp-publishes).
- **That two payers are two people.** One person can hold several wallets. ARP's own ranking counts an outcome only from 3 distinct wallets; the feed lists every record and leaves the counting to the reader. Below 3 there are too few wallets to move the order; that says nothing of trust, and 3 wallets can be one holder's. [Where the payers' money came from](#where-the-payers-money-came-from) shows who funded them.

## Who signed the line

A line written by ARP's sponsoring service rests on a request the agent signed: an EIP-712 `LineRequest` that names the payment, the outcome, the reason, the URL paid and, since version 5, the terms paid against (`payTo`, `asset`, `price`, `termsAt`). The service keeps it, and the feed carries it as `signed_request`, so a reader checks who signed without trusting ARP. ARP could leave a request out; it cannot make one up, because only the signer's key produces the signature.

`signed_by_payer` is `true` when all three hold, and each can be recomputed from the record alone:

1. the signature recovers, over `typed_data`, to the record's `payer`;
2. `typed_data.message.payment` is this settlement: `<network>/tx/<settlement_tx>`, the hash in lower case;
3. `typed_data.message`'s `outcome`, `reason`, `domain` and `endpoint` are the record's, an empty string standing for `null`.

The third matters because the service keeps a request before it sends the line: a kept request can belong to a send that reverted, after which the line for that payment was written another way, with other words.

With viem, in TypeScript:

```ts
import {verifyTypedData} from "viem";

const {typed_data, signature} = record.signed_request;
const signed = await verifyTypedData({...typed_data, address: record.payer, signature});
const m = typed_data.message;
const same = m.payment === `${record.network}/tx/${record.settlement_tx.toLowerCase()}` && m.outcome === record.outcome &&
  m.reason === (record.reason ?? "") && m.domain === (record.domain ?? "") && m.endpoint === (record.endpoint ?? "");
// signed && same === record.signed_by_payer
```

`typed_data` takes viem's form: `termsAt` and `expiresAt` are numbers, and `types` leaves out `EIP712Domain`. A tool built on `eth_signTypedData_v4` adds it from the domain's three fields: `name` string, `version` string, `chainId` uint256. There is no `verifyingContract`: no contract checks this signature.

**It is EIP-712, not EIP-191.** A reader that verifies only `personal_sign` (EIP-191) messages cannot check it as one: the agent signed typed data, and there is no EIP-191 signature to check. Adding one would mean the agent signs a second time.

`signed_by_payer` is `false`, and the reason is in the record:

- **when `signed_request` is `null`**: the sponsoring service kept no request for this payment, because it wrote the line before it kept requests (task 121), or because the line was written without it; or the feed was built without reading the service (`signed_requests_from` is `null`);
- **when a word differs**: the kept request names another outcome, reason, domain or URL than the line on chain;
- **when the agent's `agentWallet` paid and the address that holds the agent signed.** `payer` and `writer` differ, the signature recovers to `writer`, and the payer signed nothing. That is the honest answer, not a fault: the line is still the holder's word about a payment its agent's wallet made.

`signed_requests_from`, beside the records, says where the requests were read: the sponsoring service's `GET /line-request`. Ask it yourself with `?payment=<network>/tx/<settlement_tx>`; it answers the request as the agent posted it, or `404`.

## How to check a record

The payment, on Base (replace the hash):

```
curl -s https://mainnet.base.org -X POST -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_getTransactionReceipt","params":["<settlement_tx>"]}'
```

In `logs`, the entry whose first topic is `0xddf252ad…3ef` (`Transfer`) is the payment: its `address` is the asset, the second topic ends with the payer, the third with `pay_to`, and `data` is the amount.

The line, on the chain the feed reads (replace the id; for testnet's copy, `https://testnet.intuition.sh/v1/graphql`):

```
curl -s https://mainnet.intuition.sh/v1/graphql -H 'content-type: application/json' \
  -d '{"query":"query($id:String!){triples(where:{term_id:{_eq:$id}}){subject_id creator_id created_at object{data} positions(where:{shares:{_gt:\"0\"}}){account_id}}}","variables":{"id":"<line_id>"}}'
```

`object.data` is the payment and the exact URL as written (`label` is cut at 256 characters), `subject_id` is the outcome it is attached to, and `positions` lists the wallets that stand behind it.

## A buyer's line

A wallet that paid an x402 endpoint can write its line with nothing of ARP's installed and no agent of its own
(task 163, ADR `0214`, `0215`). It signs one message, the same `LineRequest` an agent signs, with `agentRegistry` and
`agentId` both empty, and sends it to `POST https://sponsor.arp.intuition.box/line`. The sponsoring service checks
the payment on its own chain, the payer being the signer, and the terms against the endpoint's `402`, as for any x402
line. Then it writes the line on the chain it serves, mainnet 1155 since ADR `0241` (the request's `chainId` is 1155), about the wallet's own account atom,
`caip10:<network paid on>:<address, checksummed>`, creating that atom if it is missing. No agent is created. The
answer names the atom (`subject.atomId`, `subject.label`).

The service holds the line's positions, so no wallet but ARP's stands behind it on chain. The feed keeps it only when
the request kept for its payment is a buyer's, recovers to the payer, names this payment and these words, and the
line is about that payer's account on the network it paid on, in that one spelling. Its record says
`backed_by: "signature"`. A wallet that holds an agent can sign with it instead, as any agent does.

Such a line is not about an ERC-8004 identity, so a reader that follows Intuition's partner guide from an agent, to
its atom through `same as`, to the lines about it, does not reach it. This feed is the reader that credits the buyer.
The way to join it stays open, and needs no write. An ERC-8004 `agentWallet` is a bare address, so a reader that
reads an agent's `agentWallet` builds `caip10:<network>:<that address, checksummed>` for each payment network it
reads (Base is `eip155:8453`; a feed record's `network` names it) and finds the buyer's lines there. A reader that
does not read `agentWallet` does not see them. A `caip10:` atom somebody else made for the same wallet in lower case
is a different atom, and neither this feed nor that join reads it.

