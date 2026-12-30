/** What each file under `scripts/` is for, read from the files themselves (task 221).
 *
 *      bun run scripts/measure/scripts-audit.ts
 *      bun run scripts/measure/scripts-audit.ts --json data/measurements/scripts-audit-<date>.json
 *
 *  Read-only, over the checkout. For every `.ts` and `.mjs` file under `scripts/` outside `scripts/test/`. Any other file
 *  there (a shell script, a Python script, a Dockerfile) is listed and not read; `docs/tasks/221` classifies those by
 *  hand.
 *
 *  - **importers**: the other scripts that import it, and the tests under `scripts/test/` that do. A script another
 *    script imports holds logic that is not one run's, and belongs in a module.
 *  - **writes**: the committed paths it names on a line that writes (`writeFileSync`, `Bun.write`) or that gives an
 *    output path its default (`--out`, `out`, `target`…), quoted, templated (`skills-${id}.json`) or joined from
 *    pieces (`resolve(…, 'apps', 'web', 'public', 'og.png')`), under `apps/*\/public/`, `apps/*\/src/data/` or
 *    `data/` (`data/measurements/` excepted, which holds one run's raw output by design, ADR `0064`).
 *  - **read by**: for each path it writes, whether a file of `apps/` or `packages/` names it, or the site serves it
 *    (`apps/web/public/`). A file the product reads is produced by hand when a script writes it.
 *  - **functions**: how many it defines (`function f`, `const f = (…) =>`), a size, not a judgement.
 *
 *  Each file gets one class, the first that applies: `shared` (another script imports it), `serves` (it writes a file
 *  the product reads), `tested` (only a test imports it), `one-shot` (none of these). The class says where to look; what
 *  moves is decided per group in `docs/tasks/221`.
 *
 *  What it does not see: a path held in a variable built elsewhere, a file read through `fetch`, and logic duplicated with
 *  `packages/` under another name. The last is read by hand, group by group.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../..');
const SCRIPTS = join(ROOT, 'scripts');

type Klass = 'shared' | 'serves' | 'tested' | 'one-shot';
type Row = {
  file: string;
  dir: string;
  lines: number;
  functions: number;
  importers: string[];
  tests: string[];
  writes: { path: string; readBy: string[] }[];
  klass: Klass;
};

function walk(dir: string, out: string[] = [], others: string[] = []): { code: string[]; others: string[] } {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out, others);
    else if (/\.(ts|mjs)$/.test(name)) out.push(path);
    else others.push(path);
  }
  return { code: out, others };
}

const IMPORT = /(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

function importsOf(file: string, text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(IMPORT)) {
    const spec = match[1];
    if (spec === undefined) continue;
    found.push(resolve(dirname(file), spec).replace(/\.js$/, '.ts'));
  }
  return found;
}

/** A line that writes, or names where to write: the call, an output path's constant or default, or the usage line
 *  in the header that gives `--out` its path. */
const WRITE_SITE =
  /writeFileSync|Bun\.write|--out\b|\b(?:const|let)\s+(?:path|PATH|out|OUT|\w*_PATH)\b|\b(?:OUT|out|outPath|target|TARGET|output|OUTPUT)\w*\s*[=:(,]/;

const WRITTEN = /['"`]((?:apps\/[a-z-]+\/(?:public|src\/data)|data)\/[^'"`$]+\.(?:json|md|txt|svg|png))['"`]/g;
/** A template literal with a placeholder in the path: `data/catalogue/skills-${chainId}.json`. */
const TEMPLATED = /`((?:apps\/[a-z-]+\/(?:public|src\/data)|data)\/(?:[^`$]|\$\{[^}]*\})+\.(?:json|md|txt|svg|png))`/g;
/** A path joined from pieces: `resolve(…, 'apps', 'web', 'public', 'og.png')`. */
const JOINED = /\b(?:resolve|join)\(([^)]*)\)/g;

function joinedPaths(line: string): string[] {
  const paths: string[] = [];
  for (const match of line.matchAll(JOINED)) {
    const pieces = [...(match[1] ?? '').matchAll(/['"]([^'"]+)['"]/g)].map((piece) => piece[1] ?? '');
    const at = pieces.findIndex((piece) => piece === 'apps' || piece === 'data');
    if (at === -1) continue;
    const path = pieces.slice(at).join('/');
    if (/^(?:apps\/[a-z-]+\/(?:public|src\/data)|data)\/.+\.(?:json|md|txt|svg|png)$/.test(path)) paths.push(path);
  }
  return paths;
}

function writesOf(text: string): string[] {
  if (!/writeFileSync|Bun\.write/.test(text)) return [];
  const paths = new Set<string>();
  for (const line of text.split('\n')) {
    if (/^\s*import\b/.test(line)) continue;
    if (!WRITE_SITE.test(line)) continue;
    const found = [...line.matchAll(WRITTEN), ...line.matchAll(TEMPLATED), ...line.matchAll(USAGE_OUT)].map((match) => match[1]);
    for (const path of [...found, ...joinedPaths(line)]) if (path !== undefined && !path.startsWith('data/measurements/')) paths.add(path);
  }
  return [...paths].sort();
}

/** `--out <path>` in a usage line, unquoted. */
const USAGE_OUT = /--out\s+((?:apps\/[a-z-]+\/(?:public|src\/data)|data)\/[^\s\]]+\.json)/g;

const FUNCTION = /^\s*(?:export\s+)?(?:async\s+)?function\s+\w+|^\s*(?:export\s+)?const\s+\w+\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/gm;

function productFiles(): { path: string; text: string }[] {
  const files: { path: string; text: string }[] = [];
  for (const top of ['apps', 'packages']) {
    const walkProduct = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (['node_modules', 'dist', 'dist-mcpb', 'public', 'coverage'].includes(name)) continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walkProduct(path);
        else if (/\.(ts|tsx|json|conf)$/.test(name) && !name.endsWith('.test.ts') && !name.endsWith('.test.tsx'))
          files.push({ path: relative(ROOT, path), text: readFileSync(path, 'utf8') });
      }
    };
    walkProduct(join(ROOT, top));
  }
  return files;
}

function readersOf(path: string, product: { path: string; text: string }[]): string[] {
  const readers: string[] = [];
  if (path.startsWith('apps/web/public/')) readers.push('served by the site');
  const base = path.split('/').pop() ?? path;
  // A placeholder in the name matches any text there: `skills-${chainId}.json` is read as `skills-13579.json`.
  const name = new RegExp(base.split(/\$\{[^}]*\}/).map((part) => part.replace(/[.*+?^()|[\]\\{}$]/g, '\\$&')).join('[\\w.-]*'));
  for (const file of product) if (file.path !== path && name.test(file.text)) readers.push(file.path);
  return readers;
}

const walked = walk(SCRIPTS);
const all = walked.code;
const tests = all.filter((file) => file.startsWith(join(SCRIPTS, 'test')));
const subjects = all.filter((file) => !file.startsWith(join(SCRIPTS, 'test')));
const texts = new Map(all.map((file) => [file, readFileSync(file, 'utf8')]));
const importsBy = new Map(all.map((file) => [file, importsOf(file, texts.get(file) ?? '')]));
const product = productFiles();

const rows: Row[] = subjects.map((file) => {
  const text = texts.get(file) ?? '';
  const importers = subjects.filter((other) => other !== file && importsBy.get(other)?.includes(file));
  const testers = tests.filter((test) => importsBy.get(test)?.includes(file));
  const writes = writesOf(text).map((path) => ({ path, readBy: readersOf(path, product) }));
  const klass: Klass =
    importers.length > 0 ? 'shared' : writes.some((w) => w.readBy.length > 0) ? 'serves' : testers.length > 0 ? 'tested' : 'one-shot';
  return {
    file: relative(ROOT, file),
    dir: relative(SCRIPTS, dirname(file)) || '.',
    lines: text.split('\n').length,
    functions: [...text.matchAll(FUNCTION)].length,
    importers: importers.map((f) => relative(ROOT, f)),
    tests: testers.map((f) => relative(ROOT, f)),
    writes,
    klass,
  };
});
rows.sort((a, b) => a.klass.localeCompare(b.klass) || a.file.localeCompare(b.file));

const byKlass = (klass: Klass) => rows.filter((row) => row.klass === klass);
console.log(`.ts and .mjs files under scripts/ (tests excepted)  ${rows.length}   tests  ${tests.length}   other files, not classified  ${walked.others.length}`);
for (const klass of ['shared', 'serves', 'tested', 'one-shot'] as const) console.log(`  ${klass.padEnd(9)} ${byKlass(klass).length}`);
console.log('\nshared — imported by another script');
for (const row of byKlass('shared')) console.log(`  ${row.file.padEnd(52)} ${String(row.importers.length).padStart(2)} importers  ${row.functions} fns`);
console.log('\nserves — writes a file the product reads');
for (const row of byKlass('serves'))
  for (const write of row.writes.filter((w) => w.readBy.length > 0))
    console.log(`  ${row.file.padEnd(52)} -> ${write.path}  (${write.readBy.slice(0, 3).join(', ')}${write.readBy.length > 3 ? ', …' : ''})`);
console.log('\nother files — not read here, classified by hand in docs/tasks/221');
for (const other of walked.others) console.log(`  ${relative(ROOT, other)}`);
console.log('\ntested — only a test imports it');
for (const row of byKlass('tested')) console.log(`  ${row.file.padEnd(52)} ${row.functions} fns`);

const jsonAt = process.argv.indexOf('--json');
const out = jsonAt === -1 ? undefined : process.argv[jsonAt + 1];
if (out !== undefined) {
  writeFileSync(out, `${JSON.stringify({ measured_at: new Date().toISOString(), script: 'scripts/measure/scripts-audit.ts', rows, others: walked.others.map((other) => relative(ROOT, other)) }, null, 2)}\n`);
  console.log(`\nwrote ${out}`);
}
