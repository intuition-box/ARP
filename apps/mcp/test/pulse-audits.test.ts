import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const row = (source: string, skill: string) => ({ source, skill, installs: null, installsText: null, url: null });
const mocks = vi.hoisted(() => ({ results: [] as unknown[], asked: [] as string[] }));

vi.mock('@arp-protocol/core', async (original) => ({
  ...(await original<typeof import('@arp-protocol/core')>()),
  parseSkillsFind: () => mocks.results,
  findDeclaredTools: async () => [],
  findToolAtoms: async () => new Map(),
  getPulseUsage: async () => new Map(),
  readDomainTree: async () => ({ subtree: () => ['video'], pathToRoot: () => ({ found: true, path: ['video', 'tool'] }) }),
  readPulse: async (given: { source: string }) => ({ ...given, status: 'absent' }),
  // skills.sh, as `readSkillAudits` reads it: Snyk failed one skill, nobody audited the other.
  readSkillAudits: async (source: string, skill: string) => {
    mocks.asked.push(`${source}/${skill}`);
    return skill === 'find-skills'
      ? {
          kind: 'read',
          readAt: '2026-12-23T10:00:00.000Z',
          audits: [
            { provider: 'Socket', slug: 'socket', status: 'pass', riskLevel: null, summary: null, auditedAt: '2026-12-16T20:25:53.476Z', url: 'https://skills.sh/vercel-labs/skills/find-skills/security/socket' },
            { provider: 'Snyk', slug: 'snyk', status: 'fail', riskLevel: 'CRITICAL', summary: null, auditedAt: '2026-12-22T20:25:47.448Z', url: 'https://skills.sh/vercel-labs/skills/find-skills/security/snyk' },
          ],
        }
      : { kind: 'none', readAt: '2026-12-23T10:00:00.000Z' };
  },
  toolAtomUri: (url: string) => url,
  findAgentsInDomains: async () => ({ agents: [], truncated: false }),
  findAgents: async () => ({ agents: [] }),
  findAgentsWithEndpoints: async () => ({ agents: [], truncated: false }),
}));

vi.mock('../src/config.js', async (original) => ({
  ...(await original<typeof import('../src/config.js')>()),
  chainId: 13579,
  IN_CONTEXT_OF: `0x${'c1'.repeat(32)}`,
  reads: { atomId: async () => `0x${'aa'.repeat(32)}` },
}));

const { pulse } = await import('../src/handlers/pulse.js');

type Answer = { read_this: string; skills: { name: string; security_audits?: Record<string, unknown> }[] };

async function ask(): Promise<Answer> {
  const response = await pulse(1, { search_output: 'unused', domain: 'video', limit: 10 });
  const body = (await response.json()) as { result: { content: { text: string }[] } }; // what `text` writes
  return JSON.parse(body.result.content[0]?.text ?? '{}') as Answer; // our own JSON
}

describe("arp_pulse carries skills.sh's security audits (task 193)", () => {
  beforeEach(() => {
    mocks.asked = [];
    mocks.results = [row('vercel-labs/skills', 'find-skills'), row('acme/media', 'cut')];
  });
  afterEach(() => {
    process.env['ARP_SKILL_AUDITS'] = 'off';
  });

  it('shows each result its audits that did not pass, dated and linked', async () => {
    process.env['ARP_SKILL_AUDITS'] = '';
    const out = await ask();
    const [first, second] = out.skills;
    expect(first?.security_audits).toEqual({
      per: 'skills.sh',
      on: '2026-12-23',
      did_not_pass: [{ by: 'Snyk', status: 'fail', risk: 'CRITICAL', audited_on: '2026-12-22', check: 'https://skills.sh/vercel-labs/skills/find-skills/security/snyk' }],
      passed: ['Socket'],
    });
    expect(second?.security_audits).toEqual({ per: 'skills.sh', on: '2026-12-23', none_published: true });
    expect(out.read_this).toContain('did_not_pass');
    expect(mocks.asked).toEqual(['vercel-labs/skills/find-skills', 'acme/media/cut']);
  });

  it('ARP_SKILL_AUDITS=off asks skills.sh nothing', async () => {
    const out = await ask();
    expect(out.skills.every((skill) => skill.security_audits === undefined)).toBe(true);
    expect(mocks.asked).toEqual([]);
  });
});
