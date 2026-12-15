/**
 * `npm run e2e` made to refuse, whole: a page with a console error, one with a failed request, and one whose button
 * something lies over, each put through the code run.ts puts the app's pages through (visit.ts) in a process of its
 * own — which must exit non-zero, naming the page, and end both its streams saying so, with a picture of the failure alone. And the
 * page that breaks nothing passes, pictured by no one unless `--photos` asks, in the dark alone unless `--light` asks too. checks.test.ts
 * proves the
 * watch hears each problem; this proves hearing one fails the run. Needs Chromium, like checks.test.ts.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { PHASES, type PageTiming } from './timing.ts';

type Ended = { code: number | null; stdout: string; stderr: string; shots: string[] };

/** broken-page.ts, run to its end with `flags` after its two arguments, with the screenshots it wrote. */
const e2eOn = (how: string, ...flags: string[]) => e2eIn(scratch('nemia-e2e-refusal-'), how, ...flags);

/** A folder of pictures an earlier run left: each of `names`, holding `PLANTED`. */
function planted(...names: string[]) {
  const out = scratch('nemia-e2e-planted-');
  for (const name of names) fs.writeFileSync(path.join(out, name), PLANTED);
  return out;
}

/** What a planted picture holds: no picture the runner takes holds it. */
const PLANTED = 'an earlier run took this';

/** The files of `out` that still hold what was planted. */
const stillPlanted = (out: string) =>
  fs
    .readdirSync(out)
    .sort()
    .filter((name) => fs.readFileSync(path.join(out, name), 'utf8') === PLANTED);

/** broken-page.ts, run to its end into the folder `out`, with `flags` after its two arguments, and the files `out` then holds. */
async function e2eIn(out: string, how: string, ...flags: string[]) {
  const child = spawn(process.execPath, [path.join(import.meta.dirname, 'broken-page.ts'), how, out, ...flags], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk));
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk));
  const code = await new Promise<number | null>((resolve) => child.on('exit', resolve));
  return { code, stdout, stderr, shots: fs.readdirSync(out).sort() };
}

/** What a visit that passed says each page took, from its `e2e: timings` line. */
const timingsOf = (ended: Ended) => JSON.parse(/^e2e: timings (.*)$/m.exec(ended.stdout)?.[1] ?? 'null') as PageTiming[];

/** Each timing has every phase, and its phases add up to no more than its whole: an identity, never a bound on a time. */
function phasesWithin(timings: readonly PageTiming[], said: string) {
  for (const t of timings) {
    assert.deepEqual(Object.keys(t.phases), [...PHASES], said);
    const sum = PHASES.reduce((total, phase) => total + t.phases[phase], 0);
    assert.ok(sum > 0 && sum <= t.ms, `${t.theme}: the phases add up to ${sum} ms, the whole is ${t.ms} ms\n${said}`);
  }
}

/** Whether `line` is the e2e's failure line for `page` in `theme`: its place, never the sentence after it. */
const failedOn = (line: string, page: string, theme: string) =>
  line.startsWith('e2e: FAILED — ') && line.includes(`the ${page} page (/${page})`) && line.includes(`in the ${theme} theme`);

const said = (ended: Ended) => `exit ${ended.code}\n--- stdout\n${ended.stdout}\n--- stderr\n${ended.stderr}`;

/** The lines a stream ends with, from the last `e2e: FAILED` on: what a check that shows a tail, or logs stdout alone, reads. */
const lastSaid = (stream: string) => {
  const lines = stream.trimEnd().split('\n');
  const from = lines.map((line) => line.startsWith('e2e: FAILED — ')).lastIndexOf(true);
  return from < 0 ? [] : lines.slice(from);
};

/** Stdout and stderr both end with the same few lines, naming the failure: `first`, then `more`, then the picture of `shot`. */
function endsSaying(ended: Ended, first: RegExp, more: RegExp[], shot: string) {
  for (const stream of [ended.stdout, ended.stderr]) {
    const last = lastSaid(stream);
    assert.match(last[0] ?? '', first, said(ended));
    assert.equal(last.length, 2 + more.length, said(ended));
    more.forEach((line, i) => assert.match(last[1 + i], line, said(ended)));
    assert.match(last.at(-1)!, new RegExp(`^  what it looked like: \\S+/${shot}$`), said(ended));
  }
}

test('a page with a console error makes the e2e exit non-zero, naming the page, the theme and the error', { timeout: 60_000 }, async () => {
  const ended = await e2eOn('console-error');
  assert.equal(ended.code, 1, said(ended));
  assert.ok(
    ended.stderr.split('\n').some((line) => failedOn(line, 'console-error', 'dark')),
    said(ended),
  );
  assert.match(ended.stderr, /^\s+console error: the graph did not draw$/m, said(ended));
  endsSaying(
    ended,
    /^e2e: FAILED — the console-error page \(\/console-error\) in the dark theme: no console error and no failed request — \d+ seen:$/,
    [],
    'console-error-dark-failed.png',
  );
  assert.deepEqual(
    ended.shots,
    ['console-error-dark-failed.png'],
    `stopped at the first failure, with a picture of it, and no screenshot claiming the page passed\n${said(ended)}`,
  );
});

test(
  'a page with a failed request makes the e2e exit non-zero, naming the page, the theme and the request',
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('failed-request');
    assert.equal(ended.code, 1, said(ended));
    assert.ok(
      ended.stderr.split('\n').some((line) => failedOn(line, 'failed-request', 'dark')),
      said(ended),
    );
    assert.match(ended.stderr, /^\s+request failed: GET \S+\/api\/dropped/m, said(ended));
    assert.deepEqual(ended.shots, ['failed-request-dark-failed.png'], said(ended));
    endsSaying(
      ended,
      /^e2e: FAILED — the failed-request page \(\/failed-request\) in the dark theme: no console error and no failed request — \d+ seen:$/,
      [],
      'failed-request-dark-failed.png',
    );
  },
);

test(
  "a press on a button something lies over makes the e2e exit non-zero, and its last lines on stdout and on stderr say the page, the theme, the button and what lay over it — not the call log's retries",
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('covered');
    assert.equal(ended.code, 1, said(ended));
    assert.deepEqual(ended.shots, ['covered-dark-failed.png'], said(ended));
    endsSaying(
      ended,
      /^e2e: FAILED — the covered page \(\/covered\) in the dark theme: could not be checked: locator\.click: Timeout 2000ms exceeded\.$/,
      [/^  waiting for getByRole\('button', \{ name: 'Press' \}\)$/, /^  <div data-cover="">…<\/div> intercepts pointer events$/],
      'covered-dark-failed.png',
    );
  },
);

test(
  "a page that fails once the e2e's store is gone says the store is gone, not what the page could not find",
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('store-removed');
    assert.equal(ended.code, 1, said(ended));
    assert.match(ended.stderr, /^  what removes it: a sweep of the temporary directory — /m, said(ended));
    assert.match(ended.stderr, /^  what the page then failed on: /m, said(ended));
    assert.match(ended.stderr, /the page draws a run the store has/, said(ended));
    endsSaying(
      ended,
      /^e2e: FAILED — the store-removed page \(\/store-removed\) in the dark theme: the e2e's store \S+\/store is gone, removed from outside while the pages were visited: every run reads 404 since, so no page failed\. Run the e2e again$/,
      [],
      'store-removed-dark-failed.png',
    );
    assert.deepEqual(ended.shots, ['store-removed-dark-failed.png'], said(ended));
  },
);

test('a store gone between two visits is said before the next page, which is not visited', { timeout: 60_000 }, async () => {
  const ended = await e2eOn('store-swept', '--photos', '--light');
  assert.equal(ended.code, 1, said(ended));
  assert.match(ended.stdout, /the store-swept page \(\/store-swept\) in the light theme ✓/, said(ended));
  for (const stream of [ended.stdout, ended.stderr]) {
    assert.match(
      lastSaid(stream).join('\n'),
      /^e2e: FAILED — before the store-swept page \(\/store-swept\) in the dark theme: the e2e's store \S+\/store is gone, removed from outside while the pages were visited: every run reads 404 since, so no page failed\. Run the e2e again$/,
      said(ended),
    );
  }
  assert.deepEqual(ended.shots, ['store-swept-light.png'], said(ended));
});

test(
  'the same page without the break passes in the dark theme alone, and no picture is taken — or the refusals above would be of the page, not the break',
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('none');
    assert.equal(ended.code, 0, said(ended));
    assert.match(ended.stdout, /the none page \(\/none\) in the dark theme ✓/, said(ended));
    assert.doesNotMatch(ended.stdout, /in the light theme/, said(ended));
    assert.deepEqual(ended.shots, [], `neither the runner's picture nor the page's own\n${said(ended)}`);
    assert.match(ended.stdout, /the none page \(\/none\) in the dark theme ✓ \d+\.\d s \(load \d+\.\d s, idle /, 'its line says its time');
    const timings = timingsOf(ended);
    assert.deepEqual(
      timings.map((t) => `${t.name} ${t.theme} ${t.worker}`),
      ['none dark 0'],
      said(ended),
    );
    phasesWithin(timings, said(ended));
  },
);

test(
  'with --photos the same page passes in the dark theme alone, and is pictured there, by the runner and by itself',
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('none', '--photos');
    assert.equal(ended.code, 0, said(ended));
    assert.match(ended.stdout, /the none page \(\/none\) in the dark theme ✓ /, said(ended));
    assert.doesNotMatch(ended.stdout, /in the light theme/, said(ended));
    assert.deepEqual(ended.shots, ['none-dark.png', 'none-own-dark.png'], said(ended));
    assert.deepEqual(
      timingsOf(ended).map((t) => t.theme),
      ['dark'],
      'a timing for the one theme visited',
    );
  },
);

test(
  'with --photos --light the same page passes in light, then dark, and is pictured in both, by the runner and by itself',
  { timeout: 60_000 },
  async () => {
    const ended = await e2eOn('none', '--photos', '--light');
    assert.equal(ended.code, 0, said(ended));
    assert.match(
      ended.stdout,
      /the none page \(\/none\) in the light theme ✓ .*\n(?:.*\n)*.*the none page \(\/none\) in the dark theme ✓ /,
      said(ended),
    );
    assert.deepEqual(ended.shots, ['none-dark.png', 'none-light.png', 'none-own-dark.png', 'none-own-light.png'], said(ended));
    const timings = timingsOf(ended);
    assert.deepEqual(
      timings.map((t) => t.theme),
      ['light', 'dark'],
      'a timing for each theme visited',
    );
    phasesWithin(timings, said(ended));
  },
);

/** Where the dark theme's browser was said to be, each time it was said: its zone and the time of day there. */
const zonesSaid = (ended: Ended) =>
  [...ended.stdout.matchAll(/the dark theme's browser is in (\S+), where it is (\d\d:\d\d)/g)].map(([, zone, time]) => `${zone} ${time}`);

/**
 * A process that visits two pages, by the clock the visits read where their browser is placed (`--at`), and where it says that browser
 * is: once, in the zone where it is midday, when the hour does not turn between the visits; again, an hour west at its own noon, when it
 * turns between them. 16:59:59.999 UTC turns a millisecond into the first visit, which takes longer.
 */
const SAID_WHERE = [
  { clock: '2026-11-27T16:30:00.000Z', zones: ['Etc/GMT+4 12:30'], what: 'says where its browser is once' },
  {
    clock: '2026-11-27T16:59:59.999Z',
    zones: ['Etc/GMT+4 12:59', 'Etc/GMT+5 12:00'],
    what: 'says it again, an hour west at its own noon, when the hour turns between them',
  },
];

for (const { clock, zones, what } of SAID_WHERE)
  test(`a process that visits two pages ${what}`, { timeout: 60_000 }, async () => {
    const ended = await e2eOn('none', '--again', '--at', clock);
    assert.equal(ended.code, 0, said(ended));
    assert.equal(ended.stdout.match(/the none page \(\/none\) in the dark theme ✓/g)?.length, 2, said(ended));
    assert.deepEqual(zonesSaid(ended), zones, said(ended));
  });

test("a run that pictures no page leaves the runner's pictures an earlier run took of it", { timeout: 60_000 }, async () => {
  const out = planted('none-dark.png', 'none-light.png');
  const ended = await e2eIn(out, 'none');
  assert.equal(ended.code, 0, said(ended));
  assert.deepEqual(ended.shots, ['none-dark.png', 'none-light.png'], said(ended));
  assert.deepEqual(stillPlanted(out), ['none-dark.png', 'none-light.png'], said(ended));
});

test(
  "a run that pictures a page takes the runner's pictures of it again, in the themes it visits and no other",
  { timeout: 60_000 },
  async () => {
    const out = planted('none-dark.png', 'none-light.png');
    const ended = await e2eIn(out, 'none', '--photos');
    assert.equal(ended.code, 0, said(ended));
    assert.deepEqual(ended.shots, ['none-dark.png', 'none-light.png', 'none-own-dark.png'], said(ended));
    assert.deepEqual(stillPlanted(out), ['none-light.png'], said(ended));
  },
);

test(
  'a failing page that is not pictured leaves its failure pictured, and the picture an earlier run took of it',
  { timeout: 60_000 },
  async () => {
    const out = planted('covered-dark.png', 'covered-dark-failed.png');
    const ended = await e2eIn(out, 'covered');
    assert.notEqual(ended.code, 0, said(ended));
    assert.deepEqual(ended.shots, ['covered-dark-failed.png', 'covered-dark.png'], said(ended));
    assert.deepEqual(stillPlanted(out), ['covered-dark.png'], said(ended));
  },
);

test(
  'a run that visits a page and passes clears the failure pictures an earlier run left of it, in both themes',
  { timeout: 60_000 },
  async () => {
    const out = planted('none-dark-failed.png', 'none-light-failed.png');
    const ended = await e2eIn(out, 'none');
    assert.equal(ended.code, 0, said(ended));
    assert.deepEqual(ended.shots, [], said(ended));
    assert.deepEqual(stillPlanted(out), [], said(ended));
  },
);

test('a run that pictures a page touches no picture of a page it does not visit', { timeout: 60_000 }, async () => {
  const out = planted('other-dark.png', 'other-light.png', 'other-dark-failed.png');
  const ended = await e2eIn(out, 'none', '--photos', '--light');
  assert.equal(ended.code, 0, said(ended));
  assert.deepEqual(
    ended.shots,
    [
      'none-dark.png',
      'none-light.png',
      'none-own-dark.png',
      'none-own-light.png',
      'other-dark-failed.png',
      'other-dark.png',
      'other-light.png',
    ],
    said(ended),
  );
  assert.deepEqual(stillPlanted(out), ['other-dark-failed.png', 'other-dark.png', 'other-light.png'], said(ended));
});
