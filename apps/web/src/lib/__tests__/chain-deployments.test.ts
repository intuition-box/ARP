import {describe, expect, it} from "vitest";

import {choiceFor} from "../chain-choice";
import {explorerTxUrl} from "../chain-amounts";
import {deploymentFor} from "../deployments";
import {lineVocabularyFor} from "../line-vocabulary";

const HASH = `0x${"ab".repeat(32)}` as const;

describe("a deployment record per chain (ADR 0235)", () => {
    it("reads each chain's own record, never one copied across", () => {
        const testnet = deploymentFor(13579);
        const mainnet = deploymentFor(1155);
        expect(testnet?.graphqlUrl).toBe("https://testnet.intuition.sh/v1/graphql");
        expect(mainnet?.graphqlUrl).toBe("https://mainnet.intuition.sh/v1/graphql");
        expect(mainnet?.multiVault).toBe("0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e");
        // Two different atoms: both deployment records say never to copy it across chains.
        expect(testnet?.inContextOf).not.toBe(mainnet?.inContextOf);
        expect(mainnet?.inContextOf).toBe("0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390");
    });

    it("has ARP's registry on testnet only", () => {
        expect(deploymentFor(13579)?.identityRegistry).toMatch(/^0x[0-9a-fA-F]{40}$/);
        expect(deploymentFor(1155)?.identityRegistry).toBeNull();
    });

    it("names the line payers, checksummed and once each", () => {
        expect(deploymentFor(1155)?.linePayers).toEqual(["0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9"]);
        const testnet = deploymentFor(13579)?.linePayers ?? [];
        expect(testnet).toContain("0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9");
        expect(new Set(testnet).size).toBe(testnet.length);
    });

    it("has none for a chain ARP does not address", () => {
        expect(deploymentFor(8453)).toBeNull();
    });

    it("rides on the chain choice", () => {
        expect(choiceFor(true).deployment.chainId).toBe(1155);
        expect(choiceFor(false).deployment.chainId).toBe(13579);
    });
});

describe("lineVocabularyFor", () => {
    it("takes the chain's own words and payers", () => {
        const mainnet = lineVocabularyFor(choiceFor(true).deployment);
        expect(mainnet).toMatchObject({chainId: 1155, inContextOf: choiceFor(true).deployment.inContextOf});
        expect(mainnet.payers).toEqual(choiceFor(true).deployment.linePayers);
        expect(lineVocabularyFor(choiceFor(false).deployment).chainId).toBe(13579);
    });
});

describe("explorerTxUrl", () => {
    it("reads an unknown chain as testnet, as an entry from before chainId was kept", () => {
        expect(explorerTxUrl(1, HASH)).toBe(`https://testnet.explorer.intuition.systems/tx/${HASH}`);
    });
});
