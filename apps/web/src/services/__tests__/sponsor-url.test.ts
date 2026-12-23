import {describe, expect, it} from "vitest";

import {SPONSOR_URL, sponsorUrlFor} from "../sponsor-url";

describe("sponsorUrlFor (ADR 0235)", () => {
    it("gives testnet its service, mainnet none unless configured, and no other chain one", () => {
        expect(sponsorUrlFor(13579)).toBe(SPONSOR_URL);
        // The test build sets no `VITE_ARP_SPONSOR_URL_MAINNET`, and mainnet has no local default.
        expect(sponsorUrlFor(1155)).toBeUndefined();
        expect(sponsorUrlFor(8453)).toBeUndefined();
    });
});
