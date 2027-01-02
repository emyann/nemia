/**
 * The store's measure (`tools/store-measure/`): what it refuses to be called with, the copy it measures on — never the store itself,
 * never a destination inside it, and without the checkouts — the place that answers its reads and refuses every write, the fence that
 * makes it refuse itself where a read spawns anything but a read of git or writes outside its copy, and the report it writes on an
 * empty store: every measure's key, with no run and no card counted, her chat's history and old beat read, and no fold where no
 * session of hers is filed.
 *
 * The usage refusals, the refused destination and the empty store's report spawn `report.ts` in a child of its own, under a timeout;
 * the rest are its functions, called here. The loop's measure (`loop.ts`) beside it: what it refuses to be called with, and its report
 * on an empty store, spawned the same way, with the passes, the loop's delay and the level's reads while they ran, and with a factory
 * filed what each read of it held the thread. And the heap
 * measure (`heap.ts`, its snapshot's reading `snapshot.ts` and `graph.ts`): what it refuses to be called with, its report on an empty
 * store, and the findings it reads off a heap of known content planted by `fixtures/heap-planted.ts`. And the start measure (`start.ts`:
 * a cold start in a child, the board's reads overlapping its first pass) and the warm measure (`warm.ts`: a warm pass's allocation by the
 * inspector's sampling heap profiler, `allocation.ts`, and resident memory over a window): what each refuses to be called with, its report
 * on an empty store, the reading of a start's lines, and the allocation of a heap planted by `fixtures/allocation-planted.ts`.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Fiber, Scheduler } from 'effect';
import { scratch } from 'test-kit/scratch';
import { argsOf, invariantRefusals, MEASURES, rootAsWritten, type StoreMeasure } from '../../store-measure/report.ts';
import {
  copyStore,
  destinationRefusal,
  gitVerdict,
  installFence,
  LEFT_OUT,
  readClassOf,
  readOnlyPlace,
} from '../../store-measure/fence.ts';
import { factoryReads } from '../../store-measure/factories.ts';
import { loopArgsOf, spreadOf, type LoopMeasure } from '../../store-measure/loop.ts';
import { heapArgsOf, HEAP_READS, type HeapMeasure } from '../../store-measure/heap.ts';
import { startArgsOf, startReportOf, type StartMeasure } from '../../store-measure/start.ts';
import { readsRendered, warmArgsOf, type WarmMeasure } from '../../store-measure/warm.ts';
import { barsOf, type Figures } from '../../store-measure/bars.ts';
import {
  childEnvOf,
  daemonReportOf,
  figuresOf,
  recordBytesOf,
  runKeptOf,
  type DaemonLine,
  type Totals,
} from '../../store-measure/daemon.ts';
import { seedArgsOf, type SeedRecord } from '../../store-measure/seed.ts';
import { tasksIn } from '../../store-measure/served.ts';
import { entriesIn, packBytesOf, programsForgotten, taskEntriesWritten, taskIdsIn, taskStoreOps } from '../../store-measure/test/store.ts';
import { roundsRefusal } from '../../store-measure/rounds.ts';
import { pageArgsOf } from '../../store-measure/page.ts';
import { countedNow, kindsOf, mostOf, readsByKind, repeatedOf, storeKindOf } from '../../store-measure/paths.ts';
import type { CountsSaid } from '../../store-measure/counting.ts';
import { keptArgsOf, keptIn, namedFile } from '../../store-measure/kept.ts';
import { entryArgsOf } from '../../store-measure/entry.ts';
import { holderOf, pagesOf, sourceSizes } from '../../store-measure/entry-figures.ts';
import { fillArgsOf, type FillMeasure } from '../../store-measure/fill.ts';
import { foldersArgsOf, type FoldersMeasure } from '../../store-measure/folders.ts';
import { watchArgsOf, type WatchMeasure } from '../../store-measure/watch.ts';
import {
  classOf,
  comparedWith,
  visitFiguresOf,
  pageMeasureRead,
  routesOf,
  type Observed,
  type PageMeasure,
} from '../../store-measure/page-figures.ts';
import { sitesOf, type Profile } from '../../store-measure/allocation.ts';
import { snapshotRead } from '../../store-measure/graph.ts';
import { findingsRendered, heapFindings, REGISTRY } from '../../store-measure/snapshot.ts';
import { RESIDENT_KINDS, residentOf } from '../../store-measure/smaps.ts';
import { engine, type Place } from 'agent-orchestrator';

const FILL = path.join(import.meta.dirname, '..', '..', 'store-measure', 'fill.ts');
const FOLDERS = path.join(import.meta.dirname, '..', '..', 'store-measure', 'folders.ts');
const REPORT = path.join(import.meta.dirname, '..', '..', 'store-measure', 'report.ts');
const LOOP = path.join(import.meta.dirname, '..', '..', 'store-measure', 'loop.ts');
const HEAP = path.join(import.meta.dirname, '..', '..', 'store-measure', 'heap.ts');
const SERVED = path.join(import.meta.dirname, '..', '..', 'store-measure', 'served.ts');
const START = path.join(import.meta.dirname, '..', '..', 'store-measure', 'start.ts');
const WARM = path.join(import.meta.dirname, '..', '..', 'store-measure', 'warm.ts');
const SEED = path.join(import.meta.dirname, '..', '..', 'store-measure', 'seed.ts');
const WATCH = path.join(import.meta.dirname, '..', '..', 'store-measure', 'watch.ts');
const PAGE = path.join(import.meta.dirname, '..', '..', 'store-measure', 'page.ts');
const COUNTING = path.join(import.meta.dirname, '..', '..', 'store-measure', 'counting.ts');
const KEPT = path.join(import.meta.dirname, '..', '..', 'store-measure', 'kept.ts');
const ENTRY = path.join(import.meta.dirname, '..', '..', 'store-measure', 'entry.ts');
const PAGE_BASELINE = path.join(import.meta.dirname, '..', '..', 'store-measure', 'baselines', 'page1.json');
const DAEMON = path.join(import.meta.dirname, '..', '..', 'store-measure', 'daemon.ts');
const PLANTED = path.join(import.meta.dirname, 'fixtures', 'heap-planted.ts');
const ALLOCATING = path.join(import.meta.dirname, 'fixtures', 'allocation-planted.ts');
const SMAPS = path.join(import.meta.dirname, '..', '..', 'store-measure', 'smaps.ts');
const RENDERING = path.join(import.meta.dirname, 'fixtures', 'render-store.ts');

/** `report.ts` run with `args`, under a bound, in an environment of the test's own: no collector, and a home of its own. */
const report = (args: string[], env: NodeJS.ProcessEnv = {}, gc = true, script = REPORT) => {
  const { OTEL_EXPORTER_OTLP_ENDPOINT: _otlp, WF_ROOT: _wf, AE_ROOT: _ae, ...rest } = process.env;
  return spawnSync(process.execPath, [...(gc ? ['--expose-gc'] : []), script, ...args], {
    encoding: 'utf8',
    timeout: 240_000,
    killSignal: 'SIGKILL',
    env: { ...rest, HOME: scratch('store-measure-home-'), ...env },
  });
};

test('the measure refuses what it cannot be called with, exit 2, before it copies anything', () => {
  for (const args of [
    ['--bogus'],
    ['stray'],
    ['--repeat'],
    ['--repeat', '0'],
    ['--repeat', 'x'],
    ['--json'],
    ['--from', path.join(scratch('store-measure-none-'), 'not-there')],
  ])
    assert.equal(typeof argsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  const from = scratch('store-measure-from-');
  const engine = scratch('store-measure-engine-');
  assert.deepEqual(argsOf(['--from', from, '--engine', engine, '--repeat', '3', '--json', 'out.json'], {}), {
    from,
    engine,
    repeat: 3,
    json: path.resolve('out.json'),
    compare: undefined,
  });
  assert.deepEqual(argsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    repeat: 5,
    json: undefined,
    compare: undefined,
  });
  assert.equal(report(['--bogus']).status, 2, 'an unknown flag');
  assert.equal(report(['--from', from], {}, false).status, 2, 'a heap measured with no collection to measure it after');
});

test('a destination inside a store the measure copies is refused, exit 2, and nothing is copied into it', () => {
  const from = scratch('store-measure-src-');
  assert.equal(typeof destinationRefusal(path.join(from, 'tmp', 'copy'), [from]), 'string');
  assert.equal(typeof destinationRefusal(from, [from]), 'string');
  assert.equal(destinationRefusal(scratch('store-measure-dst-'), [from]), undefined);
  const inside = path.join(from, 'tmp');
  fs.mkdirSync(inside);
  const engine = scratch('store-measure-ae-');
  const ran = report(['--from', from, '--engine', engine, '--repeat', '1'], { TMPDIR: inside });
  assert.equal(ran.status, 2, 'its temp folder is inside --from');
  assert.deepEqual(fs.readdirSync(inside), [], 'nothing was copied');
});

test('the copy leaves the checkouts, the logs, the daemon file and the holder token out, and keeps what the reads read', () => {
  const from = scratch('store-measure-store-');
  const plant = (file: string, text = 'x') => {
    fs.mkdirSync(path.dirname(path.join(from, file)), { recursive: true });
    fs.writeFileSync(path.join(from, file), text);
  };
  for (const file of [
    'worktrees/r-1/implement/a.ts',
    'runs/r-1.json',
    'runs/r-1/artifacts/a.md',
    'engine/tasks/t-1.jsonl',
    'engine/a2a/holder-token',
    'engine/runs/program/ae_program_1.json',
    'engine/runs/claude/ae_r_1.json',
    'daemon.json',
    'api.log',
    'feed.jsonl',
  ])
    plant(file);
  const to = path.join(scratch('store-measure-copy-'), 'wf');
  const copied = copyStore(from, to);
  for (const kept of ['runs/r-1.json', 'runs/r-1/artifacts/a.md', 'engine/tasks/t-1.jsonl', 'engine/runs/claude/ae_r_1.json', 'feed.jsonl'])
    assert.ok(fs.existsSync(path.join(to, kept)), `kept ${kept}`);
  for (const out of ['worktrees', 'engine/a2a', 'engine/runs/program', 'daemon.json', 'api.log'])
    assert.ok(!fs.existsSync(path.join(to, out)), `left ${out} out`);
  assert.ok(LEFT_OUT.some((l) => l.path === 'worktrees'));
  assert.equal(copied.files, 5);
  assert.deepEqual([...copied.leftOut].sort(), ['api.log', 'daemon.json', 'engine/a2a', 'engine/runs/program', 'worktrees']);
});

test('a hollow file is copied hollow, a file that starts with zeros and has bytes whole, and what a read-only store holds may be written', () => {
  const from = scratch('store-measure-hollow-');
  const size = 64 * 1024 * 1024;
  fs.writeFileSync(path.join(from, 'hollow.jsonl'), '');
  fs.truncateSync(path.join(from, 'hollow.jsonl'), size);
  fs.writeFileSync(path.join(from, 'kept.txt'), 'kept', { mode: 0o444 });
  const to = path.join(scratch('store-measure-copy-'), 'wf');
  assert.equal(copyStore(from, to).bytes, size + 4);
  const hollow = fs.statSync(path.join(to, 'hollow.jsonl'));
  assert.equal(hollow.size, size);
  assert.ok(hollow.blocks * 512 < size, 'its bytes were not written out');
  assert.equal(fs.readFileSync(path.join(to, 'kept.txt'), 'utf8'), 'kept');
  assert.ok((fs.statSync(path.join(to, 'kept.txt')).mode & 0o200) !== 0);
});

test('the keyspace is copied as one snapshot SQLite takes, what its log holds included, and its log and index files left', () => {
  const from = scratch('store-measure-from-');
  fs.mkdirSync(path.join(from, 'db'));
  const live = new DatabaseSync(path.join(from, 'db', 'state.db'));
  live.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE kine (id INTEGER PRIMARY KEY, name TEXT)');
  live.exec("INSERT INTO kine (name) VALUES ('/registry/proposals/acme/a')");
  try {
    assert.ok(fs.existsSync(path.join(from, 'db', 'state.db-wal')), 'the live file holds its last write in its log');
    const to = path.join(scratch('store-measure-copy-'), 'wf');
    const copied = copyStore(from, to);
    assert.deepEqual(fs.readdirSync(path.join(to, 'db')), ['state.db']);
    assert.equal(copied.files, 1);
    const copy = new DatabaseSync(path.join(to, 'db', 'state.db'), { readOnly: true });
    try {
      assert.deepEqual(
        copy
          .prepare('SELECT name FROM kine')
          .all()
          .map((row) => ({ ...row })),
        [{ name: '/registry/proposals/acme/a' }],
      );
    } finally {
      copy.close();
    }
  } finally {
    live.close();
  }
});

test('the place the measure reads through answers a read and refuses a write, never asking the place under it', () => {
  const asked: string[] = [];
  const under: Place = {
    declared: { say: 'a planted place' } as unknown as Place['declared'],
    ask: () => {
      throw new Error('the planted place is asked off the loop');
    },
    askNow: ((verb: string) => {
      asked.push(verb);
      return { answer: { heads: {}, branches: [] } };
    }) as Place['askNow'],
  };
  const place = readOnlyPlace(under);
  for (const verb of ['make', 'remove', 'handoff', 'open', 'export', 'seal'] as const)
    assert.ok('refused' in place.askNow(verb, {} as never), `${verb} refused`);
  assert.deepEqual(asked, [], 'no write reached the place under it');
  assert.ok('answer' in place.askNow('standing', {} as never));
  assert.deepEqual(asked, ['standing']);
});

test("the fence tells git's reads from its writes, refuses a spawn but git's reads on a pass, and a write outside the copy", () => {
  for (const args of [
    ['-C', '/r', 'merge-tree', '--write-tree', 'a', 'b'],
    ['for-each-ref', 'refs/heads'],
    ['rev-parse', 'HEAD'],
    ['-c', 'core.quotePath=false', 'diff', '--name-only', 'a...b'],
    ['branch', '--list', 'wf/*'],
    ['worktree', 'list', '--porcelain'],
    ['config', '--get', 'user.name'],
  ])
    assert.equal(gitVerdict(args), 'read', args.join(' '));
  for (const args of [
    ['worktree', 'add', '/w', 'b'],
    ['push'],
    ['branch', '-D', 'x'],
    ['merge', 'b'],
    ['commit', '-m', 'x'],
    ['update-ref', 'refs/heads/x', 'a'],
    ['config', 'user.name', 'x'],
    ['-C', '/r', 'checkout', 'b'],
  ])
    assert.equal(gitVerdict(args), 'write', args.join(' '));
  const copy = scratch('store-measure-fenced-');
  const outside = path.join(scratch('store-measure-outside-'), 'planted');
  const fence = installFence([copy]);
  try {
    fence.arm('pass');
    assert.throws(() => spawnSync('true'), 'a spawn of anything but git on a pass');
    assert.throws(() => spawnSync('git', ['worktree', 'add', '/w']), 'a git write');
    assert.equal(spawnSync('git', ['--version']).status, 0, "a read of git's");
    fs.writeFileSync(path.join(copy, 'in-the-copy'), 'x');
    assert.throws(() => fs.writeFileSync(outside, 'x'), 'a write outside the copy');
    fence.arm('read');
    assert.equal(spawnSync('true').status, 0, 'a read may spawn what it reads with');
    fence.disarm();
  } finally {
    fence.uninstall();
  }
  assert.ok(!fs.existsSync(outside));
  assert.equal(fence.refusals.length, 3);
  assert.deepEqual(
    fence.refusals.map((r) => r.kind),
    ['spawn', 'spawn', 'write'],
  );
  assert.ok(fence.spawned.some((s) => s.verdict === 'other' && s.on === 'read'));
  fs.writeFileSync(outside, 'x');
});

test('on an empty store the report counts no run and holds every measure, the machine, the commit and the date', () => {
  const from = scratch('store-measure-empty-wf-');
  const engine = scratch('store-measure-empty-ae-');
  const json = path.join(scratch('store-measure-out-'), 'report.json');
  const ran = report(['--from', from, '--engine', engine, '--repeat', '1', '--json', json]);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as StoreMeasure;
  assert.equal(written.counts.runs, 0);
  assert.equal(written.counts.tasks, 0);
  assert.equal(written.counts.invariantRefusals, 0);
  assert.deepEqual(written.counts.cards, { listed: 0, started: 0 }, 'no card in the inbox, and none started');
  assert.deepEqual(Object.keys(written.measures).sort(), [...MEASURES].sort());
  for (const key of ['cpu', 'cores', 'memoryBytes', 'node', 'load']) assert.ok(key in written.machine, key);
  assert.match(written.commit, /^[0-9a-f]{40}$/);
  assert.ok(Number.isFinite(Date.parse(written.date)));
  for (const key of [
    'tickPass',
    'tickPassInformed',
    'runList',
    'runListHundred',
    'productList',
    'runSummaries',
    'stats',
    'runListAfterPass',
    'inbox',
    'inboxAfterPass',
    'cardPage',
    'cardCounts',
    'chatHistory',
    'chatBeatBefore',
    'factoryList',
    'libraryAgents',
    'librarySkills',
    'ceilings',
  ] as const) {
    const measured = written.measures[key];
    assert.ok(measured !== null && Number.isFinite(measured.cold.ms) && Number.isFinite(measured.warm.ms), key);
  }
  assert.deepEqual(written.measures.runList?.records, { cold: 0, warm: 0 }, 'no run record to read on an empty store');
  for (const key of ['runList', 'runListHundred'] as const)
    assert.ok(Number.isInteger(written.measures[key]?.bytes), `${key}: the answer's bytes are measured`);
  assert.equal(written.asked.factory, null, 'no factory of its own');
  for (const key of [
    'factoryGet',
    'factoryCommands',
    'scheduleList',
    'hireList',
    'volumeList',
    'mcpServerList',
    'libraryAddList',
    'proposalList',
    'proposalWaiting',
    'cardList',
  ] as const)
    assert.equal(written.measures[key], null, `${key}: no factory of its own to ask`);
  assert.equal(written.measures.finishedRun, null, 'no finished run to read');
  assert.equal(written.measures.openRun, null, 'no open run to read');
  assert.equal(written.measures.openRunAfterPass, null, 'no open run to read after a pass either');
  assert.equal(written.asked.chat?.task, null, 'no level file, so no session of hers is filed');
  assert.equal(written.asked.chat?.events, 0, 'her history lists nothing');
  assert.equal(written.measures.chatFoldStep, null, 'no session of hers to fold a moment into');
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
});

test('the invariant count is the records the Run model refuses, a record that is no JSON left to the unreadable count', async () => {
  const wf = scratch('store-measure-model-');
  fs.mkdirSync(path.join(wf, 'db'));
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'));
  db.exec('CREATE TABLE runs (name TEXT PRIMARY KEY, doc TEXT NOT NULL)');
  const filed = db.prepare('INSERT INTO runs (name, doc) VALUES (?, ?)');
  filed.run('r-shapeless', '{}');
  filed.run('r-torn', '{"id": "r-to');
  db.close();
  assert.equal(await invariantRefusals(wf), 1);
});

test('a report writes a store under the home folder as ~/…, and one elsewhere as it is', () => {
  assert.equal(rootAsWritten(path.join('/u', 'me', '.agent-workflows'), path.join('/u', 'me')), path.join('~', '.agent-workflows'));
  assert.equal(rootAsWritten(path.join('/u', 'mea', 'x'), path.join('/u', 'me')), path.join('/u', 'mea', 'x'));
});

test('each measure composes the api through its entry (`api/app`), and hands its readers one environment, never writing a WF_ variable', () => {
  for (const file of [REPORT, SERVED]) assert.match(fs.readFileSync(file, 'utf8'), /'api\/app'/, file);
  for (const file of [REPORT, SERVED, HEAP, START, WARM, SEED, DAEMON]) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /api\/src\//, file);
    assert.doesNotMatch(text, /process\.env\.WF_\w+\s*=[^=]/, file);
  }
});

test("the loop's measure refuses what it cannot be called with, and reads a spread's ranks off the times it is given", () => {
  const from = scratch('store-measure-loop-from-');
  for (const args of [
    ['--bogus'],
    ['--passes'],
    ['--passes', '1'],
    ['--every', 'x'],
    ['--factories', 'two'],
    ['--from', path.join(from, 'not-there')],
    ['--from', from, '--engine', from, '--scan', path.join(from, 'not-there')],
  ])
    assert.equal(typeof loopArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(loopArgsOf(['--from', from, '--engine', from, '--passes', '3', '--every', '0'], {}), {
    from,
    engine: from,
    passes: 3,
    every: 0,
    factories: 0,
    scan: undefined,
    json: undefined,
    compare: undefined,
  });
  assert.deepEqual(spreadOf([]), { p50: 0, p95: 0, p99: 0, max: 0, count: 0 });
  assert.deepEqual(spreadOf([3, 1, 2, 4]), { p50: 2, p95: 4, p99: 4, max: 4, count: 4 });
  assert.equal(spreadOf(Array.from({ length: 100 }, (_, i) => i + 1)).p95, 95, 'nearest rank: the 95th of a hundred is the 95th');
});

test("on an empty store the loop's measure times the passes, the loop's delay and the level's reads while they run", () => {
  const from = scratch('store-measure-loop-wf-');
  const engine = scratch('store-measure-loop-ae-');
  const json = path.join(scratch('store-measure-loop-out-'), 'loop.json');
  const ran = report(['--from', from, '--engine', engine, '--passes', '3', '--every', '100', '--json', json], {}, false, LOOP);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as LoopMeasure;
  assert.equal(written.openRuns, 0);
  assert.equal(written.passes.warm.count, 2, 'the passes after the first are counted warm');
  assert.ok(written.delay.count > 0, "the loop's delay was sampled");
  assert.ok(written.level.count > 0, 'the level was read while the passes ran');
  assert.ok(written.level.max >= written.level.p99 && written.level.p99 >= written.level.p50);
  assert.deepEqual(written.refusals, []);
  assert.equal('factories' in written, false, 'a measure that files no factory says none');
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
});

test("with a factory filed the loop's measure says what the controller's pass and each read held the thread", () => {
  const from = scratch('store-measure-loop-wf-');
  const engine = scratch('store-measure-loop-ae-');
  const json = path.join(scratch('store-measure-loop-out-'), 'loop.json');
  const asked = ['--from', from, '--engine', engine, '--passes', '2', '--every', '0', '--factories', '1', '--json', json];
  const ran = report(asked, {}, false, LOOP);
  assert.equal(ran.status, 0, ran.stderr);
  const { factories, refusals } = JSON.parse(fs.readFileSync(json, 'utf8')) as LoopMeasure;
  assert.equal(factories?.count, 1);
  assert.ok(factories.beside.passes.length > 0 && factories.beside.list.length > 0, 'the pass and the list ran beside the tick');
  assert.deepEqual(Object.keys(factories.reads), factoryReads());
  for (const held of [factories.pass, ...Object.values(factories.reads)])
    assert.ok(held.length > 0 && held.every((one) => one.held > 0 && one.took > 0), JSON.stringify(held));
  assert.deepEqual(refusals, []);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
});

test('the heap measure refuses what it cannot be called with, exit 2, and a snapshot inside the checkout or a store', () => {
  const from = scratch('store-measure-heap-from-');
  const stores = ['--from', from, '--engine', from];
  for (const args of [
    ['--bogus'],
    ['stray'],
    ['--passes'],
    [...stores, '--passes', '1'],
    [...stores, '--passes', 'x'],
    ['--json'],
    ['--from', path.join(from, 'not-there')],
  ])
    assert.equal(typeof heapArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.equal(typeof heapArgsOf([...stores, '--passes', '2'], {}), 'object', 'the same stores with a good count are taken');
  assert.deepEqual(heapArgsOf(['--from', from, '--engine', from, '--passes', '3', '--json', 'out.json'], {}), {
    from,
    engine: from,
    passes: 3,
    json: path.resolve('out.json'),
    compare: undefined,
    snapshot: undefined,
    readerMb: 8192,
  });
  assert.equal(
    heapArgsOf([...stores, '--reader-mb', '3500'], {}) instanceof Object &&
      'readerMb' in (heapArgsOf([...stores, '--reader-mb', '3500'], {}) as object),
    true,
  );
  assert.equal(typeof heapArgsOf([...stores, '--reader-mb', '10'], {}), 'string', 'a reader too small to read a snapshot');
  assert.deepEqual(heapArgsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    passes: 6,
    json: undefined,
    compare: undefined,
    snapshot: undefined,
    readerMb: 8192,
  });
  assert.equal(report(['--bogus'], {}, true, HEAP).status, 2, 'an unknown flag');
  assert.equal(report(['--from', from], {}, false, HEAP).status, 2, 'a heap measured with no collection to measure it after');
  const inCheckout = path.join(path.resolve(import.meta.dirname, '..', '..', '..'), 'x.heapsnapshot');
  assert.equal(
    report(['--from', from, '--engine', from, '--snapshot', inCheckout], {}, true, HEAP).status,
    2,
    'a snapshot inside the checkout',
  );
  assert.equal(fs.existsSync(inCheckout), false);
  assert.equal(
    report(['--from', from, '--engine', from, '--snapshot', path.join(from, 'x.heapsnapshot')], {}, true, HEAP).status,
    2,
    'inside a store',
  );
});

const smap = (range: string, name: string, size: number, rss: number) =>
  `${range} rw-p 00000000 00:00 0 ${name}\nSize:   ${size} kB\nKernelPageSize:  4 kB\nRss:   ${rss} kB\nPss:   ${rss} kB\n`;

test('the resident memory of an smaps text is split by each mapping into V8 pages, malloc, larger anonymous, files and the rest', () => {
  const text = [
    smap('10000000-10040000', '', 256, 256),
    smap('20000000-20100000', '[anon:v8]', 1024, 1000),
    smap('30000000-34000000', '', 65536, 2000),
    smap('40000000-40100000', '[heap]', 1024, 500),
    smap('50000000-50100000', '/usr/bin/node', 1024, 300),
    smap('60000000-60100000', '[stack]', 132, 100),
  ].join('');
  const got = residentOf(text);
  assert.deepEqual(got.kinds.v8, { mb: 1.256, mappings: 2 });
  assert.deepEqual(got.kinds.anonymous, { mb: 2, mappings: 1 });
  assert.deepEqual(got.kinds.malloc, { mb: 0.5, mappings: 1 });
  assert.deepEqual(got.kinds.files, { mb: 0.3, mappings: 1 });
  assert.deepEqual(got.kinds.other, { mb: 0.1, mappings: 1 });
  assert.ok(Math.abs(got.totalMb - 4.156) < 1e-9);
});

test('smaps.ts reads a running process by its pid, and exits 2 for a pid that is not one or is not there', () => {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: 'ignore' });
  try {
    const json = path.join(scratch('store-measure-smaps-'), 'smaps.json');
    const read = spawnSync(process.execPath, [SMAPS, String(child.pid), '--json', json], { encoding: 'utf8' });
    assert.equal(read.status, 0, read.stderr);
    const written = JSON.parse(fs.readFileSync(json, 'utf8')) as ReturnType<typeof residentOf>;
    assert.ok(written.kinds.v8.mappings > 0);
  } finally {
    child.kill();
  }
  assert.equal(spawnSync(process.execPath, [SMAPS, 'x'], { encoding: 'utf8' }).status, 2, 'not a pid');
  assert.equal(spawnSync(process.execPath, [SMAPS], { encoding: 'utf8' }).status, 2, 'no pid');
  assert.equal(spawnSync(process.execPath, [SMAPS, '4194999'], { encoding: 'utf8' }).status, 2, 'no such process');
});

test('the holders table gives each holder its retained KB a run where the runs are counted', () => {
  const findings = {
    holders: [{ name: 'informer.runs', retainedMb: 20, reachableMb: 20 }],
    unnamed: [],
    closures: [],
    texts: [],
  } as unknown as Parameters<typeof findingsRendered>[0];
  assert.match(findingsRendered(findings, undefined, { now: 200 }), /KB \/ run[\s\S]*\| 100\.0 \|/);
  assert.match(findingsRendered(findings, undefined, { now: 0 }), /\| — \|$/m);
  assert.doesNotMatch(findingsRendered(findings), /KB \/ run/);
});

test('the heap measure runs a pass that renders an agent and is not refused', () => {
  const store = scratch('store-measure-render-');
  const tmp = scratch('store-measure-render-tmp-');
  const json = path.join(scratch('store-measure-render-out-'), 'heap.json');
  const made = spawnSync(process.execPath, [RENDERING, store], {
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, TMPDIR: tmp },
  });
  assert.equal(made.status, 0, made.stderr);
  const ran = report(
    ['--from', path.join(store, 'wf'), '--engine', path.join(store, 'ae'), '--passes', '2', '--json', json],
    { TMPDIR: tmp },
    true,
    HEAP,
  );
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as HeapMeasure;
  assert.deepEqual(written.refusals, []);
  assert.ok(written.reads.pass !== null);
  assert.deepEqual(fs.readdirSync(tmp), [], 'nothing was left in the temp folder');
});
test('on an empty store the heap measure reports every read, names each memo, and leaves no folder or snapshot behind', () => {
  const from = scratch('store-measure-heap-wf-');
  const engine = scratch('store-measure-heap-ae-');
  const tmp = scratch('store-measure-heap-tmp-');
  const json = path.join(scratch('store-measure-heap-out-'), 'heap.json');
  const ran = report(['--from', from, '--engine', engine, '--passes', '2', '--json', json], { TMPDIR: tmp }, true, HEAP);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as HeapMeasure;
  assert.equal(written.counts.runs, 0);
  assert.equal(written.counts.tasks, 0);
  for (const key of ['built', 'afterOne', 'afterN'] as const) assert.ok(Number.isFinite(written.heapMb[key]), key);
  assert.equal(written.heapMb.afterEach.length, 1);
  assert.deepEqual(Object.keys(written.reads), [...HEAP_READS]);
  for (const name of ['pass', 'runList', 'runFrame', 'stats'] as const) assert.ok(Number.isFinite(written.reads[name]?.ms.p50), name);
  for (const name of ['runObjectFinished', 'runObjectOpen', 'stepRead', 'recordLines', 'stepRecentRuns'] as const)
    assert.equal(written.reads[name], null, name);
  const named = written.holders.map((h) => h.name);
  for (const name of ['informer.runs', 'readMemo.records.step.runs', 'engine']) assert.ok(named.includes(name), name);
  assert.equal(written.snapshot.kept, null);
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(Object.keys(written.resident?.kinds ?? {}), [...RESIDENT_KINDS]);
  assert.ok((written.resident?.kinds.v8.mappings ?? 0) > 0);
  const summed = RESIDENT_KINDS.reduce((sum, k) => sum + (written.resident?.kinds[k].mb ?? 0), 0);
  assert.ok(Math.abs(summed - (written.resident?.totalMb ?? 0)) < 0.1);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
  assert.deepEqual(fs.readdirSync(tmp), [], 'neither the copy nor the snapshot was left in the temp folder');
});

test('the snapshot reader names the planted holders, their texts by field, and the copies of one text', async () => {
  const file = path.join(scratch('store-measure-planted-'), 'p.heapsnapshot');
  const planted = spawnSync(process.execPath, ['--expose-gc', PLANTED, file], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(planted.status, 0, planted.stderr);
  const found = heapFindings(await snapshotRead(file), { registry: REGISTRY });
  const group = (holder: string, field: string) => found.texts.find((t) => t.holder === holder && t.field === field);
  const brief = group('planted', 'brief');
  assert.equal(brief?.strings, 4);
  assert.equal(brief?.distinct, 2, 'two texts that differ only past the 1024th character are told apart');
  assert.equal(brief?.copies, 2);
  assert.equal(brief?.top[0]?.copies, 2);
  assert.equal(group('planted', 'body')?.strings, 1);
  assert.equal(
    found.texts.some((t) => t.top.some((x) => x.head.startsWith('small-'))),
    false,
    'a text under 4 KB is not grouped',
  );
  const closure = found.texts.find((t) => t.field === 'kept');
  assert.match(closure?.holder ?? '', /^kept in heap-planted\.ts$/);
  assert.ok((closure?.mb ?? 0) >= 0.3);
  assert.ok(
    found.closures.some((c) => c.holder === 'kept in heap-planted.ts' && c.retainedMb >= 0.3),
    'a closure variable is named by its file',
  );
  const holder = (name: string) => found.holders.find((h) => h.name === name);
  assert.ok((holder('planted')?.retainedMb ?? 0) * 1e6 >= 4 * 8192);
  const fielded = heapFindings(await snapshotRead(file), { registry: REGISTRY, fields: 'fielded' }).fields;
  assert.equal(fielded?.entries, 3, 'a Map holder is walked down to its entries');
  const [first, second] = fielded?.fields ?? [];
  assert.equal(first?.path, 'value.views', 'the field holding most comes first');
  assert.ok((first?.retainedMb ?? 0) * 1e6 >= 3 * 20_000);
  assert.equal(second?.path, 'value.steps');
  assert.ok((second?.retainedMb ?? 0) * 1e6 >= 3 * 2000);
  assert.equal(found.fields, undefined, 'a holder not asked for has no walk');
  assert.ok((holder('strong')?.retainedMb ?? 0) * 1e6 >= 5000, 'an object a WeakRef also points at is retained by its strong holder alone');
});

test('the start measure refuses what it cannot be called with, exit 2, before it copies anything, and takes its defaults', () => {
  const from = scratch('store-measure-start-from-');
  const stores = ['--from', from, '--engine', from];
  const notReport = path.join(scratch('store-measure-start-cmp-'), 'not-a-start.json');
  fs.writeFileSync(notReport, '{"passes": 3}');
  for (const args of [
    ['--bogus'],
    ['stray'],
    ['--boards'],
    [...stores, '--boards', 'x'],
    [...stores, '--within', '0'],
    ['--json'],
    ['--from', path.join(from, 'not-there')],
  ])
    assert.equal(typeof startArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.equal(typeof startArgsOf([...stores, '--boards', '0'], {}), 'object', 'no board at all is taken');
  assert.deepEqual(startArgsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    boards: 2,
    within: 900,
    json: undefined,
    compare: undefined,
  });
  assert.equal(report(['--bogus'], {}, false, START).status, 2, 'an unknown flag');
  assert.equal(report([...stores, '--compare', notReport], {}, false, START).status, 2, 'a --compare that is no start report');
});

const totals = (finished: number) =>
  ({
    finished: { reads: finished, rows: 0 },
    journal: { reads: 0, rows: 0 },
    status: { reads: 0, rows: 0 },
    keys: { reads: 0, rows: 0 },
    open: { reads: 1, rows: 1 },
    probe: { reads: 0, rows: 0 },
    store: { reads: 5, rows: 5 },
  }) satisfies Totals;

test("a daemon child's lines are read: it completed only where it exited 0 having written done, a crash keeps the peaks, and the start says what it read", () => {
  const lines: DaemonLine[] = [
    { kind: 'started', heapLimitMb: 4144 },
    { kind: 'sample', t: 0, heapMb: 50, rssMb: 100, cpuMs: 1 },
    { kind: 'sample', t: 50, heapMb: 700, rssMb: 900, cpuMs: 2 },
    { kind: 'sample', t: 100, heapMb: 300, rssMb: 400, cpuMs: 3 },
  ];
  const crashed = daemonReportOf(lines, { code: null, signal: 'SIGABRT', timedOut: false });
  assert.equal(crashed.completed, false);
  assert.equal(crashed.ended, 'crashed');
  assert.equal(crashed.peak.rssMb, 900);
  assert.equal(crashed.peak.heapMb, 700);
  assert.equal(crashed.firstAnswerMs, null);
  assert.equal(crashed.startReads, null);
  assert.equal(daemonReportOf(lines, { code: null, signal: 'SIGKILL', timedOut: true }).ended, 'timedOut');
  const answered: DaemonLine = {
    kind: 'answered',
    ms: 1234,
    startReads: totals(3),
    reads: { runList: { answered: 3, refused: 0, ms: { p50: 1, p95: 2, p99: 2, max: 2, count: 3 } } },
    unanswered: [],
    counts: { runs: 1, finishedRuns: 1, openRuns: 0, tasks: 0 },
  };
  const done: DaemonLine = { kind: 'done', maxRssMb: 950, spawned: { 'sh -c': 2 }, refusals: [] };
  const whole = daemonReportOf([...lines, answered, done], { code: 0, signal: null, timedOut: false });
  assert.equal(whole.completed, true);
  assert.equal(whole.ended, 'answered');
  assert.equal(whole.firstAnswerMs, 1234);
  assert.equal(whole.samples.count, 3);
  assert.deepEqual(whole.spawned, { 'sh -c': 2 });
  const start = startReportOf(whole);
  assert.equal(start.counts?.runs, 1);
  assert.equal(start.startReads?.finished.reads, 3);
  assert.equal(start.bars.find((b) => b.id === 7)?.state, 'missed', 'a start that read finished runs misses bar 7');
  const refused = daemonReportOf([...lines, { kind: 'failed', message: 'EACCES', refusals: [{ kind: 'write', what: '/x', on: 'read' }] }], {
    code: 1,
    signal: null,
    timedOut: false,
  });
  assert.equal(refused.ended, 'crashed');
  assert.equal(refused.failed, 'EACCES', 'what stopped the child is kept');
  assert.equal(crashed.failed, null, 'a child that died with no word says none');
  assert.deepEqual(
    refused.refusals.map((r) => r.what),
    ['/x'],
    'a refusal the child wrote before it died is kept',
  );
  assert.equal(
    daemonReportOf(lines, { code: 0, signal: null, timedOut: false }).completed,
    false,
    'an exit 0 that wrote no done is no completed start',
  );
});

test('the idle window, the probes and the lists a child wrote are reported by their spreads, and the bars read them', () => {
  const second = (store: number, cpuMs = 10) => ({
    cpuMs,
    rssMb: 400,
    reads: {
      finished: { reads: 0, rows: 0 },
      journal: { reads: 0, rows: 0 },
      status: { reads: 0, rows: 0 },
      keys: { reads: 0, rows: 0 },
      open: { reads: 1, rows: 0 },
      probe: { reads: 0, rows: 0 },
      store: { reads: store, rows: 0 },
    },
  });
  const probe = (queued: number) =>
    ({
      kind: 'probe',
      queuedToStartedMs: queued,
      endedToActedMs: 100,
      cpuMs: 50,
      wallMs: 900,
      reads: totals(2),
      kept: { diskBytes: 0, recordBytes: 2048, names: [] },
    }) satisfies DaemonLine;
  const lines: DaemonLine[] = [
    { kind: 'sample', t: 0, heapMb: 10, rssMb: 300, cpuMs: 0 },
    { kind: 'idle', seconds: [second(0), second(4), second(0), second(0)] },
    ...[100, 200, 300, 400, 5000].map(probe),
    { kind: 'listed', read: 'runList', ms: 12, reads: totals(0) },
    { kind: 'listed', read: 'runFrame', ms: 8, reads: totals(0) },
    { kind: 'log', bytes: 4096 },
    { kind: 'done', maxRssMb: 310, spawned: {}, refusals: [] },
  ];
  const report = daemonReportOf(lines, { code: 0, signal: null, timedOut: false });
  assert.equal(report.idle?.seconds, 4);
  assert.equal(report.idle?.storeReadSeconds, 1, 'one second of four read the store');
  assert.ok(Math.abs((report.idle?.cpuShare ?? 0) - 0.01) < 1e-9, 'forty ms of processor in four seconds is one percent of a core');
  assert.equal(report.idle?.reads.open.reads, 4);
  assert.equal(report.probes?.queuedToStarted.count, 5);
  assert.equal(report.probes?.queuedToStarted.p95, 5000);
  assert.equal(report.probes?.kept.recordBytes, 2048);
  assert.equal(report.lists?.runList.ms.p95, 12);
  assert.equal(report.lists?.runFrame.ms.p50, 8);
  assert.equal(figuresOf(report, 0).logBytes, 4096);
});

test('an idle window that reads only a finished run journal, status or key rows misses bar 2, though the apart reads of a start hold bar 7', () => {
  const idle = (apart: 'journal' | 'status' | 'keys') => {
    const reads = totals(0);
    reads[apart] = { reads: 1, rows: 1 };
    return {
      kind: 'idle',
      seconds: [
        { cpuMs: 10, rssMb: 400, reads },
        { cpuMs: 10, rssMb: 400, reads: totals(0) },
      ],
    } satisfies DaemonLine;
  };
  for (const apart of ['journal', 'status', 'keys'] as const) {
    const lines: DaemonLine[] = [
      { kind: 'sample', t: 0, heapMb: 10, rssMb: 300, cpuMs: 0 },
      idle(apart),
      { kind: 'done', maxRssMb: 310, spawned: {}, refusals: [] },
    ];
    const report = daemonReportOf(lines, { code: 0, signal: null, timedOut: false });
    const figures = figuresOf(report, 10);
    assert.ok((figures.idle?.finishedReads ?? 0) > 0, `${apart} reads of the idle window count as reads of finished runs`);
    assert.equal(barsOf(figures)[1]?.state, 'missed', `bar 2 with idle ${apart} reads`);
  }
});

test('on an empty store a start answers its first pass and every read in flight, and leaves nothing in the temp folder', () => {
  const from = scratch('store-measure-start-wf-');
  const engine = scratch('store-measure-start-ae-');
  const tmp = scratch('store-measure-start-tmp-');
  const json = path.join(scratch('store-measure-start-out-'), 'start.json');
  const ran = report(['--from', from, '--engine', engine, '--boards', '1', '--json', json], { TMPDIR: tmp }, false, START);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as StartMeasure;
  assert.equal(written.completed, true);
  assert.equal(written.ended, 'answered');
  assert.ok(Number.isFinite(written.firstPassMs));
  assert.ok(written.peak.heapMb > 0 && written.peak.rssMb > 0);
  assert.ok(written.samples.count >= 1);
  assert.ok(Number.isFinite(written.node.heapLimitMb));
  for (const name of ['runList', 'runFrame', 'level', 'readiness', 'factories'] as const) {
    assert.ok((written.reads?.[name]?.answered ?? 0) >= 1, `${name} answered`);
    assert.equal(written.reads?.[name]?.refused, 0, `${name} refused`);
  }
  assert.equal(written.counts?.runs, 0);
  assert.equal(written.startReads?.finished.reads, 0, 'an empty store has no finished run to read');
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
});

test('the warm measure refuses what it cannot be called with, and takes its defaults', () => {
  const from = scratch('store-measure-warm-from-');
  const stores = ['--from', from, '--engine', from];
  for (const args of [
    ['--bogus'],
    [...stores, '--passes', '0'],
    [...stores, '--idle', 'x'],
    [...stores, '--probes', '-1'],
    [...stores, '--lists', 'x'],
    [...stores, '--seconds', '10'],
    [...stores, '--warmup', 'x'],
    [...stores, '--against'],
    ['--json'],
    ['--from', path.join(from, 'not-there')],
  ])
    assert.equal(typeof warmArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(warmArgsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    warmup: 2,
    passes: 5,
    idle: 70,
    probes: 40,
    lists: 100,
    json: undefined,
    compare: undefined,
    against: undefined,
  });
  const notReport = path.join(scratch('store-measure-warm-against-'), 'not-a-warm.json');
  fs.writeFileSync(notReport, '{}');
  const against = report([...stores, '--against', notReport], {}, false, WARM);
  assert.equal(against.status, 2, '--against names a file that is no warm report');
  assert.match(against.stderr, /--against/);
  assert.equal(report(['--bogus'], {}, false, WARM).status, 2, 'an unknown flag');
});

test("on an empty store the warm measure profiles each pass's allocation, and its daemon child samples memory and idles", () => {
  const from = scratch('store-measure-warm-wf-');
  const engine = scratch('store-measure-warm-ae-');
  const tmp = scratch('store-measure-warm-tmp-');
  const json = path.join(scratch('store-measure-warm-out-'), 'warm.json');
  const args = [
    '--from',
    from,
    '--engine',
    engine,
    '--warmup',
    '1',
    '--passes',
    '2',
    '--idle',
    '2',
    '--probes',
    '0',
    '--lists',
    '2',
    '--json',
    json,
  ];
  const ran = report(args, { TMPDIR: tmp }, false, WARM);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as WarmMeasure;
  assert.equal(written.passes.length, 2);
  for (const p of written.passes) assert.ok(Number.isFinite(p.ms) && p.bytes > 0);
  assert.ok(written.sites.length > 0);
  for (const s of written.sites) assert.match(s.at, /:\d+$|\(native\)/);
  assert.equal(written.perRun, null, 'no run is held to divide by');
  assert.equal(written.statusStep.count, 0, 'a store with no run has no status step to time');
  assert.ok(Number.isFinite(written.statusStep.p50) && written.statusStep.p50 >= 0);
  assert.deepEqual(written.judgedInFull, { runs: 0, byClause: {} }, 'no run is held to be judged in full');
  assert.equal(written.daemon?.ended, 'answered');
  assert.ok((written.daemon?.samples.count ?? 0) >= 1);
  assert.ok((written.daemon?.resident.rssMb.p50 ?? 1) <= (written.daemon?.resident.rssMb.peak ?? 0));
  assert.equal(written.daemon?.idle?.seconds, 2);
  assert.ok(Number.isInteger(written.daemon?.idle?.passes), 'the passes of the window are counted');
  assert.ok((written.passes[0]?.kinds?.reads ?? 0) > 0, 'what a pass read is told by what it is');
  assert.equal(written.daemon?.lists?.runList.ms.count, 2);
  assert.equal(written.bars[8]?.state, 'held', 'an empty store keeps a log under its limit');
  assert.ok(written.logBytes > 0, 'the log is read while the store is open');
  assert.equal(written.bars.length, 9, 'every bar is judged or says it was not measured');
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
});

test('with no idle window, probe or list asked, the warm measure starts no daemon and judges no bar', () => {
  const stores = ['--from', scratch('store-measure-warm-wf-'), '--engine', scratch('store-measure-warm-ae-')];
  const json = path.join(scratch('store-measure-warm-out-'), 'warm.json');
  const alone = ['--warmup', '0', '--passes', '1', '--idle', '0', '--probes', '0', '--lists', '0', '--json', json];
  const ran = report([...stores, ...alone], { TMPDIR: scratch('store-measure-warm-tmp-') }, false, WARM);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as WarmMeasure;
  assert.deepEqual([written.passes.length, written.daemon, written.bars], [1, null, []]);
});

test('the sampling profiler counts the objects a pass allocated and collected, and names the function that allocated them', () => {
  const ran = spawnSync(process.execPath, [ALLOCATING], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(ran.status, 0, ran.stderr);
  const found = JSON.parse(ran.stdout) as { bytes: number; sites: { functionName: string }[] };
  assert.ok(found.bytes >= 100e6, `collected objects are counted: ${found.bytes} bytes`);
  assert.equal(found.sites[0]?.functionName, 'plantedAllocations');
});

test('allocation sites are folded by their own frame and by the nearest frame of the checkout, with shares that sum to at most one', () => {
  const checkout = '/work/nemia';
  const frame = (functionName: string, url: string, lineNumber: number) => ({
    functionName,
    url,
    lineNumber,
    columnNumber: 0,
    scriptId: '1',
  });
  const profile: Profile = {
    head: {
      callFrame: frame('(root)', '', -1),
      selfSize: 0,
      children: [
        {
          callFrame: frame('sortedText', `file://${checkout}/packages/agent-orchestrator/src/run-status/run-status.ts`, 10),
          selfSize: 100,
          children: [{ callFrame: frame('stringify', `file://${checkout}/node_modules/some/dep.js`, 3), selfSize: 900, children: [] }],
        },
      ],
    },
  };
  const { sites, nemiaSites } = sitesOf([profile], checkout);
  assert.equal(sites[0]?.functionName, 'stringify');
  assert.equal(nemiaSites[0]?.functionName, 'sortedText');
  assert.equal(nemiaSites[0]?.at, 'packages/agent-orchestrator/src/run-status/run-status.ts:11');
  assert.equal(nemiaSites[0]?.bytes, 1000, "the dependency's bytes are its Nemia caller's");
  const bare = sitesOf(
    [{ head: { callFrame: frame('stringify', `file://${checkout}/node_modules/some/dep.js`, 3), selfSize: 5, children: [] } }],
    checkout,
  );
  assert.equal(
    bare.nemiaSites[0]?.functionName,
    '(no frame of ours)',
    'bytes with no code of ours above them are not named for a dependency',
  );
  for (const list of [sites, nemiaSites]) assert.ok(list.reduce((sum, s) => sum + s.share, 0) <= 1 + 1e-9);
});

test('the fence counts the reads of the disk it is armed over, by call and path, and the commands spawned', () => {
  const copy = scratch('store-measure-counted-');
  fs.mkdirSync(path.join(copy, 'runs'));
  const fence = installFence([copy]);
  try {
    fs.readdirSync(copy);
    fence.arm('read');
    fs.readdirSync(path.join(copy, 'runs'));
    fs.readdirSync(path.join(copy, 'runs'));
    fs.lstatSync(copy);
    fs.statSync(copy);
    fence.disarm();
    fs.readdirSync(copy);
  } finally {
    fence.uninstall();
  }
  assert.deepEqual(
    [...fence.reads],
    [
      [`readdir ${path.join(copy, 'runs')}`, 2],
      [`lstat ${copy}`, 1],
      [`stat ${copy}`, 1],
    ],
  );
});

test('the fence counts a read made off the loop with the others, an existence check apart, and each row by its table', async () => {
  const copy = scratch('store-measure-later-');
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE tasks (id TEXT); INSERT INTO tasks VALUES ('a'), ('b')");
  const fence = installFence([copy]);
  try {
    fence.arm('read');
    const was = countedNow(fence);
    await fs.promises.readdir(copy);
    fs.existsSync(path.join(copy, 'cordon'));
    db.prepare('SELECT id FROM tasks').all();
    db.prepare('SELECT id FROM "tasks" WHERE id = ?').get('nobody');
    fence.disarm();
    const { reads, looks, looksByKind, rows, byTable } = readsByKind(fence, was, [copy]);
    assert.deepEqual(
      { reads, looks, looksByKind, rows, byTable },
      { reads: 1, looks: 1, looksByKind: { '<store>/cordon': 1 }, rows: 2, byTable: { tasks: 2 } },
    );
  } finally {
    fence.uninstall();
    db.close();
  }
});

test("a path of the store is told by what it is: a step's files from its closeout, a run's folders, a transcript, the runtime's own", () => {
  for (const [rel, kind] of [
    ['', 'store root'],
    ['daemon.json', '<store>/daemon.json'],
    ['metrics/hour/1.json', '<store>/metrics/…'],
    ['runs/r-1.asks/done', 'run marks'],
    ['runs/r-1/steps/x', 'run folders: the rest'],
    ['runs/r-1/artifacts/plan', 'step files: folders'],
    ['runs/r-1/artifacts/plan/closeout.json', 'step files: closeouts'],
    ['runs/r-1/artifacts/plan/copy/closeout.json', 'step files: handed over'],
    ['runs/r-1/artifacts/plan/checks/t.log', 'step files: check logs'],
    ['runs/r-1/work/plan/node_modules/a.js', 'work folders'],
    ['runs/r-1/cache/npm/x', 'run caches'],
    ['worktrees/r-1/run/src/a.ts', 'worktrees'],
    ['worktrees/r-1/run/apps/web/node_modules/a.js', 'installed dependencies'],
    ['factories/f/tree/NEMIA.md', 'factory trees'],
    ['factories/f/harness/claude/projects/p/s.jsonl', 'transcripts'],
    ['factories/f/harness/claude/sessions/1.json', 'harness folders: the rest'],
    ['engine/bodies/ab', 'runtime bodies'],
    ['engine/runs/claude/ae_r_1_plan_1.request.json', 'runtime claude: requests'],
    ['engine/runs/claude/ae_r_1_plan_1.json', 'runtime claude: run files'],
    ['engine/runs/claude/ae_r_1_plan_1.own/heard/x.log', 'runtime claude: own folders'],
  ] as const)
    assert.equal(storeKindOf(rel), kind, rel);
});

test("a counted path is a kind of the copy, of the store it came from, or else the code's, beside the copy or outside", () => {
  const checkout = path.resolve(import.meta.dirname, '..', '..', '..');
  const live = path.dirname(checkout);
  const root = path.join(live, 'runs', 'r-1', 'copied');
  const counted = new Map([
    [`stat ${path.join(root, 'wf', 'inbox')}`, 2],
    [`stat ${path.join(root, 'volume', 'a.md')}`, 3],
    [`stat ${path.join(live, 'inbox')}`, 1],
    [`read ${path.join(checkout, 'package.json')}`, 4],
    ['read /etc/hosts', 5],
  ]);
  assert.deepEqual(kindsOf(counted, [path.join(root, 'wf'), path.join(root, 'ae'), live]), {
    'outside the store': 5,
    'the code running': 4,
    '<store>/inbox': 3,
    'beside the copy: volume': 3,
  });
  assert.deepEqual(mostOf(counted, [path.join(root, 'wf'), path.join(root, 'ae'), live])['the code running'], {
    'read <checkout>/package.json': 4,
  });
});

test('the reads are told by the call made, and a call asked of one path twice is named with its count, an existence check among them', () => {
  const [wf, ae] = ['/copy/wf', '/copy/ae'];
  const was = { reads: new Map([[`stat ${wf}/inbox`, 1]]), looks: new Map<string, number>(), tables: new Map<string, number>() };
  const now = {
    reads: new Map([
      [`stat ${wf}/inbox`, 4],
      [`stat ${wf}/queue`, 1],
      [`read ${wf}/inbox`, 2],
    ]),
    looks: new Map([[`exists ${wf}/cordon`, 5]]),
    tables: new Map<string, number>(),
  };
  const { reads, byCall, repeated } = readsByKind(now, was, [wf, ae]);
  assert.deepEqual({ reads, byCall }, { reads: 6, byCall: { stat: 4, read: 2 } });
  assert.deepEqual(repeated, { paths: 3, most: { 'exists wf/cordon': 5, 'stat wf/inbox': 3, 'read wf/inbox': 2 } });
  const many = new Map(Array.from({ length: 50 }, (_, i) => [`stat ${wf}/${i}`, 2] as const));
  const counted = repeatedOf(many, [wf, ae]);
  assert.equal(counted.paths, 50, 'every one is counted, though a report names the first ones alone');
  assert.ok(Object.keys(counted.most).length < 50);
});

const AT = Date.parse('2026-12-30T00:00:00Z');

/**
 * A store of a run finished ten days before `AT`, one a day before it and one in flight, its tables holding what the walk reads; the
 * finished run's journal in its rows, in a store from before the packs, which has no table of them, or packed.
 */
const walkedStore = (journal: 'whole' | 'packed' = 'whole') => {
  const from = scratch('store-measure-kept-');
  const plant = (file: string, text = 'four') => {
    fs.mkdirSync(path.dirname(path.join(from, file)), { recursive: true });
    fs.writeFileSync(path.join(from, file), text);
  };
  plant('db/state.db', '');
  const db = new DatabaseSync(path.join(from, 'db', 'state.db'));
  db.exec(
    'CREATE TABLE factories (name TEXT); CREATE TABLE runs (name TEXT, factory TEXT, state TEXT, finished_ms INTEGER, doc TEXT);' +
      'CREATE TABLE tries (task TEXT, run TEXT, step TEXT); CREATE TABLE task_events (task TEXT, doc TEXT)',
  );
  db.prepare('INSERT INTO factories VALUES (?)').run('acme');
  const day = 86_400_000;
  for (const [name, factory, state, finished, doc] of [
    ['old-1', 'acme', 'finished', AT - 10 * day, '{}'],
    ['new-1', 'gone', 'finished', AT - day, '{"repo":"/r"}'],
    ['open-1', 'acme', 'inFlight', AT - 10 * day, '{"repo":"/r"}'],
  ] as const)
    db.prepare('INSERT INTO runs VALUES (?, ?, ?, ?, ?)').run(name, factory, state, finished, doc);
  db.prepare('INSERT INTO tries VALUES (?, ?, ?)').run('old-1-plan', 'old-1', 'plan');
  const closeout = {
    artifacts: [{ path: '/live/runs/old-1/artifacts/plan/first.md' }, { path: 'lost.md' }, { name: 'a value', value: '1' }],
  };
  const ended = JSON.stringify({ kind: 'ended', nativeId: 's-1', closeout });
  if (journal === 'packed') {
    db.exec('CREATE TABLE task_packs (doc BLOB)');
    db.prepare('INSERT INTO task_packs VALUES (?)').run(packBytesOf([{ task: 'old-1-plan', docs: ['{"kind":"filed"}', ended] }]));
  } else db.prepare('INSERT INTO task_events VALUES (?, ?)').run('old-1-plan', ended);
  db.close();
  plant('runs/old-1/artifacts/plan/closeout.json', JSON.stringify({ artifacts: [{ path: 'sub/last.md' }] }));
  for (const file of ['first.md', 'sub/last.md', 'scratch.txt', 'checks/c.log']) plant(`runs/old-1/artifacts/plan/${file}`);
  for (const file of [
    'runs/old-1/artifacts/review/checks/c.log',
    'runs/old-1/work/plan/a.txt',
    'runs/new-1/work/plan/a.txt',
    'runs/nobody-1/work/plan/a.txt',
    'runs/nobody-1.asks/done',
    'worktrees/open-1/run/a.ts',
    'worktrees/open-1/run/node_modules/b.js',
    'factories/acme/harness/claude/projects/-frozen-ab/s-1.jsonl',
    'factories/acme/harness/claude/projects/-live-runs-new-1-home-ab/s-2.jsonl',
    'engine/runs/claude/ae_old_1_plan_1.stdout',
    'engine/runs/claude/ae_old_1_plan_1.order',
    'engine/runs/program/ae_program_acme_land_0a1b2c3d_1.stdout',
    'engine/runs/machine/ae_upgrade_m1_1.stdout',
    'files/gone/a.png',
    'files/acme/b.png',
  ])
    plant(file);
  return from;
};

test("the walk tells the files a closeout of any try names, and what is left by a run's age, by an unfinished run and by none", () => {
  const from = walkedStore();
  const before = fs.readdirSync(from, { recursive: true }).length;
  const kept = keptIn({ from, at: AT, json: undefined });
  assert.deepEqual(kept.handed, {
    files: 3,
    bytes: 12,
    named: { files: 2, bytes: 8 },
    unnamed: { files: 1, bytes: 4 },
    namedAndGone: 1,
    closeouts: 1,
    steps: 1,
  });
  assert.equal(kept.kinds['step files: check logs']?.files, 2, 'a step that left a check log alone handed nothing over');
  assert.deepEqual(kept.runs, { known: 3, finished: 2, folderRuns: 1, ofNoFactory: 1 });
  assert.deepEqual(kept.strays, { runFolders: 1, runMarks: 1, worktrees: 0 });
  assert.deepEqual(kept.uploadsOfNoFactory, { files: 1, bytes: 4 });
  const work = kept.left['work folders'];
  assert.deepEqual([work?.runs, work?.over['3'].runs, work?.over['7'].runs, work?.over['30'].runs], [2, 1, 1, 0]);
  assert.deepEqual(work?.noRun, { names: 1, files: 1, bytes: 4 });
  assert.equal(kept.left['worktrees']?.unfinished.runs, 1, 'a run in flight is of no age, whatever its row says it last finished');
  assert.equal(kept.left['worktrees']?.over['3'].runs, 0);
  assert.equal(kept.left['installed dependencies']?.files, 1);
  assert.deepEqual(kept.left['transcripts']?.over['3'], { runs: 1, files: 1, bytes: 4 }, 'by its session, whatever its folder is named');
  assert.equal(kept.left['transcripts']?.runs, 2, "and by its folder's name where the journal names no session");
  assert.equal(kept.left['runtime files of its tasks']?.over['7'].runs, 1);
  assert.deepEqual(
    kept.left['runtime files of its tasks']?.noRun,
    { names: 2, files: 2, bytes: 8 },
    "a program's file and one of a job of Nemia's own",
  );
  assert.equal(kept.left['run caches']?.runs, 0, 'a kind nobody left is said, at none');
  assert.equal(fs.readdirSync(from, { recursive: true }).length, before, 'the store itself was not written');
});

test('a journal that was packed says the same closeouts and sessions to the walk as one in its rows', () => {
  const kept = (journal: 'whole' | 'packed') => {
    const { handed, left } = keptIn({ from: walkedStore(journal), at: AT, json: undefined });
    return { handed, left };
  };
  assert.deepEqual(kept('packed'), kept('whole'));
});

test("a closeout's file is found under its step's folder, and one elsewhere is no file of the step", () => {
  const folder = 'runs/r-1/artifacts/plan';
  assert.equal(namedFile({ path: './a.md' }, folder), `${folder}/a.md`);
  assert.equal(namedFile({ path: `/srv/x/${folder}/a.md` }, folder), `${folder}/a.md`);
  assert.equal(namedFile({ path: '/tmp/a.md' }, folder), undefined);
  assert.equal(namedFile({ name: 'pr', value: 'https://x.test' }, folder), undefined);
});

test('a process loaded with the counting preload answers with its reads by path, and with a write outside its root it was refused', async () => {
  const root = scratch('store-measure-counting-');
  const inside = path.join(root, 'in.txt');
  fs.writeFileSync(inside, 'in');
  const outside = path.join(scratch('store-measure-counting-out-'), 'out.txt');
  const script = path.join(scratch('store-measure-counted-'), 'counted.mjs');
  fs.writeFileSync(
    script,
    `import fs from 'node:fs';
fs.readFileSync(${JSON.stringify(inside)});
let refused = false;
try {
  fs.writeFileSync(${JSON.stringify(outside)}, 'x');
} catch {
  refused = true;
}
process.channel.ref();
process.send({ refused });`,
  );
  const child = spawn(process.execPath, ['--import', COUNTING, script], {
    env: { ...process.env, STORE_MEASURE_ROOT: root },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  try {
    assert.deepEqual((await once(child, 'message'))[0], { refused: true });
    child.send('counts');
    const said = (await once(child, 'message'))[0] as CountsSaid;
    assert.equal(new Map(said.reads).get(`read ${inside}`), 1);
    assert.deepEqual(
      said.refusals.map((r) => [r.kind, r.what]),
      [['write', outside]],
    );
    assert.equal(fs.existsSync(outside), false);
  } finally {
    child.kill('SIGKILL');
  }
});

test('the walk refuses what it cannot be called with, exit 2, a report inside the store it reads among it', () => {
  const from = walkedStore();
  for (const args of [
    [],
    ['--bogus'],
    ['--from'],
    ['--from', scratch('store-measure-kept-none-')],
    ['--from', from, '--at', 'then'],
    ['--from', from, '--json', path.join(from, 'kept.json')],
  ])
    assert.equal(typeof keptArgsOf(args), 'string', `refused: ${args.join(' ')}`);
  assert.equal(report([], { WF_ROOT: from }, false, KEPT).status, 2, 'the store of the environment is never walked unasked');
});

test('the warm report carries what each profiled pass read of the disk and spawned, and says it beside an earlier report', () => {
  const pass = {
    ms: 1,
    bytes: 1,
    reads: { readdir: 3, lstat: 2, stat: 1 },
    top: [{ call: 'readdir', path: 'wf/runs', count: 3 }],
    spawned: { 'git for-each-ref': 2 },
  };
  const report = { passes: [pass, pass] } as unknown as WarmMeasure;
  const text = readsRendered(report, report);
  assert.match(text, /readdir per pass/);
  assert.match(text, /git for-each-ref/);
  assert.match(text, /wf\/runs/);
});

test("the fence counts content reads and the keyspace's rows by key, and classes each by the seed's ids", () => {
  const copy = scratch('store-measure-content-');
  const file = path.join(copy, 'one.json');
  fs.writeFileSync(file, '{}');
  const outside = path.join(scratch('store-measure-outside-'), 'two.json');
  fs.writeFileSync(outside, '{}');
  const db = new DatabaseSync(path.join(copy, 'state.db'));
  db.exec('CREATE TABLE kine (name TEXT, value TEXT)');
  for (const name of ['/registry/runs/measure-done-00001', '/registry/runstatus/measure-open-01', '/registry/factories/x'])
    db.prepare("INSERT INTO kine (name, value) VALUES (?, 'v')").run(name);
  const fence = installFence([copy]);
  try {
    fs.readFileSync(file);
    db.prepare('SELECT name, value FROM kine').all();
    fence.arm('read');
    fs.readFileSync(file);
    fs.readFileSync(outside);
    db.prepare('SELECT name, value FROM kine').all();
    db.prepare('SELECT name, value FROM kine WHERE name = ?').get('/registry/factories/x');
    for (const _row of db.prepare('SELECT name, value FROM kine').iterate()) void _row;
    db.prepare('SELECT name FROM kine WHERE name LIKE ?').all('%measure-done-%');
    fence.disarm();
    fs.readFileSync(file);
    db.prepare('SELECT name, value FROM kine').all();
  } finally {
    fence.uninstall();
    db.close();
  }
  assert.equal(fence.reads.get(`read ${file}`), 1, 'the read made while armed is counted once');
  assert.equal(
    fence.rows.get('/registry/runs/measure-done-00001'),
    3,
    'a row answered by all and by iterate, armed, is counted each time, and once more by a read of its key alone',
  );
  assert.equal(fence.rows.get('/registry/factories/x'), 3, 'and one answered by get too');
  assert.equal(fence.reads.get(`read ${outside}`), 1, 'a read outside the copy is counted by path');
  const ofCopy = (fence.reads.get(`read ${file}`) ?? 0) + (fence.reads.get(`open ${file}`) ?? 0);
  assert.equal(fence.totals.store.reads, ofCopy, 'and is no read of the store: only the reads of the copy are');
  assert.equal(fence.totals.finished.rows, 2);
  assert.equal(fence.totals.keys.rows, 1, "a finished run's row read without its value is a key row, apart");
  assert.equal(fence.totals.store.rows, 3);
  assert.equal(readClassOf('/registry/runs/measure-done-00001'), 'finished');
  assert.equal(readClassOf('/registry/runstatus/measure-open-01'), 'open');
  assert.equal(readClassOf('ae/tasks/measure-done-00001-implement.jsonl'), 'journal');
  assert.equal(readClassOf('/registry/runstatus/measure-done-00001'), 'status');
  assert.equal(
    readClassOf('/wf/engine/runs/claude/ae_measure_done_00001_plan_1.json'),
    'journal',
    'the engine spells its hyphens as underscores',
  );
  assert.equal(readClassOf('ae/tasks/measure-probe-ab12-probe.jsonl'), 'probe');
  assert.equal(readClassOf('/x/volume/workflows/measure-probe/probe.md'), 'store', 'the probe workflow is not a probe run');
  assert.equal(readClassOf('/registry/factories/x'), 'store');
});

test("the run folder's own bytes leave out its artifacts and inputs, and name what else it holds", () => {
  const runs = scratch('store-measure-kept-');
  const put = (file: string, bytes: number) => {
    fs.mkdirSync(path.dirname(path.join(runs, file)), { recursive: true });
    fs.writeFileSync(path.join(runs, file), Buffer.alloc(bytes, 97));
  };
  put('r-1/artifacts/a.png', 100_000);
  put('r-1/inputs/i.md', 100_000);
  put('r-1/work/w.txt', 10);
  put('r-1/workflow/abc/probe.md', 48 * 1024);
  const kept = runKeptOf(path.join(runs, 'r-1'));
  assert.equal(kept.diskBytes, 48 * 1024 + 10);
  assert.deepEqual(kept.names, ['work', 'workflow']);
  put('r-2/artifacts/a.png', 100_000);
  put('r-2/inputs/i.md', 100_000);
  fs.mkdirSync(path.join(runs, 'r-2', 'work'));
  assert.deepEqual(runKeptOf(path.join(runs, 'r-2')), { diskBytes: 0, names: ['work'] });
  assert.deepEqual(runKeptOf(path.join(runs, 'r-3')), { diskBytes: 0, names: [] }, 'a folder not there holds nothing');
  const finishedRun = { diskBytes: kept.diskBytes, recordBytes: 0, names: kept.names };
  const rows = barsOf({
    finishedRuns: 1,
    residentPeakMb: null,
    idle: null,
    move: null,
    probes: null,
    lists: null,
    startFinishedReads: null,
    startApart: null,
    finishedRun,
    logBytes: null,
  });
  assert.equal(rows[7]?.state, 'missed', 'a per-run copy of a workflow crosses bar 8');
});

test("a record's bytes are the document of the run's row", () => {
  const file = path.join(scratch('store-measure-record-'), 'state.db');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE runs (namespace TEXT NOT NULL, name TEXT NOT NULL, doc TEXT NOT NULL, PRIMARY KEY (namespace, name))');
  const put = db.prepare("INSERT INTO runs (namespace, name, doc) VALUES ('', ?, ?)");
  put.run('r-1', 'x'.repeat(1200));
  put.run('r-10', 'x'.repeat(9));
  db.close();
  assert.equal(recordBytesOf(file, 'r-1'), 1200);
  assert.equal(recordBytesOf(file, 'r-2'), 0);
});

test('barsOf judges each bar held, missed or unmeasured on the figures it is given', () => {
  const whole: Figures = {
    finishedRuns: 10_000,
    residentPeakMb: 900,
    idle: { seconds: 70, cpuShare: 0.04, finishedReads: 0, storeReadSeconds: 3 },
    move: { cpuMs: 108, reads: 108 },
    probes: { queuedToStartedP95Ms: 900, endedToActedP95Ms: 900 },
    lists: { p95Ms: 50 },
    startFinishedReads: 0,
    startApart: { journal: 150_000, status: 20_000, keys: 20_000 },
    finishedRun: { diskBytes: 0, recordBytes: 2048, names: ['work'] },
    logBytes: 8 * 1024 * 1024 + 32,
  };
  const against: Figures = { ...whole, finishedRuns: 0, move: { cpuMs: 100, reads: 100 } };
  const states = (f: Figures, a?: Figures) => barsOf(f, a).map((b) => b.state);
  assert.deepEqual(states(whole, against), Array(9).fill('held'));
  assert.equal(barsOf(whole)[2]?.state, 'unmeasured', 'bar 3 needs the store without finished runs');
  assert.equal(
    barsOf(whole, { ...against, finishedRuns: 5 })[2]?.state,
    'unmeasured',
    'an against that holds finished runs is no such store',
  );
  const missed = (id: number, f: Figures, a?: Figures) => assert.equal(barsOf(f, a)[id - 1]?.state, 'missed', `bar ${id}`);
  missed(1, { ...whole, residentPeakMb: 1100 });
  missed(2, { ...whole, idle: { ...whole.idle!, finishedReads: 1 } });
  missed(2, { ...whole, idle: { ...whole.idle!, storeReadSeconds: 4 } });
  missed(3, { ...whole, move: { cpuMs: 120, reads: 100 } }, against);
  missed(4, { ...whole, idle: { ...whole.idle!, cpuShare: 0.06 } });
  missed(5, { ...whole, probes: { queuedToStartedP95Ms: 1200, endedToActedP95Ms: 100 } });
  missed(5, { ...whole, probes: { queuedToStartedP95Ms: 100, endedToActedP95Ms: 1200 } });
  missed(6, { ...whole, lists: { p95Ms: 120 } });
  missed(7, { ...whole, startFinishedReads: 1 });
  missed(8, { ...whole, finishedRun: { diskBytes: 16 * 1024 + 1, recordBytes: 0, names: ['workflow'] } });
  missed(8, { ...whole, finishedRun: { diskBytes: 0, recordBytes: 32 * 1024 + 1, names: [] } });
  missed(9, { ...whole, logBytes: 8 * 1024 * 1024 + 33 });
  assert.equal(
    barsOf({ ...whole, finishedRun: { diskBytes: 16 * 1024, recordBytes: 32 * 1024, names: [] } })[7]?.state,
    'held',
    'the ceilings are held at exactly 16 KB and 32 KB',
  );
  assert.match(
    barsOf({ ...whole, finishedRun: { diskBytes: 50_000, recordBytes: 0, names: ['work', 'workflow'] } })[7]?.figure ?? '',
    /work, workflow/,
    'bar 8 names the folders it met',
  );
  assert.match(barsOf(whole)[6]?.figure ?? '', /150000 journal, 20000 status, 20000 key rows/, 'bar 7 names what it counts apart');
  const none = barsOf({
    ...whole,
    residentPeakMb: null,
    idle: null,
    move: null,
    probes: null,
    lists: null,
    startFinishedReads: null,
    startApart: null,
    finishedRun: null,
    logBytes: null,
  });
  assert.deepEqual(
    none.map((b) => b.state),
    Array(9).fill('unmeasured'),
  );
});

test('the seed refuses what it cannot be called with, exit 2, before it writes anything', () => {
  const live = scratch('store-measure-seed-live-');
  const home = scratch('store-measure-seed-home-');
  const out = path.join(scratch('store-measure-seed-out-'), 'seed');
  const env = { WF_ROOT: live, AE_ROOT: path.join(live, 'engine'), HOME: home };
  for (const args of [
    ['--bogus', 'x'],
    [],
    ['--out', out, '--finished', 'x'],
    ['--out', out, '--open', '-1'],
    ['--out', out, '--batch', '0'],
    ['--out', out, '--rounds', 'x'],
    ['--out', out, '--rounds', '-1'],
    ['--out', out, '--headers', 'x'],
    ['--out', path.join(live, 'inside')],
    ['--out', path.join(path.resolve(import.meta.dirname, '..', '..'), 'seed-here')],
    ['--out', live],
  ])
    assert.equal(typeof seedArgsOf(args, env), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(seedArgsOf(['--out', out], env), { out, finished: 10_000, open: 10, batch: 500, rounds: 0, headers: 0 });
  const planted = path.join(live, 'planted.json');
  fs.writeFileSync(planted, '{}');
  assert.equal(report(['--bogus', 'x'], env, false, SEED).status, 2, 'an unknown flag, spawned');
  assert.equal(report(['--out', path.join(live, 'inside')], env, false, SEED).status, 2, 'a live store, spawned');
  assert.deepEqual(fs.readdirSync(live), ['planted.json'], 'the planted store is unchanged');
  const taken = scratch('store-measure-seed-taken-');
  fs.writeFileSync(path.join(taken, 'held.txt'), 'x');
  assert.equal(typeof seedArgsOf(['--out', taken], env), 'string', 'a folder that holds files');
});

/** A seed of `finished` finished runs and `open` in flight, made by the command, once per call. */
const seeded = (finished: number, open: number) => {
  const out = scratch('store-measure-seeded-');
  const made = report(['--out', out, '--finished', String(finished), '--open', String(open), '--batch', '5'], {}, false, SEED);
  assert.equal(made.status, 0, made.stderr);
  return { out, record: JSON.parse(fs.readFileSync(path.join(out, 'seed.json'), 'utf8')) as SeedRecord };
};

test("a small seed is read by the daemon's own code as its counts say, and nothing outside it was written", () => {
  const { out, record } = seeded(12, 2);
  assert.deepEqual(record.counts, { finished: 12, open: 2, batch: 5, rounds: 0, headers: 0 });
  assert.deepEqual(record.finished, { first: 'measure-done-00001', last: 'measure-done-00012' });
  assert.deepEqual(record.open, ['measure-open-01', 'measure-open-02']);
  assert.ok(record.bytes.wf > 0 && record.bytes.volume > 0);
  assert.equal(record.bytes.engine, 0, 'the runtime keeps no journal file: its tasks are rows of the database');
  assert.equal(record.statsRecords.count, 12, 'each finished run holds the run_facts row a daemon leaves');
  assert.ok(record.bytes.db > 0 && record.bytes.frozen > 0, 'the database and the frozen store are sized apart');
  assert.deepEqual(fs.readdirSync(out).sort(), ['ae', 'seed.json', 'volume', 'wf']);
  const kept = keptIn({ from: path.join(out, 'wf'), at: Date.now(), json: undefined });
  assert.deepEqual(kept.runs, { known: 14, finished: 12, folderRuns: 14, ofNoFactory: 0 }, "the walk reads the real store's tables");
  const tmp = scratch('store-measure-seeded-tmp-');
  const json = path.join(scratch('store-measure-seeded-json-'), 'start.json');
  const ran = report(
    ['--from', path.join(out, 'wf'), '--engine', path.join(out, 'ae'), '--boards', '0', '--json', json],
    { TMPDIR: tmp },
    false,
    START,
  );
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as StartMeasure;
  assert.deepEqual(written.counts, { runs: 14, finishedRuns: 12, openRuns: 2, tasks: written.counts?.tasks });
  assert.ok((written.counts?.tasks ?? 0) >= 12 * 5, 'five journals a finished run: four steps, one tried twice');
  assert.deepEqual(written.refusals, []);
});

test("on a small seed a start runs the daemon's own loop and classes what it read", () => {
  const { out } = seeded(6, 1);
  const tmp = scratch('store-measure-seeded-start-tmp-');
  const json = path.join(scratch('store-measure-seeded-start-json-'), 'start.json');
  const ran = report(
    ['--from', path.join(out, 'wf'), '--engine', path.join(out, 'ae'), '--boards', '1', '--json', json],
    { TMPDIR: tmp },
    false,
    START,
  );
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as StartMeasure;
  assert.equal(written.ended, 'answered');
  assert.ok(Number.isFinite(written.firstPassMs));
  for (const c of ['finished', 'open', 'store'] as const) {
    assert.ok(Number.isFinite(written.startReads?.[c].reads), `${c} reads`);
    assert.ok(Number.isFinite(written.startReads?.[c].rows), `${c} rows`);
  }
  assert.ok((written.startReads?.open.rows ?? 0) > 0, 'the keyspace rows of a run in flight are counted');
  const apart = (c: 'finished' | 'journal' | 'status' | 'keys') => written.startReads?.[c].rows ?? 0;
  assert.ok(
    apart('finished') + apart('journal') + apart('status') + apart('keys') > 0,
    'and those of a finished run, so a seed whose ids are not classed fails',
  );
  assert.deepEqual(
    written.bars.map((b) => b.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  );
  assert.equal(written.bars[0]?.state, 'held');
  assert.equal(written.bars[1]?.state, 'unmeasured', 'a start has no idle window');
  assert.equal(written.bars[7]?.state, 'unmeasured', 'a start starts no probe');
  assert.equal(written.bars[8]?.state, 'unmeasured', 'a start does no work after it');
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
});

test("the measure's reads of the store wait for a daemon's fiber that gave the event loop up with the store's connection held", async () => {
  const root = scratch('store-measure-held-');
  const wf = path.join(root, 'wf');
  taskEntriesWritten(wf, 'a-task', [{ kind: 'filed', at: '2026-12-24T00:00:00.000Z' }]);
  const reads = {
    tasksIn: () => tasksIn(root),
    taskIdsIn: () => taskIdsIn(wf),
    entriesIn: () => entriesIn(wf, 'a-task'),
  };
  const answers = { tasksIn: 1, taskIdsIn: ['a-task'], entriesIn: [{ kind: 'filed', at: '2026-12-24T00:00:00.000Z' }] };
  let waited = 0;
  for (let ops = 1; ops <= 60; ops++)
    for (const name of ['tasksIn', 'taskIdsIn', 'entriesIn'] as const) {
      const daemon = Effect.runFork(Effect.provideService(taskStoreOps(wf).list, Scheduler.MaxOpsBeforeYield, ops));
      const suspended = Exit.isFailure(Effect.runSyncExit(taskStoreOps(wf).list));
      if (suspended) waited++;
      assert.deepEqual(await reads[name](), answers[name], `${name}, the daemon's fiber stopped after ${ops} operations`);
      await Effect.runPromise(Fiber.join(daemon));
    }
  assert.ok(waited > 0, 'some of the stops held what a read run at once would have died on');
});

test("on a small seed the warm measure's daemon idles, starts probes and answers lists, and leaves no process behind", () => {
  const { out } = seeded(6, 1);
  const tmp = scratch('store-measure-seeded-warm-tmp-');
  const json = path.join(scratch('store-measure-seeded-warm-json-'), 'warm.json');
  const args = [
    '--from',
    path.join(out, 'wf'),
    '--engine',
    path.join(out, 'ae'),
    '--warmup',
    '0',
    '--passes',
    '1',
    '--idle',
    '6',
    '--probes',
    '2',
    '--lists',
    '5',
  ];
  const ran = report([...args, '--json', json], { TMPDIR: tmp }, false, WARM);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as WarmMeasure;
  const d = written.daemon;
  assert.equal(d?.ended, 'answered', ran.stderr);
  assert.ok((d?.idle?.perSecond.length ?? 0) >= 5);
  assert.ok(Number.isFinite(d?.idle?.cpuShare));
  assert.equal(d?.probes?.queuedToStarted.count, 2);
  assert.equal(d?.probes?.endedToActed.count, 2);
  assert.ok(Number.isFinite(d?.probes?.queuedToStarted.p95) && Number.isFinite(d?.probes?.endedToActed.p95));
  assert.ok((d?.probes?.kept.diskBytes ?? Infinity) <= 16 * 1024, `a probe adds ${d?.probes?.kept.diskBytes} bytes on disk`);
  assert.ok(
    (d?.probes?.kept.recordBytes ?? 0) > 0 && (d?.probes?.kept.recordBytes ?? Infinity) <= 32 * 1024,
    'a probe record is in the database',
  );
  assert.equal(written.bars[7]?.state, 'held', 'bar 8 reads the real probes');
  assert.equal(d?.lists?.runList.ms.count, 5);
  assert.ok(Number.isFinite(d?.lists?.runList.ms.p95));
  assert.equal(d?.sessions?.spawned, 1, 'the run in flight has its session');
  const programs = Object.keys(d?.spawned ?? {}).map((c) => c.split(' ')[0] ?? '');
  assert.ok(
    programs.every((p) => ['git', 'sh', 'nice', 'node', 'systemd-run', 'claude', 'bwrap', '/usr/bin/sandbox-exec'].includes(p)),
    `the daemon spawned: ${programs.join(', ')}`,
  );
  assert.deepEqual(written.refusals, []);
  const alive = fs
    .readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .filter((name) => {
      try {
        return fs.readFileSync(`/proc/${name}/environ`, 'latin1').includes(`WF_ROOT=${tmp}/`);
      } catch {
        return false;
      }
    });
  assert.deepEqual(alive, [], 'no process of the copy is left running');
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
});

test("the copy's tasks of the factories' programs are forgotten, and no run's, whatever its run is named", async () => {
  const wf = path.join(scratch('store-measure-programs-'), 'wf');
  const at = '2026-12-28T00:00:00.000Z';
  taskEntriesWritten(wf, 'program-mill-land-0a1b2c3d', [{ kind: 'filed', at, harness: 'program' }]);
  taskEntriesWritten(wf, 'program-notes-x5bj-implement', [{ kind: 'filed', at, harness: 'claude' }]);
  taskEntriesWritten(wf, 'r-1-implement', [{ kind: 'filed', at, harness: 'claude' }]);
  assert.deepEqual(await programsForgotten(wf), ['program-mill-land-0a1b2c3d']);
  assert.deepEqual([...(await taskIdsIn(wf))].sort(), ['program-notes-x5bj-implement', 'r-1-implement']);
});

test("the warm measure refuses probes on a store without the seed's factory, exit 2, and leaves no copy", () => {
  const from = scratch('store-measure-unseeded-');
  const tmp = scratch('store-measure-unseeded-tmp-');
  assert.equal(report(['--from', from, '--engine', from, '--probes', '1'], { TMPDIR: tmp }, false, WARM).status, 2);
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
});

test("a program at work on the store is neither signalled nor held by the measure's daemon on the copy", async () => {
  const { out } = seeded(2, 0);
  const wf = path.join(out, 'wf');
  const env = { ...process.env, WF_ROOT: wf, WF_MEMORY_LIMIT: undefined, WF_MEMORY_RESERVED: '0' };
  const id = 'program-measure-watcher-0a1b2c3d';
  const starts = path.join(scratch('store-measure-program-'), 'starts');
  const command = ['sh', '-c', `echo $$ >> '${starts}'; exec sleep 600`];
  const live = engine(env);
  await Effect.runPromise(live.file({ id, brief: id, cwd: out, harness: 'program', restartPolicy: 'Always', config: { command } }));
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'));
  const doc = JSON.stringify({ id, program: 'p', shared: false, generation: 1, factories: ['mill'], leaving: [] });
  db.prepare('INSERT INTO program_tasks (id, doc) VALUES (?, ?)').run(id, doc);
  db.close();
  await Effect.runPromise(live.tick());
  await Effect.runPromise(live.tick());
  const pids = () => (fs.existsSync(starts) ? fs.readFileSync(starts, 'utf8').trim().split('\n').map(Number) : []);
  await vi.waitUntil(() => pids().length === 1, { timeout: 30_000 });
  const held = (await taskIdsIn(wf)).length;
  const json = path.join(scratch('store-measure-program-json-'), 'warm.json');
  const asked = ['--warmup', '0', '--passes', '1', '--idle', '1', '--probes', '0', '--lists', '1', '--json', json];
  const ran = report(
    ['--from', wf, '--engine', path.join(out, 'ae'), ...asked],
    { TMPDIR: scratch('store-measure-program-tmp-') },
    false,
    WARM,
  );
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as WarmMeasure;
  assert.equal(written.daemon?.ended, 'answered');
  assert.deepEqual(written.refusals, []);
  assert.equal(
    written.daemon?.counts?.tasks,
    held - 1,
    "the copy's daemon, once up, holds every task but the program's, so it can start none again",
  );
  process.kill(pids()[0] ?? 0, 0);
  assert.equal((await Effect.runPromise(live.view(id))).state.settled, null, "the store's own task goes on");
});

test('the watch measure refuses what it cannot be called with, exit 2, before it copies anything, and takes its defaults', () => {
  const from = scratch('store-measure-watch-from-');
  const stores = ['--from', from, '--engine', from];
  for (const args of [
    ['--bogus', 'x'],
    [...stores, '--changes'],
    [...stores, '--changes', '0'],
    [...stores, '--longer', 'x'],
    ['--from', path.join(from, 'not-there'), '--engine', from],
  ])
    assert.equal(typeof watchArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(watchArgsOf(stores, {}), {
    from,
    engine: from,
    changes: 10,
    longer: 0,
    table: false,
    json: undefined,
    compare: undefined,
  });
  const asTable = watchArgsOf(['--table', ...stores], {});
  assert.ok(typeof asTable !== 'string' && asTable.table && asTable.from === from, '--table takes no value');
  const planted = path.join(scratch('store-measure-watch-planted-'), 'watch.json');
  fs.writeFileSync(planted, '{}');
  assert.equal(report([...stores, '--compare', planted], {}, false, WATCH).status, 2, 'a file that is no watch report');
});

test('the fill measure refuses what it cannot be called with, and says what it was asked', () => {
  for (const args of [['--from', 'x'], ['--runs'], ['--runs', '0'], ['--files', 'x'], ['--files', '10', '--most', '11']])
    assert.equal(typeof fillArgsOf(args), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(fillArgsOf([]), { runs: 575, files: 72_000, most: 2710 });
});

test('on a small seed the fill gives each file its row, writes nothing at a second look, and tells a watch each run once and a board nothing', () => {
  const tmp = scratch('store-measure-fill-tmp-');
  const json = path.join(scratch('store-measure-fill-json-'), 'fill.json');
  const ran = report(['--runs', '3', '--files', '40', '--most', '20', '--json', json], { TMPDIR: tmp }, false, FILL);
  assert.equal(ran.status, 0, ran.stderr);
  assert.deepEqual(fs.readdirSync(tmp), [], 'the seed was not left in the temp folder');
  const { alone, again, sent } = JSON.parse(fs.readFileSync(json, 'utf8')) as FillMeasure;
  assert.deepEqual([alone.folders, alone.products, again], [12, 40, 0]);
  assert.deepEqual([sent.runs.events, sent.feed], [3, { events: 0, bytes: 0 }]);
});

test("the folders' measure refuses a flag it does not know and a folder that is no store", () => {
  for (const args of [['--runs', '3'], ['--from'], ['--from', scratch('store-measure-folders-none-')]])
    assert.equal(typeof foldersArgsOf(args), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(foldersArgsOf([]), {});
});

test('on a seed of finished folder runs each work folder has a row that says what a walk says, a second sweep writes nothing, and the run list reads under none, nor the read of what the store takes', () => {
  const tmp = scratch('store-measure-folders-tmp-');
  const json = path.join(scratch('store-measure-folders-json-'), 'folders.json');
  const ran = report(['--json', json], { TMPDIR: tmp }, false, FOLDERS);
  assert.equal(ran.status, 0, ran.stderr);
  assert.deepEqual(fs.readdirSync(tmp), [], 'the seed was not left in the temp folder');
  const { kinds, sweeps, list, storage, refusals } = JSON.parse(fs.readFileSync(json, 'utf8')) as FoldersMeasure;
  const { rows, walked } = kinds.work;
  assert.deepEqual({ runs: rows.runs, files: rows.files, bytes: rows.bytes }, walked);
  assert.deepEqual([rows.rows, rows.files, rows.unmeasured], [40, 200, 0]);
  assert.deepEqual([sweeps.revisions, list.underWork, storage.listings, refusals], [0, 0, 0, []]);
  assert.ok((storage.bytes['runs work'] ?? 0) >= walked.bytes, 'and the work folders are a kind of their own');
});

test.for([
  { sends: 'its objects', flags: [] },
  { sends: 'its rows', flags: ['--table'] },
])(
  'on a small seed a change a watch of every run sends as $sends reads as many rows of runs as on a store with no finished run',
  ({ flags }) => {
    const measured = (finished: number) => {
      const { out } = seeded(finished, 2);
      const tmp = scratch('store-measure-watch-tmp-');
      const json = path.join(scratch('store-measure-watch-json-'), 'watch.json');
      const stores = ['--from', path.join(out, 'wf'), '--engine', path.join(out, 'ae')];
      const ran = report([...stores, '--changes', '2', ...flags, '--json', json], { TMPDIR: tmp }, false, WATCH);
      assert.equal(ran.status, 0, ran.stderr);
      assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
      return JSON.parse(fs.readFileSync(json, 'utf8')) as WatchMeasure;
    };
    const many = measured(12);
    const none = measured(0);
    assert.deepEqual(many.counts, { finished: 12, open: 2 });
    assert.equal(many.table, flags.length > 0, 'the report says what was asked');
    assert.ok('sent' in many.opened && many.opened.sent === 14, 'every run is sent as the watch opens');
    assert.deepEqual(many.refusals, []);
    assert.equal(none.change?.finished, null, 'no finished run to write to');
    assert.ok((many.write.open?.rows.max ?? 0) > 0, 'the rows a write reads are counted');
    assert.equal(many.change?.open?.rows.max, none.change?.open?.rows.max);
    assert.equal(many.change?.finished?.rows.max, many.change?.open?.rows.max);
  },
);

test('the page measure refuses what it cannot be called with, exit 2, before it seeds or builds anything, and takes its defaults', () => {
  const bare = scratch('store-measure-page-bare-');
  for (const args of [
    ['--bogus'],
    ['--rounds', '0'],
    ['--rounds', 'x'],
    ['--repeat', '0'],
    ['--json'],
    ['--board', bare],
    ['--compare', path.join(bare, 'not-there.json')],
    ['--run', 'r-1'],
    ['--from', bare, '--run', 'r-1'],
  ])
    assert.equal(typeof pageArgsOf(args), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(pageArgsOf([]), { rounds: 5, repeat: 5, board: undefined, json: undefined, compare: undefined, of: undefined });
  const tmp = scratch('store-measure-page-tmp-');
  const spawned = report(['--bogus'], { TMPDIR: tmp }, false, PAGE);
  assert.equal(spawned.status, 2, 'an unknown flag, spawned');
  assert.deepEqual(fs.readdirSync(tmp), [], 'nothing was made in the temp folder');
});

test('the entry measure refuses what it cannot be called with, exit 2, before it builds anything', () => {
  const bare = scratch('store-measure-entry-bare-');
  for (const args of [['--bogus'], ['--board'], ['--board', bare], ['--board', bare, 'stray']])
    assert.equal(typeof entryArgsOf(args), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(entryArgsOf([]), { board: undefined });
  const tmp = scratch('store-measure-entry-tmp-');
  assert.equal(report(['--bogus'], { TMPDIR: tmp }, false, ENTRY).status, 2, 'an unknown flag, spawned');
  assert.deepEqual(fs.readdirSync(tmp), [], 'nothing was made in the temp folder');
});

/**
 * A script of two lines, 12 and 6 characters: its map gives the first 4 of the first line to `a.ts`, the next 5 to `b.ts` and the rest to
 * no source, and on the second line, which goes back a source, 2 to none and 4 to `a.ts`.
 */
const MAPPED = { script: 'aaaabbbbbggg\nggaaaa', map: { sources: ['a.ts', 'b.ts'], mappings: 'AAAA,ICAA,K;EDAA' } };

test('the entry figures give each character of a script to the source its map names, and to the bundler what it names none for', () => {
  const sizes = sourceSizes(MAPPED.script, MAPPED.map);
  assert.deepEqual(Object.fromEntries(sizes), { 'the bundler': 5, 'a.ts': 8, 'b.ts': 5 });
  assert.deepEqual(Object.fromEntries(sourceSizes('abc', { sources: [], mappings: '' })), { 'the bundler': 3 });
  assert.throws(() => sourceSizes('abc', { sources: ['a.ts'], mappings: 'A?AA' }));
});

test('a source is counted under its package, the innermost where one holds another, or under its folder of ours', () => {
  const held: [string, string][] = [
    ['../../../../node_modules/react-dom/cjs/react-dom-client.production.js', 'react-dom'],
    ['../../../../node_modules/@tanstack/router-core/dist/esm/router.js', '@tanstack/router-core'],
    ['../../../../node_modules/shadcn/node_modules/cn/dist/index.js', 'cn'],
    ['../../src/components/frame/deeper/FrameHeader.tsx', 'web/src/components/frame'],
    ['../../../../packages/objects/src/run.ts', 'objects/src'],
    ['index.html', 'index.html'],
  ];
  for (const [source, holder] of held)
    assert.equal(holderOf(source.replace('../../src/components', '../../web/src/components')), holder, source);
});

test("a page asks for its route's chunk and all it imports at once, less the first load; a chunk loaded on a press is no page's", () => {
  const manifest = {
    'index.html': {
      file: 'index.js',
      isEntry: true,
      imports: ['_packages.js'],
      dynamicImports: ['src/routes/runs.index.tsx?tsr-split=component'],
    },
    '_packages.js': { file: 'packages.js' },
    '_shared.js': { file: 'shared.js', imports: ['_packages.js', '_shared2.js'] },
    '_shared2.js': { file: 'shared2.js', imports: ['_shared.js'] },
    'src/routes/runs.index.tsx?tsr-split=component': {
      file: 'runs.js',
      imports: ['index.html', '_shared.js'],
      dynamicImports: ['src/components/run/StartRun.tsx'],
    },
    'src/routes/runs.index.tsx?tsr-split=pendingComponent': { file: 'pending.js' },
    'src/components/run/StartRun.tsx': { file: 'start.js' },
  };
  assert.deepEqual(pagesOf(manifest), {
    first: ['index.js', 'packages.js'],
    pages: [{ page: 'runs.index', files: ['runs.js', 'shared.js', 'shared2.js'] }],
  });
  assert.throws(() => pagesOf({ '_shared.js': { file: 'shared.js' } }), 'a manifest with no entry');
});

/** A request the browser made, as a visit saw it. */
const seen = (url: string, resourceType: string, sizes: [number, number] | null, more: Partial<Observed> = {}) =>
  ({
    url,
    resourceType,
    finished: sizes !== null,
    failed: false,
    sizes: sizes && { responseHeadersSize: sizes[0], responseBodySize: sizes[1] },
    ...more,
  }) satisfies Observed;

const ORIGIN = 'http://127.0.0.1:4000';
const RUN = 'measure-rounds-01';
const VISITED: Observed[] = [
  seen(`${ORIGIN}/factories/measure/runs/${RUN}`, 'document', [200, 1000]),
  seen(`${ORIGIN}/assets/index.js`, 'script', [150, 5000]),
  seen(`${ORIGIN}/api/runs/${RUN}`, 'fetch', [300, 2000]),
  seen(`${ORIGIN}/api/runs/${RUN}/steps/implement/files/round-1-1.png`, 'image', [100, 9000]),
  seen(`${ORIGIN}/api/feed`, 'eventsource', null),
  seen(`${ORIGIN}/api/runs/other`, 'fetch', null, { failed: true }),
  seen('http://elsewhere.test/pic.png', 'image', [50, 500]),
];

test('the page figures class each request by where it went and sum its bytes on the wire, an open stream and a failed read counted apart', () => {
  const figures = visitFiguresOf(VISITED, ORIGIN, { firstDrawMs: 10, readyMs: 20, settledMs: null });
  assert.deepEqual(figures.requests, { board: 2, api: 2, picture: 1, stream: 1, other: 1 });
  assert.deepEqual(figures.bytes, { board: 6350, api: 2300, picture: 9100, stream: 0, other: 550 });
  assert.equal(figures.open, 1, 'the stream never finished');
  assert.equal(figures.failed, 1);
  assert.equal(figures.settledMs, null);
  assert.equal(
    classOf(`${ORIGIN}/api/runs/${RUN}/steps/review/files/a.png`, 'image', ORIGIN),
    'picture',
    'a step file is a picture before it is an api read',
  );
  assert.deepEqual(
    routesOf([VISITED], ORIGIN, RUN).map((r) => r.route),
    ['/api/runs/:run/steps/:step/files/:file', '/api/runs/:run', '/api/runs/other'],
  );
});

/** A page measure whose every figure is `n` but the api's requests, which are `api`. */
const measureOf = (api: number, n = 2, settled = 1) => {
  const spread = (p50: number) => ({ p50, p95: p50, p99: p50, max: p50, count: 1 });
  const per = (p50: number) => ({ board: spread(p50), api: spread(p50), picture: spread(p50), stream: spread(0), other: spread(0) });
  return {
    machine: { cpu: 'cpu', cores: 1, memoryBytes: 1, node: 'v1', platform: 'linux', load: 0 },
    commit: 'abcdef012345',
    date: '2026-12-17T00:00:00.000Z',
    board: { indexDigest: 'x' },
    seed: { run: RUN, rounds: 5, pictures: { count: 17, bytes: 1 } },
    viewport: { width: 1440, height: 900 },
    visits: [
      {
        requests: { board: n, api, picture: n, stream: 0, other: 0 },
        bytes: { board: 2048, api: 2048, picture: 2048, stream: 0, other: 0 },
        open: 0,
        failed: 0,
        firstDrawMs: 100,
        readyMs: 120,
        settledMs: 200,
      },
    ],
    figures: {
      requests: { ...per(n), api: spread(api) },
      bytes: per(2048),
      firstDrawMs: spread(100),
      readyMs: spread(120),
      settledMs: { ...spread(settled === 0 ? 0 : 200), count: settled },
    },
    routes: [],
  } satisfies PageMeasure;
};

test('a page measure beside a baseline says each figure, the baseline and their ratio, and — where the baseline lacks one; the committed baseline reads', () => {
  const now = measureOf(4);
  const compared = comparedWith(now, measureOf(2));
  const row = compared.split('\n').find((line) => line.startsWith('| requests, api'));
  assert.ok(row?.endsWith('| 2.00x |'), 'the api requests doubled');
  assert.ok(
    compared
      .split('\n')
      .find((line) => line.startsWith('| requests, all'))
      ?.endsWith('| 1.33x |'),
    'a visit total, not a sum of class medians',
  );
  assert.ok(!comparedWith(measureOf(4, 2, 0), measureOf(2)).includes('settled'), 'a time no visit reached is no row, not 0 ms');
  const lacking: PageMeasure = measureOf(2);
  delete (lacking.figures.requests as Partial<typeof lacking.figures.requests>).picture;
  const dash = comparedWith(now, lacking)
    .split('\n')
    .find((line) => line.startsWith('| requests, picture'));
  assert.ok(dash?.endsWith('| — | — |'), 'a figure the baseline lacks is a dash');
  const [before, after] = ['page3.json', 'page4.json'].map((name) => pageMeasureRead(path.join(path.dirname(PAGE_BASELINE), name)));
  const readiness = after?.served?.routes.find((one) => one.route === '/api/readiness')?.read.reads;
  assert.equal(before?.served?.visits[0]?.repeated, undefined, 'a report from before the calls were counted');
  assert.ok(
    after && before && comparedWith(after, before).includes(`| /api/readiness | ${readiness} | 1548 |`),
    'an address is set beside a baseline that counted no call',
  );
  const baseline = pageMeasureRead(PAGE_BASELINE);
  assert.equal(baseline.seed?.rounds, 5);
  assert.ok(baseline.visits.length >= 1);
  const planted = path.join(scratch('store-measure-page-planted-'), 'page.json');
  fs.writeFileSync(planted, JSON.stringify({ ...baseline, figures: undefined }));
  assert.throws(() => pageMeasureRead(planted));
});

test('a seed of rounds writes a build run the api reads as finished, its loop on the last round, each picture served', () => {
  const out = scratch('store-measure-rounds-');
  const made = report(['--out', out, '--finished', '0', '--open', '0', '--rounds', '2'], {}, false, SEED);
  assert.equal(made.status, 0, made.stderr);
  const record = JSON.parse(fs.readFileSync(path.join(out, 'seed.json'), 'utf8')) as SeedRecord;
  assert.equal(record.counts.finished, 0);
  assert.equal(record.rounds?.run, 'measure-rounds-01');
  assert.equal(record.rounds?.rounds, 2);
  assert.equal(record.rounds?.state, 'succeeded');
  assert.deepEqual(record.rounds?.current, { implement: 2, review: 2 });
  assert.equal(record.rounds?.pictures.count, 2 + 3 * 2);
  assert.equal(record.rounds?.pictures.served, 2 + 3 * 2);
  const first = fs.readFileSync(path.join(out, 'wf', 'runs', 'measure-rounds-01', 'artifacts', 'design', 'design-1.png'));
  assert.deepEqual([...first.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(first.readUInt32BE(16), 320);
  assert.equal(first.readUInt32BE(20), 200);
  const json = path.join(scratch('store-measure-rounds-json-'), 'heap.json');
  const from = ['--from', path.join(out, 'wf'), '--engine', path.join(out, 'ae')];
  const measured = report([...from, '--passes', '2', '--json', json], { TMPDIR: scratch('store-measure-rounds-tmp-') }, true, HEAP);
  assert.equal(measured.status, 0, measured.stderr);
  const { asked, reads } = JSON.parse(fs.readFileSync(json, 'utf8')) as HeapMeasure;
  assert.equal(asked.step, 'design', 'a run whose steps are frozen names its first step');
  assert.ok(Number.isFinite(reads.stepRead?.ms.p50), "and that step's read is measured");
});

test('a rounds read-back that is not a finished run of every round and picture written is refused, naming what read otherwise', () => {
  const ok = {
    run: 'measure-rounds-01',
    rounds: 2,
    state: 'succeeded',
    current: { implement: 2, review: 2 },
    pictures: { count: 8, bytes: 1, served: 8 },
  };
  assert.equal(roundsRefusal(ok, 2, 8), undefined);
  for (const bad of [
    { ...ok, state: 'running' },
    { ...ok, current: { implement: 2, review: 1 } },
    { ...ok, pictures: { count: 8, bytes: 1, served: 7 } },
    { ...ok, pictures: { count: 0, bytes: 0, served: 0 } },
  ])
    assert.equal(typeof roundsRefusal(bad, 2, 8), 'string', JSON.stringify(bad));
});

test("the daemon child's temp folder is inside the copy, made, whatever TMPDIR the measure ran with", () => {
  const root = scratch('store-measure-env-');
  const outside = scratch('store-measure-env-outside-');
  const was = process.env.TMPDIR;
  process.env.TMPDIR = outside;
  try {
    const env = childEnvOf(root, ['WF_SESSION_TOKEN']);
    assert.ok(env.TMPDIR !== undefined);
    const relative = path.relative(root, env.TMPDIR);
    assert.ok(!relative.startsWith('..') && !path.isAbsolute(relative), env.TMPDIR);
    assert.ok(fs.statSync(env.TMPDIR).isDirectory());
  } finally {
    if (was === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = was;
  }
});
