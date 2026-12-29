/**
 * One word for a wait and for in flight, the api's: the gauges (`atWork`), a factory's line on Home (`factorySigns`) and Home's list of
 * what waits name the same runs on the same light answer, and no reader of the frame applies the board's own rule for the whole list to it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bellRows } from '../src/lib/bell.ts';
import { factorySigns, sidebarRunsOf } from '../src/lib/sidebar.ts';
import { inFlight, openRows, standingOf } from '../src/lib/factory.ts';
import { entryOf } from '../src/lib/api/inbox.ts';
import { nowOf } from '../src/lib/runWords.ts';
import { joiningOf, JOINS } from '../.storybook/fixtures/join.ts';
import { cardObject } from './factory.fixture.ts';
import { atWork } from '../src/lib/footer.ts';
import { frameRunsQuery } from '../src/components/nav/nav.ts';
import { openRunsQuery } from '../src/lib/api/runs.ts';
import { joinStep, listed, summary, waitingRun } from './run.fixture.ts';

const SRC = path.resolve(import.meta.dirname, '../src');

const nemia = { name: 'nemia', default: false };

/** A run that still moves while a step of it waits at its gate, a running run at its gate, and one run that only moves. */
const both = summary(
  [
    ['design', 'running (working)'],
    ['plan', 'awaiting approval'],
  ],
  { id: 'r-both', factory: 'nemia', waitingOnYou: ['plan'] },
);
const gate = summary([['plan', 'awaiting approval']], { id: 'r-gate', factory: 'nemia', moving: false, waitingOnYou: ['plan'] });
const moving = summary([['build', 'checking']], { id: 'r-moving', factory: 'nemia' });
const open = {
  counts: { waiting: 2, inFlight: 1, onParts: 0, finished: 4 },
  waiting: [both, gate].map((row) => waitingRun(row)),
  inFlight: [listed(moving)],
  onParts: [],
};

test('REFUSED: the footer, the gauges, the line of a factory and the bell name the same runs on the same answer', () => {
  const footer = atWork(open);
  const line = factorySigns(nemia, sidebarRunsOf(open));
  assert.equal(footer.runs, open.counts.inFlight, 'the footer and the gauges, both off atWork');
  assert.equal(line.inFlight, open.counts.inFlight, "a factory's line on Home");
  assert.equal(footer.runs, 1);
  assert.equal(line.waiting, open.counts.waiting, "the line's waiting and the bell's count");
  assert.equal(bellRows(open.waiting).length, open.counts.waiting, 'the bell lists the runs the count names');
  assert.equal(
    openRows(open).filter(inFlight).length,
    3,
    "the whole list's rule counts a run that waits and moves, and a running run at its gate, in flight too: the frame would say 3",
  );
  assert.equal(footer.sessions, 2, 'the session of the run that also waits still works, and counts');
});

test('one question asked by one part is one entry in every total, whatever its parent and their card say in their rows', () => {
  const part = summary([['draft', 'awaiting approval']], {
    id: 'chapter-4-r4',
    factory: 'nemia',
    status: 'awaiting approval',
    moving: false,
    waitingOnYou: ['draft'],
  });
  const parent = summary([['plan', 'verified ✓']], {
    id: 'the-book',
    factory: 'nemia',
    on: 'parts',
    steps: [...summary([['plan', 'verified ✓']]).steps, joinStep('asks')],
    joining: joiningOf(JOINS.asks),
  });
  const card = entryOf(cardObject({ status: { state: 'waiting', phase: 'waiting', asks: [{ run: part.id, part: 'chapter-4' }] } }));
  const answer = {
    counts: { waiting: 1, inFlight: 0, onParts: 1, finished: 0 },
    waiting: [waitingRun(part)],
    inFlight: [],
    onParts: [listed(parent)],
  };
  const need = { part: 'chapter-4', words: 'needs you', run: part.id };
  assert.deepEqual(nowOf(parent)?.words, ['3 of 5 done', '·', need], "the parent's row names the part");
  assert.deepEqual(card.asks, [{ run: part.id, part: 'chapter-4' }], 'the card names it too');

  const line = factorySigns(nemia, sidebarRunsOf(answer));
  assert.deepEqual([line.waiting, line.inFlight, line.onParts], [1, 0, 1], "a factory's line on Home, and its row in the frame");
  assert.deepEqual(
    bellRows(answer.waiting).map((row) => row.run),
    [part.id],
    'what waits on the person on Home names the part alone',
  );
  assert.equal(answer.waiting.length, answer.counts.waiting, "the Runs page's Waiting on you");
  assert.equal(atWork(answer).runs, 0, 'the footer: neither is in flight');
  assert.deepEqual(new Set(openRows(answer).map((run) => run.id)).size, 2, 'each run once');
  assert.deepEqual([standingOf(parent), standingOf(part)], ['joining', 'waiting']);
});

/** Each use of the whole list's rule in `text`, called or handed on: its name where it is no key of an answer or of a record. */
const wholeListRule = (text: string) =>
  [...text.matchAll(/(?<![.\w'"])(?:inFlight|waitsOnYou)\b(?!\s*[:?])/g)].map((m) => m[0]) satisfies string[];

test("REFUSED: no reader of the frame applies the whole list's rule to the light answer", () => {
  const read = (file: string) => fs.readFileSync(path.join(SRC, file), 'utf8');
  const frame = [
    'lib/footer.ts',
    'lib/bell.ts',
    'components/frame/MachineBar.tsx',
    'components/frame/GaugesBar.tsx',
    'components/frame/FrameHeader.tsx',
    'components/frame/Sidebar.tsx',
    'components/nemia/useNemiaPresence.ts',
    'components/nemia/NemiaRailFace.tsx',
    'components/frame/HerSheet.tsx',
  ];
  for (const file of [...frame, 'components/home/HomePage.tsx', 'lib/useFactoryLines.ts']) {
    assert.deepEqual(wholeListRule(read(file)), [], `${file} reads the api's counts, never inFlight nor waitsOnYou`);
  }
  assert.deepEqual(wholeListRule('runs: runs.filter(inFlight).length, waitsOnYou(run)'), ['inFlight', 'waitsOnYou']);
  assert.deepEqual(wholeListRule('inFlight: open.counts.inFlight, more: block.waitsOnYou > 0, inFlight?: number'), []);
});

/** The name `text` binds to the data of `useQuery(frameRunsQuery(path))`, where it reads that query. */
const frameRunsRead = (text: string) =>
  /const (\w+) = useQuery\(\s*frameRunsQuery\(path\)\s*\)\.data;/.exec(text)?.[1] satisfies string | undefined;

/**
 * A read of the open runs asked for one factory, which the sidebar leaves to the one store-wide read (the default factory's light
 * answer aside).
 */
const ASKED_PER_FACTORY = /openRunsQuery\((?!\)|DEFAULT_NAMESPACE\))/;

describe("REFUSED: Nemia's cue, the sidebar's counts and the Runs page's count chip count the runs waiting off the frame's queries", () => {
  const read = (file: string) => fs.readFileSync(path.join(SRC, file), 'utf8');
  test("the frame's query at a page is the Runs page's own, every factory's at the store's level or the factory it sits in", () => {
    assert.deepEqual(frameRunsQuery('/runs').queryKey, openRunsQuery(undefined, undefined).queryKey, 'every factory');
    assert.deepEqual(frameRunsQuery('/factories/kit/runs').queryKey, openRunsQuery('kit', undefined).queryKey, 'one factory');
    assert.deepEqual(frameRunsQuery('/factories/kit/inbox/c').queryKey, openRunsQuery('kit').queryKey, 'any page of the factory');
    assert.deepEqual(frameRunsQuery('/').queryKey, openRunsQuery().queryKey, 'a store page counts every factory');
    assert.notDeepEqual(frameRunsQuery('/factories/kit/runs').queryKey, openRunsQuery().queryKey, 'a key that tells them apart');
  });
  test("her cue's runs are that query's counts.waiting, never her presence's own number", () => {
    const dock = read('components/nemia/useNemiaPresence.ts');
    const counted = frameRunsRead(dock);
    assert.ok(counted, "her presence reads the frame's query");
    assert.match(dock, new RegExp(`presenceOf\\(\\s*chat\\.state\\.presence,[^,]+,\\s*${counted}\\?\\.counts\\.waiting\\b`));
    assert.doesNotMatch(dock, /presence\.waitsOnYou/, "the api's own sum is no part of the cue");
  });
  test("the sidebar's Waiting is every factory's counts.waiting, each factory's line a grouping of that one read, and the Runs page's chip the same list", () => {
    const sidebar = read('lib/useFactoryLines.ts');
    assert.match(sidebar, /useQuery\(openRunsQuery\(\)\)/, "Waiting counts every factory's runs");
    assert.match(sidebar, /runs\.data\?\.counts\.waiting/);
    assert.match(sidebar, /sidebarRunsOf\(runs\.data\)/, 'the factory lines group the same read');
    assert.match(sidebar, /factorySigns\(factory, rows\)/);
    assert.doesNotMatch(sidebar, ASKED_PER_FACTORY, "no read is asked per factory, but the default factory's light answer");
    const page = read('components/run/RunsPage.tsx');
    assert.match(page, /useSuspenseQuery\(openRunsQuery\(at\.factory, at\.l\)\)/);
    assert.match(page, /<WaitingRow [^>]*\bcount=\{counts\.waiting\}/);
    assert.match(read('components/run/WaitingRow.tsx'), /<SectionHead count=\{count\}/, 'which the row hands to its head');
  });
  test('the scan finds a reader of another query, and a read asked for one factory', () => {
    assert.match('useQuery(openRunsQuery(name))', ASKED_PER_FACTORY);
    assert.doesNotMatch('useQuery(openRunsQuery(DEFAULT_NAMESPACE))', ASKED_PER_FACTORY);
    assert.equal(frameRunsRead('const counted = useQuery(openRunsQuery()).data;'), undefined);
  });
});
