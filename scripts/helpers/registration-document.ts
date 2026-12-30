/** An ERC-8004 agent's registration document, read the way anyone could: `tokenURI`, then one GET.
 *
 *  The reads are `packages/protocol/src/registration-document.ts` since task 224 (ADR `0249`). This file keeps the
 *  path `scripts/verify/verify-cohort.ts` and `scripts/measure/agent-sieve.ts` import them from.
 */
export {decodeDataUri, fetchDocument, DOCUMENT_IPFS_GATEWAYS, ownerOf, tokenUri, type Fetch} from '../../packages/protocol/src/registration-document.ts';
