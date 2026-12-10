/**
 * A run's stats record (`run-stats.store.ts`), told as one story of the stats read over a store of before: the first call records each
 * run whose tasks have all settled, and none in flight, none whose journal does not read, none read off an unfrozen folder; a second
 * call, as a process that never read them would make, opens no journal of a recorded run and answers what the first answered; a change of
 * a run's files, a run settling, a record of another shape, a forgetting and a record of no run each take the record where the contract
 * puts them (`contracts/run-stats.contract.ts`, which proves when a record is answered).
 *
 * Walked through the runtime itself, `plainEngine` over an in-memory journal, and the engine's `view` counted by task id. A file of its
 * own, since `stats` reads every run of its store, at `ROOT`.
 */
import { dropRecord, plantRecord, runKey, runStatsKey, dropMarker, plantMarker, recordText, keepSteps } from '../../testing.ts';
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
import { runStatsOf, statsRun } from './stats.verb.ts';
import { runStatsHeld, runStatsHeldOf, runStatsWritten } from './run-stats.store.ts';
import { parseSelectors } from '../watch/selector.ts';
import { recordedOnce } from './recording.verb.ts';
import { isPartial, partialKeyOf, RUN_STATS_VERSION } from './run-stats.ts';
import type { BranchReader } from '../branches/branches.store.ts';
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
    root: path.join(ROOT, 'engine'),
    journal: asyncStore(journal),
    harnesses: { codex: asyncOps(idle), check: asyncOps(idle) },
    defaultHarness: 'codex',
  }),
);
/** Every task id the engine was asked to view since the last `viewedRuns`. */
let viewed: string[] = [];
/** What the next view of the task `when` names does once it has read, before it answers: another call, as a request overlapping it. */
let during: { when: string; then: () => Promise<unknown> } | undefined;
const e = {
  ...engine,
  view: (taskId: string) =>
    Effect.gen(function* () {
      viewed.push(taskId);
      const view = yield* engine.view(taskId);
      const hook = during?.when === taskId ? during : undefined;
      if (hook) {
        during = undefined;
        yield* Effect.promise(() => hook.then());
      }
      return view;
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
 * A run of one step, its workflow frozen on its record unless `unfrozen` names the folder it reads, its step's task journalled as
 * `journalled` says, its step's note `body`.
 */
async function aRun(id: string, costUsd: number, settled = true, unfrozen?: string, body = 'Implement it.') {
  await journalled(`${id}-implement`, costUsd, settled);
  const workflow = [{ name: 'implement', after: [], body, harness: 'codex' }];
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
      workflowDir: unfrozen ?? '/repos/home/workflows/dev',
      ...(unfrozen ? {} : { stepsFiles: keepSteps(ROOT, workflow) }),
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

/** A call of the stats, unverified unless `verify`: which reads again every run a record answers, and refuses one that differs. */
const call = (verify = false, selectors?: string[]) =>
  runWith(e, rooted(statsRun(selectors ? { selectors: parseSelectors(selectors) } : {}, NOW, { verify })));

/** The ids of the stats records the keyspace holds of runs whose facts are final, sorted. */
const recorded = async () =>
  [...(await Effect.runPromise(rooted(runStatsHeld()))).entries()]
    .filter(([, held]) => !isPartial(held.record))
    .map(([id]) => id)
    .sort();

/** The key the partial record of the run `id` stands under, null where it holds none. */
const partialKeyOf2 = async (id: string) => {
  const held = (await Effect.runPromise(rooted(runStatsHeld()))).get(id);
  return held ? partialKeyOf(held.record) : null;
};

describe('A store of before: the stats read records each run whose tasks have settled, and answers it from the record after', () => {
  let first!: Awaited<ReturnType<typeof call>>;
  beforeAll(() => {
    const t = teardowns();
    return t.end;
  });
  const s = story(test);
  s.test('the first call reads every run, and records each finished run and nothing of the one in flight', async () => {
    first = await call();
    assert.deepEqual(viewedRuns(), [...FINISHED, 's-moving']);
    assert.deepEqual(await recorded(), FINISHED);
    const moving = (await Effect.runPromise(rooted(runStatsHeld()))).get('s-moving');
    assert.ok(moving && isPartial(moving.record), 'the run in flight holds what it froze alone, which no call answers');
    assert.deepEqual([moving.record.tries, moving.record.runs], [[], []]);
  });
  s.test('a second call, as a process that never read them would make, views no task of a recorded run, and answers the same', async () => {
    const second = await call();
    assert.deepEqual(viewedRuns(), ['s-moving']);
    assert.deepStrictEqual(second, first);
    await call(true);
    viewedRuns();
  });
  s.test('a refresh that moves what the run in flight froze reads what it froze again, rather than keep the items it held', async () => {
    const key = runKey('s-moving');
    const before = await partialKeyOf2('s-moving');
    plantRecord(ROOT, key, JSON.stringify({ ...JSON.parse(recordText(ROOT, key) ?? ''), workflowFiles: 'f'.repeat(64) }));
    await call();
    const after = await partialKeyOf2('s-moving');
    assert.ok(before !== null && after !== null && before !== after, 'its partial record stands for the files it froze now');
    viewedRuns();
  });
  s.test('a run whose files changed is read again, and its record follows: the stamp it stands under moves', async () => {
    const before = JSON.parse(recordText(ROOT, runStatsKey('s-b')) ?? '').stamp;
    plantMarker(ROOT, 's-b', 'cancelled', `${ended}\n`);
    const answer = await call();
    assert.deepEqual(viewedRuns(), ['s-b', 's-moving']);
    assert.notEqual(JSON.parse(recordText(ROOT, runStatsKey('s-b')) ?? '').stamp, before);
    assert.deepEqual(await recorded(), FINISHED, 'a cancelled run whose tasks all settled is recorded too');
    await call(true);
    viewedRuns();
    assert.deepStrictEqual(answer, await call());
    dropMarker(ROOT, 's-b', 'cancelled');
    await call();
    viewedRuns();
  });
  s.test('the run in flight settles: the next call records it, and the one after views none of it', async () => {
    await settle('s-moving-implement', 4);
    await call();
    assert.deepEqual(viewedRuns(), ['s-moving']);
    assert.deepEqual(await recorded(), [...FINISHED, 's-moving']);
    await call(true);
    viewedRuns();
    await call();
    assert.deepEqual(viewedRuns(), []);
  });
  s.test('a run that has filed and froze no steps is never recorded, and no task of it is viewed: no folder is read for it', async () => {
    await aRun('s-unfrozen', 6, true, '/repos/home/workflows/dev');
    await call();
    viewedRuns();
    await call();
    assert.deepEqual(viewedRuns(), []);
    assert.equal((await recorded()).includes('s-unfrozen'), false);
    dropRecord(ROOT, recordFile('s-unfrozen'));
  });
  s.test('a run a journal of which does not read is left out and named, never recorded, and recorded once it reads', async () => {
    await aRun('s-spoiled', 5, true, undefined, 'Implement it again.');
    spoiled.add('s-spoiled-implement');
    const first = await call();
    assert.deepEqual(first.unreadable, ['s-spoiled']);
    assert.equal((await recorded()).includes('s-spoiled'), false);
    viewedRuns();
    spoiled.delete('s-spoiled-implement');
    const healed = await call();
    assert.deepEqual(healed.unreadable, []);
    assert.equal((await recorded()).includes('s-spoiled'), true);
    viewedRuns();
  });
  s.test('a record of another shape is answered as none: the run is read again and the record rewritten', async () => {
    const key = runStatsKey('s-a');
    plantRecord(ROOT, key, JSON.stringify({ ...JSON.parse(recordText(ROOT, key) ?? ''), version: 0 }));
    await call();
    assert.ok(viewedRuns().includes('s-a'));
    assert.equal(JSON.parse(recordText(ROOT, key) ?? '').version, 2);
  });
  s.test('a record of the former shape, with no labels, is rewritten at this version once, and the next call answers from it', async () => {
    const key = runStatsKey('s-a');
    const { labels: _dropped, ...former } = JSON.parse(recordText(ROOT, key) ?? '');
    plantRecord(ROOT, key, JSON.stringify({ ...former, version: 1 }));
    viewedRuns();
    await call();
    assert.ok(viewedRuns().includes('s-a'), 'the record of the former shape is read again from its journals');
    const rewritten = JSON.parse(recordText(ROOT, key) ?? '');
    assert.equal(rewritten.version, RUN_STATS_VERSION);
    assert.ok(rewritten.labels !== null && typeof rewritten.labels === 'object');
    await call();
    assert.equal(viewedRuns().includes('s-a'), false, 'the rewritten record answers, and no task of the run is viewed');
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
  s.test('verify reads every run a record answers from its journals too, and refuses one that differs, naming it', async () => {
    const key = runStatsKey('s-a');
    const kept = JSON.parse(recordText(ROOT, key) ?? '');
    plantRecord(ROOT, key, JSON.stringify({ ...kept, tries: [], runs: [] }));
    assert.notDeepStrictEqual(await call(), first, 'unverified, the stale answer is given');
    await assert.rejects(call(true), (err: Error) => err.message.includes('s-a'));
    plantRecord(ROOT, key, JSON.stringify({ ...kept, version: 0 }));
    await call();
    viewedRuns();
  });
  s.test(
    'a record of an unmerged run is answered merged once its branch is on its base, with no task viewed, and rewritten so',
    async () => {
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
      await call();
      const held = runStatsKey('s-merge');
      const recorded1 = JSON.parse(recordText(ROOT, held) ?? '');
      plantRecord(ROOT, held, JSON.stringify({ ...recorded1, runs: recorded1.runs.map((r: object) => ({ ...r, merged: false })) }));
      viewedRuns();
      const standing = (merged: boolean) =>
        ({ unread: () => undefined, merged: () => merged, has: () => true, ahead: () => 1, heads: () => new Map() }) satisfies BranchReader;
      const read = (git: BranchReader) =>
        runWith(
          e,
          rooted(
            Effect.gen(function* () {
              const stamp = (yield* (yield* RunDoor).runs.stamps()).get('s-merge') ?? '';
              const mine = (yield* runStatsHeld()).get('s-merge');
              return yield* runStatsOf(e, 's-merge', stamp, mine, git, false, () => {}, Effect.succeed(true));
            }),
          ),
        );
      const before = recordText(ROOT, held);
      assert.deepEqual(
        (await read(standing(false)))?.facts.runs.map((r) => r.merged),
        [false],
      );
      assert.equal(recordText(ROOT, held), before, 'still unmerged: the record is left as it is');
      assert.deepEqual(
        (await read(standing(true)))?.facts.runs.map((r) => r.merged),
        [true],
      );
      assert.deepEqual(viewedRuns(), [], 'no task of the run was viewed');
      assert.deepEqual(
        JSON.parse(recordText(ROOT, held) ?? '').runs.map((r: { merged: unknown }) => r.merged),
        [true],
      );
      assert.deepEqual(
        (await read(standing(false)))?.facts.runs.map((r) => r.merged),
        [true],
        'merged for good: the record answers',
      );
      dropRecord(ROOT, key);
    },
  );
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
    await runWith(e, rooted(recordedOnce(new Map([['s-cond', false]]), tried)));
    assert.equal((await recorded()).includes('s-cond'), false, 'stopped on a person, not over');
    tried.clear();
    await runWith(e, rooted(recordedOnce(new Map([['s-cond', true]]), tried)));
    assert.equal((await recorded()).includes('s-cond'), true, 'over');
    viewedRuns();
    dropRecord(ROOT, key);
  });
  s.test("the daemon's sweep records a run found at rest with no person's read, and asks nothing twice of the same stamp", async () => {
    await aRun('s-swept', 8);
    const tried = new Map<string, string>();
    assert.equal(
      (
        await runWith(
          e,
          rooted(
            recordedOnce(
              new Map([
                ['s-swept', true],
                ['s-a', true],
              ]),
              tried,
            ),
          ),
        )
      ).length,
      2,
    );
    assert.equal((await recorded()).includes('s-swept'), true);
    assert.deepEqual(viewedRuns(), ['s-swept']);
    assert.equal(
      (
        await runWith(
          e,
          rooted(
            recordedOnce(
              new Map([
                ['s-swept', true],
                ['s-a', true],
              ]),
              tried,
            ),
          ),
        )
      ).length,
      0,
    );
    assert.deepEqual(viewedRuns(), []);
  });
  s.test(
    'a selector is judged on the labels each stats record keeps: no run record is read, and the answer is the one the journals gave',
    async () => {
      plantMarker(ROOT, 's-a', 'labels', JSON.stringify({ team: 'core' }));
      const byLabel = await call(false, ['team=core']);
      const byWorkflow = await call(false, ['workflow=dev']);
      viewedRuns();
      const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
      const get = vi.spyOn(keyspace, 'get');
      const list = vi.spyOn(keyspace, 'list');
      assert.deepStrictEqual(await call(false, ['team=core']), byLabel);
      assert.deepStrictEqual(await call(false, ['workflow=dev']), byWorkflow);
      assert.notDeepStrictEqual(byLabel, byWorkflow, 'the label takes fewer runs than the workflow');
      assert.deepEqual(viewedRuns(), [], 'no task is viewed');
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
    },
  );
  s.test("a stats read takes each recorded run's record by its key, once, and the sweep takes only the run it is due to read", async () => {
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const get = vi.spyOn(keyspace, 'get');
    await call();
    const statsKeys = get.mock.calls.map(([key]) => key).filter((key) => key.startsWith('/registry/runstats/'));
    assert.equal(statsKeys.length, new Set(statsKeys).size, 'each record once');
    assert.ok(statsKeys.includes(runStatsKey('s-a')));
    get.mockClear();
    const list = vi.spyOn(keyspace, 'list');
    const tried = new Map<string, string>();
    await runWith(e, rooted(recordedOnce(new Map([['s-a', true]]), tried)));
    assert.deepEqual(
      get.mock.calls.map(([key]) => key).filter((key) => key.startsWith('/registry/runstats/')),
      [runStatsKey('s-a')],
      "the due run's record alone",
    );
    assert.deepEqual(
      list.mock.calls.filter(([prefix]) => prefix.startsWith('/registry/runstats/')),
      [],
    );
    get.mockRestore();
    list.mockRestore();
    viewedRuns();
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
});
