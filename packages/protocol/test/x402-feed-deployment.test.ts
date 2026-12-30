import {describe, expect, it} from "vitest";

import mainnet from "../../../data/deployments/1155.json";
import testnet from "../../../data/deployments/13579.json";
import {x402FeedDeployment, x402FeedPath} from "../src/arp/x402-feed-deployment.js";

const records = {testnet, mainnet};

describe("x402FeedDeployment", () => {
    it("reads 13579's registry, its binding's in context of, its two payers and both of its sponsor's addresses", () => {
        const main = x402FeedDeployment("main", records);
        expect(main).toEqual({
            chain: testnet.chain,
            multiVault: testnet.intuition.multiVault,
            identityRegistry: testnet.arp.identityRegistry,
            inContextOf: testnet.arp.endpointBinding.inContextOf,
            payers: [testnet.arp.deployer, testnet.arp.sponsor],
            verifiers: [testnet.arp.sponsor, testnet.arp.sponsorV1],
            defaultSponsorUrl: "",
            payeeNetwork: "eip155:8453",
        });
        expect(x402FeedDeployment("test", records)).toEqual({...main, payeeNetwork: "eip155:84532"});
    });

    it("reads 1155 with no registry, its lines' in context of, its one sponsor and the service its record names", () => {
        expect(x402FeedDeployment("mainnet", records)).toEqual({
            chain: mainnet.chain,
            multiVault: mainnet.intuition.multiVault,
            identityRegistry: null,
            inContextOf: mainnet.arp.lines.inContextOf,
            payers: [mainnet.arp.sponsor],
            verifiers: [mainnet.arp.sponsor],
            defaultSponsorUrl: mainnet.arp.sponsorUrl,
            payeeNetwork: "eip155:8453",
        });
        expect(x402FeedDeployment("mainnet", {testnet, mainnet: {...mainnet, arp: {...mainnet.arp, sponsorUrl: null}}}).defaultSponsorUrl).toBe("");
    });

    it("names where each feed is served", () => {
        expect(x402FeedPath("main")).toBe("apps/web/public/feeds/x402-outcomes.json");
        expect(x402FeedPath("test")).toBe("apps/web/public/feeds/x402-outcomes-test.json");
        expect(x402FeedPath("mainnet")).toBe("apps/web/public/feeds/x402-outcomes-1155.json");
    });
});
