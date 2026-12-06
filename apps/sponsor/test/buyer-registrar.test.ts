import { describe, expect, test } from 'bun:test';
import { decodeFunctionData, encodeAbiParameters, getAddress, keccak256, pad, stringToBytes, type Address, type Hex } from 'viem';

import { BUYER_REGISTRY_ABI, buyerRegistrar, type RegistrarChain } from '../src/buyer-registrar.ts';

/** Task 163, ADR `0214`: the service's two calls to ARP's own registry, and the id read from the mint's log. */
const REGISTRY = getAddress(`0x${'c1'.repeat(20)}`);
const SERVICE = getAddress(`0x${'5e'.repeat(20)}`);
const BUYER = getAddress(`0x${'b0'.repeat(20)}`);
const HASH = `0x${'aa'.repeat(32)}` as Hex;
const REGISTERED = keccak256(stringToBytes('Registered(uint256,string,address)'));
const TRANSFER = keccak256(stringToBytes('Transfer(address,address,uint256)'));

const registeredLog = (owner: Address, agentId: bigint, address: Address = REGISTRY) => ({
  address,
  topics: [REGISTERED, pad(`0x${agentId.toString(16)}`), pad(owner)] as Hex[],
  data: encodeAbiParameters([{ type: 'string' }], ['']),
});
const transferLog = { address: REGISTRY, topics: [TRANSFER, pad('0x00'), pad(SERVICE), pad('0x09')] as Hex[], data: '0x' as Hex };

function chain(receipt: Awaited<ReturnType<RegistrarChain['receipt']>>): RegistrarChain & { sent: { to: Address; data: Hex }[] } {
  const sent: { to: Address; data: Hex }[] = [];
  return { sent, send: async (to, data) => (sent.push({ to, data }), HASH), receipt: async () => receipt };
}

describe('buyerRegistrar', () => {
  test('sends register() to the registry and reads the id from the Registered log for this service', async () => {
    const c = chain({ status: 'success', logs: [transferLog, registeredLog(BUYER, 4n), registeredLog(SERVICE, 4n, BUYER), registeredLog(SERVICE, 9n)] });
    const registrar = buyerRegistrar({ chainId: 13579, registry: REGISTRY, from: SERVICE, chain: c });
    expect(registrar.registry).toBe(`eip155:13579:${REGISTRY}`);
    expect(await registrar.register()).toEqual({ status: 'success', hash: HASH, agentId: 9n });
    expect(c.sent).toHaveLength(1);
    expect(c.sent[0]?.to).toBe(REGISTRY);
    expect(decodeFunctionData({ abi: BUYER_REGISTRY_ABI, data: c.sent[0]?.data ?? '0x' }).functionName).toBe('register');
  });

  test('a mint with no log for this service, a revert and a missing receipt carry no id', async () => {
    const at = (receipt: Awaited<ReturnType<RegistrarChain['receipt']>>) =>
      buyerRegistrar({ chainId: 13579, registry: REGISTRY, from: SERVICE, chain: chain(receipt) }).register();
    expect(await at({ status: 'success', logs: [transferLog] })).toEqual({ status: 'unconfirmed', hash: HASH });
    expect(await at({ status: 'reverted', logs: [] })).toEqual({ status: 'reverted', hash: HASH });
    expect(await at(null)).toEqual({ status: 'unconfirmed', hash: HASH });
  });

  test('transfers from the service to the buyer, and says how it went', async () => {
    const c = chain({ status: 'success', logs: [] });
    const registrar = buyerRegistrar({ chainId: 13579, registry: REGISTRY, from: SERVICE, chain: c });
    expect(await registrar.transfer(9n, BUYER)).toEqual({ hash: HASH, status: 'success' });
    const { functionName, args } = decodeFunctionData({ abi: BUYER_REGISTRY_ABI, data: c.sent[0]?.data ?? '0x' });
    expect(functionName).toBe('transferFrom');
    expect(args).toEqual([SERVICE, BUYER, 9n]);
    const late = buyerRegistrar({ chainId: 13579, registry: REGISTRY, from: SERVICE, chain: chain(null) });
    expect(await late.transfer(9n, BUYER)).toEqual({ hash: HASH, status: 'unconfirmed' });
  });
});
