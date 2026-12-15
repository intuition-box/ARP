/** What ARP's check before install says about keys, on four real skills (task 168).
 *
 *      GH_TOKEN=$(gh auth token) bun run /path/to/ARP/scripts/measure/optional-keys-live.ts
 *      GH_TOKEN=$(gh auth token) bun run /path/to/ARP/scripts/measure/optional-keys-live.ts --json data/measurements/optional-keys-<date>.json
 *
 * Run it from outside the repository: Bun loads the working directory's `.env`, and a stale `GITHUB_TOKEN` there makes
 * every read answer "the repository did not answer". Runs the hook's `preToolUse` in process on one `npx skills add`
 * per skill, with no session (so no sharing question and nothing written under `~/.arp`) and the index read off
 * (`ARP_FAILURE_LINES=off`). Read-only GitHub requests; no chain, no payment. Prints each skill's head, summary and
 * "Asks for" lines, and fails unless brainstorming's `BRAINSTORM_TOKEN` is optional and the other three still ask for
 * at least one key.
 */
import { writeFileSync } from 'node:fs';

import { preToolUse } from '../../apps/hook/src/pre-install.ts';

const json = process.argv.indexOf('--json');
const out = json === -1 ? undefined : process.argv[json + 1];
process.env['ARP_FAILURE_LINES'] = 'off';
process.env['ARP_SHARE_AUTO'] = 'off';

/** The skill the task was opened for, then three whose key nothing in their files makes optional. */
const SKILLS = [
  { command: 'npx skills add obra/superpowers --skill brainstorming', keys: 'none asked, one optional' },
  { command: 'npx skills add heygen-com/hyperframes --skill figma', keys: 'asked' },
  { command: 'npx skills add vercel-labs/agent-skills --skill vercel-cli-with-tokens', keys: 'asked' },
  { command: 'npx skills add designed-by-ai/skills --skill design-mobile-apps', keys: 'asked' },
] as const;

const KEPT = /^\S+\/\S+ ·|^Before you install|^Asks for/;
const rows: { command: string; expected: string; lines: string[] }[] = [];
let failed = false;
for (const skill of SKILLS) {
  const raw = await preToolUse({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: skill.command }, cwd: '/tmp' });
  const message = raw === null ? '' : (JSON.parse(raw) as { systemMessage: string }).systemMessage; // the hook's own output shape
  const lines = message
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => KEPT.test(line));
  const summary = lines.find((line) => line.startsWith('Before you install')) ?? '';
  const asks = lines.find((line) => line.startsWith('Asks for')) ?? '';
  const holds =
    skill.keys === 'asked'
      ? /Before you install: [0-9]+ keys?\b/.test(summary)
      : summary.startsWith('Before you install: no keys') && /optional key: BRAINSTORM_TOKEN \(/.test(asks);
  if (!holds) failed = true;
  rows.push({ command: skill.command, expected: skill.keys, lines });
  console.log(`${holds ? 'ok  ' : 'FAIL'} ${skill.command}\n  ${lines.join('\n  ')}`);
}
if (out !== undefined) writeFileSync(out, `${JSON.stringify({ ranAt: new Date().toISOString(), rows }, null, 2)}\n`);
if (failed) process.exit(1);
