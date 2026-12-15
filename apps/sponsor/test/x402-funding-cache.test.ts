import { describe, expect, test } from 'bun:test';
import type { Hex } from 'viem';

import type { X402FeedRecord, X402FundingRead } from '@arp-protocol/core';

import { FUNDING_BEING_READ, X402FundingCache } from '../src/x402-funding-cache.ts';

/** Task 167, ADR `0218`: one funding read at a time, a refresh asked during one runs once after it, a failure says why. */
const record = (n: number) =>
  ({ settlement_tx: `0x${n.toString(16).padStart(64, '0')}` as Hex }) as X402FeedRecord; // only the field the cache reads

describe('X402FundingCache (task 167, ADR 0218)', () => {
  test('says the read is under way until one covers every record, then serves it', async () => {
    const records = [record(1)];
    const done: X402FundingRead = { byEndpoint: {}, byPayee: {}, unread: null };
    const cache = new X402FundingCache(
      async () => done,
      () => records,
    );
    expect(cache.get()).toMatchObject({ unread: FUNDING_BEING_READ, missing: FUNDING_BEING_READ });
    await cache.refresh();
    expect(cache.get()).toBe(done);
    records.push(record(2));
    expect(cache.get()).toEqual({ ...done, missing: FUNDING_BEING_READ });
  });

  test('coalesces refreshes asked during a read into one more read', async () => {
    let calls = 0;
    let release: () => void = () => {};
    const cache = new X402FundingCache(
      async () => {
        calls += 1;
        if (calls === 1) await new Promise<void>((resolve) => (release = resolve));
        return { byEndpoint: {}, byPayee: {}, unread: null };
      },
      () => [],
    );
    const first = cache.refresh();
    void cache.refresh();
    void cache.refresh();
    release();
    await first;
    expect(calls).toBe(2);
  });

  test('keeps a thrown read as the reason, and logs it', async () => {
    const lines: string[] = [];
    const cache = new X402FundingCache(
      async () => {
        throw new Error('down');
      },
      () => [record(1)],
      (line) => lines.push(line),
    );
    await cache.refresh();
    expect(cache.get()).toEqual({ byEndpoint: {}, byPayee: {}, unread: 'down' });
    expect(lines).toEqual(['x402 funding: down']);
    const quiet = new X402FundingCache(
      async () => {
        throw 'plain';
      },
      () => [],
    );
    await quiet.refresh();
    expect(quiet.get().unread).toBe('plain');
  });
});
