/** No file binds itself to testnet 13579 except the ones listed here, each with its reason (ADR `0235`).
 *
 *      bun run check:chain-binding
 *
 *  The web app reads and writes on the chain the reader chose (`lib/chain-choice.ts`). A new import of
 *  testnet's deployment record, of `intuitionTestnet` or of a `-13579.json` reading puts a testnet fact
 *  under a mainnet label, and `tsc`, `eslint` and the tests are all green while it does: that is how
 *  Pulse, the line words and the x402 feed stayed on 13579 after the toggle shipped.
 *
 *  It reads import statements in `src`, static and dynamic, tests left out, and nothing else: a chain
 *  id compared as a number (`chainId === 13579`) is not an import, and a comment naming a file is not
 *  one either. A testnet-derived file whose name does not say `13579` (`src/data/skill-catalogue.json`)
 *  passes it too; that one is read on `RepoPage` only, behind `isMainnet`.
 *  Exits non-zero with the offending files and the import that put each there.
 */
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join, relative} from "node:path";

const ROOT = "src";

/** Where a testnet binding is the design, not a leftover. A new entry needs its reason here. */
const ALLOWED: Record<string, string> = {
    "lib/deployments.ts": "holds both chains' records; the testnet one is exported for ARP's own contracts",
    "lib/chains.ts": "defines the testnet chain",
    "lib/chain-choice.ts": "builds the testnet choice",
    "lib/clients.ts": "one read client per chain",
    "lib/wagmi.ts": "the wallet is configured for both chains",
    "lib/sponsor.ts": "testnet's sponsor address may be overridden by the environment; mainnet's may not",
    "lib/chain-amounts.ts": "an activity entry with no chain id predates the field and was on testnet",
    "components/brand/ActivityLog.tsx": "the same: an entry with no chain id was on testnet",
    "services/agent-feed-live.ts": "a receipt is read on the chain its event names, either one",
    "services/erc8004-connector.ts": "ARP's IdentityRegistry is on 13579 and nowhere else",
    "services/identity-mint.ts": "testnet mints into ARP's registry on 13579; mainnet mints on Base",
    "services/smart-account.ts": "the delegation flow's Smart Account, on 13579 only (future/hire-loop)",
    "hooks/use-agent-import.ts": "the import is testnet only (task 129)",
    "pages/AgentImport.tsx": "the import is testnet only (task 129)",
    "services/agents-reachable.ts": "the sieve's reading names its directory chain; the page compares it",
    "services/agent-contents.ts": "a sieve row is keyed by the agent's own chain and id",
};

const BINDING = [
    /import\s+\w+\s+from\s+"[^"]*-13579\.json"/,
    /import\(\s*"[^"]*-13579\.json"\s*\)/,
    /import\s*\{[^}]*\bintuitionTestnet\b[^}]*\}\s*from/,
    /import\s*\{[^}]*\bdeployments\b[^}]*\}\s*from\s*"[^"]*deployments"/,
];

function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "__tests__" ? [] : walk(path);
        return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
}

const offenders: string[] = [];
for (const path of walk(ROOT)) {
    const file = relative(ROOT, path);
    if (file in ALLOWED) continue;
    // Imports span lines; joining them keeps a `{…}` list in one string.
    const text = readFileSync(path, "utf8").replace(/\n\s*/g, " ");
    const hit = BINDING.map((pattern) => text.match(pattern)?.[0]).find((match) => match !== undefined);
    if (hit !== undefined) offenders.push(`${file}: ${hit}`);
}

if (offenders.length > 0) {
    console.error(`Bound to testnet 13579 outside the allowed list (check-chain-binding.ts):\n${offenders.join("\n")}`);
    process.exit(1);
}
console.log(`No file binds itself to testnet outside the ${Object.keys(ALLOWED).length} allowed.`);
