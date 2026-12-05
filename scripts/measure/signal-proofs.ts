/** The proof checks of `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` § 3, run on every x402 record ARP publishes, with no ARP code (task 151).
 *
 *      bun run scripts/measure/signal-proofs.ts > data/measurements/signal-proofs-<date>.json
 *
 *  It imports viem and nothing from this repository: what it shows is that a reader with a public RPC, Intuition's
 *  public indexer and the feed file can check each record without trusting ARP. ARP is needed for one thing, the
 *  signed request, which it keeps and serves (`signed_request` in the feed, `GET /line-request`); the signature
 *  is then checked against the payer's key, not against ARP.
 *
 *  For each record of both x402 feeds:
 *  1. the payment: the settlement receipt read on the paying chain, its `Transfer` log's payer, payee, asset and
 *     amount compared with the record, and the payer never read from `tx.from`;
 *  2. the payee: the transfer pays the `payTo` the payer signed, at least the signed price;
 *  3. the payer's signature: recovered over `typed_data`, compared with the record's payer, and the signed words
 *     compared with the record's;
 *  4. the line: read on Intuition testnet 13579 by its id, its object naming the settlement.
 *
 *  Read-only: `eth_getTransactionReceipt` and GraphQL. Nothing signed or sent.
 */
import {createPublicClient, getAddress, http, type Hex, verifyTypedData, type TypedDataDefinition} from "viem";

const FEEDS = ["https://arp.intuition.box/feeds/x402-outcomes.json", "https://arp.intuition.box/feeds/x402-outcomes-test.json"];
/** Public RPCs, one per network the feeds read. */
const RPC: Record<string, string> = {"eip155:8453": "https://mainnet.base.org", "eip155:84532": "https://sepolia.base.org"};
const INDEXER = "https://testnet.intuition.sh/v1/graphql";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

type FeedRecord = {
    network: string;
    settlement_tx: Hex;
    payer: string;
    pay_to: string;
    amount: string;
    asset: string;
    price: string | null;
    outcome: string;
    reason: string | null;
    domain: string | null;
    endpoint: string | null;
    line_id: string;
    signed_by_payer: boolean;
    payee_check: string;
    signed_request: {typed_data: TypedDataDefinition & {message: Record<string, unknown>}; signature: Hex} | null;
};

const topicAddress = (topic: Hex | undefined) => (topic === undefined ? null : getAddress(`0x${topic.slice(26)}`));

async function check(record: FeedRecord) {
    const rpc = RPC[record.network];
    if (rpc === undefined) return {settlement_tx: record.settlement_tx, network: record.network, error: "no public RPC named here for this network"};
    const client = createPublicClient({transport: http(rpc)});
    const receipt = await client.getTransactionReceipt({hash: record.settlement_tx});
    const transfer = receipt.logs.find((log) => log.topics[0] === TRANSFER && getAddress(log.address) === getAddress(record.asset));
    const payer = topicAddress(transfer?.topics[1]);
    const payee = topicAddress(transfer?.topics[2]);
    const amount = transfer === undefined ? null : BigInt(transfer.data).toString();
    const payment = {
        status: receipt.status,
        tx_from: receipt.from,
        transfer_payer: payer,
        transfer_payee: payee,
        transfer_amount: amount,
        payer_matches_record: payer !== null && payer === getAddress(record.payer),
        payer_is_not_tx_from: payer !== null && payer !== getAddress(receipt.from),
        payee_matches_record: payee !== null && payee === getAddress(record.pay_to),
        amount_matches_record: amount === record.amount,
    };
    let signature: Record<string, unknown> = {present: false};
    if (record.signed_request !== null) {
        const {typed_data, signature: sig} = record.signed_request;
        const valid = await verifyTypedData({...typed_data, address: getAddress(record.payer), signature: sig});
        const m = typed_data.message;
        const same =
            m["payment"] === `${record.network}/tx/${record.settlement_tx.toLowerCase()}` &&
            m["outcome"] === record.outcome &&
            m["reason"] === (record.reason ?? "") &&
            m["domain"] === (record.domain ?? "") &&
            m["endpoint"] === (record.endpoint ?? "");
        const signedPayTo = typeof m["payTo"] === "string" ? getAddress(m["payTo"]) : null;
        const signedPrice = typeof m["price"] === "string" ? BigInt(m["price"]) : null;
        signature = {
            present: true,
            domain: typed_data.domain,
            recovers_to_payer: valid,
            words_match_record: same,
            equals_record_signed_by_payer: (valid && same) === record.signed_by_payer,
            payee: {
                signed_pay_to: signedPayTo,
                transfer_pays_signed_pay_to: signedPayTo !== null && payee === signedPayTo,
                transfer_at_least_signed_price: signedPrice !== null && amount !== null && BigInt(amount) >= signedPrice,
                payee_check_in_record: record.payee_check,
            },
        };
    }
    const response = await fetch(INDEXER, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({
            query: "query($id:String!){triples(where:{term_id:{_eq:$id}}){predicate{label} object{data} positions(where:{shares:{_gt:\"0\"}}){account_id}}}",
            variables: {id: record.line_id},
        }),
    });
    // The indexer's answer to the query above; a missing field reads as `found: false` below.
    const body = (await response.json()) as {data?: {triples?: {predicate: {label: string}; object: {data: string}; positions: {account_id: string}[]}[]}};
    const triple = body.data?.triples?.[0];
    return {
        settlement_tx: record.settlement_tx,
        network: record.network,
        payment,
        signature,
        line: {
            line_id: record.line_id,
            found: triple !== undefined,
            predicate: triple?.predicate.label ?? null,
            object_names_settlement: triple?.object.data.toLowerCase().includes(record.settlement_tx.toLowerCase()) ?? false,
            holders: triple?.positions.map((position) => position.account_id) ?? [],
        },
    };
}

const feeds: Record<string, unknown> = {};
for (const url of FEEDS) {
    // ARP's published layout; the schema is checked on the next line, and every check reads the chain, not this file.
    const feed = (await (await fetch(url)).json()) as {schema: string; generated_at: string; records: FeedRecord[]};
    // `/5` (task 150) changed `by_endpoint` only and `/6` (task 156) added `by_payee`; the records this reads are the same in all three.
    if (!["arp.x402-outcomes/4", "arp.x402-outcomes/5", "arp.x402-outcomes/6", "arp.x402-outcomes/7"].includes(feed.schema)) throw new Error(`unexpected schema ${String(feed.schema)} at ${url}`);
    feeds[url] = {
        schema: feed.schema,
        generated_at: feed.generated_at,
        records: feed.records.length,
        checks: await Promise.all(feed.records.map(check)),
    };
}
console.log(JSON.stringify({at: new Date().toISOString(), feeds}, null, 1));
