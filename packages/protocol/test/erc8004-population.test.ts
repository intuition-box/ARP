import {describe, expect, it} from "vitest";

import {highestTokenId, ownerOfExists} from "../src/erc8004-population.js";

describe("highestTokenId", () => {
    it("finds the highest minted id by doubling then halving", async () => {
        const asked: number[] = [];
        const minted = (top: number) => async (id: number) => {
            asked.push(id);
            return id <= top;
        };
        expect(await highestTokenId(minted(309_123))).toBe(309_123);
        expect(asked.length).toBeLessThan(45);
        expect(await highestTokenId(minted(1))).toBe(1);
        expect(await highestTokenId(minted(2))).toBe(2);
    });

    it("is 0 when no token is minted, and stops doubling once past 2^26", async () => {
        expect(await highestTokenId(async () => false)).toBe(0);
        expect(await highestTokenId(async () => true)).toBe(2 ** 27 - 1);
    });
});

describe("ownerOfExists", () => {
    it("reads an outage as no token", async () => {
        const exists = ownerOfExists("http://127.0.0.1:1", "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432");
        expect(await exists(1)).toBe(false);
    });
});
