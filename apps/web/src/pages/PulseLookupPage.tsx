import {useNavTrail} from "../components/brand/nav-trail";
import {SkillLinkForm} from "../components/pulse/SkillLinkForm";

/**
 * Read a skill before an agent installs it (task 185): paste it, and its page reads its files at the repository's
 * head, in this browser, from GitHub only. The page's address is the link to share.
 */
export function PulseLookupPage() {
    useNavTrail([{label: "Read a skill"}]);
    return (
        <section className="max-w-[72rem]">
            <header className="pt-14 pb-8">
                <h1 className="type-display">Read a skill</h1>
            </header>
            <SkillLinkForm autoFocus />
        </section>
    );
}
