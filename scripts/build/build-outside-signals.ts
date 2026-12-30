/** Turn three dated readings of somebody else's figures into the one file the MCP server and the site bundle (task 101).
 *
 *      bun run scripts/build/build-outside-signals.ts
 *      bun run scripts/build/build-outside-signals.ts --liveness <file> --issues <file> --trust <file>
 *
 *  Reads, by default the newest of each in `data/measurements/`:
 *
 *    repo-liveness-*.json        `scripts/measure/repo-liveness.ts`        archived, deleted
 *    repo-failure-issues-*.json  `scripts/measure/repo-failure-issues.ts`  issues whose title names a failure
 *    x402-trust-index-*.json     `scripts/measure/x402-trust-index.ts`     x402 Doctor's Trust Index, CC BY 4.0
 *
 *  Writes `data/catalogue/outside-signals.json` in the shape `OutsideSignals`
 *  (`packages/protocol/src/outside-signals.ts`). No network. Each source keeps its own date: they are
 *  never merged into one figure, and none of them is an input to a score or an order (ADR `0170`).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

import {
  outsideSignalsFile,
  type FailureIssuesReading,
  type LivenessReading,
  type TrustIndexReading,
} from '../../packages/protocol/src/bundled-readings.ts';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}
function newest(prefix: string): string {
  const found = readdirSync('data/measurements')
    .filter((name) => name.startsWith(prefix) && name.endsWith('.json'))
    .sort()
    .at(-1);
  if (found === undefined) throw new Error(`no data/measurements/${prefix}*.json`);
  return `data/measurements/${found}`;
}
const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T; // files the measurements wrote

const paths = {
  liveness: arg('liveness') ?? newest('repo-liveness-'),
  issues: arg('issues') ?? newest('repo-failure-issues-'),
  trust: arg('trust') ?? newest('x402-trust-index-'),
};
const trust = read<TrustIndexReading>(paths.trust);
const out = outsideSignalsFile({
  liveness: read<LivenessReading>(paths.liveness),
  issues: read<FailureIssuesReading>(paths.issues),
  trust,
  paths,
});
writeFileSync('data/catalogue/outside-signals.json', `${JSON.stringify(out)}\n`);
console.log(
  `${Object.keys(out.repos).length} repositories, ${Object.keys(out.skills).length} skills, ` +
    `${Object.keys(trust.urls).length} x402 URLs and ${Object.keys(trust.hosts).length} of ${trust.asked.hosts.length} hosts ` +
    'written to data/catalogue/outside-signals.json',
);
