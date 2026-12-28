/**
 * The machine's gauges (src/lib/footer.ts): what is at work, the daemon's dot, the feed's word, the quota's short form; and no page left
 * at the frame's height of the old header. `npm run e2e` looks at the gauges button itself (`389-gauges-button.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuotaWindow } from '../src/lib/api/quota.ts';
import type { RunView } from '../src/lib/api/judged.ts';
import { ReadRefusal } from '../src/lib/api/read.ts';
import { listed, listedStep, summary, waitingRun, type Word } from './run.fixture.ts';
import {
  atWork,
  atWorkWords,
  daemonDot,
  FEED_WORDS,
  newerReleaseWords,
  quotaShort,
  staleFrameHeights,
  tickWord,
  versionWords,
} from '../src/lib/footer.ts';
import { daemon, quota } from './factory.fixture.ts';

const NOW = new Date('2026-09-30T05:10:00.000Z');

/** A five-hour window, 82% used and marked. */
const win = (extra: Partial<QuotaWindow> = {}) =>
  ({
    key: 'five_hour',
    label: '5-hour',
    usedPercentage: 82,
    resetsAt: '2026-09-30T08:00:00.000Z',
    reset: false,
    marked: true,
    ...extra,
  }) satisfies QuotaWindow;

/** A run in flight with one step per status, in `factory`, and `extra` over it. */
const run = (statuses: readonly Word[], extra: Partial<RunView> = {}) =>
  summary([], { steps: statuses.map((status, i) => listedStep(`step-${i}`, status, i)), ...extra }) satisfies RunView;

/** A light answer holding `waiting` and `inFlight`, its counts their lengths. */
const light = (waiting: RunView[], inFlight: RunView[]) => ({
  counts: { waiting: waiting.length, inFlight: inFlight.length, onParts: 0, finished: 0 },
  waiting: waiting.map((row) => waitingRun(row)),
  inFlight: inFlight.map((row) => listed(row)),
  onParts: [],
});

describe('atWork and atWorkWords: the sessions at work', () => {
  test('at work: the runs the api counts in flight, and each step working or checking, never one whose check waits on a condition', () => {
    const steps = ['running (working)', 'checking', 'checking, on a condition', 'verified ✓'] as const;
    assert.deepEqual(atWork(light([], [run([...steps])])), { runs: 1, sessions: 2 });
  });
  test('at work: REFUSED, a step that asks a person (needs-human) is the bell’s, not a session at work', () => {
    assert.deepEqual(atWork(light([run(['needs-human'], { waitingOnYou: ['step-0'] })], [])), { runs: 0, sessions: 0 });
  });
  test('at work: REFUSED, a cancelled run’s step still saying it works is no session', () => {
    const off = run(['running (working)'], { cancelledAt: '2026-09-30T05:00:00.000Z', status: 'cancelled', moving: false });
    assert.deepEqual(atWork(light([], [off])).sessions, 0);
  });
  test('at work: REFUSED, the runs in flight are the api’s count, never the rows counted by the board', () => {
    const moving = run(['checking']);
    assert.equal(atWork({ ...light([], [moving]), counts: { waiting: 0, inFlight: 7, onParts: 2, finished: 0 } }).runs, 7);
  });
  test('at work: a session of a run that waits on a person still works, and counts, though the run is not in flight', () => {
    const holding = {
      at: '2026-09-30T05:00:00.000Z',
      runs: [],
      word: 'held until a person lifts it',
      blockers: [],
      message: 'wf hold r-1 --off',
      waitingOnYou: true,
    };
    assert.deepEqual(atWork(light([run(['running (working)', 'waiting'], { moving: false, holding })], [])), { runs: 0, sessions: 1 });
  });
  test('at work: runs in every factory count', () => {
    const runs = [run(['running (working)']), run(['checking'], { id: 'r-2', factory: 'other' })];
    assert.deepEqual(atWork(light([], runs)), { runs: 2, sessions: 2 });
  });
  test('at work, in words: one and many, short enough for the bar, and the whole sentence in the title', () => {
    assert.equal(atWorkWords({ runs: 1, sessions: 1 }).text, '1 run · 1 session');
    assert.equal(atWorkWords({ runs: 0, sessions: 3 }).text, '0 runs · 3 sessions');
    assert.match(atWorkWords({ runs: 2, sessions: 3 }).title, /2 in flight; 3 working or checking/);
  });
});

test('tickWord: the machine bar says ticking, paused or not ticking', () => {
  assert.equal(tickWord(daemonDot(daemon(), null, NOW), false), 'ticking');
  assert.equal(tickWord(daemonDot(daemon(), null, NOW), true), 'paused');
  for (const kind of ['none', 'stopped', 'gone', 'stalled', 'unreadable'] as const) {
    assert.equal(tickWord(daemonDot(daemon({ kind, ticking: false }), null, NOW), false), 'not ticking', kind);
  }
  assert.equal(tickWord(daemonDot(daemon({ unobserved: ['a harness'] }), null, NOW), false), 'ticking, harness unread');
  assert.equal(tickWord(daemonDot(undefined, new Error('500'), NOW), false), 'unread');
  assert.equal(tickWord(daemonDot(undefined, null, NOW), false), 'reading');
});

describe("daemonDot: the daemon's dot and its title", () => {
  test('the daemon’s dot: ticking is ok, stalled and unreadable warn, none, stopped and gone are down', () => {
    assert.equal(daemonDot(daemon(), null, NOW).tone, 'ok');
    assert.equal(daemonDot(daemon({ kind: 'stalled', ticking: false }), null, NOW).tone, 'warn');
    assert.equal(daemonDot(daemon({ kind: 'unreadable', ticking: false }), null, NOW).tone, 'warn');
    for (const kind of ['none', 'stopped', 'gone'] as const) {
      assert.equal(daemonDot(daemon({ kind, ticking: false }), null, NOW).tone, 'down', kind);
    }
  });
  test('the daemon’s dot: REFUSED, a read that failed is down and says so, never a daemon that ticks', () => {
    const dot = daemonDot(undefined, new ReadRefusal('the api answered 500', 500), NOW);
    assert.deepEqual(dot, {
      kind: 'error',
      tone: 'down',
      word: 'unread',
      title: 'Could not read the daemon: the api answered 500',
    });
  });
  test('the daemon’s dot: nothing read yet is neither ok nor down', () => {
    assert.equal(daemonDot(undefined, null, NOW).tone, 'reading');
  });
  test('the daemon’s dot: a stalled holder’s title is the floor’s whole sentence, how to start one included', () => {
    const dot = daemonDot(daemon({ kind: 'stalled', ticking: false, lastHeardAt: '2026-09-30T04:40:00.000Z' }), null, NOW);
    assert.equal(dot.word, 'stalled');
    assert.match(dot.title, /^Not ticking: the api of pid 4242 is silent, last heard 30 minutes ago\./);
    assert.match(dot.title, /npm start in apps\/api \(it takes over\)\.$/);
  });
  test('the daemon’s dot: a ticking daemon’s title is the api’s own line', () => {
    assert.equal(daemonDot(daemon(), null, NOW).title, daemon().line);
  });
  test('the daemon’s dot: a ticking daemon whose last pass could not read a harness warns, each reason on its own line of the title', () => {
    const unobserved = ['harness `claude`: claude agents: timed out', 'harness `codex`: its transcripts folder cannot be listed'];
    assert.deepEqual(daemonDot(daemon({ unobserved }), null, NOW), {
      kind: 'ticking',
      tone: 'warn',
      word: 'ticking, harness unread',
      title: [daemon().line, ...unobserved].join(String.fromCharCode(10)),
    });
    const stalled = daemonDot(daemon({ kind: 'stalled', ticking: false, unobserved }), null, NOW);
    assert.equal(stalled.word, 'stalled', 'REFUSED: a daemon that does not tick says why it does not, not what its pass read');
    assert.doesNotMatch(stalled.title, /harness/);
  });
});

describe('quotaShort: the quota, short', () => {
  test('the quota, short: each window’s label and percentage, marked when one is', () => {
    const short = quotaShort(quota(), null, NOW);
    assert.equal(short.text, '5-hour 82% · week 82%');
    assert.equal(short.marked, true);
    assert.equal(short.old, null);
    assert.match(short.title, /^Read at .* \(max plan\)/);
  });
  test('the quota, short: REFUSED, a window reset since the reading is not marked', () => {
    const short = quotaShort(quota({ windows: [win({ reset: true })] }), null, NOW);
    assert.equal(short.marked, false);
  });
  test('the quota, short: a state with no windows gives the last reading, the api’s sentence first in the title', () => {
    const last = { askedAt: '2026-09-30T04:00:00.000Z', windows: [win({ usedPercentage: 40, marked: false })] };
    const short = quotaShort(quota({ state: 'unanswered', windows: [], last, said: 'The usage service gave nothing.' }), null, NOW);
    assert.equal(short.text, '5-hour 40%');
    assert.match(short.title, /^The usage service gave nothing\. Next ask at /);
  });
  test('the quota, short: a reading the api says is old gives its age, counted from the turn that heard it or the last answer’s ask', () => {
    const heard = { at: '2026-09-29T18:48:00.000Z', ageMs: 0 };
    assert.equal(quotaShort(quota({ heard, stale: true }), null, NOW).old, 'old 10h 22m');
    assert.equal(quotaShort(quota({ heard }), null, NOW).old, null, 'the api judges, never the board by the time alone');
    const last = { askedAt: '2026-09-30T03:00:00.000Z', windows: [win()] };
    assert.equal(quotaShort(quota({ state: 'failed', windows: [], last, stale: true }), null, NOW).old, 'old 2h 10m');
  });
  test('the quota, short: the last reading keeps its mark, and a window reset since loses it', () => {
    const last = { askedAt: '2026-09-30T04:00:00.000Z', windows: [win({ key: 'seven_day', label: 'week', usedPercentage: 86 })] };
    const short = quotaShort(quota({ state: 'unanswered', windows: [], last }), null, NOW);
    assert.equal(short.text, 'week 86%');
    assert.equal(short.marked, true);
    const reset = { ...last, windows: [win({ key: 'seven_day', label: 'week', usedPercentage: 86, reset: true })] };
    assert.equal(quotaShort(quota({ state: 'unanswered', windows: [], last: reset }), null, NOW).marked, false);
  });
  test('the quota, short: a state with nothing to show says its word', () => {
    const short = quotaShort(quota({ state: 'no-plan', windows: [], said: 'No Claude plan is signed in.' }), null, NOW);
    assert.equal(short.text, 'no plan');
    assert.match(short.title, /^No Claude plan is signed in\./);
  });
  test('the quota, short: a read that failed is a word, not a throw', () => {
    const short = quotaShort(undefined, new ReadRefusal('the api answered 500', 500), NOW);
    assert.equal(short.text, 'unread');
    assert.equal(short.title, 'Could not read the quota: the api answered 500');
  });
});

/** Every `.tsx` under `src`, by its path from the app. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(at);
    return entry.name.endsWith('.tsx') ? [at] : [];
  });

describe("staleFrameHeights: no page sized as the screen less a header alone, without the frame's lines", () => {
  test('the frame height: REFUSED, a page still at the screen less the header alone, a line break inside or not', () => {
    assert.deepEqual(staleFrameHeights('<div className="flex h-[calc(100svh-3rem)] min-h-96">'), ['h-[calc(100svh-3rem)]']);
    assert.deepEqual(staleFrameHeights('h-[calc(100svh-\n  3rem)]!'), ['h-[calc(100svh-\n  3rem)]']);
    assert.equal(staleFrameHeights('h-[calc(100svh-5rem)]').length, 0);
  });
  test("the frame's lines: REFUSED, a page the screen less the top bar alone, which the banner's row would overflow", () => {
    assert.deepEqual(staleFrameHeights('flex h-[calc(100svh-var(--frame-top))] min-h-96'), ['h-[calc(100svh-var(--frame-top))]']);
    assert.deepEqual(staleFrameHeights('flex h-[calc(100svh-var(--frame-top)-var(--frame-lines))] min-h-96'), [
      'h-[calc(100svh-var(--frame-top)-var(--frame-lines))]',
    ]);
  });
  test('the machine bar: REFUSED, a page the screen less the head and the lines, which the bar at the foot would cover', () => {
    assert.equal(staleFrameHeights('flex h-[calc(100svh-var(--frame-top)-var(--frame-lines)-var(--frame-foot))] min-h-96').length, 0);
  });
  test('the frame height: no page under the top bar is the screen less a header alone', () => {
    const app = path.join(import.meta.dirname, '..');
    const stale = sources(path.join(app, 'src')).filter((file) => staleFrameHeights(fs.readFileSync(file, 'utf8')).length > 0);
    assert.equal(
      stale.length,
      0,
      `less the head, the frame's lines and the machine bar, 100svh-var(--frame-top)-var(--frame-lines)-var(--frame-foot): ${stale.map((f) => path.relative(app, f)).join(', ')}`,
    );
  });
});

describe("FEED_WORDS and versionWords: the feed's word and the version serving the board", () => {
  test('the feed’s word: live while followed, polling while not', () => {
    assert.equal(FEED_WORDS.open.word, 'live');
    assert.equal(FEED_WORDS.connecting.word, 'connecting');
    assert.equal(FEED_WORDS.down.word, 'polling');
  });
  test('the version says the code serving the board: the version alone for an install of its own tag, another tag, or checkout, and the folder in its hover', () => {
    const install = { kind: 'install', root: '/home/me/.nemia/v1.2.0', tag: 'v1.2.0', commit: 'abcdef1234567890' } as const;
    assert.deepEqual(versionWords({ version: '1.2.0', release: install }), {
      text: 'v1.2.0',
      title: 'Nemia 1.2.0, the installed release v1.2.0 (abcdef1) at /home/me/.nemia/v1.2.0',
    });
    assert.equal(versionWords({ version: '1.3.0', release: install }).text, 'v1.3.0 · v1.2.0', 'an install of another tag names it');
    assert.deepEqual(versionWords({ version: '1.0.0', release: { kind: 'checkout', root: '/home/me/nemia' } }), {
      text: 'v1.0.0 · checkout',
      title: 'Nemia 1.0.0, run from the checkout at /home/me/nemia',
    });
  });
});

test('newerReleaseWords: the frame says a newer release, and sends the person to Settings, only where the api read one newer', () => {
  const checkout = { kind: 'checkout', root: '/home/me/nemia' } as const;
  assert.match(
    newerReleaseWords({ version: '1.2.0', release: checkout, latest: { version: '1.3.0', newer: true } }) ?? '',
    /^nemia 1\.3\.0 is out: /,
  );
  assert.match(
    newerReleaseWords({ version: '1.2.0', release: checkout, latest: { version: '1.3.0', newer: true } }) ?? '',
    /Settings/,
    'the note sends the person to Settings, where the server is upgraded',
  );
  assert.equal(newerReleaseWords({ version: '1.3.0', release: checkout, latest: { version: '1.3.0', newer: false } }), null);
  assert.equal(newerReleaseWords({ version: '1.2.0', release: checkout }), null);
});
