/** The pings to the person who refills the wallet (ADR `0228` item 5, task 192).
 *
 *  Two events, each sent **once per UTC day**, never once per refused write:
 *
 *  ```
 *  cap-reached   the day's budget is spent; it resets alone at the next UTC midnight
 *  balance-low   the wallet holds less than one day's budget: refill it
 *  ```
 *
 *  A ping is a `POST` of one JSON object to `SPONSOR_ALERT_URL`, the channel the operator chose (ntfy, a chat
 *  webhook, anything that takes a POST). It names the event, the chain, the wallet, its balance and the time, and
 *  nothing about a user or what they wrote. No URL set, no ping. A failed ping is logged and never fails a request.
 */
import type { Address } from 'viem';

export type AlertEvent = 'cap-reached' | 'balance-low';

export type Alerter = {
  /** Sends `event` unless it was already sent this UTC day. Resolves whether it was sent. */
  send(event: AlertEvent, balanceWei: bigint): Promise<boolean>;
};

export type AlertDeps = {
  url: string | null;
  chainId: number;
  wallet: Address;
  dailyBudget: bigint;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
};

const DAY_MS = 86_400_000;

export function createAlerter(deps: AlertDeps): Alerter {
  const now = deps.now ?? Date.now;
  const post = deps.fetch ?? fetch;
  const log = deps.log ?? ((line: string) => process.stderr.write(`${line}\n`));
  const sentOn = new Map<AlertEvent, number>();
  return {
    async send(event, balanceWei) {
      if (deps.url === null) return false;
      const day = Math.floor(now() / DAY_MS);
      if (sentOn.get(event) === day) return false;
      sentOn.set(event, day);
      const body = {
        event,
        chainId: deps.chainId,
        wallet: deps.wallet,
        balanceWei: balanceWei.toString(),
        dailyBudgetWei: deps.dailyBudget.toString(),
        at: new Date(now()).toISOString(),
        say:
          event === 'cap-reached'
            ? `ARP's sponsoring budget for today is spent on chain ${deps.chainId}; it resets at 00:00 UTC.`
            : `ARP's sponsoring wallet ${deps.wallet} holds less than one day's budget on chain ${deps.chainId}: refill it.`,
      };
      try {
        const response = await post(deps.url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) log(`alert ${event}: the alert URL answered ${response.status}`);
        return response.ok;
      } catch (error) {
        log(`alert ${event}: ${error instanceof Error ? error.name : 'failed'}`);
        return false;
      }
    },
  };
}

/** Whether a route's answer is the daily-budget refusal (`checkXLimits`' reason, `packages/protocol/src/sponsor/limits.ts`). */
export function isBudgetRefusal(status: number, body: unknown): boolean {
  if (status !== 429 || typeof body !== 'object' || body === null) return false;
  const error = (body as { error?: unknown }).error; // body is a non-null object, checked above
  return typeof error === 'string' && /daily budget/.test(error);
}

/**
 * Wraps the service's `fetch`: a request the chain gate refuses never reaches a route; after a spending `POST`, a
 * budget refusal pings `cap-reached`, and a balance under one day's budget pings `balance-low`.
 */
export function withAlerts(
  handle: (request: Request) => Promise<Response>,
  deps: {
    gate: (method: string, path: string) => Response | null;
    alerter: Alerter;
    balance: () => Promise<bigint>;
    dailyBudget: bigint;
  },
): (request: Request) => Promise<Response> {
  return async (request) => {
    const path = new URL(request.url).pathname;
    const refused = deps.gate(request.method, path);
    if (refused !== null) return refused;
    const response = await handle(request);
    if (request.method !== 'POST') return response;
    // Cloned before the response is handed back, while its body is still unread.
    const refusal = response.status === 429 ? response.clone() : null;
    void (async () => {
      try {
        const balance = await deps.balance();
        if (refusal !== null) {
          const body: unknown = await refusal.json().catch(() => null);
          if (isBudgetRefusal(refusal.status, body)) await deps.alerter.send('cap-reached', balance);
        }
        if (balance < deps.dailyBudget) await deps.alerter.send('balance-low', balance);
      } catch (error) {
        // The balance read failed: the next spending request reads it again.
        process.stderr.write(`alert check: ${error instanceof Error ? error.name : 'failed'}\n`);
      }
    })();
    return response;
  };
}
