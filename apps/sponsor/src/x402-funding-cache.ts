/** Where the x402 feed's payers got their money, as this service serves it (task 167, ADR `0218`).
 *
 *  The read takes one `eth_getLogs` per 50,000 Base blocks per payer, so it never runs inside a request: the feed is
 *  served with the last read, and a new one starts when a record is appended, when the service starts, and on a timer.
 *  One read at a time; a refresh asked for while one runs starts one more after it. Until a read covers a record, the
 *  summaries it falls in carry `funding: null` and say the read is under way. Display only: nothing here is a score.
 */
import type { X402FeedRecord, X402FundingRead } from '@arp-protocol/core';

/** `funding_unread` before the first read ends, and for a record appended after the read being served. */
export const FUNDING_BEING_READ = 'being read';

export class X402FundingCache {
  private current: X402FundingRead = { byEndpoint: {}, byPayee: {}, unread: FUNDING_BEING_READ };
  private covered = new Set<string>();
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly read: (records: readonly X402FeedRecord[]) => Promise<X402FundingRead>,
    private readonly records: () => readonly X402FeedRecord[],
    private readonly log: (line: string) => void = () => {},
  ) {}

  /** The last read, with records it did not cover said to be under way. */
  get(): X402FundingRead {
    const stale = this.records().some(
      (record) => !this.covered.has(record.settlement_tx.toLowerCase()),
    );
    return stale ? { ...this.current, missing: FUNDING_BEING_READ } : this.current;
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
        const records = [...this.records()];
        try {
          this.current = await this.read(records);
        } catch (error) {
          this.current = {
            byEndpoint: {},
            byPayee: {},
            unread: String(error instanceof Error ? error.message : error).slice(0, 200),
          };
        }
        this.covered = new Set(records.map((record) => record.settlement_tx.toLowerCase()));
        if (this.current.unread !== null) this.log(`x402 funding: ${this.current.unread}`);
      } while (this.again);
      this.running = null;
    })();
    return this.running;
  }
}
