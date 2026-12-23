import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// The image's context is an allowlist (Dockerfile.dockerignore). A data file the service imports
// but the list does not name is missing from the image, and the service dies at start: task 192
// imported data/deployments/1155.json and the hosted sponsor answered 503 until it was named.
const ROOT = resolve(import.meta.dir, '../../..');
const SOURCES = [resolve(ROOT, 'apps/sponsor/src'), resolve(ROOT, 'packages/protocol/src')];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : [],
  );
}

function importedDataFiles(): string[] {
  const found = new Set<string>();
  for (const file of SOURCES.flatMap(files)) {
    for (const match of readFileSync(file, 'utf8').matchAll(/from '((?:\.\.\/)+data\/[^']+)'/g)) {
      found.add(relative(ROOT, resolve(file, '..', match[1] ?? '')));
    }
  }
  return [...found].sort();
}

describe('the sponsor image', () => {
  const allowed = readFileSync(resolve(ROOT, 'apps/sponsor/Dockerfile.dockerignore'), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('!'))
    .map((line) => line.slice(1).trim());

  it('names every data file the service imports', () => {
    const imported = importedDataFiles();
    expect(imported).toContain('data/deployments/1155.json');
    expect(imported.filter((path) => !allowed.includes(path))).toEqual([]);
  });
});
