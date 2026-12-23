/**
 * Which catalogued repositories GitHub now spells otherwise (task 197, ADR `0234`). On 1155 `/list-tool` uses the
 * spelling already on a graph, 1155's then 13579's, and GitHub's `full_name` only when none is: a repository whose
 * `full_name` differs only in case keeps the catalogue's id; one GitHub redirects to another repository does not.
 *
 *      bun run scripts/measure/catalogue-repo-spellings.ts      # GITHUB_TOKEN optional, for the rate limit
 */
import catalogue from '../../data/catalogue/skills-13579.json';

const rows = (catalogue.skills as { url: string; atom?: string }[]).filter((row) => typeof row.atom === 'string');
const byRepo = new Map<string, number>();
for (const row of rows) {
  const repo = /^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)/.exec(row.url)?.[1];
  if (repo !== undefined) byRepo.set(repo, (byRepo.get(repo) ?? 0) + 1);
}
const token = process.env['GITHUB_TOKEN'];
const caseOnly: Record<string, string> = {};
const moved: Record<string, string> = {};
for (const repo of byRepo.keys()) {
  const response = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { accept: 'application/vnd.github+json', ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) },
  });
  if (!response.ok) throw new Error(`${repo}: GitHub answered ${response.status}`);
  const fullName = String(((await response.json()) as { full_name?: unknown }).full_name);
  if (fullName === repo) continue;
  if (fullName.toLowerCase() === repo.toLowerCase()) caseOnly[repo] = fullName;
  else moved[repo] = fullName;
}
const count = (repos: Record<string, string>) => Object.keys(repos).reduce((sum, repo) => sum + (byRepo.get(repo) ?? 0), 0);
console.log(
  JSON.stringify(
    {
      measuredAt: new Date().toISOString(),
      rowsWithId: rows.length,
      repositories: byRepo.size,
      caseOnly: { repositories: caseOnly, rows: count(caseOnly) },
      moved: { repositories: moved, rows: count(moved) },
    },
    null,
    2,
  ),
);
