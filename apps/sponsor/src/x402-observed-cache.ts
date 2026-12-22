/** What the public record already says about an x402 endpoint, as `GET /x402/endpoint` serves it (task 176, ADR `0222`).
 *
 *  Two reads, both off the request path, so a check before a payment never waits on them:
 *
 *  - **The list** ({@link X402_LISTED_SOURCE}), every page, at start and once a day. Only its index by canonical URL is
 *    kept. Until the first read ends, and after a read that failed with none before it, `listed` is `null` with why.
 *  - **The chain**, one payee at a time: the first request about an endpoint queues its payee, and the read serves
 *    nothing for it until done. A read is kept {@link X402ObservedCache} `chainTtlMs`; an older one is served with its
 *    `read_at` while the next is queued. The queue holds at most `maxQueue` payees, and only payees the list or the
 *    feed's own reading names, so a caller cannot make the service read an address of its choosing.
 *
 *  Display only. Nothing here moves an order or is summed with the feed's figures.
 */
import {
  X402_LISTED_SOURCE,
  X402_OBSERVED_NOTE,
  X402_PAYEE_OBSERVED_NOTE,
  x402ListedByPayee,
  type X402ChainObserved,
  type X402EndpointOffer,
  type X402ListedForPayee,
  type X402ListedIndex,
  type X402ListedPayee,
  type X402Observed,
  type X402PayeeObserved,
} from '@arp-protocol/core';
import { getAddress, type Address } from 'viem';

export const OBSERVED_BEING_READ = 'being read';
export const NO_PAYEE = 'no payee on this network and asset, in the list or in the endpoint\'s own reading';
export const QUEUE_FULL = 'not read: too many payees are waiting to be read';
export const NOT_A_PAYEE = 'not read: neither the list nor the feed names this address as a payee';

type ChainRead = X402ChainObserved | { unread: string };

export type X402ObservedDeps = {
  readList: () => Promise<X402ListedIndex>;
  readChain: (payee: X402ListedPayee) => Promise<ChainRead>;
  /** The network and asset the chain read covers. */
  network: string;
  asset: Address;
  now: () => number;
  chainTtlMs: number;
  maxQueue: number;
  log?: (line: string) => void;
};

export class X402ObservedCache {
  private listed: { read_at: string; index: X402ListedIndex; byPayee: Map<string, X402ListedForPayee> } | null = null;
  private listedUnread = OBSERVED_BEING_READ;
  private listing: Promise<void> | null = null;
  private readonly chain = new Map<string, { read: ChainRead; at: number }>();
  private readonly queue: X402ListedPayee[] = [];
  private reading: Promise<void> | null = null;

  constructor(private readonly deps: X402ObservedDeps) {}

  /** The network the chain reads cover. */
  get network(): string {
    return this.deps.network;
  }

  /** Read the list now, unless a read is under way. A failed read keeps the last one. */
  refreshList(): Promise<void> {
    if (this.listing !== null) return this.listing;
    this.listing = (async () => {
      try {
        const index = await this.deps.readList();
        const byPayee = x402ListedByPayee(index, this.deps.network, this.deps.asset);
        this.listed = { read_at: new Date(this.deps.now()).toISOString(), index, byPayee };
      } catch (error) {
        this.deps.log?.(`x402 list: ${error instanceof Error ? error.message : String(error)}`);
        if (this.listed === null) this.listedUnread = 'the list could not be read';
      } finally {
        this.listing = null;
      }
    })();
    return this.listing;
  }

  /** The `observed` block for one endpoint. Queues a chain read when it has none fresh. */
  observedFor(canonical: string, offers: readonly X402EndpointOffer[] | null | undefined): X402Observed {
    const resource = this.listed?.index[canonical];
    const listedPart =
      this.listed === null
        ? { listed: null, listed_unread: this.listedUnread }
        : resource === undefined
          ? { listed: null, listed_unread: 'not on the list' }
          : { listed: { source: X402_LISTED_SOURCE, read_at: this.listed.read_at, resource } };
    const payee = this.payeeOf(resource?.payees ?? [], offers ?? []);
    return { note: X402_OBSERVED_NOTE, ...listedPart, ...this.chainPart(payee) };
  }

  /**
   * The `observed` block for one payee (task 178), on the cache's network and asset. The chain is read only for an
   * address the list names as a payee or `feedPayees` holds (the feed's `by_payee` on the same network), so a caller
   * still cannot make the service read an address of its choosing.
   */
  observedForPayee(payTo: Address, feedPayees: ReadonlySet<string>): X402PayeeObserved {
    const listedPayee = this.listed?.byPayee.get(payTo);
    const listedPart =
      this.listed === null
        ? { listed: null, listed_unread: this.listedUnread }
        : listedPayee === undefined
          ? { listed: null, listed_unread: 'not on the list' }
          : { listed: { source: X402_LISTED_SOURCE, read_at: this.listed.read_at, payee: listedPayee } };
    const named = listedPayee !== undefined || feedPayees.has(payTo);
    // Until the list's first read ends, an address the feed does not hold may still be one the list names.
    const waiting = this.listed === null && this.listedUnread === OBSERVED_BEING_READ;
    const chainPart: Pick<X402PayeeObserved, 'chain' | 'chain_unread'> = named
      ? this.chainPart({ network: this.deps.network, asset: this.deps.asset, pay_to: payTo })
      : { chain: null, chain_unread: waiting ? OBSERVED_BEING_READ : NOT_A_PAYEE };
    return { note: X402_PAYEE_OBSERVED_NOTE, ...listedPart, ...chainPart };
  }

  /** Resolves when every queued read is done. For tests. */
  settled(): Promise<void> {
    return this.reading ?? Promise.resolve();
  }

  private payeeOf(listed: readonly X402ListedPayee[], offers: readonly X402EndpointOffer[]): X402ListedPayee | null {
    const matches = (network: string, asset: string) =>
      network === this.deps.network && asset.toLowerCase() === this.deps.asset.toLowerCase();
    const fromList = listed.find((one) => matches(one.network, one.asset));
    if (fromList !== undefined) return fromList;
    const fromOffers = offers.find((one) => one.offered && matches(one.network, one.asset));
    if (fromOffers === undefined) return null;
    return { network: fromOffers.network, asset: getAddress(fromOffers.asset), pay_to: getAddress(fromOffers.recipient) };
  }

  private chainPart(payee: X402ListedPayee | null): Pick<X402Observed, 'chain' | 'chain_unread'> {
    if (payee === null) return { chain: null, chain_unread: NO_PAYEE };
    const kept = this.chain.get(payee.pay_to);
    const fresh = kept !== undefined && this.deps.now() - kept.at < this.deps.chainTtlMs;
    const queued = fresh || this.enqueue(payee);
    if (kept !== undefined) return 'unread' in kept.read ? { chain: null, chain_unread: kept.read.unread } : { chain: kept.read };
    return { chain: null, chain_unread: queued ? OBSERVED_BEING_READ : QUEUE_FULL };
  }

  private enqueue(payee: X402ListedPayee): boolean {
    if (this.queue.some((one) => one.pay_to === payee.pay_to)) return true;
    if (this.queue.length >= this.deps.maxQueue) return false;
    this.queue.push(payee);
    this.reading ??= this.drain();
    return true;
  }

  private async drain(): Promise<void> {
    for (let next = this.queue[0]; next !== undefined; next = this.queue[0]) {
      let read: ChainRead;
      try {
        read = await this.deps.readChain(next);
      } catch (error) {
        this.deps.log?.(`x402 chain ${next.pay_to}: ${error instanceof Error ? error.message : String(error)}`);
        read = { unread: 'the chain could not be read' };
      }
      this.chain.set(next.pay_to, { read, at: this.deps.now() });
      this.queue.shift();
    }
    this.reading = null;
  }
}
