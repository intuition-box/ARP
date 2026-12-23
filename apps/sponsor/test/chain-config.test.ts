import { describe, expect, test } from 'bun:test';

import mainnetDeployment from '../../../data/deployments/1155.json';
import testnetDeployment from '../../../data/deployments/13579.json';
import { assertSponsorChain, chainRefusal, dailyBudgetFor, MAINNET_BUDGET_CEILING, sponsorChainFrom } from '../src/chain-config.ts';

describe('sponsorChainFrom', () => {
  test('defaults to testnet 13579, every route open and sends on', () => {
    const chain = sponsorChainFrom({});
    expect(chain.chainId).toBe(13579);
    expect(chain.isMainnet).toBe(false);
    expect(chain.sendsOn).toBe(true);
    expect<string>(chain.multiVault).toBe(testnetDeployment.intuition.multiVault);
    expect<string>(chain.inContextOf).toBe(testnetDeployment.arp.endpointBinding.inContextOf);
    expect(chain.defaultDailyBudget).toBe(10n * 10n ** 18n);
    expect<readonly string[]>(chain.formerSponsors).toEqual([testnetDeployment.arp.sponsorV1]);
    expect(chain.spellingGraphs).toEqual([testnetDeployment.chain.graphqlUrl]);
    expect(chain.domainReferenceGraph).toBeNull();
    expect(sponsorChainFrom({ SPONSOR_CHAIN_ID: ' 13579 ', INTUITION_TESTNET_RPC_URL: 'http://rpc' }).rpcUrl).toBe('http://rpc');
  });

  test('mainnet 1155 reads its own record, 5 TRUST a day, sends off unless on', () => {
    const chain = sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155' });
    expect(chain.isMainnet).toBe(true);
    expect<string>(chain.multiVault).toBe(mainnetDeployment.intuition.multiVault);
    expect<string>(chain.inContextOf).toBe(mainnetDeployment.arp.lines.inContextOf);
    expect(chain.rpcUrl).toBe(mainnetDeployment.chain.rpcUrl);
    expect(chain.defaultDailyBudget).toBe(5n * 10n ** 18n);
    expect(chain.formerSponsors).toEqual([]);
    // 13579's spellings too, the catalogue's, after 1155's own (task 197).
    expect(chain.spellingGraphs).toEqual([mainnetDeployment.chain.graphqlUrl, testnetDeployment.chain.graphqlUrl]);
    // A line's domain is copied from 13579's tree, on demand (task 204).
    expect(chain.domainReferenceGraph).toBe(testnetDeployment.chain.graphqlUrl);
    expect(chain.sendsOn).toBe(false);
    expect(sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155', SPONSOR_MAINNET_SENDS: 'off' }).sendsOn).toBe(false);
    expect(sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155', SPONSOR_MAINNET_SENDS: 'on' }).sendsOn).toBe(true);
    expect(sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155', INTUITION_MAINNET_RPC_URL: 'http://m' }).rpcUrl).toBe('http://m');
  });

  test('refuses any other chain and any other sends value', () => {
    expect(() => sponsorChainFrom({ SPONSOR_CHAIN_ID: '8453' })).toThrow(/13579 or 1155, not "8453"/);
    expect(() => sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155', SPONSOR_MAINNET_SENDS: 'yes' })).toThrow(/"on" or "off"/);
  });
});

test('assertSponsorChain refuses an RPC on another chain', () => {
  expect(() => assertSponsorChain(1155, 1155)).not.toThrow();
  expect(() => assertSponsorChain(1155, 13579)).toThrow(/configured for chain 1155/);
});

describe('chainRefusal', () => {
  const testnet = sponsorChainFrom({});
  const off = sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155' });
  const on = sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155', SPONSOR_MAINNET_SENDS: 'on' });

  test('testnet and every read pass', () => {
    expect(chainRefusal(testnet, 'POST', '/line')).toBeNull();
    expect(chainRefusal(off, 'GET', '/line-request')).toBeNull();
    expect(chainRefusal(off, 'OPTIONS', '/line')).toBeNull();
  });

  test('mainnet opens skill listings and lines only', async () => {
    for (const path of ['/deposit', '/propose-category', '/gas', '/mint-gas', '/identity']) {
      const refused = chainRefusal(on, 'POST', path);
      expect(refused?.status).toBe(403);
      expect(await refused?.json()).toMatchObject({ rule: 'chain' });
    }
    expect(chainRefusal(on, 'POST', '/list-tool')).toBeNull();
    expect(chainRefusal(on, 'POST', '/line')).toBeNull();
  });

  test('mainnet with sends off refuses the open route with 503', async () => {
    const refused = chainRefusal(off, 'POST', '/list-tool');
    expect(refused?.status).toBe(503);
    expect(await refused?.json()).toMatchObject({ rule: 'mainnet-off' });
  });
});

test('dailyBudgetFor: the chain default, an override, and never above 5 TRUST on mainnet', () => {
  const testnet = sponsorChainFrom({});
  const mainnet = sponsorChainFrom({ SPONSOR_CHAIN_ID: '1155' });
  expect(dailyBudgetFor(testnet, null)).toBe(10n * 10n ** 18n);
  expect(dailyBudgetFor(testnet, 50n * 10n ** 18n)).toBe(50n * 10n ** 18n);
  expect(dailyBudgetFor(mainnet, null)).toBe(MAINNET_BUDGET_CEILING);
  expect(dailyBudgetFor(mainnet, 10n ** 18n)).toBe(10n ** 18n);
  expect(dailyBudgetFor(mainnet, MAINNET_BUDGET_CEILING)).toBe(MAINNET_BUDGET_CEILING);
  expect(() => dailyBudgetFor(mainnet, MAINNET_BUDGET_CEILING + 1n)).toThrow(/ADR 0228 caps it/);
});
