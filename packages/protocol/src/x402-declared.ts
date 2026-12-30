/**
 * A seller's own wallets, as the seller publishes them (task 171). **Display only**, like the funding block (ADR `0218`):
 * nothing here enters a score, a rank or the 3-wallet rule.
 *
 * A seller that lists the wallets it pays its own endpoints from gives a fact no funding trace can: a payer on that list
 * is the seller's own traffic, by the seller's word. It is stronger than an inferred funding link and needs no hop. APIbase
 * publishes such a list (`https://apibase.pro/policy/test-wallets.json`, found by Phoenix on dev.to, 2026-12-09).
 *
 * ARP keeps a dated copy of each list it knows in `data/catalogue/x402-declared-wallets.json`, so the feed reads no
 * seller's server when it is built and a reader checks the copy against the source. A list applies to the endpoints on
 * the hosts it names, a host or any of its subdomains. The feed then says, per endpoint, how many of the counted payers
 * and how much of the volume are on the seller's list. A wallet on the list that never paid is not counted: the list is
 * the seller's word about whose wallets they are, not that they paid.
 */
import {getAddress, isAddress, type Address} from "viem";

export type DeclaredWallet = {address: Address; label: string; listed_since: string | null};

/** One seller's list, as ARP keeps it: the wallets, where they were read, and when. */
export type DeclaredWalletList = {
    seller: string;
    /** The hosts whose endpoints the list applies to, a host and its subdomains. */
    hosts: string[];
    /** The URL the seller publishes the list at. */
    source: string;
    /** The list's own version, when it names one. */
    version: string | null;
    /** The day ARP read it, `YYYY-MM-DD`. */
    read_at: string;
    wallets: DeclaredWallet[];
};

/** What one endpoint's counted payers have to do with its seller's list. */
export type X402Declared = {
    seller: string;
    source: string;
    version: string | null;
    read_at: string;
    /** Wallets on the list. */
    wallets: number;
    /** Distinct counted payers, and those on the list. */
    payers: number;
    payers_declared: number;
    /** Paid volume in the asset's base units, and the part paid from wallets on the list. */
    volume: string;
    volume_declared: string;
    /** Payers on the list, by the label the seller gave their wallet. */
    payers_by_label: Record<string, number>;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A list as ARP keeps it, or `null` when it is not one: a seller, at least one host, a source and a read date, and every
 * wallet an address with a label. A list with one malformed wallet is refused whole, so a reader never meets half a list.
 */
export function parseDeclaredWalletList(raw: unknown): DeclaredWalletList | null {
    if (!isRecord(raw)) return null;
    const {seller, hosts, source, version, read_at: readAt, wallets} = raw;
    if (typeof seller !== "string" || seller === "") return null;
    if (!Array.isArray(hosts) || hosts.length === 0 || !hosts.every((host) => typeof host === "string" && host !== "")) return null;
    if (typeof source !== "string" || !source.startsWith("https://")) return null;
    if (typeof readAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(readAt)) return null;
    if (version !== undefined && version !== null && typeof version !== "string") return null;
    if (!Array.isArray(wallets)) return null;
    const parsed: DeclaredWallet[] = [];
    for (const one of wallets) {
        if (!isRecord(one) || typeof one["address"] !== "string" || !isAddress(one["address"], {strict: false})) return null;
        if (typeof one["label"] !== "string") return null;
        const since = one["listed_since"];
        if (since !== undefined && since !== null && typeof since !== "string") return null;
        parsed.push({address: getAddress(one["address"]), label: one["label"], listed_since: since ?? null});
    }
    return {
        seller,
        hosts: hosts.map((host: string) => host.toLowerCase()),
        source,
        version: version ?? null,
        read_at: readAt,
        wallets: parsed,
    };
}

/** The list that applies to an endpoint: the first whose host is the endpoint's host or a parent of it. */
export function declaredListFor(endpoint: string, lists: readonly DeclaredWalletList[]): DeclaredWalletList | null {
    let host: string;
    try {
        host = new URL(endpoint).hostname.toLowerCase();
    } catch {
        return null;
    }
    return lists.find((list) => list.hosts.some((one) => host === one || host.endsWith(`.${one}`))) ?? null;
}

/** The counted payments of one endpoint against its seller's list. Pure. */
export function declaredSummary(payments: readonly {payer: string; amount: string}[], list: DeclaredWalletList): X402Declared {
    const labelOf = new Map(list.wallets.map((wallet) => [wallet.address.toLowerCase(), wallet.label]));
    const payers = new Set<string>();
    const declared = new Set<string>();
    let volume = 0n;
    let volumeDeclared = 0n;
    for (const payment of payments) {
        const payer = payment.payer.toLowerCase();
        const amount = BigInt(payment.amount);
        payers.add(payer);
        volume += amount;
        if (labelOf.has(payer)) {
            declared.add(payer);
            volumeDeclared += amount;
        }
    }
    const byLabel: Record<string, number> = {};
    for (const payer of [...declared].sort()) {
        const label = labelOf.get(payer) as string; // in `declared` only when the list has it
        byLabel[label] = (byLabel[label] ?? 0) + 1;
    }
    return {
        seller: list.seller,
        source: list.source,
        version: list.version,
        read_at: list.read_at,
        wallets: list.wallets.length,
        payers: payers.size,
        payers_declared: declared.size,
        volume: volume.toString(),
        volume_declared: volumeDeclared.toString(),
        payers_by_label: byLabel,
    };
}

/** What `by_endpoint` adds (task 171): the endpoint's counted payers against its seller's list, or `null`. */
export type X402EndpointDeclared = {
    /** `null` when ARP knows no list for the endpoint's host. */
    declared: X402Declared | null;
};

/**
 * One endpoint's `declared`: over its records whose payee a reading confirmed (`payee_check` not `unchecked`), the ones
 * every other count in `by_endpoint` uses, against the list for its host.
 */
export function withDeclared(
    canonical: string,
    records: readonly {endpoint_canonical: string; payee_check: string; payer: string; amount: string}[],
    lists: readonly DeclaredWalletList[] | null,
): X402EndpointDeclared {
    const list = lists === null ? null : declaredListFor(canonical, lists);
    if (list === null) return {declared: null};
    return {declared: declaredSummary(records.filter((record) => record.endpoint_canonical === canonical && record.payee_check !== "unchecked"), list)};
}

/** The lists in ARP's catalogue file (`data/catalogue/x402-declared-wallets.json`), each checked; a bad one throws. */
export function declaredWalletLists(file: unknown): DeclaredWalletList[] {
    const lists = isRecord(file) ? file["lists"] : undefined;
    if (!Array.isArray(lists)) throw new Error("the declared-wallets file holds no lists");
    return lists.map((raw, at) => {
        const list = parseDeclaredWalletList(raw);
        if (list === null) throw new Error(`the declared-wallets file's list ${at} is not one this reads`);
        return list;
    });
}

/** One list as ARP's copy names it, set by hand: who publishes it, for which hosts, and where. */
export type DeclaredWalletSource = {seller: string; hosts: string[]; source: string};

/**
 * Each seller's published wallet list, read again at its `source` (task 171; moved here by task 222, ADR `0249`).
 * `seller` and `hosts` stay ARP's; `wallets` and `version` are the source's, `read_at` is `today`. A source that does not
 * answer, or answers with something {@link parseDeclaredWalletList} refuses, throws: a refresh is whole or not at all.
 */
export async function refreshDeclaredWalletLists(
    sources: readonly DeclaredWalletSource[],
    today: string,
    fetcher: (url: string) => Promise<Response> = fetch,
): Promise<DeclaredWalletList[]> {
    const lists: DeclaredWalletList[] = [];
    for (const entry of sources) {
        const response = await fetcher(entry.source);
        if (!response.ok) throw new Error(`${entry.source} answered ${response.status}`);
        const body: unknown = await response.json();
        const fields = typeof body === "object" && body !== null ? (body as {version?: unknown; wallets?: unknown}) : {}; // an object, just checked
        const list = parseDeclaredWalletList({...entry, version: fields.version ?? null, read_at: today, wallets: fields.wallets});
        if (list === null) throw new Error(`${entry.source} is not a wallet list this build reads`);
        lists.push(list);
    }
    return lists;
}
