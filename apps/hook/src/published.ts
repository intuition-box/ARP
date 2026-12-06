/**
 * `SessionStart`: the lines this machine sent since the last session, told to the agent once so it tells the person
 * where to read them (task 147, ADR `0203`).
 *
 * `arp share send --auto` runs detached at the end of a session and prints nothing, so a person who said yes never
 * saw their line. It keeps each line's page in `share-log.jsonl`; this route reads the rows not told yet, marks them
 * told in `share-shown.jsonl` before answering, and gives the agent one closed sentence per row as
 * `additionalContext`. Nothing leaves the machine: both files are local, and no request is made.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The pure module by path, never the package index: the published hook carries no dependency (ADR `0145`).
import { publishedSentence, shownText, untold } from '../../../packages/protocol/src/published-lines.ts';

import { appendOwn } from './append.ts';
import { paycheckNoticeOnce } from './paycheck.ts';
import { arpHome } from './skill-failure.ts';

const readIfThere = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/** The sentence for the agent, or `null` when there is nothing new. Marked told first: never said twice. */
export function tellPublished(home: string = arpHome(), now: Date = new Date()): string | null {
  const rows = untold(readIfThere(join(home, 'share-log.jsonl')), readIfThere(join(home, 'share-shown.jsonl')));
  const sentence = publishedSentence(rows);
  if (sentence === null) return null;
  mkdirSync(home, { recursive: true });
  appendOwn(join(home, 'share-shown.jsonl'), shownText(rows, now));
  return sentence;
}

/**
 * `ROUTES.SessionStart` in `hook.ts`: the lines sent, and PayCheck's notice once (task 164). A file that cannot be read
 * or written is silence, never a stopped session.
 */
export async function sessionStart(_payload: unknown): Promise<string | null> {
  const said = [safely(tellPublished), safely(() => paycheckNoticeOnce())].filter((one): one is string => one !== null);
  return said.length === 0
    ? null
    : JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: said.join('\n\n') } });
}

function safely(tell: () => string | null): string | null {
  try {
    return tell();
  } catch {
    return null;
  }
}
