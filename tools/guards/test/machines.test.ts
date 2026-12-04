/**
 * Each closed state type a door reaches says what it is in the `lifecycle` of its glossary row, and the code keeps to what it says
 * (`machines.ts` measures; `machines.baseline.ts` holds the debt):
 *
 * - **(a) A closed state at a door is registered**: a field named `phase`, `status` or `state` whose type is a union of two or more
 *   words, found by the same walk as `closed-state.test.ts`, whose words no row registers as a machine, worked out, implicit or not a
 *   lifecycle is refused.
 * - **(b) A registered lifecycle is compared with a word only in its own files**: each `===`, `!==`, `==`, `!=` or `case` against a word
 *   of a type whose row is no reading, in a file that is not one of the type's own, is held per type and file in
 *   `COMPARED_COUNTS`, which only shrinks.
 * - **(c) A machine's writers are called from its store alone**, and the store names its move function.
 *
 * Each rule is proven on planted source first; the repository is measured once, by one program for each workspace.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { COMPARED_COUNTS } from './machines.baseline.ts';
import { openStates, repositoryHits } from './closed-state.ts';
import { countBreaks, registry, SCANNED, scan, strayWrites, unregistered, type Counts, type Row } from './machines.ts';
import { tablesIn } from '../../../apps/docs/src/glossary.ts';
import { files, REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';

/** A scratch root holding each of `planted`, by its path from the root, and the list git would give of it. */
function plant(planted: Record<string, string | object>) {
  const root = scratch('machines-');
  const all = { 'package.json': { type: 'module' }, ...planted };
  for (const [file, body] of Object.entries(all)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return { root, listed: Object.keys(planted).sort() };
}

/** The table of `packages/pkg`, its terms `terms`. */
const table = (terms: object[]) => ({
  context: 'core',
  title: 'The core',
  about: 'the core of a planted package.',
  paths: ['packages/pkg'],
  terms,
});

/** A row of a table: `type` with its `lifecycle`, or with none. */
const term = (type: string, lifecycle?: object) => ({ term: type, meaning: 'a planted state.', type, ...(lifecycle ? { lifecycle } : {}) });

/** The registry of a planted root. */
const registryOf = (planted: Record<string, string | object>) => {
  const { root, listed } = plant(planted);
  return { root, listed, ...registry(root, tablesIn(root), listed) };
};

/** Asserts `breaks` is one refusal, naming each of `names`. */
const refusedOnce = (breaks: readonly string[], ...names: string[]) => {
  assert.equal(breaks.length, 1, breaks.join('\n'));
  for (const name of names) assert.ok(breaks[0]?.includes(name), `the refusal names ${name}: ${breaks[0]}`);
};

const NOT_A_LIFECYCLE = { is: 'not-a-lifecycle', why: 'a reading of a planted file.' };

/** Rule (a) over a planted door: the refusals of its closed fields against its table. */
const doorBreaks = (lifecycle?: object) => {
  const { root, rows, faults } = registryOf({
    'packages/pkg/glossary.json': table([term('Phase', lifecycle)]),
    'packages/pkg/src/door.ts': "export type Phase = 'a' | 'b';\nexport type Door = { phase: Phase; status: 'only'; kind: 'x' | 'y' };\n",
  });
  assert.deepEqual(faults, []);
  return unregistered(openStates(['packages/pkg/src/door.ts'], root).closed, rows);
};

test('REFUSED: a closed phase at a door whose type no row registers', () => {
  refusedOnce(doorBreaks(), 'packages/pkg/src/door.ts#Door.phase', 'glossary.json');
});

test('a closed phase at a door whose row registers it, as any of the four, is let through', () => {
  assert.deepEqual(doorBreaks(NOT_A_LIFECYCLE), []);
  assert.deepEqual(doorBreaks({ is: 'implicit', files: ['packages/pkg/src/door.ts'] }), []);
});

/** A package of a state, `PauseState`, registered `lifecycle`, which `reader.ts` compares with a word; `more` planted beside. */
const comparing = (lifecycle: object, more: Record<string, string> = {}, reader?: string) => {
  const { root, listed, rows, faults } = registryOf({
    'packages/pkg/glossary.json': table([term('PauseState', lifecycle)]),
    'packages/pkg/src/pause.ts':
      "export type PauseState = 'running' | 'paused';\nexport const paused = (s: { state: PauseState }) => s.state === 'paused';\n",
    'packages/pkg/src/reader.ts':
      reader ??
      "import type { PauseState } from './pause.ts';\nexport const stopped = (s: { state: PauseState }) => {\n  if (s.state === 'paused') return true;\n  return false;\n};\n",
    ...more,
  });
  assert.deepEqual(faults, []);
  const counts = scan(root, listed, rows, ['packages/pkg']).counts;
  return {
    root,
    rows,
    counts,
    breaks: (baseline: Counts) => countBreaks(counts, baseline, rows, (file) => fs.existsSync(path.join(root, file))),
  };
};

const IMPLICIT = { is: 'implicit', files: ['packages/pkg/src/pause.ts'] };
const READER = 'packages/pkg/src/reader.ts';

test('REFUSED: a registered state compared with a word outside its own files, held per type and file by a baseline', () => {
  const { counts, breaks } = comparing(IMPLICIT);
  assert.deepEqual(counts, { PauseState: { [READER]: 1 } }, 'the comparison in its own file is not counted');
  refusedOnce(breaks({}), READER, 'PauseState');
  assert.deepEqual(breaks({ PauseState: { [READER]: 1 } }), []);
});

test('REFUSED: a count of the baseline above the measure, to be lowered', () => {
  refusedOnce(comparing(IMPLICIT).breaks({ PauseState: { [READER]: 2 } }), READER, 'to 1', 'COMPARED_COUNTS');
});

test('REFUSED: a baseline entry for a file clean or gone, and a type no row registers', () => {
  const { breaks } = comparing(IMPLICIT, { 'packages/pkg/src/clean.ts': 'export const clean = 1;\n' });
  refusedOnce(breaks({ PauseState: { [READER]: 1, 'packages/pkg/src/clean.ts': 1 } }), 'packages/pkg/src/clean.ts', 'no more');
  refusedOnce(breaks({ PauseState: { [READER]: 1, 'packages/pkg/src/gone.ts': 1 } }), 'packages/pkg/src/gone.ts', 'not on disk');
  refusedOnce(breaks({ PauseState: { [READER]: 1 }, Nowhere: { [READER]: 1 } }), 'Nowhere');
});

test('a case counts, as does a comparison after an earlier narrowing, which the declared type sees through', () => {
  const reader = [
    "import type { PauseState } from './pause.ts';",
    'export const a = (s: { state: PauseState }) => {',
    '  switch (s.state) {',
    "    case 'paused':",
    '      return 1;',
    "    case 'running':",
    '      return 2;',
    '  }',
    '};',
    'export const b = (s: PauseState) => {',
    "  if (s === 'running') return 0;",
    "  return s !== 'paused' ? 1 : 2;",
    '};',
    '',
  ].join('\n');
  assert.deepEqual(comparing(IMPLICIT, {}, reader).counts, { PauseState: { [READER]: 4 } });
});

test('a comparison that is no reading of a registered state is not counted: a test, a string, a state that is a reading, one in its own file', () => {
  const more = {
    'packages/pkg/src/reader.test.ts':
      "import type { PauseState } from './pause.ts';\nexport const t = (s: PauseState) => s === 'paused';\n",
    'packages/pkg/src/string.ts': "export const same = (s: string) => s === 'paused';\n",
    'packages/pkg/src/other.ts': "export const other = (s: { state: 'a' | 'b' }) => s.state === 'a';\n",
  };
  assert.deepEqual(comparing(IMPLICIT, more).counts, { PauseState: { [READER]: 1 } });
  assert.deepEqual(comparing(NOT_A_LIFECYCLE, more).counts, {}, 'a state registered as a reading is compared freely');
});

/** A machine `HoldState` whose store, `hold.store.ts`, declares the writer `writeHold`; `more` planted beside, `store` the store's text. */
const holding = (more: Record<string, string>, store?: string) => {
  const { root, listed, rows, faults } = registryOf({
    'packages/pkg/glossary.json': table([
      term('HoldState', {
        is: 'machine',
        files: ['packages/pkg/src/hold.ts'],
        move: 'holdMove',
        store: 'packages/pkg/src/hold.store.ts',
        writers: ['writeHold'],
        tables: [],
      }),
    ]),
    'packages/pkg/src/hold.ts': "export type HoldState = 'open' | 'held';\nexport const holdMove = (from: HoldState) => from;\n",
    'packages/pkg/src/hold.store.ts':
      store ??
      "import { holdMove } from './hold.ts';\nexport const writeHold = (state: 'held') => holdMove('open') && state;\nexport const hold = () => writeHold('held');\n",
    ...more,
  });
  assert.deepEqual(faults, []);
  return strayWrites(root, scan(root, listed, rows, ['packages/pkg']).writerCalls, rows);
};

test('REFUSED: a machine’s writer called outside its store', () => {
  const sneaky = "import { writeHold } from './hold.store.ts';\nexport const sneaky = () => writeHold('held');\n";
  refusedOnce(holding({ 'packages/pkg/src/other.ts': sneaky }), 'packages/pkg/src/other.ts', 'writeHold');
});

test('a call of a function of the same name that is not the store’s, and the store’s own call, are let through', () => {
  const own = 'const writeHold = () => 1;\nexport const own = () => writeHold();\n';
  assert.deepEqual(holding({ 'packages/pkg/src/local.ts': own }), []);
});

test('REFUSED: a store that names no move function of its machine', () => {
  refusedOnce(holding({}, "export const writeHold = (state: 'held') => state;\n"), 'packages/pkg/src/hold.store.ts', 'holdMove');
});

test('REFUSED: a lifecycle that is none of the four, a machine with no move, a path not on disk, a type that is no union of words', () => {
  const machine = { is: 'machine', files: ['packages/pkg/src/s.ts'], store: 'packages/pkg/src/s.ts', writers: [], tables: [] };
  const planted = (lifecycle: object, source = "export type S = 'a' | 'b';\n") => ({
    'packages/pkg/glossary.json': table([term('S', lifecycle)]),
    'packages/pkg/src/s.ts': source,
  });
  refusedOnce(registryOf(planted({ is: 'machin' })).faults, 'packages/pkg/glossary.json', 'machine');
  refusedOnce(registryOf(planted(machine)).faults, 'packages/pkg/glossary.json', 'move');
  refusedOnce(registryOf(planted({ is: 'implicit', files: ['packages/pkg/src/gone.ts'] })).faults, 'packages/pkg/src/gone.ts');
  refusedOnce(registryOf(planted({ is: 'not-a-lifecycle', why: ' ' })).faults, 'packages/pkg/glossary.json', 'why');
  refusedOnce(registryOf(planted(NOT_A_LIFECYCLE, 'export type S = string;\n')).faults, 'packages/pkg/glossary.json', 'S');
});

test('REFUSED: one type registered by two rows', () => {
  const faults = registryOf({
    'packages/pkg/glossary.json': table([term('S', NOT_A_LIFECYCLE), { ...term('S', NOT_A_LIFECYCLE), term: 'Twin' }]),
    'packages/pkg/src/s.ts': "export type S = 'a' | 'b';\n",
  }).faults;
  refusedOnce(faults, 'S', 'Twin');
});

/** The files git lists, and the registry of the tables, read once by the first test that asks. */
const listed = files();
let registered: ReturnType<typeof registry> | undefined;
const known = () => (registered ??= registry(REPO, tablesIn(REPO), listed));

/** What each test of the repository took: its name, its wall time and the heap it left, for the last test to hold to the suite's bounds. */
const measured: { name: string; ms: number; heap: number }[] = [];

/** Runs `work`, noting the time it took and the heap after it. */
const measure = <T>(name: string, work: () => T) => {
  const start = performance.now();
  const done = work();
  measured.push({ name, ms: performance.now() - start, heap: process.memoryUsage().heapUsed });
  return done;
};

const lifecycleOf = (rows: readonly Row[], type: string) => rows.find((row) => row.type === type)?.lifecycle.is;

/** The baseline's entries under `workspace`. */
const sliceOf = (workspace: string) =>
  Object.fromEntries(
    Object.entries(COMPARED_COUNTS)
      .map(([type, held]) => [type, Object.fromEntries(Object.entries(held).filter(([file]) => file.startsWith(`${workspace}/`)))] as const)
      .filter(([, held]) => Object.keys(held).length > 0),
  ) satisfies Counts;

test('the repository: every lifecycle of a glossary row is well made and resolves to its words', () => {
  const { rows, faults } = measure('registry', known);
  assert.deepEqual(faults, []);
  assert.equal(lifecycleOf(rows, 'PauseMode'), 'machine');
  assert.equal(lifecycleOf(rows, 'SignInStateWord'), 'machine');
  assert.equal(lifecycleOf(rows, 'RunMark'), 'machine');
  assert.equal(lifecycleOf(rows, 'TicketState'), 'machine');
  assert.equal(lifecycleOf(rows, 'LifecycleState'), 'machine');
  assert.equal(lifecycleOf(rows, 'RunStatusWord'), 'worked-out');
  assert.equal(lifecycleOf(rows, 'CardState'), 'implicit');
});

test('the repository: each closed state at a door is registered', () => {
  const closed = measure('doors', () => repositoryHits().closed);
  assert.ok(closed.length > 0, 'the walk finds closed states');
  assert.deepEqual(unregistered(closed, known().rows), []);
});

for (const workspace of SCANNED)
  test(`the repository: in ${workspace}, each comparison outside a type's files is held by the baseline, and each machine's writers are called from its store`, () => {
    const { rows } = known();
    const { counts, writerCalls } = measure(workspace, () => scan(REPO, listed, rows, [workspace]));
    assert.deepEqual(
      countBreaks(counts, sliceOf(workspace), rows, (file) => fs.existsSync(path.join(REPO, file))),
      [],
    );
    assert.deepEqual(strayWrites(REPO, writerCalls, rows), []);
  });

test("the guard's own measure stays inside the suite's bounds: each workspace's scan well under the test timeout, the heap short of the process's limit", () => {
  assert.equal(measured.length, SCANNED.length + 2, 'every measure ran before this one');
  const slowest = measured.reduce((a, b) => (b.ms > a.ms ? b : a));
  const heap = measured.reduce((a, b) => (b.heap > a.heap ? b : a));
  assert.ok(slowest.ms < 100_000, `${slowest.name} took ${Math.round(slowest.ms)} ms, near the 120 s a test is given: split it further`);
  assert.ok(
    heap.heap < v8.getHeapStatistics().heap_size_limit * 0.8,
    `${heap.name} left ${Math.round(heap.heap / 2 ** 20)} MB of heap, near what the process may use: scan the workspaces in separate test files`,
  );
});
