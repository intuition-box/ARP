/**
 * ARP's hosted content server (task 131, ADR `0196`): `GET /content/:atomId`, an info document and,
 * since task 149, `GET /stats`, its counts per UTC day (ADR `0204`). Nothing else.
 *
 * The content path is the one that signs a receipt for having served a skill (ADR `0080`), and the
 * sponsoring service pays for a declaration only against such a receipt. Until this file the only
 * server that signed one ran on the user's machine, so `arp_get_skill` and `arp_declare_used` failed
 * for everybody else. The hosted MCP endpoint cannot take the job: it holds no key and serves the
 * searches, and ADR `0161` keeps both properties. So this is a second process, with a different
 * shape:
 *
 * - **No MCP.** No tool runs here, so no search's words ever reach it; a request names an atom id,
 *   an agent address and a nonce, which the agent's declaration will make public anyway.
 * - **One key, read from a file, that signs receipts and nothing else.** `ARP_RECEIPT_KEY_FILE`
 *   only; a key in the environment is refused, like every ARP key (ADR `0116`).
 * - **Testnet 13579, and mainnet 1155 when a request says `chain=1155`** (task 197, ADR `0234`), the receipt free on
 *   both; answering its own public name and loopback, nothing else. The process still starts with `ARP_TARGET=testnet`.
 *
 * It imports `content.ts` and never `config.ts`, so none of the MCP server's settings or keys load.
 */
import { loopbackHosts, readKeyFile, refuseForeignRequest, serveFetch, type DailyCounts } from '@arp-protocol/core/node';
import type { TypedDataSigner } from '@arp-protocol/core';
import { privateKeyToAccount } from 'viem/accounts';

import deployment1155 from '../../../data/deployments/1155.json';
import deployment13579 from '../../../data/deployments/13579.json';
import { serveContentRequest } from './content.js';
import { isBareHostName } from './hosted.js';
import { contentCounts, countsResponse, flushOnExit, statsFile } from './stats.js';

export const CONTENT_CHAIN_ID = deployment13579.chain.chainId;
/**
 * The chains a receipt is signed for: testnet, the default, and mainnet 1155 by `?chain=1155`, for free (task 197,
 * ADR `0234`). The chain is in the request's and the receipt's EIP-712 domain, so neither verifies on the other.
 */
export const CONTENT_CHAINS = [CONTENT_CHAIN_ID, deployment1155.chain.chainId] as const;

/** The chain a request asks for, or null for one this server does not sign on. */
export function requestedChain(params: URLSearchParams): number | null {
  const asked = params.get('chain');
  if (asked === null || asked === '') return CONTENT_CHAIN_ID;
  const id = Number(asked);
  return (CONTENT_CHAINS as readonly number[]).includes(id) ? id : null;
}
const DEFAULT_PORT = 3003;

/** Variables that would hand this process another key or another chain. */
const REFUSED = ['ARP_RECEIPT_KEY', 'ARP_AGENT_PRIVATE_KEY'] as const;

type Env = Readonly<Record<string, string | undefined>>;

export type ContentServerConfig = { host: string; keyFile: string; port: number };

/** The settings, or why this environment may not start. Nothing is read from disk here. */
export function contentServerConfig(env: Env = process.env): ContentServerConfig | { refused: string } {
  for (const variable of REFUSED) {
    if ((env[variable] ?? '') !== '') return { refused: `the content server refuses ${variable}: its key comes from ARP_RECEIPT_KEY_FILE only` };
  }
  if (env['ARP_TARGET'] !== 'testnet') return { refused: 'the content server starts with ARP_TARGET=testnet, and signs for mainnet 1155 on ?chain=1155' };
  const host = (env['ARP_PUBLIC_HOST'] ?? '').trim().toLowerCase();
  if (!isBareHostName(host)) return { refused: 'ARP_PUBLIC_HOST must be a bare host name such as content.example.org' };
  const keyFile = (env['ARP_RECEIPT_KEY_FILE'] ?? '').trim();
  if (keyFile === '') return { refused: 'ARP_RECEIPT_KEY_FILE must name the receipt key file' };
  const port = Number(env['PORT'] ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return { refused: `PORT must be a TCP port, not ${env['PORT']}` };
  return { host, keyFile, port };
}

/** The receipt signer, from a key file holding 64 hex characters, with or without `0x`. */
export function signerFromFile(path: string): TypedDataSigner {
  const account = privateKeyToAccount(readKeyFile(path));
  return { address: account.address, signTypedData: (data) => account.signTypedData(data) };
}

export type ContentServerDeps = {
  host: string;
  port: number;
  signer: TypedDataSigner;
  serve?: typeof serveContentRequest;
  /** Receipts signed and requests refused, per UTC day, for `GET /stats` (ADR `0204`). */
  counts?: DailyCounts;
};

/** One request: its own host only, `GET` only, three routes. */
export async function contentServerFetch(request: Request, deps: ContentServerDeps): Promise<Response> {
  const refused = refuseForeignRequest(request, {
    hosts: [...loopbackHosts(deps.port), deps.host],
    origins: [],
  });
  if (refused !== null) return refused;
  if (request.method !== 'GET') {
    return Response.json({ error: 'this server answers GET /content/:atomId only' }, { status: 405, headers: { allow: 'GET' } });
  }
  const url = new URL(request.url);
  const content = /^\/content\/([^/]+)\/?$/.exec(url.pathname);
  if (content !== null) {
    const chain = requestedChain(url.searchParams);
    if (chain === null) return Response.json({ error: 'chain', reason: `receipts are signed for chains ${CONTENT_CHAINS.join(' and ')}` }, { status: 400 });
    const response = await (deps.serve ?? serveContentRequest)(content[1] ?? '', url.searchParams, chain, deps.signer);
    count(deps.counts, response);
    return response;
  }
  if (url.pathname === '/stats' && deps.counts !== undefined) return countsResponse('content', deps.counts, CONTENT_CHAIN_ID);
  if (url.pathname === '/') {
    return Response.json({
      name: 'ARP content server',
      content: { route: '/content/:atomId', signer: deps.signer.address, attests: 'access, never use' },
      chain: { id: CONTENT_CHAIN_ID, name: deployment13579.chain.name },
      chains: [
        { id: CONTENT_CHAIN_ID, name: deployment13579.chain.name },
        { id: deployment1155.chain.chainId, name: deployment1155.chain.name, ask: '?chain=1155', price: 'free' },
      ],
    });
  }
  return Response.json({ error: 'not found: this server answers GET /content/:atomId only' }, { status: 404 });
}

/** What one content request came to. Its status and whether a receipt rode with it, nothing else. */
function count(counts: DailyCounts | undefined, response: Response): void {
  if (counts === undefined) return;
  counts.add('requests');
  if (response.status >= 500) counts.add('failed');
  else if (response.status >= 400) counts.add('refused');
  else if (response.headers.has('x-arp-receipt')) counts.add('receipts_signed');
}

export async function main(env: Env = process.env): Promise<void> {
  const log = (line: string) => process.stderr.write(`${line}\n`);
  const config = contentServerConfig(env);
  if ('refused' in config) {
    log(config.refused);
    process.exit(1);
  }
  let signer: TypedDataSigner;
  try {
    signer = signerFromFile(config.keyFile);
  } catch (error) {
    // The reader's message names the path and the reason, never the file's content.
    log(error instanceof Error ? error.message : 'the receipt key file could not be read');
    process.exit(1);
  }
  const counts = contentCounts(statsFile(env));
  flushOnExit(counts);
  await serveFetch({ port: config.port, hostname: env['ARP_HOST'] ?? '127.0.0.1', maxBodyBytes: 1024 }, (request) =>
    contentServerFetch(request, { host: config.host, port: config.port, signer, counts }),
  );
  log(`ARP content server — ${config.host}, port ${config.port}, chains ${CONTENT_CHAINS.join(' and ')} (?chain=1155)`);
  log(`  receipts:   signed by ${signer.address} (ADR 0080: receipts only, it cannot move value)`);
  log(`  routes:     GET /content/:atomId, GET /stats, GET /. No MCP, no tool, no search.`);
  log(`  stats:      ${counts.kept === 'file' ? 'kept in a file' : 'in memory, lost on restart'} (ADR 0204)`);
}

if (import.meta.main) await main();
