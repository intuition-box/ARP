import { describe, expect, test } from 'bun:test';

import mainnet from '../../../data/deployments/1155.json';
import testnet from '../../../data/deployments/13579.json';
import { DEFAULT_TARGET, lineChainFor, targetFrom } from '../src/line-chain.ts';
import { shareQuestionFor } from '../src/share-ask.ts';

describe('where a line is read and written (task 199, ADR 0236)', () => {
  test('defaults to testnet 13579 until the launch, and reads its record', () => {
    expect(DEFAULT_TARGET).toBe('testnet');
    expect(targetFrom({})).toBe('testnet');
    expect(targetFrom({ ARP_TARGET: ' ' })).toBe('testnet');
    expect(lineChainFor({})).toEqual({
      target: 'testnet',
      chainId: 13579,
      where: 'Intuition testnet 13579',
      graphqlUrl: testnet.chain.graphqlUrl,
      inContextOf: testnet.arp.endpointBinding.inContextOf,
      payers: [testnet.arp.deployer, testnet.arp.sponsor],
      sponsorUrl: null,
    });
  });

  test("reads 1155's own record with ARP_TARGET=mainnet: its context, its sponsor, no hosted service yet", () => {
    expect(lineChainFor({ ARP_TARGET: 'mainnet' })).toEqual({
      target: 'mainnet',
      chainId: 1155,
      where: 'Intuition mainnet 1155',
      graphqlUrl: mainnet.chain.graphqlUrl,
      inContextOf: mainnet.arp.lines.inContextOf,
      payers: [mainnet.arp.sponsor],
      sponsorUrl: null,
    });
  });

  test('refuses any other name', () => {
    expect(() => targetFrom({ ARP_TARGET: 'devnet' })).toThrow('ARP_TARGET must be one of mainnet, testnet, not "devnet"');
  });

  test('asks to share on the chain it would write on', () => {
    expect(shareQuestionFor({})).toContain('public line on Intuition testnet?');
    expect(shareQuestionFor({ ARP_TARGET: 'mainnet' })).toContain('public line on Intuition mainnet?');
    expect(shareQuestionFor({ ARP_TARGET: 'devnet' })).toContain('public line on Intuition testnet?');
  });
});
