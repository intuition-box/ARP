/** The x402 outcomes feed this service keeps and serves (task 154, ADR `0206`).
 *
 *  **The service is the trigger and the filter.** When `/line` writes an x402 line, it has just read the payment on its
 *  own chain, checked the payee and kept the signed request, and it created the line's payment level. It appends the
 *  line's record here then, and `GET /feeds/x402-outcomes.json` serves the feed from it: no scheduled rebuild, and
 *  nobody at the keyboard. The record is the one `scripts/build/build-x402-feed.ts` gives for the same line from the
 *  chain, which filters on the payment level's creator (`x402RecordOfSponsoredLine`, `buildX402Feed`'s `verifiers`).
 *
 *  **Seeded once.** The first time the file does not exist, it is written from a feed built from the chain (`seed`,
 *  the committed `apps/web/public/feeds/x402-outcomes.json` in the image), so the records written before this store
 *  are in it. After that the file is the record; deleting it seeds it again.
 *
 *  **Refused attempts** (task 158, ADR `0210`) are kept beside, by their reason level's id, and served in
 *  `refused_records`: a row whose record names `payment: null`.
 */
import { existsSync, readFileSync } from 'node:fs';

import type { X402FeedRecord, X402RefusedRecord } from '@arp-protocol/core';
import { appendJsonLine, readJsonLines } from '@arp-protocol/core/node';

type Row = { at: number; record: X402FeedRecord | X402RefusedRecord };

/** A refused attempt's record (ADR `0210`): the one kind whose `payment` is `null`. */
const isRefused = (record: X402FeedRecord | X402RefusedRecord): record is X402RefusedRecord =>
  'payment' in record && record.payment === null;

const isRecordRow = (value: unknown): value is Row =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { record?: { line_id?: unknown } }).record?.line_id === 'string'; // our own rows, read field by field

const hasLineId = (record: unknown): boolean =>
  typeof record === 'object' && record !== null && typeof (record as { line_id?: unknown }).line_id === 'string';

/** The records of a feed file, its refused attempts too (ADR `0210`), or none when it is missing or not one. */
export function recordsOfFeedFile(path: string): (X402FeedRecord | X402RefusedRecord)[] {
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as { records?: unknown; refused_records?: unknown; test?: unknown }; // checked below
    if (parsed.test === true || !Array.isArray(parsed.records)) return [];
    const refused = Array.isArray(parsed.refused_records) ? parsed.refused_records : [];
    // Our own file's shapes, each with its line id: a paid record or a refused one.
    return [...parsed.records, ...refused].filter(hasLineId) as (X402FeedRecord | X402RefusedRecord)[];
  } catch {
    return [];
  }
}

export class X402FeedStore {
  private readonly byLine = new Map<string, X402FeedRecord>();
  private readonly refusedByLine = new Map<string, X402RefusedRecord>();

  /** `path` `null` keeps the records in memory only, for tests. `seed` is read only when `path` does not exist yet. */
  constructor(
    private readonly path: string | null,
    seed: () => readonly (X402FeedRecord | X402RefusedRecord)[] = () => [],
    now: () => number = Date.now,
  ) {
    if (path !== null && existsSync(path)) {
      for (const row of readJsonLines(path)) {
        if (!isRecordRow(row)) continue;
        if (isRefused(row.record)) this.refusedByLine.set(row.record.line_id.toLowerCase(), row.record);
        else this.byLine.set(row.record.line_id.toLowerCase(), row.record);
      }
      return;
    }
    for (const record of seed()) this.append(record, now());
  }

  /**
   * Keeps one record, once per payment level, or a refused attempt once per reason level (ADR `0210`): a second append
   * of the same line is ignored.
   */
  append(record: X402FeedRecord | X402RefusedRecord, at: number): void {
    const key = record.line_id.toLowerCase();
    const kept: Map<string, X402FeedRecord | X402RefusedRecord> = isRefused(record) ? this.refusedByLine : this.byLine;
    if (kept.has(key)) return;
    if (this.path !== null) appendJsonLine(this.path, { at, record } satisfies Row);
    if (isRefused(record)) this.refusedByLine.set(key, record);
    else this.byLine.set(key, record);
  }

  /** The refused attempts kept (ADR `0210`). */
  refused(): X402RefusedRecord[] {
    return [...this.refusedByLine.values()];
  }

  records(): X402FeedRecord[] {
    return [...this.byLine.values()];
  }
}
