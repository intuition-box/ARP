/**
 * Where an x402 endpoint's payers got the money they paid with (task 167, ADR `0218`). **Display only**: nothing here
 * enters a score, a rank or the 3-wallet rule, and no figure is a verdict about a seller.
 *
 * ARP counts an outcome from 3 distinct wallets, never the amount (ADR `0143`). Distinct wallets are not distinct
 * people: one holder can fund many. So beside the payers, the feed shows who funded them, read from the paying
 * chain's token `Transfer` logs, by the rules set in public on dev.to by two readers of the feed:
 *
 * 1. **The funding** of a payer is the **last transfer in at or before its first payment**: the one that paid for the
 *    run. Every inflow from {@link FUNDING_LOOKBACK_DAYS} days before that payment up to the payment counts for the
 *    amounts.
 * 2. **One hop.** A funder's own funding is not read: the data stops at the payer's funders, and the feed says so
 *    with `hops: 1`.
 * 3. **At payment time.** Each payment counts as funded by the payee in proportion to the payee's share of the
 *    payer's inflows up to that payment, never recomputed from later inflows, so later money cannot clean an earlier
 *    payment.
 * 4. **Two figures.** Payers, each labelled by its majority funder at its first payment, of which how many the payee
 *    funded, and distinct funders; and the share of paid volume that came from the payee's money, by rule 3.
 * 5. **The payee** is an address the endpoint's own `402` named as its payee (`payee_check` not `unchecked`).
 * 6. **A refund** is a transfer out of a payer, after its first payment, back to the address whose transfer funded it,
 *    in a transaction that is no recorded payment. A plain transfer to the payee from a payer someone else funded is
 *    not counted: it cannot be told from a payment no line was written about.
 * 7. **A rail** is a funder whose transfers out reached at least {@link RAIL_MIN_DESTINATIONS} distinct addresses in
 *    the {@link RAIL_WINDOW_SECONDS} before its transfer to the payer. Its payers are counted in `rail_funded_payers`
 *    and it is never counted as a funder they share. A measured heuristic, and what it catches is fan-out, not a kind
 *    of sender: over one hour of Base USDC (task 169, `data/measurements/rail-threshold-2026-12-18T1104.json`) the 12
 *    senders at or above it were six liquidity pools, two Safe multisigs, a proxy named OwnedProxy, an unverified contract
 *    and two externally owned accounts, one delegated by EIP-7702; a bridge solver (34),
 *    an aggregator's executor (49) and a contract named HotWallet (33) fell below, and no exchange-tagged wallet sent
 *    to 25 or more. The half of the test that would check those destinations pay many different payees is not read
 *    (it needs a second hop).
 * 8. **Synchrony**, as facts: payers funded within {@link FUNDING_SYNC_SECONDS} before their first payment, and payers
 *    whose funding amount another payer received exactly.
 *
 * Native ETH funding is not read: it leaves no log. Only the asset the payments were made in is read.
 */
import {createPublicClient, getAddress, http, parseAbiItem, type Address, type Hex} from "viem";

/** How far back before a payer's first payment its inflows are read. Maxime's decision, 2026-12-15. */
export const FUNDING_LOOKBACK_DAYS = 30;
export const FUNDING_LOOKBACK_SECONDS = FUNDING_LOOKBACK_DAYS * 24 * 60 * 60;
/** A payer funded this close before its first payment is counted in `funded_within_60_min`. */
export const FUNDING_SYNC_SECONDS = 60 * 60;
/** The window before a funder's transfer to a payer in which its fan-out is counted. */
export const RAIL_WINDOW_SECONDS = 60 * 60;
/** Distinct destinations in {@link RAIL_WINDOW_SECONDS} from which a funder is a rail. One constant, by the spec. */
export const RAIL_MIN_DESTINATIONS = 50;
/** How many funders the feed names per endpoint, by payers funded. */
export const TOP_FUNDERS = 5;
/**
 * Seconds per block on the networks whose funding is read: an OP Stack chain makes one block every 2 s, so a block's
 * time is its distance from a known block. A network not here gets `funding: null`.
 */
export const FUNDING_BLOCK_SECONDS: Readonly<Record<string, number>> = {
    "eip155:8453": 2,
    "eip155:84532": 2,
};

/** One token transfer, as its log says, with its block's time (unix seconds). */
export type FundingTransfer = {
    from: Address;
    to: Address;
    value: bigint;
    block: bigint;
    logIndex: number;
    tx: Hex;
    at: number;
};

/** One recorded payment, located in its block. */
export type FundingPayment = {
    payer: Address;
    payTo: Address;
    amount: bigint;
    block: bigint;
    logIndex: number;
    tx: Hex;
    at: number;
};

/** A payer's transfers in and out over the window read. */
export type PayerTransfers = {
    inflows: readonly FundingTransfer[];
    outflows: readonly FundingTransfer[];
};

export type X402Funder = {
    address: Address;
    /** Payers whose majority funder this address was at their first payment. */
    payers: number;
    /** One of the payees the endpoint's own `402` named. */
    payee: boolean;
    /** Passed the rail test (rule 7). */
    rail: boolean;
};

/** Where the payers' money came from, for one endpoint or one payee. Figures and definitions only. */
export type X402Funding = {
    /** CAIP-2: the network read. */
    network: string;
    /** The token read, the one the payments were made in. */
    asset: Address;
    lookback_days: number;
    /** Always 1: a funder's own funding is not read. */
    hops: 1;
    /** Distinct payers among the counted payments on `network`. */
    payers: number;
    /** Payers with no inflow at all in the look-back before their first payment: their funding is not known. */
    payers_without_inflow: number;
    /** Distinct majority funders, rails left out. */
    funders: number;
    /** Payers whose majority funder at their first payment is a payee. */
    payee_funded_payers: number;
    /** Payers whose majority funder is a rail: not clustered through it. */
    rail_funded_payers: number;
    /** The counted payments' total, in the asset's smallest unit, decimal. */
    volume: string;
    /** The part of `volume` funded by a payee, by rule 3, decimal. */
    payee_funded_volume: string;
    /** `payee_funded_volume / volume`, 4 decimals, or `null` when nothing was paid. */
    payee_funded_volume_share: number | null;
    /** The part of `volume` paid by payers with no inflow in the look-back up to that payment, decimal. */
    volume_without_inflow: string;
    /** Payers that sent money back to their funder after their first payment (rule 6). */
    refunds: number;
    /** Payers funded within {@link FUNDING_SYNC_SECONDS} before their first payment. */
    funded_within_60_min: number;
    /** Payers whose funding amount another payer received exactly. */
    repeated_funding_amounts: number;
    /** The funders of most payers, at most {@link TOP_FUNDERS}, rails included and marked. */
    top_funders: X402Funder[];
};

const lower = (address: string) => address.toLowerCase();

/** Ordered by position on chain: block, then log index. */
const position = (a: {block: bigint; logIndex: number}, b: {block: bigint; logIndex: number}) =>
    a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1;

const atOrBefore = (a: {block: bigint; logIndex: number}, b: {block: bigint; logIndex: number}) =>
    position(a, b) <= 0;

/** Rule 7, the measured half: a funder that reached this many distinct addresses in the window is a rail. */
export function isRail(destinations: number): boolean {
    return destinations >= RAIL_MIN_DESTINATIONS;
}

/** The majority funder of some inflows: the sender of the largest total; a tie goes to the lower address. */
function majorityFunder(inflows: readonly FundingTransfer[]): Address | null {
    const totals = new Map<string, {address: Address; total: bigint}>();
    for (const inflow of inflows) {
        const entry = totals.get(lower(inflow.from)) ?? {
            address: getAddress(inflow.from),
            total: 0n,
        };
        entry.total += inflow.value;
        totals.set(lower(inflow.from), entry);
    }
    let best: {address: Address; total: bigint} | null = null;
    for (const entry of totals.values()) {
        if (
            best === null ||
            entry.total > best.total ||
            (entry.total === best.total && lower(entry.address) < lower(best.address))
        )
            best = entry;
    }
    return best?.address ?? null;
}

/**
 * The summary of rules 1 to 8 over one group's payments. Pure: every chain read is done before, and `rails` names the
 * funders that passed the rail test. A payer missing from `transfers` counts as one with no inflow.
 */
export function fundingSummary(params: {
    network: string;
    asset: Address;
    payments: readonly FundingPayment[];
    payees: readonly Address[];
    transfers: ReadonlyMap<string, PayerTransfers>;
    rails: ReadonlySet<string>;
}): X402Funding {
    const payees = new Set(params.payees.map(lower));
    const settlements = new Set(params.payments.map((payment) => lower(payment.tx)));
    const byPayer = new Map<string, FundingPayment[]>();
    for (const payment of params.payments) {
        const list = byPayer.get(lower(payment.payer)) ?? [];
        list.push(payment);
        byPayer.set(lower(payment.payer), list);
    }
    const funders = new Map<string, X402Funder>();
    const fundingValues = new Map<string, number>();
    const fundingOf: bigint[] = [];
    let volume = 0n;
    let payeeVolume = 0n;
    let volumeWithoutInflow = 0n;
    let withoutInflow = 0;
    let payeeFunded = 0;
    let railFunded = 0;
    let refunds = 0;
    let synchronous = 0;
    for (const [payer, unsorted] of byPayer) {
        const payments = [...unsorted].sort(position);
        const first = payments[0] as FundingPayment; // a payer is here only with a payment
        const start = first.at - FUNDING_LOOKBACK_SECONDS;
        const {inflows: allIn = [], outflows = []} = params.transfers.get(payer) ?? {};
        const inflows = allIn
            .filter((inflow) => inflow.at >= start && lower(inflow.from) !== payer)
            .sort(position);
        for (const payment of payments) {
            volume += payment.amount;
            const upTo = inflows.filter((inflow) => atOrBefore(inflow, payment));
            const total = upTo.reduce((sum, inflow) => sum + inflow.value, 0n);
            if (total === 0n) {
                volumeWithoutInflow += payment.amount;
                continue;
            }
            const fromPayee = upTo
                .filter((inflow) => payees.has(lower(inflow.from)))
                .reduce((sum, inflow) => sum + inflow.value, 0n);
            payeeVolume += (payment.amount * fromPayee) / total;
        }
        const beforeFirst = inflows.filter((inflow) => atOrBefore(inflow, first));
        const funding = beforeFirst.at(-1);
        const majority = majorityFunder(beforeFirst);
        if (funding === undefined || majority === null) {
            withoutInflow += 1;
            continue;
        }
        fundingOf.push(funding.value);
        fundingValues.set(
            funding.value.toString(),
            (fundingValues.get(funding.value.toString()) ?? 0) + 1,
        );
        if (first.at - funding.at <= FUNDING_SYNC_SECONDS) synchronous += 1;
        const back = outflows.some(
            (outflow) =>
                position(outflow, first) > 0 &&
                lower(outflow.to) === lower(funding.from) &&
                !settlements.has(lower(outflow.tx)),
        );
        if (back) refunds += 1;
        const isPayee = payees.has(lower(majority));
        const rail = !isPayee && params.rails.has(lower(majority));
        if (isPayee) payeeFunded += 1;
        if (rail) railFunded += 1;
        const funder = funders.get(lower(majority)) ?? {
            address: majority,
            payers: 0,
            payee: isPayee,
            rail,
        };
        funder.payers += 1;
        funders.set(lower(majority), funder);
    }
    const share =
        volume === 0n ? null : Math.round(Number((payeeVolume * 10_000n) / volume)) / 10_000;
    const top = [...funders.values()]
        .sort((a, b) => b.payers - a.payers || lower(a.address).localeCompare(lower(b.address)))
        .slice(0, TOP_FUNDERS);
    return {
        network: params.network,
        asset: getAddress(params.asset),
        lookback_days: FUNDING_LOOKBACK_DAYS,
        hops: 1,
        payers: byPayer.size,
        payers_without_inflow: withoutInflow,
        funders: [...funders.values()].filter((funder) => !funder.rail).length,
        payee_funded_payers: payeeFunded,
        rail_funded_payers: railFunded,
        volume: volume.toString(),
        payee_funded_volume: payeeVolume.toString(),
        payee_funded_volume_share: share,
        volume_without_inflow: volumeWithoutInflow.toString(),
        refunds,
        funded_within_60_min: synchronous,
        repeated_funding_amounts: fundingOf.filter(
            (value) => (fundingValues.get(value.toString()) ?? 0) > 1,
        ).length,
        top_funders: top,
    };
}

/** What a funding read takes from one feed record: the fields the record already carries. */
export type FundingRecord = {
    settlement_tx: Hex;
    network: string;
    payer: Address;
    pay_to: Address;
    amount: string;
    asset: Address;
    paid_at: string;
};

/** The reads a funding read makes on the paying chain. {@link x402FundingReads} gives them over one RPC. */
export type X402FundingReads = {
    getBlockNumber(): Promise<bigint>;
    getTransactionReceipt(args: {hash: Hex}): Promise<{
        blockNumber: bigint;
        logs: readonly {
            address: Address;
            topics: readonly Hex[];
            data: Hex;
            logIndex: number | null;
        }[];
    }>;
    /** Transfers of `asset` from or to one address over a block range the RPC accepts. Without `at`: it is added here. */
    getTransfers(args: {
        asset: Address;
        from?: Address;
        to?: Address;
        fromBlock: bigint;
        toBlock: bigint;
    }): Promise<Omit<FundingTransfer, "at">[]>;
};

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

/** Locate a recorded payment in its block: the transfer log from its payer to its payee, of its amount. */
async function paymentOf(record: FundingRecord, reads: X402FundingReads): Promise<FundingPayment> {
    const receipt = await reads.getTransactionReceipt({hash: record.settlement_tx});
    const word = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}`;
    const log = receipt.logs.find(
        (one) =>
            lower(one.address) === lower(record.asset) &&
            lower(one.topics[0] ?? "") === TRANSFER_TOPIC &&
            lower(one.topics[1] ?? "") === word(record.payer) &&
            lower(one.topics[2] ?? "") === word(record.pay_to) &&
            BigInt(one.data) === BigInt(record.amount),
    );
    if (log === undefined)
        throw new Error(
            `no transfer from ${record.payer} to ${record.pay_to} in ${record.settlement_tx}`,
        );
    return {
        payer: getAddress(record.payer),
        payTo: getAddress(record.pay_to),
        amount: BigInt(record.amount),
        block: receipt.blockNumber,
        logIndex: log.logIndex ?? 0,
        tx: record.settlement_tx,
        at: Math.floor(Date.parse(record.paid_at) / 1000),
    };
}

/** Everything one read gathers: each payment located, each payer's transfers, and the funders that are rails. */
export type FundingInputs = {
    network: string;
    asset: Address;
    payments: FundingPayment[];
    transfers: Map<string, PayerTransfers>;
    rails: Set<string>;
};

/**
 * Read what {@link fundingSummary} needs for some records of one network and one asset: each payment's place, each
 * payer's transfers in and out from {@link FUNDING_LOOKBACK_DAYS} days before its first payment to `head`, paged by
 * `span` blocks, then each non-payee majority funder's fan-out before its transfer (rule 7). Throws on any failed read:
 * the caller writes `funding: null` with the reason, never a partial figure.
 */
export async function readFundingInputs(params: {
    network: string;
    asset: Address;
    records: readonly FundingRecord[];
    payees: readonly Address[];
    reads: X402FundingReads;
    head: bigint;
    span: bigint;
}): Promise<FundingInputs> {
    const {network, asset, reads, head, span} = params;
    const seconds = FUNDING_BLOCK_SECONDS[network];
    if (seconds === undefined) throw new Error(`no block time is known for ${network}`);
    const payments: FundingPayment[] = [];
    for (const record of params.records) payments.push(await paymentOf(record, reads));
    const anchor = payments[0];
    const atOf = (block: bigint) =>
        anchor === undefined ? 0 : anchor.at + Number(block - anchor.block) * seconds;
    const ranged = async (
        filter: {from?: Address; to?: Address},
        fromBlock: bigint,
        toBlock: bigint,
    ): Promise<FundingTransfer[]> => {
        const out: FundingTransfer[] = [];
        for (let low = fromBlock < 0n ? 0n : fromBlock; low <= toBlock; low += span) {
            const high = low + span - 1n < toBlock ? low + span - 1n : toBlock;
            for (const transfer of await reads.getTransfers({
                asset,
                ...filter,
                fromBlock: low,
                toBlock: high,
            }))
                out.push({...transfer, at: atOf(transfer.block)});
        }
        return out;
    };
    const lookbackBlocks = BigInt(Math.ceil(FUNDING_LOOKBACK_SECONDS / seconds));
    const firstBlock = new Map<string, bigint>();
    for (const payment of payments) {
        const known = firstBlock.get(lower(payment.payer));
        if (known === undefined || payment.block < known)
            firstBlock.set(lower(payment.payer), payment.block);
    }
    const transfers = new Map<string, PayerTransfers>();
    for (const [payer, block] of firstBlock) {
        const address = getAddress(payer);
        const inflows = await ranged({to: address}, block - lookbackBlocks, head);
        const outflows = await ranged({from: address}, block, head);
        transfers.set(payer, {inflows, outflows});
    }
    const payees = new Set(params.payees.map(lower));
    const fundedAt = new Map<string, bigint>();
    for (const [payer, {inflows}] of transfers) {
        const first = payments
            .filter((payment) => lower(payment.payer) === payer)
            .sort(position)[0] as FundingPayment; // payer came from a payment
        const before = inflows.filter(
            (inflow) =>
                atOrBefore(inflow, first) &&
                inflow.at >= first.at - FUNDING_LOOKBACK_SECONDS &&
                lower(inflow.from) !== payer,
        );
        const majority = majorityFunder(before);
        if (majority === null || payees.has(lower(majority))) continue;
        const theirs = before.filter((inflow) => lower(inflow.from) === lower(majority));
        const block = (theirs.at(-1) as FundingTransfer).block; // the majority funder sent at least one
        const known = fundedAt.get(lower(majority));
        if (known === undefined || block < known) fundedAt.set(lower(majority), block);
    }
    const railBlocks = BigInt(Math.ceil(RAIL_WINDOW_SECONDS / seconds));
    const rails = new Set<string>();
    for (const [funder, block] of fundedAt) {
        const out = await ranged({from: getAddress(funder)}, block - railBlocks, block);
        if (isRail(new Set(out.map((transfer) => lower(transfer.to))).size)) rails.add(funder);
    }
    return {network, asset: getAddress(asset), payments, transfers, rails};
}

/** The summary of one group, from inputs already read: its payments only, its payees. */
export function fundingOfGroup(
    inputs: FundingInputs,
    txs: ReadonlySet<string>,
    payees: readonly Address[],
): X402Funding {
    return fundingSummary({
        network: inputs.network,
        asset: inputs.asset,
        payments: inputs.payments.filter((payment) => txs.has(lower(payment.tx))),
        payees,
        transfers: inputs.transfers,
        rails: inputs.rails,
    });
}

/** Read-only reads of a paying chain's logs over one RPC URL. No account: nothing here can sign. */
export function x402FundingReads(rpcUrl: string): X402FundingReads {
    const client = createPublicClient({transport: http(rpcUrl, {timeout: 30_000, retryCount: 3})});
    const event = parseAbiItem(
        "event Transfer(address indexed from, address indexed to, uint256 value)",
    );
    return {
        getBlockNumber: () => client.getBlockNumber(),
        getTransactionReceipt: (args) => client.getTransactionReceipt(args),
        async getTransfers({asset, from, to, fromBlock, toBlock}) {
            const logs = await client.getLogs({
                address: asset,
                event,
                args: {...(from === undefined ? {} : {from}), ...(to === undefined ? {} : {to})},
                fromBlock,
                toBlock,
            });
            return logs.map((log) => ({
                from: getAddress(log.args.from as Address), // indexed, always decoded for a Transfer
                to: getAddress(log.args.to as Address),
                value: log.args.value as bigint,
                block: log.blockNumber,
                logIndex: log.logIndex,
                tx: log.transactionHash,
            }));
        },
    };
}

/**
 * The RPC funding is read from, per network (ADR `0218`): `https://mainnet.base.org`, which the payment check uses,
 * answered each `eth_getLogs` sent to it on 2026-12-15 (1,000 to 5,000 blocks) with "request limit reached", so logs are read from PublicNode's free
 * endpoints, which take 50,000 blocks a call and keep recent history. `ARP_X402_LOGS_RPC_<chain id>` names another.
 */
export const FUNDING_LOGS_RPC: Readonly<Record<string, string>> = {
    "eip155:8453": "https://base-rpc.publicnode.com",
    "eip155:84532": "https://base-sepolia-rpc.publicnode.com",
};

/** The block span one `eth_getLogs` call covers, the most PublicNode accepts. `ARP_X402_LOGS_SPAN_<chain id>` changes it. */
export const FUNDING_LOGS_SPAN = 50_000n;

/**
 * The funding read of one network, configured from the environment (ADR `0218`): its RPC from
 * `ARP_X402_LOGS_RPC_<chain id>` or {@link FUNDING_LOGS_RPC}, its span from `ARP_X402_LOGS_SPAN_<chain id>` or
 * {@link FUNDING_LOGS_SPAN}, and the first asset the policy accepts there. `ARP_X402_FUNDING=off` reads nothing.
 * `null` when the network has no RPC for logs or no asset, or the read is turned off.
 */
export function x402FundingFrom(
    network: string,
    assets: readonly Address[] | undefined,
    env: Readonly<Record<string, string | undefined>>,
    readsOf: (rpcUrl: string) => X402FundingReads = x402FundingReads,
): ((records: readonly FundingFeedRecord[]) => Promise<X402FundingRead>) | null {
    if ((env["ARP_X402_FUNDING"] ?? "").trim().toLowerCase() === "off") return null;
    const id = network.split(":")[1] ?? "";
    const rpcUrl = env[`ARP_X402_LOGS_RPC_${id}`]?.trim() || FUNDING_LOGS_RPC[network];
    const asset = assets?.[0];
    if (rpcUrl === undefined || asset === undefined) return null;
    const spanText = env[`ARP_X402_LOGS_SPAN_${id}`]?.trim() ?? "";
    const span = /^[1-9][0-9]{0,9}$/.test(spanText) ? BigInt(spanText) : FUNDING_LOGS_SPAN;
    const reads = readsOf(rpcUrl);
    return (records) => readX402Funding({records, network, asset, reads, span});
}

/** A feed record as a funding read groups it: {@link FundingRecord} with its endpoint and its payee check. */
export type FundingFeedRecord = FundingRecord & {endpoint_canonical: string; payee_check: string};

/** One read's figures by endpoint and by payee, or why there are none. */
export type X402FundingRead = {
    byEndpoint: Record<string, X402Funding>;
    byPayee: Record<string, X402Funding>;
    /** `null` when the read succeeded; otherwise why every summary's `funding` is `null`. */
    unread: string | null;
    /** Why a summary this read has no figure for has none, when the read is older than the records it is served with. */
    missing?: string;
};

/**
 * Read the funding of every counted payment on `network` in `asset` (rule 5: `payee_check` not `unchecked`), and sum
 * it by endpoint, whose payees are the payees its counted records paid, and by payee. A failed read gives no figure
 * and its reason, never a partial one.
 */
export async function readX402Funding(params: {
    records: readonly FundingFeedRecord[];
    network: string;
    asset: Address;
    reads: X402FundingReads;
    span?: bigint;
}): Promise<X402FundingRead> {
    const counted = params.records.filter(
        (record) =>
            record.payee_check !== "unchecked" &&
            record.network === params.network &&
            lower(record.asset) === lower(params.asset),
    );
    if (counted.length === 0) return {byEndpoint: {}, byPayee: {}, unread: null};
    let inputs: FundingInputs;
    try {
        inputs = await readFundingInputs({
            network: params.network,
            asset: params.asset,
            records: counted,
            payees: [...new Set(counted.map((record) => getAddress(record.pay_to)))],
            reads: params.reads,
            head: await params.reads.getBlockNumber(),
            span: params.span ?? FUNDING_LOGS_SPAN,
        });
    } catch (error) {
        return {
            byEndpoint: {},
            byPayee: {},
            unread: `${params.network} could not be read: ${String(error instanceof Error ? error.message : error).slice(0, 200)}`,
        };
    }
    const group = (keyOf: (record: FundingFeedRecord) => string) => {
        const groups = new Map<string, FundingFeedRecord[]>();
        for (const record of counted)
            groups.set(keyOf(record), [...(groups.get(keyOf(record)) ?? []), record]);
        return Object.fromEntries(
            [...groups]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, records]) => [
                    key,
                    fundingOfGroup(
                        inputs,
                        new Set(records.map((record) => lower(record.settlement_tx))),
                        [...new Set(records.map((record) => getAddress(record.pay_to)))],
                    ),
                ]),
        );
    };
    return {
        byEndpoint: group((record) => record.endpoint_canonical),
        byPayee: group((record) => getAddress(record.pay_to)),
        unread: null,
    };
}
