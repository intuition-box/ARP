/** What each x402 endpoint offers to be paid through, as this service serves it (task 170, ADR `0219`).
 *
 *  One unpaid `GET` per endpoint the feed keys, through the same pinned client the payee check uses (no private
 *  address, no redirect, a deadline, a capped body), never inside a request: the feed is served with the last read,
 *  and a new one starts when the service starts, when a record is appended and on a timer. One read at a time; a
 *  refresh asked for while one runs starts one more after it. An endpoint the read being served does not cover says
 *  the read is under way. Only the offers are kept, never the body. Display only: nothing here is a score.
 */
import { readX402Offers, type X402OffersRead, type X402OffersReading } from '@arp-protocol/core';

/** `offers_unread` before the first read ends, and for an endpoint first seen after the read being served. */
export const OFFERS_BEING_READ = 'being read';

export class X402OffersCache {
  private current: X402OffersRead = { byEndpoint: {}, missing: OFFERS_BEING_READ };
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly read: (endpoint: string) => Promise<X402OffersReading | null>,
    private readonly endpoints: () => readonly string[],
  ) {}

  /** The last read; an endpoint it did not cover is said to be under way. */
  get(): X402OffersRead {
    return { ...this.current, missing: OFFERS_BEING_READ };
  }

  /** Start a read now, or once more after the one running. Resolves when the reads asked for are done. */
  refresh(): Promise<void> {
    if (this.running !== null) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        this.current = await readX402Offers(this.endpoints(), this.read);
      } while (this.again);
      this.running = null;
    })();
    return this.running;
  }
}
