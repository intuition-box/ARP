export {};

/** How many `eip155` Caip10 atoms are spelled in lower case, on testnet 13579 and mainnet 1155. Read-only.
 *
 *  ADR `0215` writes a buyer's account atom checksummed and says that spelling is the predominant one, not the only
 *  one. This is the count behind that sentence. An address with no letter in it matches both patterns.
 *
 *      bun run scripts/measure/caip10-spelling.ts
 */
const CHAINS = [
    {chain: 13579, url: "https://testnet.intuition.sh/v1/graphql"},
    {chain: 1155, url: "https://mainnet.intuition.sh/v1/graphql"},
];
const LOWER = "caip10:eip155:[0-9]+:0x[0-9a-f]{40}";
const ANY = "caip10:eip155:[0-9]+:0x[0-9a-fA-F]{40}";

async function count(url: string, pattern: string): Promise<number> {
    const query = `query($p: String!) { atoms_aggregate(where: {type: {_eq: "Caip10"}, data: {_similar: $p}}) { aggregate { count } } }`;
    const res = await fetch(url, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({query, variables: {p: pattern}})});
    const body = (await res.json()) as {data?: {atoms_aggregate?: {aggregate?: {count?: number}}}};
    const n = body.data?.atoms_aggregate?.aggregate?.count;
    if (typeof n !== "number") throw new Error(`${url}: no count in ${JSON.stringify(body).slice(0, 200)}`);
    return n;
}

for (const {chain, url} of CHAINS) {
    const [lower, all] = await Promise.all([count(url, LOWER), count(url, ANY)]);
    console.log(`${chain}: ${lower} of ${all} eip155 Caip10 atoms in lower case (${new Date().toISOString()})`);
}
