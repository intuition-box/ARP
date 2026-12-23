import {Link} from "react-router-dom";

import {useUsdcBalance} from "../../hooks/use-usdc-balance";
import {useX402Feed} from "../../hooks/use-x402-feed";
import {useChainChoice} from "../../lib/chain-choice";
import {formatDay} from "../../lib/atom-page";
import {linkClass} from "../../lib/control-class";
import {isAddress, latestPaidBy, usdcOf} from "../../services/x402-start";

const status = "min-h-5 font-mono text-[length:var(--text-body-sm)] text-[color:var(--color-silver)]";

/**
 * The x402 path's live parts (task 154): the agent's address, typed once, its USDC on Base, and the feed's record
 * paid from it. Each says what it read; none of them marks a step done by a click.
 */
export function X402Fund({address, onAddress}: {address: string; onAddress: (address: string) => void}) {
    const balance = useUsdcBalance(address);
    const valid = isAddress(address);
    return (
        <div className="mt-4 flex flex-col gap-2">
            <label
                htmlFor="start-x402-address"
                className="font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] text-[color:var(--color-steel)]"
            >
                Agent address
            </label>
            <input
                id="start-x402-address"
                value={address}
                onChange={(event) => onAddress(event.target.value)}
                placeholder="0x…"
                spellCheck={false}
                autoComplete="off"
                aria-invalid={address.trim() !== "" && !valid}
                aria-describedby="start-x402-address-status"
                className="min-w-0 rounded-[var(--radius-control)] border border-[color:var(--color-rule-strong)] bg-[color:var(--color-bg)] px-3.5 py-2.5 font-mono text-[13px]"
            />
            <p id="start-x402-address-status" aria-live="polite" className={status}>
                {!valid
                    ? address.trim() === ""
                        ? ""
                        : "Not an address: 0x and 40 hex characters."
                    : balance.isPending
                      ? "reading Base…"
                      : balance.isError
                        ? "Base did not answer; read again in a moment."
                        : `${usdcOf(balance.data)} USDC on Base, read now`}
            </p>
        </div>
    );
}

export function X402Watch({address}: {address: string}) {
    const valid = isAddress(address);
    // ADR `0237`: the plugin writes an agent's line on testnet, and 1155 takes none, so mainnet's feed never gets it.
    const {isMainnet} = useChainChoice();
    const feed = useX402Feed(valid && !isMainnet, 30_000);
    const record = valid && feed.data !== undefined ? latestPaidBy(feed.data, address) : null;
    return (
        <p aria-live="polite" className={`mt-3 ${status}`}>
            {!valid ? (
                "Type the agent address above, and the feed is read for it."
            ) : isMainnet ? (
                "This line is written on testnet. Switch to testnet to see this payment."
            ) : feed.isPending ? (
                "reading the feed…"
            ) : feed.isError ? (
                "The feed could not be read; it is read again in a moment."
            ) : record === null ? (
                "Not in the feed yet. Read every 30 seconds."
            ) : (
                <>
                    {`${record.outcome}, paid ${formatDay(record.paidAt.slice(0, 10))} · `}
                    <Link to={record.href} className={linkClass}>
                        its endpoint&rsquo;s records →
                    </Link>
                </>
            )}
        </p>
    );
}
