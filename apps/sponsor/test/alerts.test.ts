import { describe, expect, test } from 'bun:test';

import { createAlerter, isBudgetRefusal, withAlerts, type Alerter, type AlertEvent } from '../src/alerts.ts';

const WALLET = '0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9';
const DAY = 86_400_000;

function recorder(status = 200) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const stub = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return new Response(null, { status });
  }) as typeof fetch; // the stub answers the one call shape createAlerter makes
  return { calls, stub };
}

describe('createAlerter', () => {
  test('sends nothing without a URL', async () => {
    const { calls, stub } = recorder();
    const alerter = createAlerter({ url: null, chainId: 1155, wallet: WALLET, dailyBudget: 5n, fetch: stub });
    expect(await alerter.send('cap-reached', 1n)).toBe(false);
    expect(calls).toHaveLength(0);
  });

  test('sends each event once per UTC day, naming no user', async () => {
    const { calls, stub } = recorder();
    let clock = 10 * DAY + 1000;
    const alerter = createAlerter({ url: 'https://ping', chainId: 1155, wallet: WALLET, dailyBudget: 5n, fetch: stub, now: () => clock });
    expect(await alerter.send('cap-reached', 3n)).toBe(true);
    expect(await alerter.send('cap-reached', 3n)).toBe(false);
    expect(await alerter.send('balance-low', 3n)).toBe(true);
    clock += DAY;
    expect(await alerter.send('cap-reached', 3n)).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[0]?.url).toBe('https://ping');
    expect(Object.keys(calls[0]?.body ?? {}).sort()).toEqual(['at', 'balanceWei', 'chainId', 'dailyBudgetWei', 'event', 'say', 'wallet']);
    expect(calls[0]?.body).toMatchObject({ event: 'cap-reached', chainId: 1155, wallet: WALLET, balanceWei: '3', dailyBudgetWei: '5' });
    expect(String(calls[1]?.body['say'])).toContain('refill');
  });

  test('a failed or refused ping is logged and never thrown', async () => {
    const lines: string[] = [];
    const refused = createAlerter({ url: 'https://ping', chainId: 1155, wallet: WALLET, dailyBudget: 5n, fetch: recorder(500).stub, log: (l) => lines.push(l) });
    expect(await refused.send('cap-reached', 1n)).toBe(false);
    const broken = createAlerter({
      url: 'https://ping', chainId: 1155, wallet: WALLET, dailyBudget: 5n, log: (l) => lines.push(l),
      fetch: (async () => { throw new TypeError('down'); }) as unknown as typeof fetch, // a fetch that always fails
    });
    expect(await broken.send('balance-low', 1n)).toBe(false);
    expect(lines).toEqual(['alert cap-reached: the alert URL answered 500', 'alert balance-low: TypeError']);
  });

  test('logs to stderr when no log is given', async () => {
    const written: string[] = [];
    const original = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string) => { written.push(chunk); return true; }) as typeof process.stderr.write; // captured for this test only
    try {
      await createAlerter({ url: 'https://ping', chainId: 1155, wallet: WALLET, dailyBudget: 5n, fetch: recorder(502).stub }).send('cap-reached', 1n);
    } finally {
      process.stderr.write = original;
    }
    expect(written).toEqual(['alert cap-reached: the alert URL answered 502\n']);
  });
});

test('isBudgetRefusal reads the 429 daily budget refusal only', () => {
  expect(isBudgetRefusal(429, { error: 'the daily budget of 5 wei is spent (5 today)' })).toBe(true);
  expect(isBudgetRefusal(429, { error: 'this agent has reached its daily limit' })).toBe(false);
  expect(isBudgetRefusal(403, { error: 'daily budget' })).toBe(false);
  expect(isBudgetRefusal(429, null)).toBe(false);
  expect(isBudgetRefusal(429, { error: 3 })).toBe(false);
});

describe('withAlerts', () => {
  function spy() {
    const sent: AlertEvent[] = [];
    const alerter: Alerter = { send: async (event) => { sent.push(event); return true; } };
    return { sent, alerter };
  }
  const settle = () => new Promise((r) => setTimeout(r, 5));

  test('the gate refuses before the route runs', async () => {
    let ran = false;
    const { alerter } = spy();
    const handle = withAlerts(async () => { ran = true; return new Response('ok'); }, {
      gate: () => Response.json({ rule: 'chain' }, { status: 403 }), alerter, balance: async () => 0n, dailyBudget: 5n,
    });
    expect((await handle(new Request('http://s/line', { method: 'POST' }))).status).toBe(403);
    expect(ran).toBe(false);
  });

  test('a budget refusal pings cap-reached and a low balance pings balance-low; the body still reads', async () => {
    const { sent, alerter } = spy();
    const handle = withAlerts(async () => Response.json({ error: 'the daily budget of 5 wei is spent (5 today)' }, { status: 429 }), {
      gate: () => null, alerter, balance: async () => 1n, dailyBudget: 5n,
    });
    const response = await handle(new Request('http://s/list-tool', { method: 'POST' }));
    expect(await response.json()).toEqual({ error: 'the daily budget of 5 wei is spent (5 today)' });
    await settle();
    expect(sent).toEqual(['cap-reached', 'balance-low']);
  });

  test('a 429 that is not the budget, or not JSON, pings nothing but the balance', async () => {
    const { sent, alerter } = spy();
    const deps = { gate: () => null, alerter, balance: async () => 9n, dailyBudget: 5n };
    await withAlerts(async () => new Response('busy', { status: 429 }), deps)(new Request('http://s/x', { method: 'POST' }));
    await withAlerts(async () => Response.json({ error: 'agent limit' }, { status: 429 }), deps)(new Request('http://s/x', { method: 'POST' }));
    await settle();
    expect(sent).toEqual([]);
  });

  test('a GET, a healthy balance and a failed balance read ping nothing', async () => {
    const { sent, alerter } = spy();
    const ok = async () => new Response('ok');
    await withAlerts(ok, { gate: () => null, alerter, balance: async () => 1n, dailyBudget: 5n })(new Request('http://s/'));
    await withAlerts(ok, { gate: () => null, alerter, balance: async () => 9n, dailyBudget: 5n })(new Request('http://s/x', { method: 'POST' }));
    await withAlerts(ok, { gate: () => null, alerter, balance: async () => { throw new Error('rpc'); }, dailyBudget: 5n })(
      new Request('http://s/x', { method: 'POST' }),
    );
    await settle();
    expect(sent).toEqual([]);
  });
});
