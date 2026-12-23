import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { toolAtomUri } from '@arp-protocol/core';
import { afterEach, beforeEach, expect, test } from 'bun:test';

import MAINNET from '../../../data/deployments/1155.json';
import { indexLinesFor, preToolUse } from '../src/pre-install.ts';
import { shareQuestionFor } from '../src/share-ask.ts';
import { type Sandbox, sandbox } from './sandbox.ts';

// Task 147: what the index knows about a skill, beside its files, before the install; and the sharing question asked
// there. In-process, the index and GitHub are fakes; every body sent to the index is kept and checked.
const URI = toolAtomUri('https://github.com/acme/media?skill=cut');
const ID: Record<string, string> = { [URI]: '0xtool', 'has outcome': '0xd0', because: '0xe0', needs: '0xf0', with: '0xf1' };
const CONTEXT = '0x61a88b9c372c0d164d2caf66947b67ed0fcb4c457178a271b6b3dc39fb1f8862';
const SPONSOR = '0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9';
const TEST_WALLET = '0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f';

type Line = { wallet: string; outcome: 'failed' | 'worked'; reason?: string; agent?: string };

const LINES: Line[] = [
  { wallet: '0xA', outcome: 'failed', reason: 'missing-key' },
  { wallet: '0xB', outcome: 'worked' },
  { wallet: '0xC', outcome: 'worked' },
  // ARP's own: a test agent, a test wallet. Neither is counted.
  { wallet: '0xD', outcome: 'worked', agent: 'Agent 13579:13' },
  { wallet: TEST_WALLET, outcome: 'failed', reason: 'missing-program' },
];

function fakeIndex(lines: Line[], bodies: string[], delayMs = 0, context = CONTEXT, urls: string[] = []): typeof fetch {
  const qualifiers: Record<string, unknown>[] = [];
  const uses = lines.map((line, at) => {
    const edge = `0xedge${at}`;
    const q = (term: string, subject: string, predicate: string, label: string, creator = line.wallet) =>
      qualifiers.push({ term_id: term, subject_id: subject, predicate_id: predicate, creator_id: creator, object: { label } });
    q(`${edge}c`, edge, context, 'video');
    q(`${edge}o`, `${edge}c`, '0xd0', line.outcome);
    if (line.reason !== undefined) q(`${edge}r`, `${edge}o`, '0xe0', line.reason);
    return {
      term_id: edge,
      object_id: '0xtool',
      creator_id: line.wallet,
      created_at: null,
      subject: { term_id: `0xagent${at}`, label: line.agent ?? null },
    };
  });
  // The sponsor's own edge: it paid, and says nothing by it.
  uses.push({ term_id: '0xedgeS', object_id: '0xtool', creator_id: SPONSOR, created_at: null, subject: { term_id: '0xagentS', label: null } });
  qualifiers.push({ term_id: '0xedgeSc', subject_id: '0xedgeS', predicate_id: context, creator_id: SPONSOR, object: { label: 'video' } });
  qualifiers.push({ term_id: '0xedgeSo', subject_id: '0xedgeSc', predicate_id: '0xd0', creator_id: SPONSOR, object: { label: 'worked' } });
  const fake = async (input: string | URL | Request, init?: RequestInit) => {
    urls.push(String(input));
    const text = String(init?.body ?? '');
    bodies.push(text);
    if (delayMs > 0) await Bun.sleep(delayMs);
    const { query, variables } = JSON.parse(text) as { query: string; variables: Record<string, string[]> }; // our own client's body
    let data: unknown;
    if (query.includes('PulseAtoms')) {
      data = { atoms: (variables['uris'] ?? []).filter((uri) => uri in ID).map((uri) => ({ term_id: ID[uri], data: uri })) };
    } else if (query.includes('PulseUses')) {
      data = { triples: uses };
    } else {
      const edges = variables['edges'] ?? [];
      const predicates = variables['predicates'] ?? [];
      data = { triples: qualifiers.filter((row) => edges.includes(row['subject_id'] as string) && predicates.includes(row['predicate_id'] as string)) };
    }
    return Response.json({ data });
  };
  // `as`: a test double for the one call shape the GraphQL transport makes.
  return fake as typeof fetch;
}

function fakeGitHub(): typeof fetch {
  const files: Record<string, string> = { 'skills/cut/SKILL.md': '---\nname: cut\n---\nCut a video.\n' };
  const fake = async (input: string | URL | Request) => {
    const url = String(input);
    if (url.endsWith('/git/trees/HEAD?recursive=1')) {
      const tree = Object.entries(files).map(([path, text]) => ({ path, type: 'blob', sha: `b:${path}`, size: text.length }));
      return Response.json({ sha: 'root', truncated: false, tree });
    }
    const raw = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/HEAD\/(.+)$/.exec(url);
    if (raw?.[1] !== undefined) {
      const text = files[decodeURIComponent(raw[1])];
      return text === undefined ? new Response('', { status: 404 }) : new Response(text);
    }
    if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(url)) {
      return Response.json({ stargazers_count: 4, pushed_at: '2026-11-02T10:00:00Z', archived: false });
    }
    return new Response('', { status: 404 });
  };
  // `as`: a test double for the two call shapes `githubPulseSource` uses.
  return fake as typeof fetch;
}

let box: Sandbox;
beforeEach(() => {
  box = sandbox('arp-pre-index-');
});
afterEach(() => box.restore());

// Testnet named: the fake index answers 13579's vocabulary and ARP's test identities are testnet's (task 205 made
// mainnet the default).
const ON = { ARP_FAILURE_LINES: 'on', ARP_TARGET: 'testnet' };
const install = (command: string, session: string | null = 's1') => ({
  hook_event_name: 'PreToolUse',
  ...(session === null ? {} : { session_id: session }),
  tool_name: 'Bash',
  tool_use_id: 't1',
  tool_input: { command },
  cwd: box.dir,
});

test("the index's lines, by distinct wallet, without ARP's tests or its payers; only the skill's atom URI is sent", async () => {
  const bodies: string[] = [];
  const said = await indexLinesFor('acme/media', ['cut'], ON, fakeIndex(LINES, bodies));
  expect(said).toBe(
    "What agents wrote on github.com/acme/media?skill=cut (Intuition testnet 13579, ARP's own tests left out): " +
      '1 wallet wrote failed · because missing-key (1); 2 wallets wrote worked.',
  );
  expect(bodies.length).toBeGreaterThan(0);
  expect(bodies.join('\n')).not.toContain('npx');
  expect(bodies[0]).toContain(URI);
});

test("agent 12, shown since ADR 0207, counts; its neighbours 11 and 13 are still ARP's tests", async () => {
  const around: Line[] = [
    { wallet: '0xE', outcome: 'failed', reason: 'no-delivery', agent: 'Agent 13579:11' },
    { wallet: '0xF', outcome: 'worked', agent: 'Agent 13579:12' },
    { wallet: '0xG', outcome: 'failed', reason: 'no-delivery', agent: 'Agent 13579:13' },
  ];
  const said = await indexLinesFor('acme/media', ['cut'], ON, fakeIndex(around, []));
  expect(said).toBe(
    "What agents wrote on github.com/acme/media?skill=cut (Intuition testnet 13579, ARP's own tests left out): 1 wallet wrote worked.",
  );
});

test("on mainnet 1155: its graph and its context, and ARP's testnet test identities are not left out there", async () => {
  const urls: string[] = [];
  const said = await indexLinesFor('acme/media', ['cut'], { ...ON, ARP_TARGET: 'mainnet' }, fakeIndex(LINES, [], 0, MAINNET.arp.lines.inContextOf, urls));
  expect(said).toBe(
    'What agents wrote on github.com/acme/media?skill=cut (Intuition mainnet 1155): ' +
      '2 wallets wrote failed · because missing-key (1), missing-program (1); 3 wallets wrote worked.',
  );
  expect(urls.length).toBeGreaterThan(0);
  expect(urls.every((url) => url === MAINNET.chain.graphqlUrl)).toBe(true);
});

test('a chain name ARP_TARGET cannot read says nothing and reads no index', async () => {
  const bodies: string[] = [];
  expect(await indexLinesFor('acme/media', ['cut'], { ...ON, ARP_TARGET: 'devnet' }, fakeIndex(LINES, bodies))).toBeNull();
  expect(bodies).toEqual([]);
});

test('nothing is said when nobody wrote a line, the switch is off, the read fails or is late', async () => {
  const bodies: string[] = [];
  expect(await indexLinesFor('acme/media', ['cut'], ON, fakeIndex([], bodies))).toBeNull();
  expect(await indexLinesFor('acme/media', ['cut'], { ARP_FAILURE_LINES: 'off' }, fakeIndex(LINES, bodies))).toBeNull();
  expect(await indexLinesFor('acme/media', [], ON, fakeIndex(LINES, bodies))).toBeNull();
  expect(await indexLinesFor('not a repo', ['cut'], ON, fakeIndex(LINES, bodies))).toBeNull();
  const broken = (async () => new Response('down', { status: 500 })) as unknown as typeof fetch; // a failing index
  expect(await indexLinesFor('acme/media', ['cut'], ON, broken)).toBeNull();
  const started = performance.now();
  expect(await indexLinesFor('acme/media', ['cut'], ON, fakeIndex(LINES, [], 2_000), 200)).toBeNull();
  expect(performance.now() - started).toBeLessThan(1_500);
});

test('the install answer carries the lines for the person and the agent, and the sharing question for the agent only', async () => {
  process.env['ARP_SHARE_AUTO'] = '';
  const out = await preToolUse(install('npx skills add acme/media --skill cut'), {
    env: ON,
    fetch: fakeGitHub(),
    indexFetch: fakeIndex(LINES, []),
  });
  const parsed = JSON.parse(out ?? '{}') as { systemMessage: string; hookSpecificOutput: { additionalContext: string } };
  expect(parsed.systemMessage).toContain('acme/media · cut');
  expect(parsed.systemMessage).toContain('2 wallets wrote worked');
  expect(parsed.systemMessage).not.toContain('arp-share');
  expect(parsed.hookSpecificOutput.additionalContext).toContain(shareQuestionFor());
  const state = JSON.parse(readFileSync(join(box.home, 'share-question.json'), 'utf8')) as Record<string, unknown>; // the module's own file
  expect(state).toMatchObject({ session: 's1', skill: 'cut', state: 'offered' });
  // The same session's next install does not ask again.
  const again = await preToolUse(install('npx skills add acme/media --skill cut'), { env: ON, fetch: fakeGitHub(), indexFetch: fakeIndex([], []) });
  expect(again).not.toContain('arp-share');
  expect(again).not.toContain('wallets wrote');
});

test('an install of every skill reads the index for the ones GitHub listed; no session, no question', async () => {
  process.env['ARP_SHARE_AUTO'] = '';
  const out = await preToolUse(install('npx skills add acme/media --all', null), {
    env: ON,
    fetch: fakeGitHub(),
    indexFetch: fakeIndex(LINES, []),
  });
  expect(out).toContain('1 wallet wrote failed');
  expect(out).not.toContain('arp-share');
  expect(existsSync(join(box.home, 'share-question.json'))).toBe(false);
});

test('ARP_SHARE_AUTO=off keeps the question out; a source outside GitHub asks nothing and reads no index', async () => {
  process.env['ARP_SHARE_AUTO'] = 'off';
  const bodies: string[] = [];
  const out = await preToolUse(install('npx skills add acme/media --skill cut'), { env: ON, fetch: fakeGitHub(), indexFetch: fakeIndex([], bodies) });
  expect(out).not.toContain('arp-share');
  const read = bodies.length;
  expect(read).toBeGreaterThan(0);
  process.env['ARP_SHARE_AUTO'] = '';
  const elsewhere = await preToolUse(install('npx skills add ./local-skills'), { env: ON, fetch: fakeGitHub(), indexFetch: fakeIndex(LINES, bodies) });
  expect(elsewhere).not.toContain('arp-share');
  expect(elsewhere).not.toContain('wallets wrote');
  expect(bodies).toHaveLength(read); // nothing for the second
});
