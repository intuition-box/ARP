import { afterEach, beforeEach, expect, test } from 'bun:test';

import { auditLinesFor, preToolUse } from '../src/pre-install.ts';
import { type Sandbox, sandbox } from './sandbox.ts';

// Task 193: skills.sh's security audits, beside the files, before the install. GitHub and skills.sh are fakes, and
// every URL asked is kept.
const SNYK_FAIL = {
  audits: [
    { provider: 'Socket', slug: 'socket', status: 'pass', summary: 'No alerts', auditedAt: '2026-12-16T20:25:53.476Z' },
    { provider: 'Snyk', slug: 'snyk', status: 'fail', summary: 'Risk: CRITICAL · 3 issues', auditedAt: '2026-12-22T20:25:47.448Z', riskLevel: 'CRITICAL' },
  ],
};

function fake(seen: string[], audits: unknown = SNYK_FAIL, delayMs = 0): typeof fetch {
  const answer = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    seen.push(url);
    if (url.startsWith('https://skills.sh/api/v1/skills/audit/')) {
      if (delayMs > 0) {
        // As fetch does: the request's signal ends the wait.
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, delayMs);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(init.signal?.reason);
          });
        });
      }
      return audits === null ? new Response('', { status: 404 }) : Response.json(audits);
    }
    if (url.endsWith('/git/trees/HEAD?recursive=1')) {
      return Response.json({ sha: 'root', truncated: false, tree: [{ path: 'skills/cut/SKILL.md', type: 'blob', sha: 'b1', size: 20 }] });
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) return new Response('---\nname: cut\n---\nCut.\n');
    return new Response('', { status: 404 });
  };
  // `as`: a test double for the call shapes the hook makes, not the whole of fetch.
  return answer as typeof fetch;
}

let box: Sandbox;
beforeEach(() => {
  box = sandbox('arp-pre-audits-');
  process.env['ARP_SHARE_AUTO'] = 'off';
});
afterEach(() => {
  delete process.env['ARP_SHARE_AUTO'];
  box.restore();
});

const OFF_INDEX = { ARP_FAILURE_LINES: 'off' };
const install = (command: string) => ({
  hook_event_name: 'PreToolUse',
  session_id: null,
  tool_name: 'Bash',
  tool_use_id: 't1',
  tool_input: { command },
  cwd: box.dir,
});

test('an audit that did not pass is shown to the person and the agent, dated and linked', async () => {
  const seen: string[] = [];
  const out = await preToolUse(install('npx skills add acme/media --skill cut'), { env: OFF_INDEX, fetch: fake(seen) });
  const parsed = JSON.parse(out ?? '{}') as { systemMessage: string; hookSpecificOutput: { additionalContext: string; permissionDecision?: string } };
  const line = 'Snyk: fail, CRITICAL (2026-12-22) https://skills.sh/acme/media/cut/security/snyk';
  expect(parsed.systemMessage).toContain('Security audits of acme/media/cut on skills.sh');
  expect(parsed.systemMessage).toContain(line);
  expect(parsed.systemMessage).toContain('1 other pass.');
  expect(parsed.hookSpecificOutput.additionalContext).toContain(line);
  expect(parsed.hookSpecificOutput.permissionDecision).toBeUndefined();
  expect(seen).toContain('https://skills.sh/api/v1/skills/audit/acme/media/cut');
});

test('every skill an install takes is asked about, after the listing', async () => {
  const seen: string[] = [];
  const out = await preToolUse(install('npx skills add acme/media --all'), { env: OFF_INDEX, fetch: fake(seen, null) });
  expect(out).toContain('Security audits of acme/media/cut on skills.sh: none published yet.');
});

test('ARP_SKILL_AUDITS=off sends nothing to skills.sh; a source outside GitHub asks it nothing', async () => {
  const seen: string[] = [];
  const off = await preToolUse(install('npx skills add acme/media --skill cut'), {
    env: { ...OFF_INDEX, ARP_SKILL_AUDITS: 'off' },
    fetch: fake(seen),
  });
  expect(off).not.toContain('Security audits');
  const local = await preToolUse(install('npx skills add ./local-skills'), { env: OFF_INDEX, fetch: fake(seen) });
  expect(local).not.toContain('Security audits');
  expect(seen.filter((url) => url.includes('skills.sh'))).toEqual([]);
});

test('a silent skills.sh is cut at the budget and says it was not read', async () => {
  const started = performance.now();
  const said = await auditLinesFor('acme/media', ['cut'], {}, fake([], SNYK_FAIL, 2_000), 200);
  expect(said).toBe('Security audits of acme/media/cut on skills.sh: not read (skills.sh did not answer (TimeoutError)).');
  expect(performance.now() - started).toBeLessThan(1_500);
  expect(await auditLinesFor('acme/media', [], {}, fake([]))).toBeNull();
});
