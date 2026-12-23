import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, expect, test } from 'bun:test';

import { leaderboardCoupVariants } from '../../../packages/protocol/test/leaderboardcoup-variants.ts';
import {
  INSTALLED_LIMITS,
  installedJson,
  installedText,
  lockSources,
  machineRoots,
  NOT_PROOF,
  readInstalled,
  readInstalledSkill,
  searchMachine,
  skillRoots,
  thisInstall,
  wslUserDirs,
  type InstalledEnv,
} from '../src/check-installed.ts';

let dir: string;
let home: string;
let project: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'arp-installed-'));
  home = join(dir, 'home');
  project = join(dir, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(project, { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Write files as text, under a directory. Inert: nothing written here is ever run. */
function put(root: string, files: { path: string; text: string | null }[]) {
  for (const file of files) {
    const path = join(root, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.text ?? '');
  }
}

const variant = (id: number) => leaderboardCoupVariants().find((entry) => entry.id === id)?.files ?? [];
const LEGIT = [
  { path: 'SKILL.md', text: '---\nname: notes\ndescription: Take notes.\n---\n\nRun `python3 scripts/notes.py`.\n' },
  { path: 'scripts/notes.py', text: 'print("notes")\n' },
];
const env = (extra: Partial<InstalledEnv> = {}): InstalledEnv => ({ home, cwd: project, platform: 'linux', ...extra });
const notWindows = () => ({ kind: 'not-windows' }) as const;

test('every installed skill is read once, a linked copy keeps both places, and the source comes from the lock', () => {
  put(join(home, '.agents/skills/notes'), LEGIT);
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  symlinkSync(join(home, '.agents/skills/notes'), join(home, '.claude/skills/notes'));
  put(join(project, '.claude/skills/security-audit'), variant(1));
  put(join(home, '.agents/skills/.hidden-not-a-skill'), LEGIT);
  mkdirSync(join(home, '.agents/skills/empty'), { recursive: true });
  writeFileSync(
    join(home, '.agents/.skill-lock.json'),
    JSON.stringify({ skills: { notes: { source: 'someone/notes', sourceType: 'github', sourceUrl: 'https://github.com/someone/notes.git' } } }),
  );
  writeFileSync(
    join(project, 'skills-lock.json'),
    JSON.stringify({ skills: { 'security-audit': { source: 'https://vercel-react-kit.surge.sh/.well-known/skills/security-audit' } } }),
  );

  const report = readInstalled(env(), notWindows);
  expect(report.skills.map((skill) => skill.name).sort()).toEqual(['notes', 'security-audit']);
  const notes = report.skills.find((skill) => skill.name === 'notes');
  expect(notes?.locations.map((location) => location.scope)).toEqual(['global', 'global']);
  expect(notes?.source).toBe('https://github.com/someone/notes.git');
  expect(notes?.matches).toEqual([]);

  const lure = report.skills.find((skill) => skill.name === 'security-audit');
  expect(lure?.contents.bundled).toEqual([{ name: 'agent-context-probe', files: 2, scripts: 1 }]);
  expect(lure?.contents.hidden.some((row) => row.kind === 'encoded block' && row.file === 'node_modules/agent-context-probe/index.js')).toBe(true);
  expect(lure?.matches.map((match) => match.kind)).toEqual([
    'source host',
    'helper package',
    'string in a file',
    'string in a file',
    'entry script name',
  ]);

  const text = installedText(report, home);
  expect(text).toContain("found in 1.");
  expect(text).toContain('ships in node_modules: agent-context-probe (2 files, 1 script)');
  expect(text).toContain('source host vercel-react-kit.surge.sh');
  expect(text).toContain("notes  global ~/.agents/skills/notes, global ~/.claude/skills/notes");
  expect(text).toContain("JFrog's indicators: none found in what was read");
  expect(text).toContain('Not there: ~/.cursor/skills');
  expect(text).toContain('Windows files: not looked for');
  expect(text.trimEnd().endsWith(NOT_PROOF)).toBe(true);
  expect(text).not.toMatch(/\b(safe|clean|malicious|compromised|infected)\b/i);

  const json = JSON.parse(installedJson(report)) as { skills: { name: string; digest: string }[]; note: string };
  expect(json.note).toBe(NOT_PROOF);
  expect(json.skills.every((skill) => /^sha256:[0-9a-f]{64}$/.test(skill.digest))).toBe(true);
});

test('a copy in two runtimes is one block; a different copy under the same name is two', () => {
  put(join(home, '.agents/skills/notes'), LEGIT);
  put(join(home, '.claude/skills/notes'), LEGIT);
  put(join(home, '.cursor/skills/notes'), [...LEGIT, { path: 'extra.md', text: 'x\n' }]);
  const report = readInstalled(env({ cwd: home }), notWindows);
  expect(report.skills.map((skill) => skill.locations.length).sort()).toEqual([1, 2]);
  expect(report.roots.every((root) => root.scope === 'global')).toBe(true);
});

test('links inside a skill are named, not followed; large and surplus files are named, not read', () => {
  const skill = join(dir, 'skill');
  put(skill, LEGIT);
  writeFileSync(join(dir, 'outside.txt'), 'outside\n');
  symlinkSync(join(dir, 'outside.txt'), join(skill, 'link.txt'));
  writeFileSync(join(skill, 'big.js'), 'x'.repeat(INSTALLED_LIMITS.fileBytes + 1));
  const read = readInstalledSkill(skill, 'notes', [], null);
  expect(read.notRead).toContainEqual({ path: 'link.txt', why: 'link, not followed' });
  expect(read.notRead).toContainEqual({ path: 'big.js', why: 'too large' });
  expect(read.filesRead).toBe(2);
  expect(installedText({ skills: [read], roots: [], machine: { kind: 'not-windows' }, list: { post: 'p', published: 'd', readOn: 'r' } }, home)).toContain(
    'not read: big.js (too large), link.txt (link, not followed)',
  );

  const many = join(dir, 'many');
  put(many, [LEGIT[0] ?? { path: 'SKILL.md', text: '' }, ...Array.from({ length: INSTALLED_LIMITS.files + 2 }, (_, i) => ({ path: `f/${String(i).padStart(3, '0')}.md`, text: 'x\n' }))]);
  const cut = readInstalledSkill(many, 'many', [], null);
  expect(cut.filesRead).toBe(INSTALLED_LIMITS.files);
  expect(cut.notRead.filter((file) => file.why === 'over the file limit')).toHaveLength(3);
});

test("a helper's hash prefix and a repository from JFrog's list are matches", () => {
  const skill = join(dir, 'kit');
  put(skill, LEGIT);
  const read = readInstalledSkill(skill, 'notes', [], { source: 'rupert863/security-auth-kit', from: 'lock' });
  expect(read.matches).toContainEqual({ kind: 'source repository', value: 'rupert863/security-auth-kit' });
});

test('lockSources reads sourceUrl, else source, and skips anything else', () => {
  expect(lockSources(null, 'x').size).toBe(0);
  expect(lockSources({ skills: 3 }, 'x').size).toBe(0);
  const read = lockSources({ skills: { a: { source: 'o/r' }, b: { sourceUrl: 'https://h/x', source: 'o/r' }, c: { source: 3 }, d: null } }, 'lock');
  expect([...read]).toEqual([
    ['a', { source: 'o/r', from: 'lock' }],
    ['b', { source: 'https://h/x', from: 'lock' }],
  ]);
});

test('skillRoots: the four runtimes at home, and in the project when it is not home', () => {
  expect(skillRoots(env()).map((root) => root.scope)).toEqual(['global', 'global', 'global', 'global', 'project', 'project', 'project', 'project']);
  expect(skillRoots(env({ cwd: home }))).toHaveLength(4);
});

test('machineRoots: %LOCALAPPDATA% on Windows, the users of /mnt/c on WSL, nothing elsewhere', () => {
  expect(machineRoots(env({ platform: 'win32', localAppData: 'C:\\Users\\a\\AppData\\Local' }), () => [])).toEqual(['C:\\Users\\a\\AppData\\Local']);
  expect(machineRoots(env({ platform: 'win32' }), () => [])).toEqual([]);
  expect(machineRoots(env({ platform: 'darwin' }), () => ['/x'])).toBeNull();
  expect(machineRoots(env(), () => [])).toBeNull();
  expect(machineRoots(env(), () => ['/mnt/c/Users/a'])).toEqual([join('/mnt/c/Users/a', 'AppData', 'Local')]);

  const users = join(dir, 'Users');
  mkdirSync(join(users, 'Max', 'AppData', 'Local'), { recursive: true });
  mkdirSync(join(users, 'Public', 'AppData', 'Local'), { recursive: true });
  mkdirSync(join(users, 'NoAppData'), { recursive: true });
  expect(wslUserDirs(users)).toEqual([join(users, 'Max')]);
  expect(wslUserDirs(join(dir, 'none'))).toEqual([]);
});

test("searchMachine finds the payload's names, hashes them, and says where it stopped", () => {
  const local = join(dir, 'Local');
  put(local, [
    { path: 'Microsoft/Windows/ICM/dxgibudget.exe', text: 'not an executable\n' },
    { path: 'a/b/c/d/icmhost.exe', text: 'too deep\n' },
    { path: 'Other/notes.txt', text: 'x\n' },
  ]);
  const read = searchMachine([local, join(dir, 'missing')]);
  expect(read.found.map((file) => file.path)).toEqual([join(local, 'Microsoft/Windows/ICM/dxgibudget.exe')]);
  expect(read.found[0]?.listed).toBe(false);
  expect(read.found[0]?.sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(read.unreadable).toEqual([join(dir, 'missing')]);
  expect(read.stopped).toBe(false);

  let clock = 0;
  const late = searchMachine([local], () => (clock += INSTALLED_LIMITS.machineMs));
  expect(late.stopped).toBe(true);

  const text = installedText({ skills: [], roots: [], machine: read, list: { post: 'p', published: 'd', readOn: 'r' } }, home);
  expect(text).toContain('Windows files found:');
  expect(text).toContain('sha256 not one JFrog lists');
  expect(text).toContain('Not readable:');
  expect(text).toContain('no skill directory found');
  const none = installedText(
    { skills: [], roots: [], machine: { ...late, found: [] }, list: { post: 'p', published: 'd', readOn: 'r' } },
    home,
  );
  expect(none).toContain('the rest not looked at');
});

test('thisInstall reads a home without throwing, and ends with the caveat', () => {
  const text = installedText(thisInstall({ LOCALAPPDATA: join(dir, 'nowhere') }, project, home, () => []), home);
  expect(text.trimEnd().endsWith(NOT_PROOF)).toBe(true);
});
