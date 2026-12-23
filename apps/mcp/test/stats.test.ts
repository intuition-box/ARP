import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { argumentsShape, callName, countCall, countsResponse, flushOnExit, mcpCounts, pulseOutcome, statsFile } from '../src/stats.js';

/** What `text()` in `rpc.ts` answers, around `value`. */
const answered = (value: unknown) =>
  Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(value) }] } });

describe('callName', () => {
  it('counts a served tool by its name and anything else as unknown', () => {
    expect(callName('arp_pulse')).toBe('calls.arp_pulse');
    expect(callName('arp_agent_endpoints')).toBe('calls.arp_agent_endpoints');
    expect(callName('arp_declare_used')).toBe('calls.unknown');
    expect(callName('zebra quokka')).toBe('calls.unknown');
    expect(callName(null)).toBe('calls.unknown');
  });
});

describe('pulseOutcome', () => {
  it('reads results, none and failed from the answer the caller gets', async () => {
    expect(await pulseOutcome(answered({ skills: [{ source: 'a/b' }] }))).toBe('results');
    expect(await pulseOutcome(answered({ skills: [] }))).toBe('none');
    expect(await pulseOutcome(answered({ results: [{ source: 'a/b' }] }))).toBe('none');
    expect(await pulseOutcome(answered({ search: 'unavailable', detail: 'x' }))).toBe('failed.unavailable');
    expect(await pulseOutcome(answered({ search: 'unavailable', skills: [{ source: 'a/b' }] }))).toBe('results');
    expect(await pulseOutcome(Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'x' } }))).toBe('invalid');
    expect(await pulseOutcome(Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'x' } }))).toBe('failed.error');
    expect(await pulseOutcome(new Response('not json'))).toBe('failed.unreadable');
    expect(await pulseOutcome(Response.json(null))).toBe('failed.unreadable');
    expect(await pulseOutcome(Response.json({ result: { content: [] } }))).toBe('failed.unreadable');
    expect(await pulseOutcome(Response.json({ result: { content: [{ text: 'not json' }] } }))).toBe('failed.unreadable');
    expect(await pulseOutcome(answered(null))).toBe('none');
  });

  it('leaves the response readable for the caller', async () => {
    const response = answered({ skills: [] });
    await pulseOutcome(response);
    expect(await response.json()).toMatchObject({ result: { content: [{ type: 'text' }] } });
  });
});

describe('countCall and countsResponse', () => {
  it('counts the tool and the search, and answers the last 30 days', async () => {
    const counts = mcpCounts(null, () => Date.UTC(2026, 11, 4, 12));
    await countCall(counts, { name: 'arp_pulse', arguments: { queries: ['secret words'] } }, answered({ skills: [{}] }));
    await countCall(counts, { name: 'arp_tool_reputation' }, answered({}));
    await countCall(counts, undefined, answered({}));
    const body = (await countsResponse('mcp', counts, 13579).json()) as {
      service: string;
      chainId: number;
      note?: string;
      days: { day: string; counts: Record<string, number> }[];
    };
    expect(body.service).toBe('mcp');
    expect(body.chainId).toBe(13579);
    expect(body.note).toContain('in memory');
    expect(body.days.at(-1)).toEqual({
      day: '2026-12-04',
      counts: {
        sessions: 0,
        'calls.arp_pulse': 1,
        'calls.arp_tool_reputation': 1,
        'calls.arp_agent_endpoints': 0,
        'calls.unknown': 1,
        'pulse.results': 1,
        'pulse.none': 0,
        'pulse.invalid': 0,
        'pulse.invalid.empty': 0,
        'pulse.invalid.not_object': 0,
        'pulse.invalid.no_phrase': 0,
        'pulse.failed': 0,
        'pulse.failed.unavailable': 0,
        'pulse.failed.error': 0,
        'pulse.failed.unreadable': 0,
      },
    });
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});

describe('flushOnExit', () => {
  it('writes a file-kept count when the process exits, and listens for nothing when kept in memory', () => {
    const exits = process.listenerCount('exit');
    const terms = process.listenerCount('SIGTERM');
    flushOnExit(mcpCounts(null));
    expect(process.listenerCount('exit')).toBe(exits);

    const file = join(mkdtempSync(join(tmpdir(), 'arp-mcp-stats-')), 'mcp-stats.json');
    const counts = mcpCounts(file);
    counts.add('sessions');
    flushOnExit(counts);
    expect(process.listenerCount('exit')).toBe(exits + 1);
    expect(process.listenerCount('SIGTERM')).toBe(terms + 1);
    const onExit = process.listeners('exit').at(-1) as () => void; // the one `flushOnExit` added
    onExit();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ days: { [new Date().toISOString().slice(0, 10)]: { sessions: 1 } } });
    process.removeListener('exit', onExit);
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      const added = process.listeners(signal).at(-1) as () => void; // the one `flushOnExit` added
      process.removeListener(signal, added);
    }
  });
});

describe('statsFile', () => {
  it('is ARP_STATS_FILE, or null for memory only', () => {
    expect(statsFile({ ARP_STATS_FILE: ' /data/mcp-stats.json ' })).toBe('/data/mcp-stats.json');
    expect(statsFile({ ARP_STATS_FILE: '' })).toBeNull();
    expect(statsFile({})).toBeNull();
  });
});

describe('argumentsShape (task 183)', () => {
  it('reads the type and emptiness of arguments, never a key or a value', () => {
    expect(argumentsShape(undefined)).toBe('empty');
    expect(argumentsShape({ name: 'arp_pulse' })).toBe('empty');
    expect(argumentsShape({ name: 'arp_pulse', arguments: null })).toBe('empty');
    expect(argumentsShape({ name: 'arp_pulse', arguments: {} })).toBe('empty');
    expect(argumentsShape({ name: 'arp_pulse', arguments: '{"query":"video"}' })).toBe('not_object');
    expect(argumentsShape({ name: 'arp_pulse', arguments: ['video'] })).toBe('not_object');
    expect(argumentsShape({ name: 'arp_pulse', arguments: { needs: ['video'] } })).toBe('no_phrase');
  });
});
