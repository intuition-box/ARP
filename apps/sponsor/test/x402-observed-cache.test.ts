import { describe, expect, test } from 'bun:test';

import type { X402ChainObserved, X402ListedIndex, X402ListedPayee } from '@arp-protocol/core';
import { getAddress, type Address } from 'viem';

import { NO_PAYEE, OBSERVED_BEING_READ, QUEUE_FULL, X402ObservedCache, type X402ObservedDeps } from '../src/x402-observed-cache.ts';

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
