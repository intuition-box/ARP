/** Where the treasury key comes from, and the one chain this service runs on.
 *
 *  **A 0600 file, never the key itself in an environment variable** (ADR `0089` §3, task 37c). The
 *  environment names the file; the file holds the key. An environment is inherited by every child
 *  process and printed by every crash reporter that dumps it; a file readable by its owner alone is
 *  not. The policy is the one every ARP key file follows, `readKeyFile` in `@arp-protocol/core/node`
 *  (ADR `0116`): the mode is checked before the file is read, so a key left world-readable is
 *  refused without ever being loaded, and the error never includes the file's content.
 */
export { KeyFileError, readKeyFile } from '@arp-protocol/core/node';

/**
 * Intuition testnet, where every route runs (ADR `0092` item 1, ADR `0094`). Since task 192 the service may also run
 * on mainnet 1155, where only `chain-config.ts`'s `MAINNET_ROUTES` are open (ADR `0228`, ADR `0230`); a route that
 * compares its chain with this constant is a testnet-only route.
 */
export const SPONSOR_CHAIN_ID = 13579;

export { assertSponsorChain } from './chain-config.ts';
