import {thingDocument, thingUri, type AgentThing} from "./agent-atom.js";
import {normaliseToolUrl} from "./tool-url.js";

export {InvalidToolUrlError, normaliseToolUrl} from "./tool-url.js";

/**
 * A tool's atom, derived from its URL and nothing else.
 *
 * ## The problem this solves
 *
 * An atom's id is the hash of its data, so two atoms are the same atom only if their bytes match
 * exactly. Measured on mainnet 1155 on 2026-10-19 with `scripts/measure/tool-atom-shape.ts` and the
 * `ToolAtomByUrl` query: `https://github.com` already resolves **five** distinct `Thing` atoms —
 * two labelled `GitHub`, three `github.com`. One URL, five markets, none of which can be merged
 * because Intuition has no deletion.
 *
 * The cause is that the Thing's `name` is whatever the person registering typed. A free-text field
 * inside a hashed document is a duplicate generator.
 *
 * ## The fix
 *
 * Every field of a tool's Thing is a **pure function of the normalised URL**. Nobody picks a name,
 * so nobody can pick a different one. Same URL in, same document out, same CID, same atom id — on
 * any machine, with no credential and no network.
 *
 * That is the same property `canonicalAgentThing` has for agents, for the same reason, and it
 * is why the agent recipe's fallbacks are frozen rather than improved.
 *
 * ## What is given up
 *
 * A human-chosen label. A reader sees `github.com/crytic/slither`, not `Slither`. That is the trade
 * and it is deliberate: a name is recoverable later (a `has alias` edge, a UI-side display map),
 * a fragmented market is not.
 */

/** The one description every tool atom carries. Fixed, so it contributes nothing to the hash. */
export const TOOL_THING_DESCRIPTION =
    "A tool identified by its URL, so every declaration of its use lands on one atom.";

/**
 * The Thing for a tool URL. Every field derives from {@link normaliseToolUrl}'s output.
 *
 * `name` is the normalised URL without its scheme — the shortest form that is still unambiguous,
 * and what a reader of the graph sees as the atom's label.
 */
export function toolThing(url: string): AgentThing {
    const normalised = normaliseToolUrl(url);
    return {
        name: normalised.slice("https://".length),
        description: TOOL_THING_DESCRIPTION,
        image: "",
        url: normalised,
    };
}

/**
 * `ipfs://<cid>` of a tool's Thing — the atom's `data`, computable before anything is pinned.
 *
 * The id and the plan need nothing pinned. Pin the document before the atom is created, because
 * Intuition's indexer resolves `value.thing` from the CID and labels an atom it cannot read `Unknown`
 * (task 162, ADR `0213`). Same split as {@link thingUri}'s note for agents.
 */
export function toolAtomUri(url: string): string {
    return thingUri(toolThing(url));
}

/** The exact bytes to pin for a tool's atom to be readable. */
export function toolThingDocument(url: string): string {
    return thingDocument(toolThing(url));
}

/** Whether {@link normaliseToolUrl} can handle this URI, so a caller can branch without catching. */
export function isToolUrl(uri: string): boolean {
    try {
        normaliseToolUrl(uri);
        return true;
    } catch {
        return false;
    }
}
