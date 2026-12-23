/** The spellings of a GitHub repository already on the graph, for `POST /list-tool` (ADR `0123`).
 *
 *  A repository atom's label is its normalised URL without the scheme, `github.com/<owner>/<repo>`
 *  (`toolThing`). The label is matched case-insensitively and exactly: `_ilike` with `%`, `_` and `\`
 *  escaped, so a repository name holding an underscore is not a wildcard. Only `Thing` atoms are
 *  asked for, with their ids, so the route can keep a spelling only when its id is the repository
 *  atom's own: a plain-string atom carrying the same text is not a spelling.
 */
const FETCH_TIMEOUT_MS = 10_000;

export type RepoSpelling = { spelling: string; termId: string };

export async function repoSpellingsOnGraph(
  graphqlUrl: string,
  repo: string,
): Promise<RepoSpelling[]> {
  const pattern = `github.com/${repo}`.replace(/[\\%_]/g, (match) => `\\${match}`);
  const response = await fetch(graphqlUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query:
        'query($p: String!) { atoms(where: {label: {_ilike: $p}, type: {_eq: "Thing"}}, limit: 25) { term_id label } }',
      variables: { p: pattern },
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`the indexer answered HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: { atoms?: { term_id: string; label: string | null }[] };
  };
  if (body.data?.atoms === undefined) throw new Error('the indexer gave no atoms');
  return body.data.atoms
    .filter((atom) => (atom.label ?? '').toLowerCase() === `github.com/${repo}`.toLowerCase())
    .map((atom) => ({
      spelling: (atom.label ?? '').slice('github.com/'.length),
      termId: atom.term_id,
    }));
}

/**
 * The spellings on several graphs, each once, in the order the graphs are given (task 197, ADR `0234`). `/list-tool`
 * keeps one only when its id is the repository atom's own on this chain's MultiVault, so a spelling read on another
 * chain's graph is accepted for the id it computes to, never for its term id there.
 */
export async function repoSpellingsOnGraphs(
  graphqlUrls: readonly string[],
  repo: string,
  read: (graphqlUrl: string, repo: string) => Promise<RepoSpelling[]> = repoSpellingsOnGraph,
): Promise<RepoSpelling[]> {
  const seen = new Set<string>();
  const out: RepoSpelling[] = [];
  for (const url of graphqlUrls) {
    for (const row of await read(url, repo)) {
      if (seen.has(row.spelling)) continue;
      seen.add(row.spelling);
      out.push(row);
    }
  }
  return out;
}
