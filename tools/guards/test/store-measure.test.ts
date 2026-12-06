/**
 * The store's measure (`tools/store-measure/`): what it refuses to be called with, the copy it measures on — never the store itself,
 * never a destination inside it, and without the checkouts — the place that answers its reads and refuses every write, the fence that
 * makes it refuse itself where a read spawns anything but a read of git or writes outside its copy, and the report it writes on an
 * empty store: every measure's key, with no run and no card counted, her chat's history and old beat read, and no fold where no
 * session of hers is filed.
 *
 * The usage refusals, the refused destination and the empty store's report spawn `report.ts` in a child of its own, under a timeout;
 * the rest are its functions, called here. The loop's measure (`loop.ts`) beside it: what it refuses to be called with, and its report
 * on an empty store, spawned the same way, with the passes, the loop's delay and the level's reads while they ran. And the heap
 * measure (`heap.ts`, its snapshot's reading `snapshot.ts` and `graph.ts`): what it refuses to be called with, its report on an empty
 * store, and the findings it reads off a heap of known content planted by `fixtures/heap-planted.ts`. And the start measure (`start.ts`:
 * a cold start in a child, the board's reads overlapping its first pass) and the warm measure (`warm.ts`: a warm pass's allocation by the
 * inspector's sampling heap profiler, `allocation.ts`, and resident memory over a window): what each refuses to be called with, its report
 * on an empty store, the reading of a start's lines, and the allocation of a heap planted by `fixtures/allocation-planted.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { scratch } from 'test-kit/scratch';
import { argsOf, invariantRefusals, MEASURES, rootAsWritten, type StoreMeasure } from '../../store-measure/report.ts';
import { copyStore, destinationRefusal, gitVerdict, installFence, LEFT_OUT, readOnlyPlace } from '../../store-measure/fence.ts';
import { loopArgsOf, spreadOf, type LoopMeasure } from '../../store-measure/loop.ts';
import { heapArgsOf, HEAP_READS, type HeapMeasure } from '../../store-measure/heap.ts';
import { startArgsOf, startReportOf, type StartLine, type StartMeasure } from '../../store-measure/start.ts';
import { readsRendered, warmArgsOf, WARM_EVERY_MS, type WarmMeasure } from '../../store-measure/warm.ts';
import { sitesOf, type Profile } from '../../store-measure/allocation.ts';
import { DEFAULT_EVERY_MS } from 'agent-orchestrator';
import { snapshotRead } from '../../store-measure/graph.ts';
import { heapFindings, REGISTRY } from '../../store-measure/snapshot.ts';
import type { Place } from 'agent-orchestrator';

const REPORT = path.join(import.meta.dirname, '..', '..', 'store-measure', 'report.ts');
const LOOP = path.join(import.meta.dirname, '..', '..', 'store-measure', 'loop.ts');
const HEAP = path.join(import.meta.dirname, '..', '..', 'store-measure', 'heap.ts');
const SERVED = path.join(import.meta.dirname, '..', '..', 'store-measure', 'served.ts');
const START = path.join(import.meta.dirname, '..', '..', 'store-measure', 'start.ts');
const WARM = path.join(import.meta.dirname, '..', '..', 'store-measure', 'warm.ts');
const PLANTED = path.join(import.meta.dirname, 'fixtures', 'heap-planted.ts');
const ALLOCATING = path.join(import.meta.dirname, 'fixtures', 'allocation-planted.ts');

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
    'daemon.json',
    'api.log',
    'feed.jsonl',
  ])
    plant(file);
  const to = path.join(scratch('store-measure-copy-'), 'wf');
  const copied = copyStore(from, to);
  for (const kept of ['runs/r-1.json', 'runs/r-1/artifacts/a.md', 'engine/tasks/t-1.jsonl', 'feed.jsonl'])
    assert.ok(fs.existsSync(path.join(to, kept)), `kept ${kept}`);
  for (const out of ['worktrees', 'engine/a2a', 'daemon.json', 'api.log']) assert.ok(!fs.existsSync(path.join(to, out)), `left ${out} out`);
  assert.ok(LEFT_OUT.some((l) => l.path === 'worktrees'));
  assert.equal(copied.files, 4);
  assert.deepEqual([...copied.leftOut].sort(), ['api.log', 'daemon.json', 'engine/a2a', 'worktrees']);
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
  fs.mkdirSync(path.join(wf, 'runs'));
  fs.writeFileSync(path.join(wf, 'runs', 'r-shapeless.json'), '{}');
  fs.writeFileSync(path.join(wf, 'runs', 'r-torn.json'), '{"id": "r-to');
  assert.equal(await invariantRefusals(wf), 1);
});

test('a report writes a store under the home folder as ~/…, and one elsewhere as it is', () => {
  assert.equal(rootAsWritten(path.join('/u', 'me', '.agent-workflows'), path.join('/u', 'me')), path.join('~', '.agent-workflows'));
  assert.equal(rootAsWritten(path.join('/u', 'mea', 'x'), path.join('/u', 'me')), path.join('/u', 'mea', 'x'));
});

test('each measure composes the api through its entry (`api/app`), and hands its readers one environment, never writing a WF_ variable', () => {
  for (const file of [REPORT, SERVED]) assert.match(fs.readFileSync(file, 'utf8'), /'api\/app'/, file);
  for (const file of [REPORT, SERVED, HEAP, START, WARM]) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /api\/src\//, file);
    assert.doesNotMatch(text, /process\.env\.WF_\w+\s*=[^=]/, file);
  }
});

test("the loop's measure refuses what it cannot be called with, and reads a spread's ranks off the times it is given", () => {
  const from = scratch('store-measure-loop-from-');
  for (const args of [['--bogus'], ['--passes'], ['--passes', '1'], ['--every', 'x'], ['--from', path.join(from, 'not-there')]])
    assert.equal(typeof loopArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(loopArgsOf(['--from', from, '--engine', from, '--passes', '3', '--every', '0'], {}), {
    from,
    engine: from,
    passes: 3,
    every: 0,
    json: undefined,
    compare: undefined,
  });
  assert.deepEqual(spreadOf([]), { p50: 0, p99: 0, max: 0, count: 0 });
  assert.deepEqual(spreadOf([3, 1, 2, 4]), { p50: 2, p99: 4, max: 4, count: 4 });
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
  });
  assert.deepEqual(heapArgsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    passes: 6,
    json: undefined,
    compare: undefined,
    snapshot: undefined,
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

test('a start is read off the lines its child wrote: it completed only where the child answered and exited 0, a crash keeps the peaks', () => {
  const lines: StartLine[] = [
    { kind: 'started', heapLimitMb: 4144 },
    { kind: 'sample', t: 0, heapMb: 50, rssMb: 100 },
    { kind: 'sample', t: 50, heapMb: 700, rssMb: 900 },
    { kind: 'sample', t: 100, heapMb: 300, rssMb: 400 },
  ];
  const crashed = startReportOf(lines, { code: null, signal: 'SIGABRT', timedOut: false });
  assert.equal(crashed.completed, false);
  assert.equal(crashed.ended, 'crashed');
  assert.equal(crashed.peak.rssMb, 900);
  assert.equal(crashed.peak.heapMb, 700);
  assert.equal(crashed.firstPassMs, null);
  assert.equal(crashed.reads, null);
  assert.equal(startReportOf(lines, { code: null, signal: 'SIGKILL', timedOut: true }).ended, 'timedOut');
  const done: StartLine = {
    kind: 'done',
    reads: { runList: { answered: 3, refused: 0, ms: { p50: 1, p99: 2, max: 2, count: 3 } } },
    unanswered: [],
    counts: { runs: 1, finishedRuns: 1, openRuns: 0, tasks: 0 },
    maxRssMb: 950,
    refusals: [],
  };
  const answered = startReportOf([...lines, { kind: 'passAnswered', ms: 1234 }, done], { code: 0, signal: null, timedOut: false });
  assert.equal(answered.completed, true);
  assert.equal(answered.ended, 'answered');
  assert.equal(answered.firstPassMs, 1234);
  assert.equal(answered.samples.count, 3);
  assert.equal(answered.counts?.runs, 1);
  const refused = startReportOf([...lines, { kind: 'failed', message: 'EACCES', refusals: [{ kind: 'write', what: '/x', on: 'read' }] }], {
    code: 1,
    signal: null,
    timedOut: false,
  });
  assert.equal(refused.ended, 'crashed');
  assert.deepEqual(
    refused.refusals.map((r) => r.what),
    ['/x'],
    'a refusal the child wrote before it died is kept',
  );
  const exitedOnlyWith = startReportOf(lines, { code: 0, signal: null, timedOut: false });
  assert.equal(exitedOnlyWith.completed, false, 'an exit 0 that wrote no done is no completed start');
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
    [...stores, '--seconds', '0'],
    [...stores, '--every', 'x'],
    [...stores, '--warmup', 'x'],
    ['--json'],
    ['--from', path.join(from, 'not-there')],
  ])
    assert.equal(typeof warmArgsOf(args, {}), 'string', `refused: ${args.join(' ')}`);
  assert.deepEqual(warmArgsOf([], { WF_ROOT: from, AE_ROOT: from, HOME: '/nowhere' }), {
    from,
    engine: from,
    warmup: 2,
    passes: 5,
    seconds: 300,
    every: WARM_EVERY_MS,
    boards: 2,
    json: undefined,
    compare: undefined,
  });
  assert.equal(report(['--bogus'], {}, false, WARM).status, 2, 'an unknown flag');
  assert.equal(WARM_EVERY_MS, DEFAULT_EVERY_MS, "the warm measure's interval is the daemon's");
});

test("on an empty store the warm measure profiles each pass's allocation and samples resident memory over its window", () => {
  const from = scratch('store-measure-warm-wf-');
  const engine = scratch('store-measure-warm-ae-');
  const tmp = scratch('store-measure-warm-tmp-');
  const json = path.join(scratch('store-measure-warm-out-'), 'warm.json');
  const args = ['--from', from, '--engine', engine, '--warmup', '1', '--passes', '2', '--seconds', '2', '--boards', '1', '--json', json];
  const ran = report(args, { TMPDIR: tmp }, false, WARM);
  assert.equal(ran.status, 0, ran.stderr);
  const written = JSON.parse(fs.readFileSync(json, 'utf8')) as WarmMeasure;
  assert.equal(written.passes.length, 2);
  for (const p of written.passes) assert.ok(Number.isFinite(p.ms) && p.bytes > 0);
  assert.ok(written.sites.length > 0);
  for (const s of written.sites) assert.match(s.at, /:\d+$|\(native\)/);
  assert.equal(written.perRun, null, 'no run is held to divide by');
  assert.equal(written.statusStep.count, 2, "the status step's span is timed on each profiled pass");
  assert.ok(Number.isFinite(written.statusStep.p50) && written.statusStep.p50 >= 0);
  assert.deepEqual(written.judgedInFull, { runs: 0, byClause: {} }, 'no run is held to be judged in full');
  assert.ok(written.resident.samples >= 1);
  assert.ok(written.resident.rssMb.p50 <= written.resident.rssMb.peak);
  assert.ok(written.resident.passes.count >= 1);
  assert.deepEqual(written.refusals, []);
  assert.deepEqual(fs.readdirSync(from), [], 'the store itself was not written');
  assert.deepEqual(fs.readdirSync(tmp), [], 'the copy was not left in the temp folder');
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
