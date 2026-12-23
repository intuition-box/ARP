/** skills.sh's security audits of one skill, read on demand and cached (task 193, ADR `0231`).
 *
 *  The browser cannot ask skills.sh itself: it sends no CORS header (measured 2026-12-23 on
 *  `/api/v1/skills/audit/…`, as on every route `service.ts` names). So the skill page asks here, and
 *  this asks `GET https://skills.sh/api/v1/skills/audit/{owner}/{repo}/{skill}` once per `FRESH_FOR_MS`.
 *
 *  What is sent: the skill's `owner/repo/skill`, the id skills.sh shows for it. Nothing a person typed.
 *
 *  Somebody else's verdicts, dated: never written on chain, never an ARP line, never in ARP's score.
 */
import { auditIdOf, readSkillAudits, type SkillAuditRead } from '@arp-protocol/core';

import type { Store } from './refresh.ts';
import type { Fetch } from './sources.ts';

/** Partners audit a skill again over days; six hours keeps one request per skill page well under that. */
export const FRESH_FOR_MS = 6 * 60 * 60 * 1000;
const EXPIRE_AFTER_S = 7 * 24 * 60 * 60;
const READ_TIMEOUT_MS = 10_000;

/** About this many answers are stored a UTC day; past it they are served uncached. Soft: the count has no lock. */
export const MAX_ENTRIES_PER_DAY = 200;
const WRITES_KEY = 'audits-writes';
type WriteCount = { day: string; entries: number };

type Stored = Exclude<SkillAuditRead, { kind: 'failed' }>;

/** `owner/repo/skill` as given, when it is one skills.sh could name. */
export function auditRefOf(raw: string | null): { source: string; skill: string; id: string } | null {
  if (raw === null || raw.length > 300) return null;
  const parts = raw.split('/');
  if (parts.length !== 3) return null;
  const source = `${parts[0]}/${parts[1]}`;
  const skill = parts[2] ?? '';
  const id = auditIdOf(source, skill);
  return id === null ? null : { source, skill, id: id.toLowerCase() };
}

/**
 * The cached answer while fresh, otherwise a new read. A failed read serves the previous answer with its own date,
 * or the failure. A `none` is never stored, so a stranger's made-up ids cost no write.
 */
export async function skillAudits(
  ref: { source: string; skill: string; id: string },
  store: Store,
  fetch: Fetch,
  now: number,
): Promise<SkillAuditRead> {
  const key = `audits:${ref.id}`;
  // Only this function writes `audits:` keys, always a whole `Stored`.
  const cached = (await store.get(key, 'json')) as Stored | null;
  if (cached !== null && now - Date.parse(cached.readAt) < FRESH_FOR_MS) return cached;
  const read = await readSkillAudits(ref.source, ref.skill, {
    fetch: fetch as typeof globalThis.fetch, // the one call shape `readSkillAudits` makes: (url, init)
    timeoutMs: READ_TIMEOUT_MS,
    now: () => new Date(now),
  });
  if (read.kind === 'failed') return cached ?? read;
  if (read.kind === 'none') return read;
  const day = read.readAt.slice(0, 10);
  // Only `skillAudits` writes `audits-writes`, always a whole `WriteCount`.
  const count = (await store.get(WRITES_KEY, 'json')) as WriteCount | null;
  const used = count !== null && count.day === day ? count.entries : 0;
  if (used >= MAX_ENTRIES_PER_DAY) return read;
  await store.put(key, JSON.stringify(read), { expirationTtl: EXPIRE_AFTER_S });
  await store.put(WRITES_KEY, JSON.stringify({ day, entries: used + 1 } satisfies WriteCount));
  return read;
}
