/**
 * What the hosted servers count, per UTC day, for `GET /stats` (task 149, ADR `0204`).
 *
 * The hosted MCP endpoint counts sessions opened, calls per tool and whether an `arp_pulse` search
 * found something; the content server counts the receipts it signed and the requests it refused. Only a
 * hosted process counts (`ARP_HOSTED=1`, or the content server, which is hosted by construction): a
 * server a person runs on their own machine counts nothing.
 *
 * Every name below is a constant of this file. A tool name a caller sent is counted only when it is one
 * of the served tools, and as `unknown` otherwise, so the text of a call never becomes a name; no
 * argument, query word, address, IP, user agent or session id is read for counting (ADR `0161`, `0155`).
 */
import { DailyCounts, STATS_DAYS, statsResponse } from '@arp-protocol/core/node';

export const COUNTED_TOOLS = ['arp_pulse', 'arp_tool_reputation', 'arp_agent_endpoints'] as const;

/**
 * What an `arp_pulse` call came to: skills to show, a search that found nothing, a call with nothing to search
 * for (`invalid`, refused with -32602, which a directory's tool check sends as often as an agent does), or a
 * search that did not run.
 */
export type PulseOutcome = 'results' | 'none' | 'invalid' | 'failed';

export const MCP_COUNT_NAMES = [
  'sessions',
  ...COUNTED_TOOLS.map((tool) => `calls.${tool}`),
  'calls.unknown',
  'pulse.results',
  'pulse.none',
  'pulse.invalid',
  'pulse.failed',
] as const;

export const CONTENT_COUNT_NAMES = ['requests', 'receipts_signed', 'refused', 'failed'] as const;

const MCP_NAMES: ReadonlySet<string> = new Set(MCP_COUNT_NAMES);
const CONTENT_NAMES: ReadonlySet<string> = new Set(CONTENT_COUNT_NAMES);

export function mcpCounts(file: string | null, now?: () => number): DailyCounts {
  return new DailyCounts({ isName: (name) => MCP_NAMES.has(name), names: MCP_COUNT_NAMES, file, ...(now ? { now } : {}) });
}

export function contentCounts(file: string | null, now?: () => number): DailyCounts {
  return new DailyCounts({ isName: (name) => CONTENT_NAMES.has(name), names: CONTENT_COUNT_NAMES, file, ...(now ? { now } : {}) });
}

/** The count a `tools/call` adds to: the tool's own when it is a counted one, `calls.unknown` for any other name. */
export function callName(tool: string | null): string {
  return tool !== null && (COUNTED_TOOLS as readonly string[]).includes(tool) ? `calls.${tool}` : 'calls.unknown';
}

/**
 * An `arp_pulse` answer, read from the response the caller gets: an invalid-params error is `invalid`, any other
 * JSON-RPC error or a search that did not run is `failed`, a non-empty `skills` is `results`, anything else
 * `none`. Only the shape is read. It read `results` until task 174, a field the answer never had, so every
 * search that found skills was counted `none`.
 */
export async function pulseOutcome(response: Response): Promise<PulseOutcome> {
  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    return 'failed';
  }
  const envelope = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const result = envelope['result'];
  const error = envelope['error'];
  if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === -32602) return 'invalid';
  if (error !== undefined || typeof result !== 'object' || result === null) return 'failed';
  const content = (result as { content?: unknown }).content;
  const first = Array.isArray(content) ? (content[0] as { text?: unknown } | undefined) : undefined;
  if (typeof first?.text !== 'string') return 'failed';
  let answer: unknown;
  try {
    answer = JSON.parse(first.text);
  } catch {
    return 'failed';
  }
  const fields = typeof answer === 'object' && answer !== null ? (answer as Record<string, unknown>) : {};
  const skills = fields['skills'];
  if (Array.isArray(skills) && skills.length > 0) return 'results';
  return fields['search'] === 'unavailable' ? 'failed' : 'none';
}

/** `GET /stats` for a hosted server: the last {@link STATS_DAYS} UTC days, and what the counts can and cannot say. */
export function countsResponse(service: 'mcp' | 'content', counts: DailyCounts, chainId: number): Response {
  return statsResponse({
    service,
    chainId,
    at: new Date().toISOString(),
    since: counts.since,
    kept: counts.kept,
    days: counts.rows(STATS_DAYS),
    holds:
      'counts per UTC day only: no argument, search word, address, IP, user agent or session id is read for them (ADR 0204)',
    ...(counts.kept === 'memory' ? { note: 'kept in memory: a restart starts the counts again from `since`' } : {}),
  });
}

/** Count one `tools/call`: its tool, and for `arp_pulse` what the search came to. */
export async function countCall(counts: DailyCounts, params: Record<string, unknown> | undefined, response: Response): Promise<void> {
  const tool = typeof params?.['name'] === 'string' ? params['name'] : null;
  counts.add(callName(tool));
  if (tool === 'arp_pulse') counts.add(`pulse.${await pulseOutcome(response)}`);
}

/**
 * Write the counts when the process ends. A container is stopped with SIGTERM, which ends a process
 * without its `exit` handlers unless something listens, so the signal is turned into an exit.
 */
export function flushOnExit(counts: DailyCounts): void {
  if (counts.kept === 'memory') return;
  process.once('exit', () => counts.flush());
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => process.exit(0));
}

/** `ARP_STATS_FILE`: where a hosted server keeps its counts across restarts, or `null` for memory only. */
export function statsFile(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const file = (env['ARP_STATS_FILE'] ?? '').trim();
  return file === '' ? null : file;
}
