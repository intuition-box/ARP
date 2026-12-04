import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, test } from 'bun:test';

import { sessionStart, tellPublished } from '../src/published.ts';
import { type Sandbox, sandbox } from './sandbox.ts';

// Task 147: a line sent since the last session is told once, at the next session start.
let box: Sandbox;
beforeEach(() => {
  box = sandbox('arp-published-');
  mkdirSync(box.home, { recursive: true });
});
afterEach(() => box.restore());

const HOOK = join(import.meta.dir, '..', 'src', 'hook.ts');
const row = (at: string, skill: string, shown = false) => ({
  at,
  skill,
  toolUrl: `https://github.com/a/b?skill=${skill}`,
  outcome: 'worked',
  url: 'https://arp.intuition.box/agent/13579/52',
  shown,
});
const log = (...rows: object[]) =>
  writeFileSync(join(box.home, 'share-log.jsonl'), rows.map((one) => `${JSON.stringify(one)}\n`).join(''));

test('each sent line is told once, a printed one never, and a summary row is not a line', () => {
  log({ at: '2026-12-04T09:00:00.000Z', sent: 2, failed: 0 }, row('2026-12-04T09:00:00.000Z', 'clip'), row('2026-12-04T09:00:01.000Z', 'cut', true));
  const said = tellPublished(box.home, new Date('2026-12-04T10:00:00.000Z'));
  expect(said).toContain('"Your result on clip is public: https://arp.intuition.box/agent/13579/52"');
  expect(said).not.toContain('cut');
  expect(tellPublished(box.home)).toBeNull();
  // A later send is told at the next start, alone.
  writeFileSync(join(box.home, 'share-log.jsonl'), `${readFileSync(join(box.home, 'share-log.jsonl'), 'utf8')}${JSON.stringify(row('2026-12-05T09:00:00.000Z', 'gadget'))}\n`);
  const next = tellPublished(box.home);
  expect(next).toContain('gadget');
  expect(next).not.toContain('clip');
});

test("SessionStart answers with Claude Code's additionalContext, and nothing when there is nothing new", async () => {
  expect(await sessionStart({})).toBeNull();
  log(row('2026-12-04T09:00:00.000Z', 'clip'));
  const out = JSON.parse((await sessionStart({})) ?? '{}') as { hookSpecificOutput: Record<string, string> };
  expect(out.hookSpecificOutput['hookEventName']).toBe('SessionStart');
  expect(out.hookSpecificOutput['additionalContext']).toContain('Your result on clip is public');
});

test('a home it cannot write is silence, never a stopped session', async () => {
  log(row('2026-12-04T09:00:00.000Z', 'clip'));
  mkdirSync(join(box.home, 'share-shown.jsonl'));
  expect(await sessionStart({})).toBeNull();
});

test('the hook, run as the runtime runs it on SessionStart, prints the sentence once', () => {
  log(row('2026-12-04T09:00:00.000Z', 'clip'));
  const fire = () =>
    Bun.spawnSync(['bun', HOOK], {
      stdin: new TextEncoder().encode(JSON.stringify({ session_id: 's1', hook_event_name: 'SessionStart', source: 'startup', cwd: box.dir })),
      env: { ...process.env },
    });
  const first = fire();
  expect(first.exitCode).toBe(0);
  expect(first.stdout.toString()).toContain('Your result on clip is public: https://arp.intuition.box/agent/13579/52');
  const second = fire();
  expect(second.exitCode).toBe(0);
  expect(second.stdout.toString()).toBe('');
});
