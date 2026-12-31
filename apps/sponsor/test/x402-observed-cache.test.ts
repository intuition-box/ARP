import { describe, expect, test } from 'bun:test';

import type { X402ChainObserved, X402ListedIndex, X402ListedPayee } from '@arp-protocol/core';
import { getAddress, type Address } from 'viem';

import { NO_PAYEE, NOT_A_PAYEE, OBSERVED_BEING_READ, QUEUE_FULL, X402_LISTED_TOP_NOTE, X402ObservedCache, type X402ObservedDeps } from '../src/x402-observed-cache.ts';

const USDC = getAddress('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
const at = (n: number) => getAddress(`0x${n.toString(16).padStart(40, '0')}`);
const figures = (payee: X402ListedPayee, transfers: number): X402ChainObserved => ({
  network: payee.network,
  asset: payee.asset,
  pay_to: payee.pay_to,
  window_days: 7,
  from_block: '1',
  to_block: '2',
  transfers,
  distinct_payers: 1,
  payers_more_than_once: 0,
  largest_payer_share: 1,
  volume: '1',
  read_at: '2026-12-22T00:00:00.000Z',
});
const listing = (payees: Record<string, Address>): X402ListedIndex =>
  Object.fromEntries(
    Object.entries(payees).map(([url, pay_to]) => [url, { calls_30d: 1, payers_30d: 1, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to }] }]),
  );

function cache(over: Partial<X402ObservedDeps> = {}) {
  let clock = 0;
  const logged: string[] = [];
  const deps: X402ObservedDeps = {
    readList: async () => ({}),
    readChain: async (payee) => figures(payee, 1),
    network: 'eip155:8453',
    asset: USDC,
    now: () => clock,
    chainTtlMs: 100,
    maxQueue: 2,
    topSize: 2,
    log: (line) => logged.push(line),
    ...over,
  };
  return { observed: new X402ObservedCache(deps), tick: (ms: number) => (clock += ms), logged };
}

describe('X402ObservedCache', () => {
  test('says the list is being read, then that it failed, and keeps a good read over a later failure', async () => {
    let fail = true;
    const { observed, logged } = cache({
      readList: async () => {
        if (fail) throw new Error('the list answered 503');
        return listing({ 'https://a.example/x': at(1) });
      },
    });
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ listed: null, listed_unread: OBSERVED_BEING_READ });
    await observed.refreshList();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ listed: null, listed_unread: 'the list could not be read' });
    fail = false;
    await Promise.all([observed.refreshList(), observed.refreshList()]);
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ listed: { resource: { calls_30d: 1 } } });
    fail = true;
    await observed.refreshList();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ listed: { resource: { calls_30d: 1 } } });
    expect(logged).toEqual(['x402 list: the list answered 503', 'x402 list: the list answered 503']);
  });

  test('reads a payee once while fresh, serves the old read while the next is queued, and logs a failed read', async () => {
    let transfers = 0;
    let broken = false;
    const { observed, tick, logged } = cache({
      readList: async () => listing({ 'https://a.example/x': at(1) }),
      readChain: async (payee) => {
        if (broken) throw 'rpc down';
        transfers += 1;
        return figures(payee, transfers);
      },
    });
    await observed.refreshList();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: null, chain_unread: OBSERVED_BEING_READ });
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain_unread: OBSERVED_BEING_READ });
    await observed.settled();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: { transfers: 1 } });
    expect(transfers).toBe(1);

    tick(200);
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: { transfers: 1 } });
    await observed.settled();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: { transfers: 2 } });

    tick(200);
    broken = true;
    observed.observedFor('https://a.example/x', null);
    await observed.settled();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: null, chain_unread: 'the chain could not be read' });
    expect(logged).toEqual([`x402 chain ${at(1)}: rpc down`]);
  });

  test('serves a read that gave no figure as its reason', async () => {
    const { observed } = cache({ readList: async () => listing({ 'https://a.example/x': at(1) }), readChain: async () => ({ unread: 'too busy' }) });
    await observed.refreshList();
    observed.observedFor('https://a.example/x', null);
    await observed.settled();
    expect(observed.observedFor('https://a.example/x', null)).toMatchObject({ chain: null, chain_unread: 'too busy' });
  });

  test('takes the payee from the endpoint\'s own reading when the list names none on this network', async () => {
    const asked: string[] = [];
    const { observed } = cache({
      readList: async () => ({
        'https://a.example/x': { calls_30d: 1, payers_30d: 1, updated_at: null, payees: [{ network: 'eip155:137', asset: USDC, pay_to: at(7) }] },
      }),
      readChain: async (payee) => {
        asked.push(payee.pay_to);
        return figures(payee, 1);
      },
    });
    await observed.refreshList();
    const offer = (recipient: string, offered: boolean, network = 'eip155:8453') => ({
      network, asset: USDC.toLowerCase(), recipient, schemes: [], price: null, offered, keyed: false, payers: 0, volume: '0',
    });
    expect(observed.observedFor('https://a.example/x', [offer(at(2), false), offer(at(3), true, 'eip155:84532')])).toMatchObject({ chain: null, chain_unread: NO_PAYEE });
    expect(observed.observedFor('https://a.example/x', [offer(at(4).toLowerCase(), true)])).toMatchObject({ chain_unread: OBSERVED_BEING_READ });
    await observed.settled();
    expect(asked).toEqual([at(4)]);
  });

  test('queues no more than its bound, and says so', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { observed } = cache({
      readList: async () => listing({ 'https://a.example/1': at(1), 'https://a.example/2': at(2), 'https://a.example/3': at(3) }),
      readChain: async (payee) => {
        await gate;
        return figures(payee, 1);
      },
    });
    await observed.refreshList();
    expect(observed.observedFor('https://a.example/1', null)).toMatchObject({ chain_unread: OBSERVED_BEING_READ });
    expect(observed.observedFor('https://a.example/2', null)).toMatchObject({ chain_unread: OBSERVED_BEING_READ });
    expect(observed.observedFor('https://a.example/3', null)).toMatchObject({ chain_unread: QUEUE_FULL });
    release();
    await observed.settled();
    expect(observed.observedFor('https://a.example/2', null)).toMatchObject({ chain: { pay_to: at(2) } });
    expect(await observed.settled()).toBeUndefined();
  });
});

describe('X402ObservedCache.observedForPayee (task 178)', () => {
  test('serves the list grouped by payee and reads the chain for a payee the list names', async () => {
    const { observed } = cache({ readList: async () => listing({ 'https://a.example/1': at(1), 'https://a.example/2': at(1) }) });
    expect(observed.network).toBe('eip155:8453');
    expect(observed.observedForPayee(at(1), new Set())).toMatchObject({ listed: null, listed_unread: OBSERVED_BEING_READ, chain: null, chain_unread: OBSERVED_BEING_READ });
    await observed.refreshList();
    expect(observed.observedForPayee(at(1), new Set())).toMatchObject({
      listed: { payee: { resources: 2, calls_30d: 2, updated_at: null } },
      chain: null,
      chain_unread: OBSERVED_BEING_READ,
    });
    await observed.settled();
    expect(observed.observedForPayee(at(1), new Set())).toMatchObject({ chain: { pay_to: at(1), transfers: 1 } });
  });

  test('reads the chain for a payee the feed holds, and refuses an address nobody names', async () => {
    const asked: string[] = [];
    const { observed } = cache({ readChain: async (payee) => (asked.push(payee.pay_to), figures(payee, 4)) });
    await observed.refreshList();
    expect(observed.observedForPayee(at(9), new Set())).toMatchObject({ listed_unread: 'not on the list', chain: null, chain_unread: NOT_A_PAYEE });
    expect(observed.observedForPayee(at(2), new Set([at(2)]))).toMatchObject({ listed_unread: 'not on the list', chain_unread: OBSERVED_BEING_READ });
    await observed.settled();
    expect(observed.observedForPayee(at(2), new Set([at(2)]))).toMatchObject({ chain: { transfers: 4 } });
    expect(asked).toEqual([at(2)]);
  });

  test('once the list has failed, an address only it could name is refused rather than left being read', async () => {
    const { observed } = cache({ readList: async () => Promise.reject(new Error('down')) });
    await observed.refreshList();
    expect(observed.observedForPayee(at(1), new Set())).toMatchObject({ listed_unread: 'the list could not be read', chain_unread: NOT_A_PAYEE });
  });

  describe('listedTop', () => {
    const OTHER = getAddress('0x0000000000000000000000000000000000000abc');
    const index: X402ListedIndex = {
      'https://a.example/few': { calls_30d: 5, payers_30d: 1, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to: at(1) }] },
      'https://b.example/most': { calls_30d: 90, payers_30d: 9, updated_at: '2026-12-30T00:00:00.000Z', payees: [{ network: 'eip155:8453', asset: USDC, pay_to: at(2) }] },
      'https://c.example/tie': { calls_30d: 5, payers_30d: 2, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to: at(3) }] },
      'https://d.example/elsewhere': { calls_30d: 500, payers_30d: 5, updated_at: null, payees: [{ network: 'solana', asset: OTHER, pay_to: OTHER }] },
      'https://e.example/uncalled': { calls_30d: 0, payers_30d: 0, updated_at: null, payees: [{ network: 'eip155:8453', asset: USDC, pay_to: at(4) }] },
    };

    test('says why while the list is unread', () => {
      const { observed } = cache();
      expect(observed.listedTop()).toEqual({ note: X402_LISTED_TOP_NOTE, network: 'eip155:8453', asset: USDC, listed: null, listed_unread: OBSERVED_BEING_READ });
    });

    test('takes the most called with a payee on its network and asset, ties by URL, and none uncalled', async () => {
      const { observed } = cache({ readList: async () => index });
      await observed.refreshList();
      const top = observed.listedTop();
      if (top.listed === null) throw new Error('the list was read');
      expect(top.endpoints.map((one) => one.url)).toEqual(['https://b.example/most', 'https://a.example/few']);
      expect(top.endpoints[0]).toMatchObject({ calls_30d: 90, payers_30d: 9, updated_at: '2026-12-30T00:00:00.000Z', pay_to: at(2), chain: null, chain_unread: OBSERVED_BEING_READ });
    });

    test('reads the top payees in advance, so the first ask already has figures', async () => {
      const read: string[] = [];
      const { observed } = cache({ readList: async () => index, readChain: async (payee) => (read.push(payee.pay_to), figures(payee, 7)) });
      await observed.refreshList();
      observed.prefetchTop();
      await observed.settled();
      expect(read).toEqual([at(2), at(1)]);
      const top = observed.listedTop();
      if (top.listed === null) throw new Error('the list was read');
      expect(top.endpoints.map((one) => one.chain?.transfers)).toEqual([7, 7]);
      observed.prefetchTop();
      await observed.settled();
      expect(read).toHaveLength(2);
    });

    test('reads again once a read is older than the TTL', async () => {
      const read: string[] = [];
      const { observed, tick } = cache({ readList: async () => index, readChain: async (payee) => (read.push(payee.pay_to), figures(payee, 1)) });
      await observed.refreshList();
      observed.prefetchTop();
      await observed.settled();
      tick(101);
      observed.prefetchTop();
      await observed.settled();
      expect(read).toEqual([at(2), at(1), at(2), at(1)]);
    });
  });

  test('gives the feed the chain reads it holds, with the list\'s URLs, and reads nothing for it (task 231)', async () => {
    let reads = 0;
    const { observed } = cache({
      readList: async () => listing({ 'https://a.example/x': at(1), 'https://b.example/y': at(2) }),
      readChain: async (payee) => (reads++, payee.pay_to === at(2) ? { unread: 'busy' } : figures(payee, 4)),
    });
    expect(observed.feedObserved()).toMatchObject({ network: 'eip155:8453', asset: USDC, payees: {} });
    await observed.refreshList();
    expect(reads).toBe(0);
    observed.observedFor('https://a.example/x', null);
    observed.observedFor('https://b.example/y', null);
    await observed.settled();
    const block = observed.feedObserved();
    expect(Object.keys(block.payees)).toEqual([at(1)]);
    expect(block.payees[at(1)]).toMatchObject({ transfers: 4, endpoints: ['https://a.example/x'], endpoints_named: 1 });
    expect(reads).toBe(2);
  });

  test('leaves out of the feed a read older than twice the TTL (task 231)', async () => {
    const { observed, tick } = cache({ readList: async () => listing({ 'https://a.example/x': at(1) }) });
    await observed.refreshList();
    observed.observedFor('https://a.example/x', null);
    await observed.settled();
    tick(200);
    expect(Object.keys(observed.feedObserved().payees)).toEqual([at(1)]);
    tick(1);
    expect(observed.feedObserved().payees).toEqual({});
  });
});

