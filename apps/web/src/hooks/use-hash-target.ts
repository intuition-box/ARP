import {useEffect} from "react";
import {useLocation} from "react-router-dom";

/**
 * The id the URL's fragment names, and a scroll to it once it is on the page (task 146).
 *
 * A row read from the graph is not there when the browser looks for the fragment on load, so the browser's own
 * jump misses it; this scrolls when `ready` says the rows are drawn. `ScrollToTop` has already run by then.
 */
export function useHashTarget(ready: boolean): string | null {
    const {hash} = useLocation();
    // A row's id is `line-0x…`: nothing in it is ever percent-encoded, so the fragment is read as it is.
    const target = hash.length > 1 ? hash.slice(1) : null;
    useEffect(() => {
        if (!ready || target === null) return;
        document.getElementById(target)?.scrollIntoView({block: "center"});
    }, [ready, target]);
    return target;
}
