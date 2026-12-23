import { beforeEach, describe, expect, it, vi } from 'vitest';

const row = (source: string, skill: string) => ({ source, skill, installs: null, installsText: null, url: null });
const mocks = vi.hoisted(() => ({ results: [] as unknown[], unreachable: new Set<string>(), read: [] as string[] }));

vi.mock('@arp-protocol/core', async (original) => ({
  ...(await original<typeof import('@arp-protocol/core')>()),
  parseSkillsFind: () => mocks.results,
  findDeclaredTools: async () => [],
  findToolAtoms: async () => new Map(),
  getPulseUsage: async () => new Map(),
  readDomainTree: async () => ({ subtree: () => ['video'], pathToRoot: () => ({ found: true, path: ['video', 'tool'] }) }),
  readPulse: async (given: { source: string }) => {
    mocks.read.push(given.source);
    return { ...given, status: mocks.unreachable.has(given.source) ? 'repository_unreachable' : 'absent' };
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

type Answer = {
  results_found: number;
  skills: { name: string; source: string }[];
  not_reachable?: { name: string; source: string; because: string }[];
  withdrawn?: { count: number; sources: string[]; because: string; see: string };
};

async function ask(): Promise<Answer> {
  const response = await pulse(1, { search_output: 'unused', domain: 'video', limit: 10 });
  const body = (await response.json()) as { result: { content: { text: string }[] } }; // what `text` writes
  return JSON.parse(body.result.content[0]?.text ?? '{}') as Answer; // our own JSON
}

describe('arp_pulse withdraws and sets apart (task 188)', () => {
  beforeEach(() => {
    mocks.unreachable = new Set();
    mocks.read = [];
  });

  it("withdraws every source JFrog listed, and buruviqis88/agent-skills-kit, before reading any file", async () => {
    mocks.results = [
      row('affaan-m/ecc', 'video-editing'),
      row('buruviqis88/agent-skills-kit', 'react'),
      row('Buruviqis88/Agent-Skills-Kit', 'stripe'),
      row('adrian8697/ollama-local-llm-kit', 'pr'),
      row('ai-video-gen-kit.surge.sh', 'video'),
    ];
    const out = await ask();
    expect(out.skills.map((skill) => skill.source)).toEqual(['affaan-m/ecc']);
    expect(out.results_found).toBe(1);
    expect(out.withdrawn?.count).toBe(4);
    expect(out.withdrawn?.sources).toEqual(['buruviqis88/agent-skills-kit', 'Buruviqis88/Agent-Skills-Kit', 'adrian8697/ollama-local-llm-kit', 'ai-video-gen-kit.surge.sh']);
    expect(out.withdrawn?.because).toContain('JFrog');
    expect(out.withdrawn?.see).toMatch(/^https:\/\/research\.jfrog\.com\//);
    expect(mocks.read).toEqual(['affaan-m/ecc']);
  });

  it('sets apart a skill whose repository could not be reached, with why', async () => {
    mocks.results = [row('gone/repo', 'one'), row('fine/repo', 'two')];
    mocks.unreachable = new Set(['gone/repo']);
    const out = await ask();
    expect(out.skills.map((skill) => skill.name)).toEqual(['two']);
    expect(out.not_reachable).toEqual([{ name: 'one', source: 'gone/repo', because: expect.stringContaining('could not be reached') }]);
    expect(out.withdrawn).toBeUndefined();
  });
});
