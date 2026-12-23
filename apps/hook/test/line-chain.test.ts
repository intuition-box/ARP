import { describe, expect, test } from 'bun:test';

import mainnet from '../../../data/deployments/1155.json';
import testnet from '../../../data/deployments/13579.json';
import { DEFAULT_TARGET, lineChainFor, targetFrom } from '../src/line-chain.ts';
import { shareQuestionFor } from '../src/share-ask.ts';

describe('where a line is read and written (task 199, ADR 0236)', () => {
  test('defaults to mainnet 1155 since task 205 (ADR 0241), and reads its record with its hosted sponsor', () => {
    expect(DEFAULT_TARGET).toBe('mainnet');
    expect(targetFrom({})).toBe('mainnet');
    expect(targetFrom({ ARP_TARGET: ' ' })).toBe('mainnet');
    expect(lineChainFor({})).toEqual({
      target: 'mainnet',
      chainId: 1155,
      where: 'Intuition mainnet 1155',
      graphqlUrl: mainnet.chain.graphqlUrl,
      inContextOf: mainnet.arp.lines.inContextOf,
      payers: [mainnet.arp.sponsor],
      sponsorUrl: 'https://sponsor.arp.intuition.box',
    });
    expect(lineChainFor({ ARP_TARGET: 'mainnet' })).toEqual(lineChainFor({}));
  });

  test('reads 13579\'s own record with ARP_TARGET=testnet: its context, its payers, no hosted service', () => {
    expect(lineChainFor({ ARP_TARGET: 'testnet' })).toEqual({
      target: 'testnet',
      chainId: 13579,
      where: 'Intuition testnet 13579',
      graphqlUrl: testnet.chain.graphqlUrl,
      inContextOf: testnet.arp.endpointBinding.inContextOf,
      payers: [testnet.arp.deployer, testnet.arp.sponsor],
      sponsorUrl: null,
    });
  });

  test('refuses any other name', () => {
    expect(() => targetFrom({ ARP_TARGET: 'devnet' })).toThrow('ARP_TARGET must be one of mainnet, testnet, not "devnet"');
  });

  test('asks to share on the chain it would write on', () => {
    expect(shareQuestionFor({})).toContain('public line on Intuition mainnet?');
    expect(shareQuestionFor({ ARP_TARGET: 'testnet' })).toContain('public line on Intuition testnet?');
    // A name it cannot read is asked about as the default, mainnet since task 205.
    expect(shareQuestionFor({ ARP_TARGET: 'devnet' })).toContain('public line on Intuition mainnet?');
  });
});
