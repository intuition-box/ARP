import mainnetJson from "../../../../data/deployments/1155.json";
import deploymentsJson from "../../../../data/deployments/13579.json";

import {getAddress, isAddress, type Address, type Hex} from "viem";

/**
 * Typed view of `data/deployments/13579.json`. The JSON is the canonical record
 * of chain state for Intuition Testnet (chain metadata, external addresses
 * for MetaMask Delegation Framework + Intuition MultiVault, deployed ARP
 * contracts, seeded modules, created atoms).
 *
 * Importing the JSON at module load lets Vite bundle it into the app —
 * future deployments only need to re-run the deploy + seed scripts and
 * commit the updated file; the UI picks it up at next build.
 *
 * If you need to consume this in a non-Vite context (e.g., the CLI demo
 * script in scripts/), load the file at runtime via `fs.readFileSync`
 * instead — Vite's `import` of JSON does not survive a Bun script
 * execution path.
 */
export const deployments = deploymentsJson as Deployments;

export type Deployments = {
    chain: {
        name: string;
        chainId: number;
        chainIdHex: string;
        nativeCurrency: {name: string; symbol: string; decimals: number};
        rpcUrl: string;
        explorerUrl: string;
        graphqlUrl: string;
    };
    intuition: {multiVault: Address};
    metamaskDelegationFramework: {
        version: string;
        delegationManager: Address;
        entryPoint: Address;
        simpleFactory: Address;
        implementations: {
            hybridDeleGator: Address;
            multiSigDeleGator: Address;
            eip7702StatelessDeleGator: Address;
        };
        enforcers: Record<string, Address>;
    };
    arp: {
        deployer: Address;
        deployedAt: string;
        moduleRegistry: Address;
        domainScopeEnforcer: Address;
        trustStakeCapEnforcer: Address;
        identityRegistry: Address;
        /** The predicates nested claims are written with on this chain (ADRs `0095`, `0135`). */
        endpointBinding: {hasEndpoint: Hex; inContextOf: Hex};
        /** ARP's sponsoring service's sending address on this chain (task 58). */
        sponsor: Address;
        deployedTxs: {
            moduleRegistry: Hex;
            domainScopeEnforcer: Hex;
            trustStakeCapEnforcer: Hex;
            identityRegistry: Hex;
        };
        explorerLinks: Record<string, string>;
        modules: Array<{
            id: string;
            name: string;
            domain: string;
            schemaURI: string;
            creator: Address;
            tx: Hex;
        }>;
        intuitionAtoms: Array<{
            atomId: Hex;
            uri: string;
            tx: Hex;
        }>;
    };
};

/**
 * The ERC-8004 registry an agent on this chain lives in, or `undefined` for the canonical one.
 *
 * **ARP's own testnet agents were unreachable without this.** `/agent/13579/4` answered *"No agent
 * there"*: the panel resolved every chain against `DEFAULT_IDENTITY_REGISTRY`, the canonical
 * `0x8004A169…e539a432` on Base, which has no code on 13579. So the rig agents that carry the only
 * real `uses` edges this project has written had no page of their own, while their glyph rendered
 * fine in the claim rows of a tool's page.
 *
 * It asks the deployment record rather than naming a chain: `deployments.chain.chainId` is whichever
 * chain this file describes, so the comparison stays true if that ever changes.
 *
 * `undefined` for every other chain, which lets `resolveRef` apply the canonical default — the
 * right answer for Base, and the one `rules/portability.md` wants the package to keep making on its
 * own.
 */
export function identityRegistryFor(chainId: number): Address | undefined {
    return chainId === deployments.chain.chainId ? deployments.arp.identityRegistry : undefined;
}

/**
 * What a page needs from a chain's deployment record, the same shape on both chains, so a reader
 * takes it from the chain choice instead of importing one chain's file.
 *
 * The two records differ: 13579 holds ARP's registries, 1155 holds none (ADR `0025`), and the
 * `in context of` atom a line is written with is a different atom on each (both files say so).
 * `identityRegistry` is `null` where ARP deployed none.
 */
export type ChainDeployment = {
    chainId: number;
    rpcUrl: string;
    explorerUrl: string;
    graphqlUrl: string;
    multiVault: Address;
    /** The `in context of` atom a line's domain is written with on this chain. */
    inContextOf: Hex;
    /** The sponsoring service's sending address on this chain. */
    sponsor: Address;
    /** The wallets ARP pays from here: their positions pay for a line and say nothing by it (ADR `0144`). */
    linePayers: readonly Address[];
    identityRegistry: Address | null;
};

/** Typed view of `data/deployments/1155.json`: only the fields a page reads. */
type MainnetRecord = {
    chain: {chainId: number; rpcUrl: string; explorerUrl: string; graphqlUrl: string};
    intuition: {multiVault: string};
    arp: {lines: {inContextOf: string}; sponsor: string; identityRegistry: string | null};
    deployedBy: string;
};

function uniqueAddresses(raw: readonly string[]): Address[] {
    const out: Address[] = [];
    for (const value of raw) {
        if (!isAddress(value, {strict: false})) continue;
        const address = getAddress(value);
        if (!out.includes(address)) out.push(address);
    }
    return out;
}

const TESTNET: ChainDeployment = {
    chainId: deployments.chain.chainId,
    rpcUrl: deployments.chain.rpcUrl,
    explorerUrl: deployments.chain.explorerUrl,
    graphqlUrl: deployments.chain.graphqlUrl,
    multiVault: deployments.intuition.multiVault,
    inContextOf: deployments.arp.endpointBinding.inContextOf,
    sponsor: deployments.arp.sponsor,
    // The deployer sent for the sponsor until it was hosted with its own key (ADR `0149`).
    linePayers: uniqueAddresses([deployments.arp.deployer, deployments.arp.sponsor]),
    identityRegistry: deployments.arp.identityRegistry,
};

// The JSON is checked in and typed by hand here; `MainnetRecord` names only what is read below.
const mainnet = mainnetJson as MainnetRecord;

const MAINNET: ChainDeployment = {
    chainId: mainnet.chain.chainId,
    rpcUrl: mainnet.chain.rpcUrl,
    explorerUrl: mainnet.chain.explorerUrl,
    graphqlUrl: mainnet.chain.graphqlUrl,
    multiVault: getAddress(mainnet.intuition.multiVault),
    // Hex by construction: `scripts/measure/nested-triples.ts` read it from mainnet's graph.
    inContextOf: mainnet.arp.lines.inContextOf as Hex,
    sponsor: getAddress(mainnet.arp.sponsor),
    // ADR `0232`: readers count the sponsoring wallet among the line payers on 1155.
    linePayers: uniqueAddresses([mainnet.arp.sponsor]),
    identityRegistry: null,
};

/** The deployment record of an Intuition chain ARP addresses, or `null` for any other chain. */
export function deploymentFor(chainId: number): ChainDeployment | null {
    if (chainId === TESTNET.chainId) return TESTNET;
    if (chainId === MAINNET.chainId) return MAINNET;
    return null;
}
