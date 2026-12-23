/**
 * Does every MultiVault function ARP calls exist in the implementation deployed today? (task 190)
 *
 *   bun scripts/measure/multivault-abi.ts
 *
 * Read-only: for each chain, the EIP-1967 implementation slot of the MultiVault proxy, that
 * implementation's bytecode, and a search of it for each function selector of the two ABIs ARP
 * encodes with (`packages/protocol/src/declare/multivault.ts`, `apps/web/src/lib/abi/multi-vault.ts`).
 * A selector absent from the bytecode is a call that reverts with empty data, which is how
 * `previewTripleCreate(bytes32,uint256)` failed after MultiVault v1.1.0 replaced it.
 *
 * Searching the bytecode for the four bytes can only err one way: a selector found by accident in
 * other bytes. A selector reported missing is missing.
 */
import { createPublicClient, http, toFunctionSelector, type AbiFunction, type Hex } from 'viem';

import { multiVaultDeclareAbi } from '../../packages/protocol/src/declare/multivault.js';
import { multiVaultAbi } from '../../apps/web/src/lib/abi/multi-vault.js';
import mainnet from '../../data/deployments/1155.json';
import testnet from '../../data/deployments/13579.json';

const IMPLEMENTATION_SLOT: Hex = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

const fragments = new Map<string, AbiFunction>();
for (const fragment of [...multiVaultDeclareAbi, ...multiVaultAbi]) {
  if (fragment.type === 'function') fragments.set(toFunctionSelector(fragment), fragment);
}

for (const deployment of [testnet, mainnet]) {
  const client = createPublicClient({ transport: http(deployment.chain.rpcUrl) });
  const proxy = deployment.intuition.multiVault as Hex; // a checksummed address in the deployment record
  const slot = await client.getStorageAt({ address: proxy, slot: IMPLEMENTATION_SLOT });
  const implementation = `0x${(slot ?? '0x').slice(-40)}` as Hex; // the slot holds the address right-aligned
  const code = (await client.getCode({ address: implementation })) ?? '0x';
  const missing = [...fragments].filter(([selector]) => !code.includes(selector.slice(2)));
  console.log(`${deployment.chain.name} ${deployment.chain.chainId} — ${new Date().toISOString().slice(0, 10)}`);
  console.log(`  implementation ${implementation}, ${(code.length - 2) / 2} bytes`);
  console.log(`  ${fragments.size - missing.length} of ${fragments.size} functions present`);
  for (const [selector, fragment] of missing) {
    console.log(`  MISSING ${selector} ${fragment.name}(${fragment.inputs.map((input) => input.type).join(',')})`);
  }
  console.log('');
}
