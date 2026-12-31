/**
 * Every `sdk.d.ts:<line>` citation in our prose points at what it claims, in the Agent SDK that is installed.
 *
 * A boundary test: the real installed `sdk.d.ts` is its whole subject — a stand-in of it would be a second table of line numbers,
 * which is the very thing this refuses — and the files it scans are the real git listing of the checkout.
 *
 * Prose is not a constraint: a dozen comments across the runtime name a line of the SDK's own declarations, and an SDK bump rewrites
 * that file top to bottom — 0.3.270 to 0.3.308 moved every one of them, some by two hundred lines, 0.3.308 to 0.3.316 every one again,
 * 0.3.316 to 0.3.322 all but the first two, 0.3.322 to 0.3.323 all but the first three, and 0.3.323 to 0.3.325 every one again, and
 * 0.3.325 to 0.3.333 every one again, and 0.3.333 to 0.3.336 all but the first two (the earliest, 246-257 and 246, did not move),
 * and 0.3.336 to 0.3.337 all but the first three (246, 246-257 and 341 did not move), and 0.3.337 to 0.3.353 every one again,
 * and 0.3.353 to 0.3.354 all but the first three (259, 259-270 and 365 did not move). 0.3.354 to 0.3.358 moved none.
 * A citation nobody can check rots into a line that says something else, and a reader who follows it is misled with no warning,
 * which is the same class of fault as a lock that fell behind a range. So each citation is named here with the identifier it stands
 * for, and the cited line — or, for a range, some line of it — must hold that identifier in the installed `sdk.d.ts`. A citation this
 * table does not name is refused too: a new one is added here, at the bump that introduced it, or it is not a citation anybody can
 * trust.
 *
 * The line numbers belong to `test/sdk-pin.ts`'s `SDK_VERSION` alone, and are re-read at each bump. The one way to do that is to grep
 * the installed file for each identifier below.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SDK_VERSION } from './sdk-pin.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const SDK = path.join(ROOT, 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'sdk.d.ts');

/**
 * What each citation stands for: the identifier the cited line, or some line of the cited range, declares. A range is cited where the
 * claim is about a whole type or a doc comment with its field, and then the identifier is looked for anywhere inside it.
 */
const CLAIMS: Record<string, string> = {
  '259': 'CanUseTool',
  '259-270': 'suggestions',
  '365': 'matchedAskRule',
  '1466-1482': 'McpHttpServerConfig',
  '1516': 'McpServerConfigForProcessTransport',
  '1537-1596': 'McpServerStatus',
  '1706': 'ModelInfo',
  '1990': 'env',
  '2202': 'includePartialMessages',
  '2271-2275': 'maxBudgetUsd',
  '2302': 'mcpServers',
  '2395': 'permissionPrompts',
  '2767': 'strictMcpConfig',
  '2768-2874': 'systemPrompt',
  '2869-2874': 'systemPrompt',
  '3744': 'mcpServerStatus',
  '5555': 'appendSystemPrompt',
  '3559-3565': 'interrupt',
  '5728': 'isFoldInFlight',
  '5742-5747': 'still_queued',
  '6649': 'SDKMessageOrigin',
  '6984': 'SDKRateLimitEvent',
  '6998': 'SDKRateLimitInfo',
  '6999': 'status',
  '7040-7042': 'total_cost_usd',
  '7066': 'startup_failure_reason',
  '7380-7382': 'consumer_terms_accept_on_web',
  '7434': 'permissionMode',
  '8527': 'cleanupPeriodDays',
  '11125': 'autoCompactWindow',
  '11336': 'claudeMdExcludes',
};

/** Every `sdk.d.ts:<n>` and `sdk.d.ts:<n>-<m>` in `text`, by the `<n>` or `<n>-<m>` it cites. */
const citationsIn = (text: string) => [...text.matchAll(/sdk\.d\.ts:(\d+(?:-\d+)?)/g)].map((m) => m[1]);

/** The files git lists under the packages and the apps, where our prose is. */
const ours = () =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'packages', 'apps', 'tools', 'workflows', 'docs', 'README.md'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .filter((f) => /\.(ts|tsx|md|json)$/.test(f));

/**
 * Where the citation `cited`, made in `at`, does not hold what `claims` says it does in the `sdk.d.ts` whose lines are `lines`,
 * worded with what the cited lines do hold. `claims` is a parameter so the refusals below can be made to happen on a planted table.
 */
const citationRefusals = (lines: string[], at: string, cited: string, claims: Record<string, string> = CLAIMS) => {
  const claim = claims[cited];
  if (claim === undefined)
    return [
      `${at} cites sdk.d.ts:${cited}, which test/sdk-citations.boundary.test.ts names no identifier for. Add it to CLAIMS with the ` +
        'identifier the line declares, so the next SDK bump refuses it when it moves.',
    ];
  const [from, to] = cited.includes('-') ? cited.split('-').map(Number) : [Number(cited), Number(cited)];
  if (to > lines.length)
    return [`${at} cites sdk.d.ts:${cited}, past the end of the installed sdk.d.ts (${lines.length} lines, ${SDK_VERSION})`];
  const slice = lines.slice(from - 1, to);
  if (slice.some((l) => new RegExp(`\\b${claim}\\b`).test(l))) return [];
  return [
    `${at} cites sdk.d.ts:${cited} for \`${claim}\`, and ${from === to ? `line ${from}` : `no line of ${cited}`} of the installed ` +
      `sdk.d.ts (${SDK_VERSION}) declares it. It holds: ${JSON.stringify(slice.length > 3 ? [...slice.slice(0, 3), '…'] : slice)}. ` +
      `Grep the installed sdk.d.ts for ${claim} and correct the citation and this table together.`,
  ];
};

const lines = fs.readFileSync(SDK, 'utf8').split('\n');

test('every sdk.d.ts citation in our prose points at the identifier it claims', () => {
  const found: string[] = [];
  const refusals: string[] = [];
  for (const file of ours()) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const cited of citationsIn(text)) {
      found.push(cited);
      refusals.push(...citationRefusals(lines, file, cited));
    }
  }
  assert.deepEqual(refusals, []);
  assert.ok(found.length >= 12, `the repository cites sdk.d.ts ${found.length} times: this file is here because it cites it at all`);
  assert.deepEqual(
    Object.keys(CLAIMS)
      .filter((c) => !found.includes(c))
      .sort(),
    [],
    'and the table names no citation the prose no longer makes: a line nobody cites is a line nobody re-reads',
  );
});

test('REFUSED: a citation one line off, a citation past the end of the file, and a citation the table does not name', () => {
  const drifted = citationRefusals(lines, 'a/file.ts', '2394', { '2394': 'permissionPrompts' });
  assert.equal(drifted.length, 1, 'a citation one line above the declaration is refused');
  assert.match(drifted[0], /line 2394 of the installed sdk\.d\.ts/);
  assert.match(drifted[0], /Grep the installed sdk\.d\.ts for permissionPrompts/, 'and says how to correct it');
  assert.deepEqual(citationRefusals(lines, 'a/file.ts', '2395', { '2395': 'permissionPrompts' }), [], 'and the line itself is not');

  const narrowed = citationRefusals(lines, 'a/file.ts', '1465-1481', { '1465-1481': 'McpServerStatus' });
  assert.equal(narrowed.length, 1, 'a range that holds a different type than the one claimed is refused');
  assert.match(narrowed[0], /no line of 1465-1481/);

  const unnamed = citationRefusals(lines, 'a/file.ts', '2395', {});
  assert.equal(unnamed.length, 1);
  assert.match(unnamed[0], /names no identifier for/, 'a citation nobody wrote a claim for is refused');

  const past = citationRefusals(lines, 'a/file.ts', '999999', { '999999': 'permissionPrompts' });
  assert.equal(past.length, 1);
  assert.match(past[0], /past the end of the installed sdk\.d\.ts/);
});
