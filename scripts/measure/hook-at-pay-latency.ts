/** How long the packaged hook takes on a `PreToolUse` of the x402 rows (task 157, ADR `0209`), with a cached feed.
 *
 *      bun run --cwd apps/cli build && bun run --cwd apps/cli packages
 *      bun run scripts/measure/hook-at-pay-latency.ts
 *      bun run scripts/measure/hook-at-pay-latency.ts --json data/measurements/hook-at-pay-latency-<date>.json
 *
 * Runs `node packaging/claude/arp/bin/hook.js` as Claude Code does, one process per call, against a temporary
 * `ARP_HOME` whose feed copy is the committed snapshot (`apps/web/public/feeds/x402-outcomes.json`), written fresh
 * before each run so no request is made. Times the whole process, Node's start included. No network, no chain.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..');
const HOOK = join(ROOT, 'packaging', 'claude', 'arp', 'bin', 'hook.js');
const FEED = readFileSync(join(ROOT, 'apps', 'web', 'public', 'feeds', 'x402-outcomes.json'), 'utf8');
const MATCHED = 'https://api.onesource.io/api/chain/block-number';
const RUNS = 25;

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

const home = mkdtempSync(join(tmpdir(), 'arp-at-pay-latency-'));

function once(input: Record<string, unknown>, args: string[]): { ms: number; answered: boolean } {
  writeFileSync(
    join(home, 'x402-feed.json'),
    JSON.stringify({ url: 'https://arp.intuition.box/feeds/x402-outcomes.json', fetchedAt: Date.now(), etag: null, lastModified: null, body: FEED }),
  );
  const payload = JSON.stringify({ session_id: 's', cwd: home, hook_event_name: 'PreToolUse', tool_name: 'mcp__x__q', tool_input: input });
  const started = performance.now();
  const run = Bun.spawnSync(['node', HOOK, ...args], {
    stdin: new TextEncoder().encode(payload),
    env: { ...process.env, HOME: home, ARP_HOME: home, ARP_X402: '', ARP_X402_FEED: '' },
  });
  return { ms: performance.now() - started, answered: run.stdout.toString().includes('additionalContext') };
}

const cases: { name: string; input: Record<string, unknown>; args: string[] }[] = [
  { name: 'no flag, an MCP call (the install path, which answers nothing)', input: { url: MATCHED }, args: [] },
  { name: '--at-pay, no URL in the arguments', input: { q: 'x' }, args: ['--at-pay'] },
  { name: '--at-pay, a URL the feed holds, cached feed', input: { url: MATCHED }, args: ['--at-pay'] },
];

const results = cases.map(({ name, input, args }) => {
  const runs = Array.from({ length: RUNS }, () => once(input, args));
  const sorted = runs.map((run) => run.ms).sort((a, b) => a - b);
  const round = (ms: number) => Math.round(ms * 10) / 10;
  return {
    name,
    runs: RUNS,
    medianMs: round(sorted[Math.floor(RUNS / 2)] ?? 0),
    minMs: round(sorted[0] ?? 0),
    maxMs: round(sorted[RUNS - 1] ?? 0),
    answered: runs.every((run) => run.answered),
  };
});
rmSync(home, { recursive: true, force: true });

const out = { measuredAt: new Date().toISOString(), node: Bun.spawnSync(['node', '--version']).stdout.toString().trim(), platform: process.platform, results };
for (const row of results) console.log(`${row.name}: median ${row.medianMs} ms (min ${row.minMs}, max ${row.maxMs}, ${row.runs} runs), answered ${row.answered}`);
const json = arg('json');
if (json !== undefined) writeFileSync(json, `${JSON.stringify(out, null, 2)}\n`);
