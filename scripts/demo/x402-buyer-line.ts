/** A buyer's x402 line, with nothing of ARP installed and no agent (task 163, ADR `0214`, `0215`).
 *
 *  After a wallet paid an x402 endpoint on Base, this signs one `LineRequest` with `agentRegistry` and `agentId`
 *  both empty and sends it to ARP's sponsoring service, which reads the payment and writes the line about the
 *  wallet's own account atom on Intuition testnet 13579. It pays nothing and sends no transaction: the only signature
 *  is EIP-712 over the request, in the "ARP Line Request" domain on chain 13579.
 *
 *      bun run scripts/demo/x402-buyer-line.ts --tx 0x… --endpoint https://… [--key-file ~/.arp/agent-key]
 *          [--expect 0x…] [--outcome worked | --outcome failed --reason no-delivery]
 *
 *  `--key-file` holds the paying wallet's private key (hex); it is read, never printed. `--expect` stops before
 *  signing when the key's address is not the one given. The payment must come from that address.
 */
import {readFileSync} from "node:fs";
import {homedir} from "node:os";
import {parseArgs} from "node:util";

import {createPublicClient, getAddress, http, parseEventLogs, parseAbi, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {base} from "viem/chains";

import {isUsageOutcome, isUsageReason, redactEndpointUrl, signLineRequest, x402OffersOf} from "../../packages/protocol/src/index.ts";

const SPONSOR = process.env.ARP_SPONSOR ?? "https://sponsor.arp.intuition.box";
const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
const NETWORK = "eip155:8453";

const {values} = parseArgs({
    options: {
        tx: {type: "string"},
        endpoint: {type: "string"},
        "key-file": {type: "string", default: `${homedir()}/.arp/agent-key`},
        expect: {type: "string"},
        outcome: {type: "string", default: "worked"},
        reason: {type: "string", default: ""},
    },
});
const tx = values.tx;
const called = values.endpoint;
if (tx === undefined || !/^0x[0-9a-fA-F]{64}$/.test(tx) || called === undefined) {
    throw new Error("--tx <0x… 32-byte hash> and --endpoint <the URL paid> are required");
}

const outcome = values.outcome as string; // `default` given above
const reason = values.reason as string; // `default` given above
if (!isUsageOutcome(outcome) || (reason !== "" && !isUsageReason(reason))) throw new Error(`--outcome ${outcome} --reason ${reason} is not a line ARP writes`);

const raw = readFileSync(values["key-file"] as string, "utf8").trim();
const account = privateKeyToAccount((raw.startsWith("0x") ? raw : `0x${raw}`) as Hex);
if (values.expect !== undefined && getAddress(values.expect) !== account.address) {
    throw new Error(`the key file's address is ${account.address}, not ${values.expect}: nothing signed`);
}
console.log(`paying wallet: ${account.address}`);

const client = createPublicClient({chain: base, transport: http(process.env.ARP_X402_RPC_8453 ?? "https://mainnet.base.org")});
const receipt = await client.getTransactionReceipt({hash: tx as Hex});
if (receipt.status !== "success") throw new Error(`${tx} reverted on Base`);
const transfer = parseEventLogs({abi: parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"]), logs: receipt.logs}).find(
    (log) => getAddress(log.address) === USDC && getAddress(log.args.from) === account.address,
);
if (transfer === undefined) throw new Error(`${tx} moves no USDC from ${account.address}`);
const paidAt = Number((await client.getBlock({blockNumber: receipt.blockNumber})).timestamp);
console.log(`payment: ${transfer.args.value} USDC units to ${transfer.args.to}, block time ${new Date(paidAt * 1000).toISOString()}`);

// The terms: the endpoint's own `402` when it still answers one for this payee, else the transfer's own figures.
let terms = {payTo: getAddress(transfer.args.to), asset: USDC, price: transfer.args.value.toString()};
try {
    const ask = await fetch(called, {signal: AbortSignal.timeout(10_000)});
    const offers = x402OffersOf(ask.status, (name) => ask.headers.get(name), await ask.text()) ?? [];
    const offer = offers.find((o) => o.network === NETWORK && getAddress(o.payTo) === terms.payTo && getAddress(o.asset) === USDC);
    if (offer !== undefined) terms = {payTo: getAddress(offer.payTo), asset: USDC, price: offer.amount};
    console.log(offer === undefined ? "the endpoint's 402 names no matching offer now; using the transfer's figures" : `the endpoint's 402: ${offer.amount} to ${offer.payTo}`);
} catch (error) {
    console.log(`the endpoint's 402 could not be read (${String(error)}); using the transfer's figures`);
}

const endpoint = redactEndpointUrl(called);
const listed = await fetch(`${SPONSOR}/list-tool`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({url: endpoint})});
const listing = (await listed.json()) as {atomId?: Hex; error?: string};
if (listing.atomId === undefined) throw new Error(`/list-tool ${listed.status}: ${JSON.stringify(listing)}`);
console.log(`tool atom: ${listing.atomId}`);

for (let attempt = 1; attempt <= 12; attempt++) {
    const now = Math.floor(Date.now() / 1000);
    const nonce = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}` as Hex;
    const signed = await signLineRequest(
        {
            agent: account.address,
            agentRegistry: "",
            agentId: "",
            tool: listing.atomId,
            domain: "",
            outcome,
            reason,
            payment: `${NETWORK}/tx/${tx.toLowerCase()}`,
            endpoint,
            need: "",
            payTo: terms.payTo,
            asset: terms.asset,
            price: terms.price,
            termsAt: paidAt - 1,
            version: "",
            evidence: "",
            nonce,
            expiresAt: now + 1800,
        },
        13579,
        account,
    );
    const res = await fetch(`${SPONSOR}/line`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({request: signed})});
    const body = (await res.json()) as {retry?: boolean; error?: string};
    if (res.status === 422 && body.retry === true) {
        console.log(`attempt ${attempt}: ${body.error ?? ""}; again in 20 s`);
        await new Promise((resolve) => setTimeout(resolve, 20_000));
        continue;
    }
    console.log(res.status, JSON.stringify(body, null, 2));
    process.exit(res.ok ? 0 : 1);
}
throw new Error("the index did not read the tool in four minutes: run it again later");
