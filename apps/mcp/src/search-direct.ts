/**
 * The search, asked of skills.sh's API by this server itself, where no process can start the bundled copy (task 186,
 * ADR `0225`). Claude Desktop on Windows without Node.js is that case: the host refuses its own runtime
 * (`ERR_MCP_NODE_HOST_NOT_NODE`, ADR `0217`) and no `node` is on `PATH`.
 *
 * `skills find` (`skills@1.7.6`, `searchSkillsAPI`) is one `GET <base>/api/search?q=<query>`, with no limit, and it
 * prints every row in the API's order. This makes the same request and prints the same text, so `parseSkillsFind`,
 * the fusion and the rank read it as they read the package's: the order a score is built on does not change. What
 * leaves the machine is the query, to skills.sh, as with the package; the package's own `find` telemetry does not run.
 */
import { SearchFailure } from './search-run.js';

export const SKILLS_SEARCH_BASE = 'https://skills.sh';

// As `skills-cli.js` strips a field before it prints it (`stripTerminalEscapes`, `sanitizeMetadata`): a repository's
// author writes `name`, so a line break in it would otherwise print a row of its own, with any count it likes.
const OSC = /\u001b\][\s\S]*?(?:\u0007|\u001b\\)/g;
const DCS_PM_APC = /\u001b[P^_][\s\S]*?(?:\u001b\\)/g;
const CSI = /\u001b\[[\u0030-\u003f]*[\u0020-\u002f]*[\u0040-\u007e]/g;
const SIMPLE_ESC = /\u001b[\u0020-\u007e]/g;
const C1 = /[\u0080-\u009f]/g;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000d-\u001a\u001c-\u001f\u007f]/g;

/** `sanitizeMetadata`: terminal sequences and control characters out, line breaks to a space, trimmed. */
export function sanitizeField(value: string): string {
  return value
    .replace(OSC, '')
    .replace(DCS_PM_APC, '')
    .replace(CSI, '')
    .replace(SIMPLE_ESC, '')
    .replace(C1, '')
    .replace(CONTROL, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

/**
 * As `skills find` writes a count (`formatInstalls`): `24.4K installs`, `1.2M installs`, `1 install`. A numeric string
 * is counted as the package's arithmetic counts it; anything else prints no count, which `parseSkillsFind` reads the
 * same way as the package's text for it.
 */
export function formatInstalls(given: unknown): string {
  const count = typeof given === 'string' && given.trim() !== '' ? Number(given) : given;
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return '';
  if (count >= 1e6) return `${(count / 1e6).toFixed(1).replace(/\.0$/, '')}M installs`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K installs`;
  return `${count} install${count === 1 ? '' : 's'}`;
}

const text = (value: unknown): string => (typeof value === 'string' ? sanitizeField(value) : '');

/** The text `skills find <query>` prints for this API answer, without its colours. */
export function skillsFindText(query: string, body: unknown): string {
  // Safe: `body` is a non-null object here, and `skills` is read as `unknown` and checked below.
  const rows = body !== null && typeof body === 'object' ? (body as { skills?: unknown }).skills : undefined;
  const skills = Array.isArray(rows) ? rows.filter((row): row is Record<string, unknown> => row !== null && typeof row === 'object') : [];
  if (skills.length === 0) return `No skills found for "${query}"\n`;
  const lines = ['Install with npx skills add <owner/repo@skill>', ''];
  for (const skill of skills) {
    const installs = formatInstalls(skill['installs']);
    lines.push(`${text(skill['source']) || text(skill['id'])}@${text(skill['name'])}${installs ? ` ${installs}` : ''}`);
    lines.push(`└ https://skills.sh/${text(skill['id'])}`);
    lines.push('');
  }
  return lines.join('\n');
}

/** One search, as `skills find` would answer it. A failure is a {@link SearchFailure}, never an empty list. */
export async function searchSkillsDirect(
  query: string,
  options: { timeoutMs: number; stop: AbortSignal; fetch?: typeof fetch; base?: string },
): Promise<string> {
  const get = options.fetch ?? fetch;
  const url = `${options.base ?? SKILLS_SEARCH_BASE}/api/search?${new URLSearchParams({ q: query }).toString()}`;
  let response: Response;
  try {
    response = await get(url, { headers: { accept: 'application/json' }, signal: AbortSignal.any([options.stop, AbortSignal.timeout(options.timeoutMs)]) });
  } catch (error) {
    throw new SearchFailure(`skills.sh could not be reached: ${error instanceof Error ? error.name : 'failed'}`);
  }
  if (!response.ok) throw new SearchFailure(`skills.sh answered ${response.status}`);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new SearchFailure('skills.sh answered with something that is not JSON');
  }
  return skillsFindText(query, body);
}
