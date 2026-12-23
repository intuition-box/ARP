import { expect, test } from 'bun:test';

import { auditRefOf, FRESH_FOR_MS, MAX_ENTRIES_PER_DAY, skillAudits } from '../src/audits.ts';
import type { Store } from '../src/refresh.ts';
import { handle, type Env } from '../src/service.ts';
import type { Fetch } from '../src/sources.ts';

// Task 193: skills.sh's audits, asked on demand for the skill page and cached.
function memoryStore(): Store & { writes: number; data: Map<string, string> } {
  const data = new Map<string, string>();
  const store = {
    writes: 0,
    data,
    async get(key: string) {
      const value = data.get(key);
      return value === undefined ? null : (JSON.parse(value) as unknown);
    },
    async put(key: string, value: string) {
      store.writes += 1;
      data.set(key, value);
    },
  };
  return store;
}

const SNYK = { audits: [{ provider: 'Snyk', slug: 'snyk', status: 'fail', riskLevel: 'CRITICAL', auditedAt: '2026-12-22T20:25:47Z' }] };

function skillsSh(status: number, asked: string[] = []): Fetch {
  return async (url) => {
    asked.push(url);
    return status === 0 ? Promise.reject(new TypeError('fetch failed')) : Response.json(status === 200 ? SNYK : {}, { status });
  };
}

const REF = { source: 'vercel-labs/skills', skill: 'find-skills', id: 'vercel-labs/skills/find-skills' };
const NOW = Date.parse('2026-12-23T10:00:00Z');

test('an id is owner/repo/skill and nothing else', () => {
  expect(auditRefOf('vercel-labs/skills/find-skills')).toEqual(REF);
  expect(auditRefOf('Vercel-Labs/skills/find-skills')?.id).toBe('vercel-labs/skills/find-skills');
  expect(auditRefOf(null)).toBeNull();
  expect(auditRefOf('a/b')).toBeNull();
  expect(auditRefOf('a/../c')).toBeNull();
  expect(auditRefOf(`a/b/${'c'.repeat(300)}`)).toBeNull();
});

test('a read is cached while fresh, and a failed read serves the last answer', async () => {
  const store = memoryStore();
  const asked: string[] = [];
  const first = await skillAudits(REF, store, skillsSh(200, asked), NOW);
  expect(first.kind === 'read' && first.audits[0]?.url).toBe('https://skills.sh/vercel-labs/skills/find-skills/security/snyk');
  expect(asked).toEqual(['https://skills.sh/api/v1/skills/audit/vercel-labs/skills/find-skills']);
  expect(await skillAudits(REF, store, skillsSh(200, asked), NOW + 1000)).toEqual(first);
  expect(asked).toHaveLength(1);
  expect(await skillAudits(REF, store, skillsSh(0), NOW + FRESH_FOR_MS + 1)).toEqual(first);
  expect(await skillAudits(REF, memoryStore(), skillsSh(503), NOW)).toEqual({ kind: 'failed', detail: 'skills.sh answered 503' });
});

test('a skill nobody audited costs no write, and past the day cap nothing is stored', async () => {
  const store = memoryStore();
  expect((await skillAudits(REF, store, skillsSh(404), NOW)).kind).toBe('none');
  expect(store.writes).toBe(0);
  store.data.set('audits-writes', JSON.stringify({ day: '2026-12-23', entries: MAX_ENTRIES_PER_DAY }));
  expect((await skillAudits(REF, store, skillsSh(200), NOW)).kind).toBe('read');
  expect(store.writes).toBe(0);
});

test('GET /skill-audits answers with the read, a 400 for a bad id and a 502 for a failure', async () => {
  const env = { FACTS: memoryStore() } as Env; // FACTS is the only field the route reads
  const ok = await handle(new Request('https://api.test/skill-audits?id=vercel-labs/skills/find-skills'), env, skillsSh(200));
  expect(ok.status).toBe(200);
  expect(ok.headers.get('access-control-allow-origin')).toBe('*');
  const body = (await ok.json()) as { id: string; source: string; kind: string };
  expect(body).toMatchObject({ id: REF.id, source: 'skills.sh', kind: 'read' });
  expect((await handle(new Request('https://api.test/skill-audits?id=nope'), env, skillsSh(200))).status).toBe(400);
  const down = await handle(new Request('https://api.test/skill-audits?id=a/b/c'), { FACTS: memoryStore() } as Env, skillsSh(503)); // as above
  expect(down.status).toBe(502);
});
