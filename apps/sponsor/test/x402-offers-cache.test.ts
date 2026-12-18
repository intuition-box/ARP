import { describe, expect, test } from 'bun:test';

import { OFFERS_NO_402 } from '@arp-protocol/core';

import { OFFERS_BEING_READ, X402OffersCache } from '../src/x402-offers-cache.ts';

/** Task 170, ADR `0219`: one read of every endpoint at a time; one not covered yet is said to be under way. */
const READING = { at: 1_765_000_000, offers: [] };

describe('X402OffersCache (task 170, ADR 0219)', () => {
  test('says the read is under way until one covers the endpoint, then serves it with each endpoint\'s reason', async () => {
    const endpoints = ['https://a.example/x', 'https://b.example/x'];
    const cache = new X402OffersCache(
      async (endpoint) => (endpoint.startsWith('https://a.') ? READING : null),
      () => endpoints,
    );
    expect(cache.get()).toEqual({ byEndpoint: {}, missing: OFFERS_BEING_READ });
    await cache.refresh();
    expect(cache.get()).toEqual({
      byEndpoint: { 'https://a.example/x': READING, 'https://b.example/x': { unread: OFFERS_NO_402 } },
      missing: OFFERS_BEING_READ,
    });
  });

  test('coalesces refreshes asked during a read into one more read', async () => {
    let calls = 0;
    let release: () => void = () => {};
    const cache = new X402OffersCache(
      async () => {
        calls += 1;
        if (calls === 1) await new Promise<void>((resolve) => (release = resolve));
        return READING;
      },
      () => ['https://a.example/x'],
    );
    const first = cache.refresh();
    void cache.refresh();
    void cache.refresh();
    release();
    await first;
    expect(calls).toBe(2);
  });
});
