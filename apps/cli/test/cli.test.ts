import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, test } from 'bun:test';

import pkg from '../package.json';

/**
 * The built binary, as a runtime launches it. Under Bun here; `bun run check:node` runs the packed
 * tarball under Node with no Bun on PATH, which is the gate for the claim this package exists for.
 */
const CLI = join(import.meta.dir, '..', 'dist', 'cli.js');

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'arp-cli-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function arp(args: string[], stdin = '', env: Record<string, string> = {}) {
  const { ARP_SESSION_LOG: _unset, ...base } = process.env;
  const proc = Bun.spawnSync(['bun', CLI, ...args], {
    cwd: dir,
    stdin: new TextEncoder().encode(stdin),
    env: { ...base, HOME: dir, ...env },
  });
  return { code: proc.exitCode, out: proc.stdout.toString(), err: proc.stderr.toString() };
}

test('--help prints the usage and exits 0', () => {
  const { code, out } = arp(['--help']);
  expect(code).toBe(0);
  expect(out).toContain('arp mcp');
  expect(out).toContain('arp hook');
  expect(out).not.toContain('arp node');
});

test('--version prints the package version', () => {
  expect(arp(['--version']).out.trim()).toBe(pkg.version);
});

test("the MCP server's serverInfo.version is the package version, inlined at build (task 137)", () => {
  const request = { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } };
  const { out } = arp(['mcp'], `${JSON.stringify(request)}\n`, { ARP_TARGET: 'testnet' });
  const line = out.split('\n').find((text) => text.startsWith('{'));
  // The server's own JSON-RPC answer; the test reads the one field it is about.
  const answer = JSON.parse(line ?? '{}') as { result?: { serverInfo?: unknown } };
  expect(answer.result?.serverInfo).toEqual({ name: 'ARP', version: pkg.version });
});

test('an unknown command exits 2 with the usage on stderr', () => {
  const { code, err } = arp(['nope']);
  expect(code).toBe(2);
  expect(err).toContain("unknown command 'nope'");
});

test('hook reads one payload and writes one line in the project', () => {
  const { code } = arp(
    ['hook'],
    JSON.stringify({ tool_name: 'mcp__x__y', tool_use_id: 't1', tool_response: 'ok', cwd: dir }),
  );
  expect(code).toBe(0);
  const log = join(dir, '.arp', 'session.jsonl');
  expect(existsSync(log)).toBe(true);
  expect(readFileSync(log, 'utf8')).toContain('"call":"t1"');
});

test('share on a home it cannot write says so in a sentence, not a stack', () => {
  const file = join(dir, 'a-file');
  writeFileSync(file, '');
  // Under a file, not a read-only folder: root writes through those, and this suite may run as root.
  const { code, err } = arp(['share', 'on'], '', { ARP_HOME: join(file, 'arp') });
  expect(code).toBe(5);
  expect(err.startsWith('arp share: ')).toBe(true);
  expect(err).not.toContain('\n    at ');
});

test('mcp speaks stdio by default', () => {
  const { out } = arp(
    ['mcp'],
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`,
    { ARP_NO_RECEIPTS: '1' },
  );
  expect(out).toContain('"name":"ARP"');
});

test('the packaged hook imports no dependency, as it has to start with none installed', () => {
  const hook = readFileSync(join(import.meta.dir, '..', '..', '..', 'packaging', 'claude', 'arp', 'bin', 'hook.js'), 'utf8');
  const imported = [...hook.matchAll(/^import .* from "([^"]+)";?$/gm)].map((match) => match[1] ?? '');
  expect(imported.filter((name) => !name.startsWith('node:'))).toEqual([]);
});

const PLUGIN = join(import.meta.dir, '..', '..', '..', 'packaging', 'claude', 'arp');

test('the plugin carries the CLI: one file, no dependency imported at load, and no npx in its launch', () => {
  const cli = readFileSync(join(PLUGIN, 'bin', 'arp.js'), 'utf8');
  const imported = [...cli.matchAll(/^import [^;]*? from "([^"]+)";?$/gm)].map((match) => match[1] ?? '');
  expect(imported.length).toBeGreaterThan(0);
  expect(imported.filter((name) => !name.startsWith('node:'))).toEqual([]);
  const mcp = JSON.parse(readFileSync(join(PLUGIN, '.mcp.json'), 'utf8')).mcpServers.arp;
  expect(mcp.command).toBe('node');
  expect(mcp.args).toEqual(['${CLAUDE_PLUGIN_ROOT}/bin/arp.js', 'mcp']);
  expect(mcp.env.ARP_PROJECT_DIR).toBeUndefined();
});

test("the plugin's commands run only when a person types them, and name their exact command line", () => {
  for (const name of ['share', 'share-on', 'share-off', 'share-send', 'line']) {
    const text = readFileSync(join(PLUGIN, 'commands', `${name}.md`), 'utf8');
    expect(text).toContain('disable-model-invocation: true');
    const run = /^!`(.+)`$/m.exec(text)?.[1] ?? '';
    expect(run.startsWith('node "${CLAUDE_PLUGIN_ROOT}/bin/arp.js" ')).toBe(true);
    // Only `line` takes words, so a turn of `share` cannot be used to reach `share send`.
    if (name !== 'line') expect(text).toContain(`allowed-tools: Bash(${run})`);
  }
  expect(readFileSync(join(PLUGIN, 'commands', 'share-send.md'), 'utf8')).toContain('" share send`');
});

test('the skill shipped beside the server sends the agent to its tools and holds no query to run itself (task 113)', () => {
  const GEMINI = join(import.meta.dir, '..', '..', '..', 'packaging', 'gemini', 'arp');
  const published = readFileSync(join(import.meta.dir, '..', '..', '..', 'skills', 'arp', 'SKILL.md'), 'utf8');
  for (const text of [readFileSync(join(PLUGIN, 'skills', 'arp', 'SKILL.md'), 'utf8'), readFileSync(join(GEMINI, 'ARP.md'), 'utf8')]) {
    expect(text).toMatch(/^---\nname: arp\n/);
    expect(text).not.toContain('```graphql');
    expect(text).not.toMatch(/\bquery\s*\(|triples\s*\(|atoms\s*\(/);
    expect(text).not.toContain('intuition.sh/v1/graphql');
    expect(text).not.toContain('rpc.intuition.systems');
    for (const tool of ['arp_pulse', 'arp_tool_reputation', 'arp_agent_endpoints']) expect(text).toContain(tool);
    expect(text).toContain('Never query');
  }
  // The skill published for an agent with nothing installed keeps the raw procedure (ADR `0052`).
  expect(published).toContain('```graphql');
});

test('packaging/ is what `bun run packages` writes from this build: nothing stale is committed', () => {
  const proc = Bun.spawnSync([
    'bun',
    join(import.meta.dir, '..', 'scripts', 'packages.ts'),
    '--check',
  ]);
  expect(proc.stderr.toString()).toBe('');
  expect(proc.exitCode).toBe(0);
});

test('--help after a command prints the usage and starts nothing', () => {
  for (const command of ['mcp', 'backfill', 'node', 'hook', 'init', 'uninstall', 'line', 'share']) {
    const { code, out } = arp([command, '--help'], '', { ARP_HOME: join(dir, '.arp') });
    expect(code).toBe(0);
    expect(out).toContain('usage');
  }
  expect(existsSync(join(dir, '.arp'))).toBe(false);
});

test('line makes no agent key when the sponsor does not answer', () => {
  const { code, err } = arp(['line', '--tool', 'https://github.com/a/b', '--outcome', 'failed'], '', {
    ARP_HOME: join(dir, '.arp'),
    ARP_SPONSOR: 'http://127.0.0.1:9',
    ARP_TARGET: 'testnet',
  });
  expect(code).toBe(1);
  expect(err).toContain('did not answer');
  expect(existsSync(join(dir, '.arp', 'agent-key'))).toBe(false);
});

test('line --x402 fills the line from a paid call this machine kept, and says what it lacks (task 154)', () => {
  const tx = `0x${'ab'.repeat(32)}`;
  const env = { ARP_HOME: join(dir, '.arp'), ARP_SPONSOR: 'http://127.0.0.1:9', ARP_TARGET: 'testnet' };
  const none = arp(['line', '--x402', tx], '', env);
  expect(none.code).toBe(2);
  expect(none.err).toContain('no paid call with transaction');
  mkdirSync(join(dir, '.arp'), { recursive: true });
  const row = {
    at: '2026-12-05T10:00:00.000Z',
    session: 's1',
    call: 'c1',
    via: 'bash',
    tool: 'Bash',
    endpoint: null,
    outcome: 'paid_worked',
    startedAt: 1_780_000_000,
    settlement: { network: 'eip155:8453', transaction: tx, payer: null },
    offers: [],
    terms: null,
    termsMissing: 'no 402 was seen in this call or the one before it',
  };
  writeFileSync(join(dir, '.arp', 'x402-calls.jsonl'), `${JSON.stringify(row)}\n`);
  const noUrl = arp(['line', '--x402', tx], '', env);
  expect(noUrl.code).toBe(2);
  expect(noUrl.err).toContain('--tool');
  expect(existsSync(join(dir, '.arp', 'agent-key'))).toBe(false);
});

test('address prints the agent address, the same each time, and never the key (task 154)', () => {
  const env = { ARP_HOME: join(dir, '.arp') };
  const first = arp(['address'], '', env);
  expect(first.code).toBe(0);
  expect(first.out.trim()).toMatch(/^0x[0-9a-fA-F]{40}$/);
  expect(arp(['address'], '', env).out).toBe(first.out);
  const key = readFileSync(join(dir, '.arp', 'agent-key'), 'utf8').trim();
  expect(first.out).not.toContain(key.slice(2, 20));
});

test("the sponsoring service's default is fixed when the bundle is built, never read at run time (task 105)", () => {
  const chunks = join(import.meta.dir, '..', 'dist', 'chunks');
  const bundle = [CLI, ...readdirSync(chunks).map((file) => join(chunks, file))]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  expect(bundle).not.toContain('ARP_SPONSOR_DEFAULT');
  // `config.sponsorDefault`, else the loopback (ADR `0175`).
  const expected = pkg.config.sponsorDefault || 'http://127.0.0.1:3200';
  expect(bundle).toContain(`SPONSOR_DEFAULT = ${JSON.stringify(expected)}`);
});

test("the content server's default is fixed when the bundle is built, like the sponsor's (task 131)", () => {
  const chunks = join(import.meta.dir, '..', 'dist', 'chunks');
  const bundle = [CLI, ...readdirSync(chunks).map((file) => join(chunks, file))]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  expect(bundle).not.toContain('ARP_CONTENT_DEFAULT');
  const expected = pkg.config.contentDefault || 'http://127.0.0.1:3002';
  expect(bundle).toContain(`CONTENT_DEFAULT = ${JSON.stringify(expected)}`);
});
