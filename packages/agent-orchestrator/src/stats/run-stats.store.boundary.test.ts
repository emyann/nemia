/**
 * A run's stats record (`run-stats.store.ts`), told as one story of a store of before: the daemon's recording writes each run's record once
 * when it rests (`recordedOnce`), and from then on the stats read only reads: no journal of a recorded run is opened by a read, a label or
 * a prune of a run changes no record and sends no sweep to its journals, a change of what a run did (a cancel) is read again by the sweep
 * alone, a record of a former shape is brought to the current one by the migration at the daemon's start with no journal read where its
 * field does not come from them, and a migration that names the journals reads exactly the runs it migrates.
 *
 * Walked through the runtime itself, `plainEngine` over an in-memory journal, and the engine's `view` counted by task id. A file of its
 * own, since `stats` reads every run of its store, at `ROOT`.
 */
import { secretsStandIn } from '../../test/promised.ts';
import { dropRecord, plantRecord, runKey, runStatsKey, dropMarker, plantMarker, recordText, keepSteps } from '../../testing.ts';
import { runStatusKey } from '../runs/run-keys.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { asyncStore, type AsyncJournal, asyncOps, type AsyncRunner } from '../../test/promised.ts';
import { Engine } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { Effect, Logger, References } from 'effect';
import { plainEngine } from '../../test/promised.ts';
import { statsRun } from './stats.verb.ts';
import { runStatsHeld, runStatsHeldOf, runStatsWritten } from './run-stats.store.ts';
import { parseSelectors } from '../watch/selector.ts';
import { recordedOnce, statsOwed, statsRecorded, swept } from './recording.verb.ts';
import { RUN_STATS_VERSION, STATS_LEAVING } from './run-stats.ts';
import { RUN_STATS_MIGRATIONS, statsMigrated } from './migrations.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { runWith } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';

const ROOT = scratch('wf-run-stats-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

type Event = Parameters<AsyncJournal['append']>[1];

/** Every task whose journal does not read: the engine rejects its view with the `JournalError` a store's failure becomes. */
const spoiled = new Set<string>();

/** The engine's store, in memory: every append reaches the feed; a task in `spoiled` does not read. */
const memoryJournal = () => {
  const tasks = new Map<string, Event[]>();
  const feed: Awaited<ReturnType<AsyncJournal['feed']>>['entries'] = [];
  return {
    async append(taskId, event) {
      tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
      feed.push({ taskId, event });
    },
    async read(taskId) {
      if (spoiled.has(taskId)) throw new Error(`the journal of ${taskId} does not read`);
      return [...(tasks.get(taskId) ?? [])];
    },
    async list() {
      return [...tasks.keys()].sort();
    },
    async feed(after) {
      return { entries: feed.slice(after), cursor: feed.length };
    },
  } satisfies AsyncJournal;
};

/** A harness no task here reaches: every task is journalled by hand. */
const idle: AsyncRunner = {
  async spawn() {},
  async observe() {
    return new Map();
  },
  async stop() {},
  async logs() {
    return '';
  },
};

const journal = memoryJournal();
const engine = plainEngine(
  Engine.layer({
    secrets: secretsStandIn,
    root: path.join(ROOT, 'engine'),
    journal: asyncStore(journal),
    harnesses: { codex: asyncOps(idle), check: asyncOps(idle) },
    defaultHarness: 'codex',
  }),
);
/** Every task id the engine was asked to view since the last `viewedRuns`. */
let viewed: string[] = [];
const e = {
  ...engine,
  view: (taskId: string) =>
    Effect.gen(function* () {
      viewed.push(taskId);
      return yield* engine.view(taskId);
    }),
};

/** The runs whose tasks were viewed since the last call, by run id, sorted. */
const viewedRuns = () => {
  const runs = [...new Set(viewed.map((taskId) => taskId.slice(0, taskId.lastIndexOf('-'))))].sort();
  viewed = [];
  return runs satisfies string[];
};

const at = '2026-09-28T09:00:00.000Z';
const ended = '2026-09-28T10:00:00.000Z';
const NOW = new Date('2026-10-02T12:00:00.000Z');

/** What a task's journal holds once it has run for an hour, signed off, been measured at `costUsd` and settled. */
async function settle(taskId: string, costUsd: number) {
  const events: object[] = [
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    {
      kind: 'ended',
      at: ended,
      attempt: 1,
      sessionId: `ae/${taskId}/1`,
      observed: 'done',
      reason: 'harness',
      closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
    },
    { kind: 'measured', at: ended, attempt: 1, usage: { costUsd } },
    { kind: 'settled', at: ended, outcome: 'succeeded' },
  ];
  for (const event of events) await journal.append(taskId, event as Event);
}

/** A task filed, and where `settled`, run to its end (`settle`). */
async function journalled(taskId: string, costUsd: number, settled: boolean) {
  await journal.append(taskId, { kind: 'filed', at, brief: 'Do it.', cwd: ROOT, maxAttempts: 1, harness: 'codex' } as Event);
  if (settled) await settle(taskId, costUsd);
}

const recordFile = (id: string) => runKey(id);

/**
 * A run of one step, its workflow frozen on its record, its step's task journalled as `journalled` says.
 */
async function aRun(id: string, costUsd: number, settled = true) {
  await journalled(`${id}-implement`, costUsd, settled);
  const workflow = [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }];
  plantRecord(
    ROOT,
    recordFile(id),
    JSON.stringify({
      id,
      repo: '/repos/home',
      baseRef: 'abc',
      workspace: '/repos/home',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: at,
      workflowDir: '/repos/home/workflows/dev',
      stepsFiles: keepSteps(ROOT, workflow),
      steps: { implement: { taskId: `${id}-implement` } },
    }),
  );
}

await aRun('s-a', 1);
await aRun('s-b', 2);
await aRun('s-c', 3);
await aRun('s-moving', 4, false);

const FINISHED = ['s-a', 's-b', 's-c'];

/** `program` given the store's root, as the CLI and the api compose a command's program. */
const rooted = <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.provideService(program, StoreRoot, ROOT);

/** A call of the stats, kept to the runs the selectors take. */
const call = (selectors?: string[]) => runWith(e, rooted(statsRun(selectors ? { selectors: parseSelectors(selectors) } : {}, NOW)));

/** The daemon's recording of every run of the store, once. */
const recordEvery = () => runWith(e, rooted(statsRecorded()));

/** One sweep over `atRest`, as the daemon's recording makes it. */
const sweep = (atRest: Array<[string, boolean]>, tried: Map<string, string>) => runWith(e, rooted(recordedOnce(new Map(atRest), tried)));

/** The ids of the stats records the keyspace holds, sorted. */
const recorded = async () => [...(await Effect.runPromise(rooted(runStatsHeld()))).keys()].sort();

/** The text of a run's stats record. */
const textOf = (id: string) => recordText(ROOT, runStatsKey(id)) ?? '';

/** The revision each stats record is at, by run: what a write moves. */
const revisions = async () => {
  const held = await Effect.runPromise(rooted(runStatsHeld()));
  return new Map([...held].map(([id, one]) => [id, one.revision]));
};

describe('A store of before: the recording writes each run once, and the stats read only reads', () => {
  const s = story(test);
  beforeAll(() => {
    const t = teardowns();
    return t.end;
  });
  s.test('a stats read before any recording counts nothing, and opens no journal', async () => {
    const none = await call();
    assert.deepEqual(viewedRuns(), []);
    assert.deepEqual(await recorded(), []);
    assert.deepEqual(none.unreadable, []);
  });
  s.test("the recording reads each finished run's journals once, and records none in flight", async () => {
    await recordEvery();
    assert.deepEqual(viewedRuns(), [...FINISHED, 's-moving']);
    assert.deepEqual(await recorded(), FINISHED);
    const record = JSON.parse(textOf('s-a'));
    assert.equal(record.version, RUN_STATS_VERSION);
    assert.equal(record.unreadable, false);
    assert.equal('labels' in record, false, "a person's labels are never copied into a record");
  });
  s.test('a stats read opens no journal, lists no record and reads no run record', async () => {
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const get = vi.spyOn(keyspace, 'get');
    const list = vi.spyOn(keyspace, 'list');
    await call();
    assert.deepEqual(viewedRuns(), []);
    assert.deepEqual(
      get.mock.calls.filter(([key]) => key.startsWith('/registry/runs/')),
      [],
      'no run record is read',
    );
    assert.deepEqual(
      list.mock.calls.filter(([prefix]) => prefix.startsWith('/registry/runs/') || prefix.startsWith('/registry/runstats/')),
      [],
      'no run is listed whole and no record is listed',
    );
    get.mockRestore();
    list.mockRestore();
  });
  s.test('labelling one run and pruning another changes no record and opens no journal; a selector takes the labelled run', async () => {
    const before = { a: textOf('s-a'), b: textOf('s-b') };
    const byWorkflow = await call(['workflow=dev']);
    await runWith(
      e,
      rooted(
        Effect.gen(function* () {
          const door = yield* RunDoor;
          yield* door.labels.put(RunId.read('s-a'), { team: 'core' });
          yield* door.runs.prune(RunId.read('s-b'), { at, worktrees: [] });
        }),
      ),
    );
    const byLabel = await call(['team=core']);
    assert.deepEqual(await call(['workflow=dev']), byWorkflow);
    assert.deepEqual(viewedRuns(), []);
    assert.deepEqual({ a: textOf('s-a'), b: textOf('s-b') }, before);
    assert.notDeepStrictEqual(byLabel, byWorkflow, 'the label takes fewer runs than the workflow');
    assert.equal(byLabel.all.total.tries, 1, "the selector takes the labelled run's one try and no other's");
  });
  s.test("a sweep over the relabelled run reads no journal: its facts' stamp holds, and it is tried at its full stamp", async () => {
    const tried = new Map<string, string>();
    await sweep(
      [
        ['s-a', true],
        ['s-b', true],
      ],
      tried,
    );
    assert.deepEqual(viewedRuns(), [], 'a label and a prune leave the stamp of the facts as it was');
    const stamps = await runWith(e, rooted(Effect.flatMap(RunDoor, (door) => door.runs.stamps())));
    assert.equal(tried.get('s-a'), stamps.get('s-a'));
    assert.equal(tried.get('s-b'), stamps.get('s-b'));
    const left = await runWith(
      e,
      rooted(Effect.flatMap(RunDoor, (door) => door.runs.stamp(RunId.read('s-a'), { leaving: STATS_LEAVING }))),
    );
    assert.equal(JSON.parse(textOf('s-a')).stamp, left);
  });
  s.test(
    "a cancel moves the facts' stamp: the read answers the record as it stands, and the sweep reads that run once and rewrites it",
    async () => {
      const before = JSON.parse(textOf('s-b')).stamp;
      plantMarker(ROOT, 's-b', 'cancelled', `${ended}\n`);
      await call();
      assert.deepEqual(viewedRuns(), [], 'between the cancel and the sweep, the read opens nothing');
      const tried = new Map<string, string>();
      await sweep([['s-b', true]], tried);
      assert.deepEqual(viewedRuns(), ['s-b']);
      assert.notEqual(JSON.parse(textOf('s-b')).stamp, before);
      await sweep([['s-b', true]], tried);
      assert.deepEqual(viewedRuns(), [], 'asked nothing twice of the same stamp');
      dropMarker(ROOT, 's-b', 'cancelled');
      await sweep([['s-b', true]], new Map());
      viewedRuns();
    },
  );
  s.test('the run in flight is not counted; once it settles, one sweep records it, and the read opens none of it', async () => {
    assert.equal((await recorded()).includes('s-moving'), false);
    await settle('s-moving-implement', 4);
    await sweep([['s-moving', true]], new Map());
    assert.deepEqual(viewedRuns(), ['s-moving']);
    assert.equal((await recorded()).includes('s-moving'), true);
    await call();
    assert.deepEqual(viewedRuns(), []);
  });
  s.test('a run a journal of which does not read is recorded unreadable where it is over, and the read names it', async () => {
    await aRun('s-spoiled', 5);
    spoiled.add('s-spoiled-implement');
    await sweep([['s-spoiled', true]], new Map());
    viewedRuns();
    assert.equal(JSON.parse(textOf('s-spoiled')).unreadable, true);
    assert.deepEqual((await call()).unreadable, ['s-spoiled']);
    assert.deepEqual(viewedRuns(), []);
    spoiled.delete('s-spoiled-implement');
  });
  s.test('a run at rest that is not over is not recorded for a task it never filed, and is once it is over', async () => {
    await aRun('s-cond', 9);
    const key = runKey('s-cond');
    plantRecord(
      ROOT,
      key,
      JSON.stringify({
        ...JSON.parse(recordText(ROOT, key) ?? ''),
        steps: { implement: { taskId: 's-cond-implement', check: { taskId: 's-cond-implement-check' } } },
      }),
    );
    const tried = new Map<string, string>();
    await sweep([['s-cond', false]], tried);
    assert.equal((await recorded()).includes('s-cond'), false, 'stopped on a person, not over');
    tried.clear();
    await sweep([['s-cond', true]], tried);
    assert.equal((await recorded()).includes('s-cond'), true, 'over');
    viewedRuns();
    dropRecord(ROOT, key);
  });
  s.test('a record of an unmerged run is answered with its merge read now, no task viewed and the record left as it is', async () => {
    await aRun('s-merge', 9);
    const key = runKey('s-merge');
    plantRecord(
      ROOT,
      key,
      JSON.stringify({
        ...JSON.parse(recordText(ROOT, key) ?? ''),
        steps: { implement: { taskId: 's-merge-implement', branch: 'wf/s-merge' } },
      }),
    );
    await sweep([['s-merge', true]], new Map());
    const held = runStatsKey('s-merge');
    const kept = JSON.parse(recordText(ROOT, held) ?? '');
    plantRecord(ROOT, held, JSON.stringify({ ...kept, runs: kept.runs.map((r: object) => ({ ...r, merged: false })) }));
    viewedRuns();
    const before = recordText(ROOT, held);
    await call();
    assert.deepEqual(viewedRuns(), []);
    assert.equal(recordText(ROOT, held), before, 'the read writes nothing');
    dropRecord(ROOT, key);
  });
  s.test("the daemon's sweep records a run found at rest, and asks nothing twice of the same stamp", async () => {
    await aRun('s-swept', 8);
    const tried = new Map<string, string>();
    const atRest: Array<[string, boolean]> = [
      ['s-swept', true],
      ['s-a', true],
    ];
    assert.equal((await sweep(atRest, tried)).length, 2);
    assert.equal((await recorded()).includes('s-swept'), true);
    assert.deepEqual(viewedRuns(), ['s-swept'], "s-a's record stands: only the run without one is read");
    assert.equal((await sweep(atRest, tried)).length, 0);
    assert.deepEqual(viewedRuns(), []);
  });
  s.test('a run finished with no record is owed at the start, and not once it holds one', async () => {
    plantRecord(
      ROOT,
      runStatusKey('s-owed'),
      JSON.stringify({
        metadata: { name: 's-owed', namespace: 'default', creationTimestamp: at, labels: {} },
        spec: {},
        status: { state: 'finished' },
      }),
    );
    await aRun('s-owed', 7);
    assert.deepEqual(await runWith(e, rooted(statsOwed())), ['s-owed']);
    await sweep([['s-owed', true]], new Map());
    assert.deepEqual(await runWith(e, rooted(statsOwed())), []);
    viewedRuns();
  });
  s.test('the recording tries an owed run the working set does not hold, once, and asks of it no more', async () => {
    await aRun('s-owed-two', 7);
    const pending = new Set(['s-owed-two']);
    const owedTried = new Map<string, string>();
    assert.equal(await runWith(e, rooted(swept(() => [], new Map(), pending, owedTried))), 1);
    assert.deepEqual(viewedRuns(), ['s-owed-two']);
    assert.equal((await recorded()).includes('s-owed-two'), true);
    assert.equal(pending.size, 0, 'a run tried is no longer owed');
    assert.equal(await runWith(e, rooted(swept(() => [], new Map(), pending, owedTried))), 0);
  });
  s.test('a record of the former shape is brought to the current one at start, with no journal read', async () => {
    const kept = JSON.parse(textOf('s-a'));
    const { unreadable: _unreadable, ...bare } = kept;
    const stamp = 'record=74;approve-design-1=75;mark:labels=6433;mark:pruned=6145';
    plantRecord(ROOT, runStatsKey('s-a'), JSON.stringify({ ...bare, version: 2, stamp, labels: { team: 'core' } }));
    plantRecord(ROOT, runStatsKey('s-b'), JSON.stringify({ ...bare, version: 1, stamp: 'record=3' }));
    plantRecord(
      ROOT,
      runStatsKey('s-moving'),
      JSON.stringify({ ...bare, version: 2, stamp: 'partial:abc', labels: {}, tries: [], runs: [] }),
    );
    viewedRuns();
    assert.deepEqual(
      (await call()).unreadable,
      ['s-spoiled'],
      'the records of a former shape are answered as none: only the run recorded unreadable is named',
    );
    await runWith(e, rooted(statsMigrated()));
    assert.deepEqual(viewedRuns(), [], 'no journal is read: no field of the shape comes from them');
    const a = JSON.parse(textOf('s-a'));
    assert.equal(a.version, RUN_STATS_VERSION);
    assert.equal(a.unreadable, false);
    assert.equal('labels' in a, false);
    assert.equal(a.stamp, 'record=74;approve-design-1=75');
    assert.equal(JSON.parse(textOf('s-b')).stamp, 'record=3');
    assert.equal(JSON.parse(textOf('s-b')).version, RUN_STATS_VERSION);
    assert.equal((await recorded()).includes('s-moving'), false, 'a partial record is deleted');
    assert.equal(recordText(ROOT, runStatsKey('s-moving')), undefined);
    const after = await revisions();
    await runWith(e, rooted(statsMigrated()));
    assert.deepEqual(await revisions(), after, 'each migration runs once for each record: the second start writes nothing');
    await sweep([['s-moving', true]], new Map());
    viewedRuns();
  });
  s.test('a write of a record the keyspace refuses is named once in the log, with its run and the refusal', async () => {
    const logs: { level: string; annotations: Record<string, unknown> }[] = [];
    const keeper = Logger.make(({ logLevel, fiber }) => {
      logs.push({ level: logLevel, annotations: { ...fiber.getRef(References.CurrentLogAnnotations) } });
    });
    const wrote = await Effect.runPromise(
      rooted(
        Effect.gen(function* () {
          const held = yield* runStatsHeldOf('s-a');
          assert.ok(held?.record);
          const stale = { ...held, revision: held.revision - 1 };
          return yield* runStatsWritten('s-a', { ...held.record, stamp: 'moved' }, stale);
        }),
      ).pipe(Effect.provide(Logger.layer([keeper]))),
    );
    assert.equal(wrote, false);
    const named = logs.filter((one) => one.annotations['run'] === 's-a');
    assert.equal(named.length, 1);
    assert.equal(named[0]?.level, 'Warn');
    assert.equal(typeof named[0]?.annotations['refusal'], 'string');
  });
  s.test('forgetting a run removes its record in the same transaction, and a record of no run is refused', async () => {
    await runWith(
      e,
      rooted(
        Effect.gen(function* () {
          return yield* (yield* RunDoor).runs.forget(RunId.read('s-c'));
        }),
      ),
    );
    assert.equal((await recorded()).includes('s-c'), false);
    assert.equal(recordText(ROOT, runKey('s-c')), undefined);
    const refused = await Effect.runPromise(
      keyspaceAt(keyspaceFile(ROOT)).pipe(
        Effect.flatMap((ks) =>
          Effect.flip(ks.write(runStatsKey('s-nowhere'), { verb: 'create', expected: null, value: '{}', points: [runKey('s-nowhere')] })),
        ),
      ),
    );
    assert.equal(refused.refusal, 'dangling');
  });
  s.test('a migration that names the journals reads exactly the runs it migrates, and stamps the shape it brings them to', async () => {
    const ids = await recorded();
    viewedRuns();
    await runWith(e, rooted(statsMigrated({ ...RUN_STATS_MIGRATIONS, 4: { reads: 'journals' } })));
    assert.deepEqual(viewedRuns(), ids.sort());
    for (const id of ids) assert.equal(JSON.parse(textOf(id)).version, 4);
  });
});
