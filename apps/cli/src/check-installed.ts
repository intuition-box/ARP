/**
 * `arp check --installed` (task 185): every skill installed on this machine, read from its own files, and compared to
 * JFrog's published « LeaderboardCoup » indicators (`data/catalogue/leaderboardcoup-iocs.json`, dated and sourced).
 *
 * **Local only.** It reads directories and files, runs nothing it finds, and sends nothing anywhere: no GitHub, no
 * index, no chain. **Facts, never a verdict** (ADR `0165`): it says what was found, where, and what was not read.
 *
 * What is read:
 *
 * ```
 * skills        <dir>/<skill>/SKILL.md under .agents/skills, .claude/skills, .cursor/skills, .codex/skills,
 *               in the home directory and in the current one; a skill linked from two places is read once
 * its files     up to 200, each up to 512 KB; links inside a skill are named, never followed
 * its source    what the skills CLI recorded: ~/.agents/.skill-lock.json, ./skills-lock.json
 * this machine  on Windows %LOCALAPPDATA%, on WSL /mnt/c/Users/<user>/AppData/Local: the payload's file names,
 *               four levels down at most, with their sha256 when one is found
 * ```
 *
 * Imports are by path, as in the hook: the core package's index pulls viem.
 */
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync, type Stats } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';

import { contentsFileOf, readSkillContents, type SkillContents } from '../../../packages/protocol/src/skill-contents.ts';
import { indicatorsIn, type IndicatorFile, type IndicatorMatch } from '../../../packages/protocol/src/skill-indicators.ts';
import { manifestOfHashes } from '../../../packages/protocol/src/skill-version.ts';
import iocs from '../../../data/catalogue/leaderboardcoup-iocs.json';

/** The runtimes' skill directories, relative to the home directory or to the project. */
export const SKILL_DIRS = ['.agents/skills', '.claude/skills', '.cursor/skills', '.codex/skills'] as const;

export const INSTALLED_LIMITS = { files: 200, fileBytes: 512 * 1024, listed: 2000, machineEntries: 50_000, machineDepth: 4, machineMs: 15_000 } as const;

/** Said under every report, found or not. */
export const NOT_PROOF =
  "Nothing found is not proof. The campaign's helper replaces itself with a copy without the payload once it has run, so a skill that already ran can show none of this now. This read files only: it ran nothing and sent nothing.";

export type InstalledEnv = { home: string; cwd: string; platform: NodeJS.Platform; localAppData?: string | undefined };

export type SkillLocation = { scope: 'global' | 'project'; path: string };

export type InstalledSkill = {
  name: string;
  /** Where the skill's directory is, after links: the one read. */
  directory: string;
  locations: SkillLocation[];
  source: string | null;
  sourceFrom: string | null;
  /** sha256 of the manifest of the files read (`manifestOfHashes`), `0x`-less hex. */
  digest: string;
  filesRead: number;
  /** Files listed and not read, and links not followed. */
  notRead: { path: string; why: string }[];
  contents: SkillContents;
  matches: IndicatorMatch[];
  matchesNotListed: number;
};

export type MachineFile = { path: string; bytes: number; sha256: string | null; listed: boolean };
export type MachineRead =
  | { kind: 'not-windows' }
  | { kind: 'read'; roots: string[]; found: MachineFile[]; entries: number; stopped: boolean; unreadable: string[] };

export type InstalledReport = {
  skills: InstalledSkill[];
  /** The skill directories looked in, and whether each exists. */
  roots: { path: string; scope: 'global' | 'project'; exists: boolean }[];
  machine: MachineRead;
  list: { post: string; published: string; readOn: string };
};

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function statOrNull(path: string, follow: boolean): Stats | null {
  try {
    return follow ? statSync(path) : lstatSync(path);
  } catch {
    return null;
  }
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

/** What the skills CLI recorded for each skill name: `sourceUrl` when there is one, else `source`. */
export function lockSources(lock: unknown, from: string): Map<string, { source: string; from: string }> {
  const out = new Map<string, { source: string; from: string }>();
  if (typeof lock !== 'object' || lock === null) return out;
  const skills = (lock as { skills?: unknown }).skills; // read field by field below
  if (typeof skills !== 'object' || skills === null) return out;
  for (const [name, entry] of Object.entries(skills)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { source, sourceUrl } = entry as { source?: unknown; sourceUrl?: unknown }; // each checked to be a string
    const value = typeof sourceUrl === 'string' ? sourceUrl : typeof source === 'string' ? source : null;
    if (value !== null) out.set(name, { source: value, from });
  }
  return out;
}

/** Every file under a skill's directory, links named and not followed, `listed` at most. */
function walk(root: string): { files: string[]; links: string[]; cut: boolean } {
  const files: string[] = [];
  const links: string[] = [];
  const stack = [root];
  let cut = false;
  while (stack.length > 0) {
    const dir = stack.pop() ?? root;
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      continue;
    }
    for (const name of names) {
      const path = join(dir, name);
      const stat = statOrNull(path, false);
      if (stat === null) continue;
      if (files.length + links.length >= INSTALLED_LIMITS.listed) {
        cut = true;
        break;
      }
      if (stat.isSymbolicLink()) links.push(path);
      else if (stat.isDirectory()) stack.push(path);
      else if (stat.isFile()) files.push(path);
    }
  }
  return { files: files.sort(), links: links.sort(), cut };
}

const posix = (path: string) => path.split(sep).join('/');

/** One skill's directory, read. */
export function readInstalledSkill(
  directory: string,
  name: string,
  locations: SkillLocation[],
  source: { source: string; from: string } | null,
): InstalledSkill {
  const { files, links, cut } = walk(directory);
  const notRead: { path: string; why: string }[] = links.map((path) => ({ path: posix(relative(directory, path)), why: 'link, not followed' }));
  if (cut) notRead.push({ path: '…', why: `more than ${INSTALLED_LIMITS.listed} entries, the rest not listed` });
  const contentsFiles = [];
  const indicatorFiles: IndicatorFile[] = [];
  const hashes: { path: string; sha256: string }[] = [];
  for (const path of files) {
    const rel = posix(relative(directory, path));
    const size = statOrNull(path, false)?.size ?? 0;
    if (hashes.length >= INSTALLED_LIMITS.files) {
      notRead.push({ path: rel, why: 'over the file limit' });
      contentsFiles.push({ path: rel, text: null, notFetched: true as const });
      indicatorFiles.push({ path: rel, text: null, sha256: null });
      continue;
    }
    if (size > INSTALLED_LIMITS.fileBytes) {
      notRead.push({ path: rel, why: 'too large' });
      contentsFiles.push({ path: rel, text: null, notFetched: true as const, tooLarge: true as const });
      indicatorFiles.push({ path: rel, text: null, sha256: null });
      continue;
    }
    let bytes: Uint8Array;
    try {
      bytes = readFileSync(path);
    } catch {
      notRead.push({ path: rel, why: 'unreadable' });
      indicatorFiles.push({ path: rel, text: null, sha256: null });
      continue;
    }
    const digest = sha256(bytes);
    hashes.push({ path: rel, sha256: digest });
    const file = contentsFileOf(rel, bytes);
    contentsFiles.push(file);
    indicatorFiles.push({ path: rel, text: file.text, sha256: digest });
  }
  notRead.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const contents = readSkillContents(contentsFiles);
  const found = indicatorsIn(
    { source: source?.source ?? null, files: indicatorFiles, bundled: contents.bundled.map((pkg) => pkg.name) },
    iocs,
  );
  return {
    name,
    directory,
    locations,
    source: source?.source ?? null,
    sourceFrom: source?.from ?? null,
    digest: sha256(new TextEncoder().encode(manifestOfHashes(hashes))),
    filesRead: hashes.length,
    notRead,
    contents,
    matches: found.matches,
    matchesNotListed: found.notListed,
  };
}

/** The skill directories this machine and this project have, in the order they are read. */
export function skillRoots(env: InstalledEnv): { path: string; scope: 'global' | 'project' }[] {
  const out: { path: string; scope: 'global' | 'project' }[] = SKILL_DIRS.map((dir) => ({ path: join(env.home, dir), scope: 'global' as const }));
  if (env.cwd !== env.home) for (const dir of SKILL_DIRS) out.push({ path: join(env.cwd, dir), scope: 'project' });
  return out;
}

/** Where the payload writes on Windows, as this machine sees it. */
export function machineRoots(env: InstalledEnv, wslUsers: () => string[]): string[] | null {
  if (env.platform === 'win32') return env.localAppData === undefined ? [] : [env.localAppData];
  if (env.platform !== 'linux') return null;
  const users = wslUsers();
  return users.length === 0 ? null : users.map((user) => join(user, 'AppData', 'Local'));
}

/** `/mnt/c/Users/<user>` for each real user folder, when this is WSL with C: mounted. */
export function wslUserDirs(mount = '/mnt/c/Users'): string[] {
  let names: string[];
  try {
    names = readdirSync(mount);
  } catch {
    return [];
  }
  const skip = new Set(['All Users', 'Default', 'Default User', 'Public', 'desktop.ini']);
  return names
    .filter((name) => !skip.has(name))
    .map((name) => join(mount, name))
    .filter((path) => statOrNull(join(path, 'AppData', 'Local'), true)?.isDirectory() === true)
    .sort();
}

/**
 * The payload's file names under each root, `machineDepth` levels down, `machineEntries` entries and `machineMs` at
 * most. The places the post and the public reports name are read first, so a stop leaves the rest, not them.
 */
export function searchMachine(roots: readonly string[], now: () => number = Date.now): Extract<MachineRead, { kind: 'read' }> {
  const until = now() + INSTALLED_LIMITS.machineMs;
  const wanted = new Set(iocs.machineFiles.map((name) => name.toLowerCase()));
  const hashes = new Set(iocs.machineSha256);
  const found: MachineFile[] = [];
  const unreadable: string[] = [];
  let entries = 0;
  let stopped = false;
  const first = roots.flatMap((root) => [join(root, 'Microsoft', 'Windows', 'ICM'), join(root, 'Temp')]);
  const seen = new Set<string>();
  const queue: { dir: string; depth: number }[] = [
    ...first.map((dir) => ({ dir, depth: INSTALLED_LIMITS.machineDepth - 1 })),
    ...roots.map((dir) => ({ dir, depth: 0 })),
  ];
  while (queue.length > 0 && !stopped) {
    const { dir, depth } = queue.shift() ?? { dir: '', depth: 0 };
    if (seen.has(dir)) continue;
    seen.add(dir);
    if (now() > until) {
      stopped = true;
      break;
    }
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      if (depth === 0 && roots.includes(dir)) unreadable.push(dir);
      continue;
    }
    for (const name of names) {
      entries += 1;
      if (entries > INSTALLED_LIMITS.machineEntries) {
        stopped = true;
        break;
      }
      const path = join(dir, name);
      const stat = statOrNull(path, false);
      if (stat === null) continue;
      if (stat.isDirectory() && depth + 1 < INSTALLED_LIMITS.machineDepth) queue.push({ dir: path, depth: depth + 1 });
      else if (stat.isFile() && wanted.has(name.toLowerCase())) {
        let digest: string | null = null;
        try {
          digest = stat.size <= 8 * 1024 * 1024 ? sha256(readFileSync(path)) : null;
        } catch {
          digest = null;
        }
        found.push({ path, bytes: stat.size, sha256: digest, listed: digest !== null && hashes.has(digest) });
      }
    }
  }
  return { kind: 'read', roots: [...roots], found, entries: Math.min(entries, INSTALLED_LIMITS.machineEntries), stopped, unreadable };
}

/** The whole read: every root, every skill in it once, and this machine. */
export function readInstalled(env: InstalledEnv, machine: () => MachineRead): InstalledReport {
  const sources = new Map([
    ...lockSources(readJson(join(env.home, '.agents', '.skill-lock.json')), '~/.agents/.skill-lock.json'),
    ...lockSources(readJson(join(env.cwd, 'skills-lock.json')), './skills-lock.json'),
  ]);
  const roots = skillRoots(env).map((root) => ({ ...root, exists: statOrNull(root.path, true)?.isDirectory() === true }));
  const byDirectory = new Map<string, { name: string; locations: SkillLocation[] }>();
  for (const root of roots) {
    if (!root.exists) continue;
    let names: string[];
    try {
      names = readdirSync(root.path).sort();
    } catch {
      continue;
    }
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const path = join(root.path, name);
      if (statOrNull(join(path, 'SKILL.md'), true)?.isFile() !== true) continue;
      let real: string;
      try {
        real = realpathSync(path);
      } catch {
        continue;
      }
      const entry = byDirectory.get(real) ?? { name, locations: [] };
      entry.locations.push({ scope: root.scope, path });
      byDirectory.set(real, entry);
    }
  }
  const read = [...byDirectory.entries()].map(([directory, entry]) =>
    readInstalledSkill(directory, entry.name, entry.locations, sources.get(entry.name) ?? null),
  );
  // A skill copied, not linked, to two runtimes is the same files twice: one block, every place it is.
  const skills: InstalledSkill[] = [];
  for (const skill of read) {
    const same = skills.find((other) => other.name === skill.name && other.digest === skill.digest);
    if (same === undefined) skills.push(skill);
    else same.locations.push(...skill.locations);
  }
  return {
    skills,
    roots,
    machine: machine(),
    list: { post: iocs.source.post, published: iocs.source.published, readOn: iocs.source.readOn },
  };
}

/** This machine, as `arp check --installed` reads it. */
export function thisInstall(
  env: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
  home = homedir(),
  wslUsers: () => string[] = () => wslUserDirs(),
): InstalledReport {
  const installed: InstalledEnv = { home, cwd, platform: process.platform, localAppData: env['LOCALAPPDATA'] };
  return readInstalled(installed, () => {
    const roots = machineRoots(installed, wslUsers);
    return roots === null ? { kind: 'not-windows' } : searchMachine(roots);
  });
}

const tilde = (path: string, home: string) => (path === home || path.startsWith(`${home}${sep}`) ? `~${path.slice(home.length)}` : path);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function matchText(match: IndicatorMatch): string {
  const at = match.file === undefined ? '' : ` (${match.file}${match.line === undefined ? '' : `:${match.line}`})`;
  return `${match.kind} ${match.value}${at}`;
}

/** The report a person reads: one block per skill, then this machine, then what was not read. */
export function installedText(report: InstalledReport, home: string): string {
  const out: string[] = [];
  const skillsWithMatch = report.skills.filter((skill) => skill.matches.length > 0);
  out.push(
    `${plural(report.skills.length, 'skill')} installed, read on this machine. JFrog's LeaderboardCoup indicators (${report.list.published}, read ${report.list.readOn}): found in ${skillsWithMatch.length}.`,
    `List: ${report.list.post}`,
    '',
  );
  for (const skill of [...report.skills].sort((a, b) => b.matches.length - a.matches.length || a.name.localeCompare(b.name))) {
    const where = skill.locations.map((location) => `${location.scope} ${tilde(location.path, home)}`).join(', ');
    out.push(`${skill.name}  ${where}`);
    out.push(`  source: ${skill.source === null ? 'not recorded by the skills CLI' : `${skill.source} (${skill.sourceFrom})`}`);
    out.push(`  digest: sha256:${skill.digest.slice(0, 16)}… over ${plural(skill.filesRead, 'file')} read`);
    const unnamed = skill.contents.scripts.filter((script) => !script.namedInSkillMd).map((script) => script.path);
    out.push(
      `  scripts: ${skill.contents.scripts.length === 0 ? 'none' : `${skill.contents.scripts.length}`}${
        unnamed.length === 0 ? '' : `; not named in SKILL.md: ${unnamed.slice(0, 5).join(', ')}${unnamed.length > 5 ? ` +${unnamed.length - 5}` : ''}`
      }`,
    );
    if (skill.contents.bundled.length > 0) {
      out.push(
        `  ships in node_modules: ${skill.contents.bundled.map((pkg) => `${pkg.name} (${plural(pkg.files, 'file')}, ${plural(pkg.scripts, 'script')})`).join(', ')}`,
      );
    }
    const encoded = skill.contents.hidden.filter((row) => row.kind === 'encoded block');
    if (encoded.length > 0) out.push(`  encoded blocks: ${encoded.slice(0, 5).map((row) => `${row.file}:${row.line} ${row.text}`).join('; ')}`);
    out.push(
      skill.matches.length === 0
        ? "  JFrog's indicators: none found in what was read"
        : `  JFrog's indicators found: ${skill.matches.map(matchText).join('; ')}${skill.matchesNotListed === 0 ? '' : `; +${skill.matchesNotListed} more`}`,
    );
    if (skill.notRead.length > 0) out.push(`  not read: ${skill.notRead.slice(0, 5).map((file) => `${file.path} (${file.why})`).join(', ')}${skill.notRead.length > 5 ? ` +${skill.notRead.length - 5}` : ''}`);
    out.push('');
  }
  const missing = report.roots.filter((root) => !root.exists).map((root) => tilde(root.path, home));
  out.push(`Looked in: ${report.roots.filter((root) => root.exists).map((root) => tilde(root.path, home)).join(', ') || 'no skill directory found'}`);
  if (missing.length > 0) out.push(`Not there: ${missing.join(', ')}`);
  if (report.machine.kind === 'not-windows') {
    out.push('Windows files: not looked for (neither Windows nor WSL with C: mounted).');
  } else {
    const machine = report.machine;
    const names = iocs.machineFiles.join(', ');
    out.push(
      machine.found.length === 0
        ? `Windows files (${names}): none under ${machine.roots.map((root) => tilde(root, home)).join(', ') || '%LOCALAPPDATA% (not set)'}, ${machine.entries} entries looked at${
            machine.stopped
              ? `; stopped at ${INSTALLED_LIMITS.machineEntries} entries or ${INSTALLED_LIMITS.machineMs / 1000} s, the rest not looked at (Microsoft\\Windows\\ICM and Temp were looked at first)`
              : ''
          }.`
        : `Windows files found: ${machine.found
            .map((file) => `${file.path} (${file.bytes} bytes, ${file.sha256 === null ? 'not hashed' : file.listed ? "sha256 is one JFrog lists" : 'sha256 not one JFrog lists'})`)
            .join('; ')}`,
    );
    if (machine.unreadable.length > 0) out.push(`Not readable: ${machine.unreadable.join(', ')}`);
  }
  out.push('', NOT_PROOF, '');
  return out.join('\n');
}

/** The same report as JSON, for a script. Contents are cut to what the text shows. */
export function installedJson(report: InstalledReport): string {
  return `${JSON.stringify(
    {
      list: report.list,
      roots: report.roots,
      machine: report.machine,
      skills: report.skills.map((skill) => ({
        name: skill.name,
        locations: skill.locations,
        source: skill.source,
        digest: `sha256:${skill.digest}`,
        filesRead: skill.filesRead,
        scripts: skill.contents.scripts,
        bundled: skill.contents.bundled,
        encodedBlocks: skill.contents.hidden.filter((row) => row.kind === 'encoded block'),
        indicators: skill.matches,
        indicatorsNotListed: skill.matchesNotListed,
        notRead: skill.notRead,
      })),
      note: NOT_PROOF,
    },
    null,
    2,
  )}\n`;
}
