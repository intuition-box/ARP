import {
    assembleX402Feed,
    fundingSummary,
    type FundingPayment,
    type PayerTransfers,
    type X402EndpointDeclared,
    type X402EndpointOffers,
    type X402EndpointSummary,
    type X402FeedRecord,
} from "@arp-protocol/core";
import {screen, within} from "@testing-library/react";
import {getAddress, type Hex} from "viem";
import {afterEach, describe, expect, it, vi} from "vitest";

import {renderWithProviders} from "../test/render";
import {fundingOf} from "../services/x402-endpoint";

import {X402EndpointPage} from "./X402EndpointPage";

/**
 * Task 167, ADR `0218`: a synthetic Base Sepolia test feed, built by the protocol's own `assembleX402Feed` and
 * `fundingSummary` from seeded payers in Felix's shape: 21 payers, 14 funded by the payee, which carry the volume.
 */
const SEPOLIA = "eip155:84532";
const USDC_SEPOLIA = getAddress("0x036CbD53842c5426634e7929541eC2318f3dCF7e");
const SELLER = "https://seller.arp.intuition.box/weather";
const PAYEE = getAddress("0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea");
const hex = (n: number, width: number) => `0x${n.toString(16).padStart(width, "0")}` as Hex;

function record(over: Partial<X402FeedRecord>): X402FeedRecord {
    return {
        endpoint: SELLER,
        endpoint_canonical: SELLER,
        outcome: "worked",
        reason: null,
        domain: null,
        settlement_tx: hex(1, 64),
        network: SEPOLIA,
        payer: PAYEE,
        pay_to: PAYEE,
        amount: "1000",
        asset: USDC_SEPOLIA,
        paid_at: "2026-12-04T10:14:10.000Z",
        writer: PAYEE,
        backed_by: "position",
        line_id: hex(2, 64),
        written_at: "2026-12-04T10:25:22.000Z",
        signed_request: null,
        signed_by_payer: false,
        price: "1000",
        payee_check: "live",
        payee_checked_at: "2026-12-04T10:20:00.000Z",
        ...over,
    };
}

function felixFeed() {
    const T0 = 1_765_000_000;
    const payments: FundingPayment[] = [];
    const transfers = new Map<string, PayerTransfers>();
    const records: X402FeedRecord[] = [];
    let n = 0;
    for (let i = 1; i <= 21; i += 1) {
        const payer = getAddress(hex(0x1000 + i, 40));
        const funder = i <= 14 ? PAYEE : getAddress(hex(0x2000 + i, 40));
        transfers.set(payer.toLowerCase(), {
            inflows: [
                {
                    from: funder,
                    to: payer,
                    value: 5_000_000n,
                    block: 1n,
                    logIndex: 0,
                    tx: hex(9_000 + i, 64),
                    at: T0 - 600,
                },
            ],
            outflows: [],
        });
        for (let k = 0; k < (i <= 14 ? 100 : 1); k += 1) {
            n += 1;
            payments.push({
                payer,
                payTo: PAYEE,
                amount: 1000n,
                block: 2n + BigInt(n),
                logIndex: 0,
                tx: hex(n, 64),
                at: T0 + n,
            });
        }
        records.push(
            record({payer, writer: payer, settlement_tx: hex(n, 64), line_id: hex(50_000 + i, 64)}),
        );
    }
    const funding = fundingSummary({
        network: SEPOLIA,
        asset: USDC_SEPOLIA,
        payments,
        payees: [PAYEE],
        transfers,
        rails: new Set(),
    });
    return {
        test: true,
        ...assembleX402Feed({
            records,
            generatedAt: "2026-12-15T00:00:00.000Z",
            trace: {chain: "eip155:13579", graphql: "https://testnet.intuition.sh/v1/graphql"},
            policy: new Map([[SEPOLIA, {assets: [USDC_SEPOLIA]}]]),
            signedRequestsFrom: null,
            verifiedBy: null,
            payeeNetwork: SEPOLIA,
            funding: {byEndpoint: {[SELLER]: funding}, byPayee: {[PAYEE]: funding}, unread: null},
        }),
    };
}

function serve(body: unknown) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(body), {status: 200})),
    );
}

afterEach(() => vi.unstubAllGlobals());

const at = (query: string) =>
    renderWithProviders(<X402EndpointPage />, {route: {path: "/x402", at: `/x402${query}`}});
const BLOCK = "Where the payers' money came from";
/** The block's text without the hints' "?" buttons. */
const textOf = (card: HTMLElement) => (card.textContent ?? "").replaceAll("?", "");

describe("where the payers' money came from (task 167, ADR 0218)", () => {
    it("shows the payee-funded payers and volume beside the paying wallets, each with its definition, and the funders", async () => {
        serve(felixFeed());
        at(`?u=${encodeURIComponent(SELLER)}`);
        const card = await screen.findByRole("region", {name: BLOCK});
        expect(textOf(card)).toContain("paying wallets21");
        expect(textOf(card)).toContain("funders8");
        expect(textOf(card)).toContain("funded by the payee14 of 21");
        expect(textOf(card)).toContain("volume from the payee99.5 %");
        expect(textOf(card)).toContain("funded within the hour21");
        expect(textOf(card)).toContain("30 days back · one hop");
        expect(
            within(card).getByRole("button", {name: "What funded by the payee counts"}),
        ).toBeTruthy();
        const first = within(within(card).getByRole("list", {name: "Funders"})).getAllByRole(
            "listitem",
        )[0] as HTMLElement;
        expect(first.textContent).toContain("payee");
        expect(first.textContent).toContain("14 payers");
        expect(
            within(first)
                .getByRole("link", {name: `The funder ${PAYEE} on the block explorer`})
                .getAttribute("href"),
        ).toBe(`https://sepolia.basescan.org/address/${PAYEE}`);
        // Figures only: no verdict word in the block.
        expect(card.textContent).not.toMatch(/fraud|wash|fake|suspicious/i);
    });

    it("shows the same block on the payee's page", async () => {
        serve(felixFeed());
        at(`?payee=${PAYEE}`);
        expect(textOf(await screen.findByRole("region", {name: BLOCK}))).toContain(
            "funded by the payee14 of 21",
        );
    });

    it("says why the funding was not read", async () => {
        const unread = felixFeed();
        unread.by_endpoint[SELLER] = {
            // felixFeed() builds this endpoint with offers, so the key is set and the shape is known
            ...(unread.by_endpoint[SELLER] as X402EndpointSummary & X402EndpointOffers & X402EndpointDeclared),
            funding: null,
            funding_unread: "eip155:84532 could not be read: down",
        };
        serve(unread);
        at(`?u=${encodeURIComponent(SELLER)}`);
        expect((await screen.findByRole("region", {name: BLOCK})).textContent).toContain(
            "not read · eip155:84532 could not be read: down",
        );
    });

    it("draws nothing for a feed before the field, and reads odd figures as nothing", async () => {
        const old = felixFeed();
        const before: Partial<X402EndpointSummary> = {
            ...(old.by_endpoint[SELLER] as X402EndpointSummary),
        };
        delete before.funding;
        delete before.funding_unread;
        serve({...old, by_endpoint: {[SELLER]: before}});
        at(`?u=${encodeURIComponent(SELLER)}`);
        await screen.findByRole("region", {name: "Before you pay"});
        expect(screen.queryByRole("region", {name: BLOCK})).toBeNull();
        expect(fundingOf({funding: null})).toEqual({unread: "not read"});
        expect(fundingOf({funding: {network: SEPOLIA}})).toEqual({unread: "not read"});
        const odd = fundingOf({
            funding: {
                network: SEPOLIA,
                asset: USDC_SEPOLIA,
                payee_funded_volume_share: 2,
                top_funders: [{}, {address: PAYEE}],
            },
        });
        expect(odd).toMatchObject({
            figures: {
                payeeFundedVolumeShare: null,
                topFunders: [{address: PAYEE, payers: 0, payee: false, rail: false}],
            },
        });
    });

    it("names a rail and a payer with no transfer in, and says none was paid", async () => {
        const feed = felixFeed();
        // felixFeed() builds this endpoint with offers, so the key is set and the shape is known
        const summary = feed.by_endpoint[SELLER] as X402EndpointSummary & X402EndpointOffers & X402EndpointDeclared;
        feed.by_endpoint[SELLER] = {
            ...summary,
            funding: {
                ...(summary.funding as NonNullable<X402EndpointSummary["funding"]>),
                rail_funded_payers: 2,
                payers_without_inflow: 1,
                payee_funded_volume_share: null,
                top_funders: [
                    {address: getAddress(hex(0x99, 40)), payers: 1, payee: false, rail: true},
                ],
            },
        };
        serve(feed);
        at(`?u=${encodeURIComponent(SELLER)}`);
        const card = await screen.findByRole("region", {name: BLOCK});
        expect(textOf(card)).toContain("through a rail2");
        expect(textOf(card)).toContain("no transfer in1");
        expect(textOf(card)).toContain("volume from the payeenone paid");
        expect(textOf(card)).toContain("rail");
        expect(textOf(card)).toContain("1 payer");
    });
});
