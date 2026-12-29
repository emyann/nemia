/**
 * The engine's ceiling: a pass admits the tasks filed `queued` while their pool has room, the highest `priority` first, then the
 * earliest filed, then the lower id, and the pass after it starts them. Each order is proven by a fixture listed in the opposite
 * one, and each pool by a fixture that shares or splits it.
 */
import { Effect, Layer } from 'effect';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import type { Event, FeedEntry, HarnessConfig, Sighting, SpawnRequest, TaskPhase, TaskView } from '../src/index.ts';
import { Engine } from '../src/index.ts';
import { nameFor } from '../src/core/domain.ts';
import { Journal } from '../src/core/engine/journal.ts';
import { Runner } from '../src/harness/seam.ts';
import { file } from '../src/core/engine/filing.ts';
import { Admission, tick, view } from '../src/core/engine/engine.ts';
import { tickMemoLayer } from '../src/core/engine/memo.ts';
import {
  admitting,
  holdsSlot,
  ownPool,
  roomOf,
  toAdmit as toAdmitAt,
  type AdmissionPass,
  type AdmissionRule,
  type AdmissionView,
  type AdmissionWait,
  type Admitted,
  type Holder,
  type MachineMemory,
  type Waiter,
} from '../src/core/admission.ts';
import { asyncStore, asyncOps, type AsyncJournal, type AsyncRunner } from './promise-runner.ts';
import { SMALL_NEED_BYTES } from '../src/core/small-need.ts';
import { builtEngine } from './engine.ts';
import { admissionOf, type EngineOptions } from '../src/service/options.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';

const memoryJournal = () => {
  const tasks = new Map<string, Event[]>();
  const feed: FeedEntry[] = [];
  return {
    async append(taskId, event) {
      tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
      feed.push({ taskId, event });
    },
    async read(taskId) {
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

/** A harness whose sessions work until the test says otherwise. */
const fake = (sessions: Map<string, Sighting>) =>
  ({
    async spawn(r) {
      sessions.set(r.name, { sessionId: `s-${sessions.size + 1}`, state: 'working' });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
  }) satisfies AsyncRunner;

/** A board of harnesses `a` and `b`, each pooled as `pools` says, under `maxConcurrent`. */
const board = (
  maxConcurrent: number | undefined,
  pools: { a?: string; b?: string } = {},
  journal = memoryJournal(),
  poolCeilings?: Record<string, number | null>,
) => {
  const sessions = new Map<string, Sighting>();
  const harnesses: Record<string, HarnessConfig> = {
    a: { ...asyncOps(fake(sessions)), ...(pools.a ? { pool: pools.a } : {}) },
    b: { ...asyncOps(fake(sessions)), ...(pools.b ? { pool: pools.b } : {}) },
  };
  const engine = builtEngine(
    Engine.layer({
      root: scratch('ae-admission-root-'),
      journal: asyncStore(journal),
      harnesses,
      defaultHarness: 'a',
      ...(maxConcurrent ? { maxConcurrent } : {}),
      ...(poolCeilings ? { poolCeilings } : {}),
    }),
  );
  return { engine, sessions, journal };
};

/** File `id` queued on `harness` as of `at`, with `priority` when given: the entry `file` writes, at a time the test chooses. */
const fileAt = (journal: AsyncJournal, id: string, at: string, harness = 'a', priority?: number) =>
  journal.append(id, { kind: 'filed', at, brief: id, cwd: '/r', harness, queued: true, ...(priority !== undefined ? { priority } : {}) });

const started = (sessions: Map<string, Sighting>) => [...sessions.keys()].sort();

describe('under a ceiling of 1, the queue drains by priority, then by filing, against the order the store lists it in, two harnesses sharing one pool — read off the journal by an engine that never saw the filings', () => {
  let journal!: AsyncJournal;
  let b!: { engine: import('../src/index.ts').EngineShape; sessions: Map<string, Sighting>; journal: AsyncJournal };
  beforeAll(async () => {
    const t = teardowns();
    journal = memoryJournal();
    await fileAt(journal, 'x', '2026-10-04T09:00:02.000Z', 'a', 0);
    await fileAt(journal, 'y', '2026-10-04T09:00:03.000Z', 'a', 1);
    await fileAt(journal, 'z', '2026-10-04T09:00:01.000Z', 'a', 0);
    b = board(1, { a: 'x', b: 'x' }, journal);
    return t.end;
  });
  const s = story(test);
  s.test('the queued task of the highest priority is admitted, wherever it is listed and whenever filed', async () => {
    const first = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(
      first.views.map((v) => [v.id, v.admission]),
      [
        ['x', 'queued'],
        ['y', 'admitted'],
        ['z', 'queued'],
      ],
      'the pass admits `y`, filed last and listed between two of priority 0',
    );
    assert.equal(b.sessions.size, 0, 'admitted on this pass, started on none');
  });
  s.test('the next pass starts it', async () => {
    await Effect.runPromise(b.engine.tick());
    assert.deepEqual(started(b.sessions), [nameFor('y', 1)], 'the next pass starts it');
  });
  s.test("a harness sharing the pool is held back by the one at work: its pool's one slot is held", async () => {
    await fileAt(b.journal, 'on-b', '2026-10-04T09:00:00.000Z', 'b');
    const held = await Effect.runPromise(b.engine.tick());
    assert.equal(held.views.find((v) => v.id === 'on-b')?.admission, 'queued', "`on-b` waits: its pool's one slot is held");
  });
  s.test('the slot let go, the earliest filed of one priority is admitted, whichever harness of the pool it is on', async () => {
    b.sessions.set(nameFor('y', 1), { ...b.sessions.get(nameFor('y', 1))!, state: 'completed' });
    await Effect.runPromise(b.engine.tick());
    await Effect.runPromise(b.engine.tick());
    assert.deepEqual(
      started(b.sessions),
      [nameFor('on-b', 1), nameFor('y', 1)],
      '`on-b`, filed first of priority 0 and listed first, is admitted',
    );
  });
  s.test('and after it the earliest filed of the rest, against the order the store lists them in', async () => {
    b.sessions.set(nameFor('on-b', 1), { ...b.sessions.get(nameFor('on-b', 1))!, state: 'completed' });
    await Effect.runPromise(b.engine.tick());
    await Effect.runPromise(b.engine.tick());
    assert.deepEqual(
      started(b.sessions),
      [nameFor('on-b', 1), nameFor('y', 1), nameFor('z', 1)],
      '`z`, filed before `x` and listed after it',
    );
  });
});

describe('the engine admits by its ceiling and pools alone: a pool its own admits apart, no ceiling admits nothing, and an engine unschedulable admits nothing while it says so', () => {
  test("with `b`'s pool its own, a task on `a` is admitted while `b` is at work", async () => {
    const apart = board(1, { a: 'x' });
    await fileAt(apart.journal, 'on-b', '2026-10-04T09:00:00.000Z', 'b');
    await Effect.runPromise(apart.engine.tick());
    await Effect.runPromise(apart.engine.tick());
    await fileAt(apart.journal, 'on-a', '2026-10-04T09:00:01.000Z', 'a');
    const admitted = await Effect.runPromise(apart.engine.tick());
    assert.equal(admitted.views.find((v) => v.id === 'on-a')?.admission, 'admitted', "with `b`'s pool its own, `on-a` is admitted");
  });
  test("a pool with no ceiling of its own admits four tasks under a ceiling of 3, none waiting for a slot, while the other pool's fourth waits for one", async () => {
    const b = board(3, {}, memoryJournal(), { b: null });
    for (const [i, id] of ['b1', 'b2', 'b3', 'b4'].entries()) await fileAt(b.journal, id, `2026-10-04T09:00:0${i}.000Z`, 'b');
    for (const [i, id] of ['a1', 'a2', 'a3', 'a4'].entries()) await fileAt(b.journal, id, `2026-10-04T09:00:1${i}.000Z`, 'a');
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(Object.fromEntries(pass.views.map((v) => [v.id, v.admission])), {
      b1: 'admitted',
      b2: 'admitted',
      b3: 'admitted',
      b4: 'admitted',
      a1: 'admitted',
      a2: 'admitted',
      a3: 'admitted',
      a4: 'queued',
    });
    assert.deepEqual((await Effect.runPromise(b.engine.view('a4'))).waits, { for: 'slot', pool: 'a', ceiling: 3 });
    assert.equal((await Effect.runPromise(b.engine.view('b4'))).waits, undefined);
    await Effect.runPromise(b.engine.tick());
    assert.deepEqual(
      started(b.sessions),
      ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'b4'].map((id) => nameFor(id, 1)),
    );
  });
  test('with no ceiling the pass admits nothing: a queued task waits for `admit`, as ever', async () => {
    const b = board(undefined);
    await fileAt(b.journal, 'q', '2026-10-04T09:00:00.000Z');
    for (let i = 0; i < 3; i++) await Effect.runPromise(b.engine.tick());
    assert.equal(b.sessions.size, 0);
    assert.equal((await Effect.runPromise(b.engine.view('q'))).admission, 'queued');
    await Effect.runPromise(b.engine.admit(['q']));
    await Effect.runPromise(b.engine.tick());
    assert.deepEqual(started(b.sessions), [nameFor('q', 1)]);
  });
  test('an engine unschedulable admits no queued task on any pass while it says so; what works goes on, and `admit` still admits', async () => {
    const journal = memoryJournal();
    const sessions = new Map<string, Sighting>();
    let unschedulable = false;
    const harnesses: Record<string, HarnessConfig> = { a: asyncOps(fake(sessions)) };
    const engine = builtEngine(
      Engine.layer({
        root: scratch('ae-admission-root-'),
        journal: asyncStore(journal),
        harnesses,
        defaultHarness: 'a',
        maxConcurrent: 3,
        unschedulable: () => unschedulable,
      }),
    );
    await fileAt(journal, 'before', '2026-10-04T09:00:00.000Z');
    await Effect.runPromise(engine.tick());
    unschedulable = true;
    await fileAt(journal, 'held', '2026-10-04T09:00:01.000Z');
    for (let i = 0; i < 3; i++) await Effect.runPromise(engine.tick());
    assert.deepEqual(started(sessions), [nameFor('before', 1)], 'admitted before, it starts; filed after, it waits');
    assert.equal((await Effect.runPromise(engine.view('held'))).admission, 'queued');
    await fileAt(journal, 'named', '2026-10-04T09:00:02.000Z');
    await Effect.runPromise(engine.admit(['named']));
    await Effect.runPromise(engine.tick());
    assert.deepEqual(started(sessions), [nameFor('before', 1), nameFor('named', 1)], 'a task `admit` names starts all the same');
    unschedulable = false;
    await Effect.runPromise(engine.tick());
    await Effect.runPromise(engine.tick());
    assert.deepEqual(started(sessions), [nameFor('before', 1), nameFor('held', 1), nameFor('named', 1)], 'the flag down, it is admitted');
  });
});

const GI = 2 ** 30;
const MI = 2 ** 20;

/**
 * A board of harnesses `a` (pool `claude`) and `checks` under a ceiling of 6, whose machine is what `machine` says on each pass, and
 * which keeps `reserved` off it when given.
 */
const machineBoard = (
  reserved: string | undefined,
  machine: { totalBytes: number; availableBytes: number; slice?: { maxBytes: number; usedBytes: number } },
  maxConcurrent = 6,
  unschedulable?: () => boolean,
) => {
  const journal = memoryJournal();
  const sessions = new Map<string, Sighting>();
  const harnesses: Record<string, HarnessConfig> = {
    a: { ...asyncOps(fake(sessions)), pool: 'claude' },
    checks: asyncOps(fake(sessions)),
  };
  const engine = builtEngine(
    Engine.layer({
      root: scratch('ae-admission-root-'),
      journal: asyncStore(journal),
      harnesses,
      defaultHarness: 'a',
      maxConcurrent,
      ...(reserved ? { reserved: { memory: reserved } } : {}),
      machine: () => ({ ...machine }),
      ...(unschedulable ? { unschedulable } : {}),
    }),
  );
  return { engine, sessions, journal };
};

/** File `id` queued on `harness`, limited to `limit`, `filed` seconds into the board's day. */
const fileLimited = (journal: AsyncJournal, id: string, filed: number, harness: string, limit: string, priority?: number) =>
  journal.append(id, {
    kind: 'filed',
    at: new Date(Date.parse('2026-10-04T09:00:00.000Z') + filed * 1000).toISOString(),
    brief: id,
    cwd: '/r',
    harness,
    queued: true,
    resources: { limits: { memory: limit } },
    ...(priority !== undefined ? { priority } : {}),
  });

/** The admission each view says, by id. */
const admissions = (views: readonly TaskView[]) => Object.fromEntries(views.map((v) => [v.id, v.admission]));

describe("admission by the machine's memory: on 11Gi available, 1Gi kept, tasks of a 3Gi limit across a session's pool and the checks' are admitted floor(10 / 3) = 3, the fourth's view says it waits for memory, and once the three run and the machine has room it is admitted", () => {
  let b!: { engine: import('../src/index.ts').EngineShape; sessions: Map<string, Sighting>; journal: AsyncJournal };
  beforeAll(async () => {
    const t = teardowns();
    b = machineBoard('1Gi', machine);
    await fileLimited(b.journal, 'one', 1, 'a', '3Gi');
    await fileLimited(b.journal, 'two', 2, 'checks', '3Gi');
    await fileLimited(b.journal, 'three', 3, 'a', '3Gi');
    await fileLimited(b.journal, 'four', 4, 'checks', '3Gi');
    return t.end;
  });
  const s = story(test);
  const machine = { totalBytes: 16 * GI, availableBytes: 11 * GI };
  s.test('one pass admits three, in turn, across both pools: the ceiling of 6 had room for all four', async () => {
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(admissions(pass.views), { one: 'admitted', two: 'admitted', three: 'admitted', four: 'queued' });
  });
  s.test("the fourth's view says it waits for memory: its need, 3Gi, and the room left, 1Gi", async () => {
    const view = await Effect.runPromise(b.engine.view('four'));
    assert.deepEqual(view.waits, { for: 'memory', needBytes: 3 * GI, roomBytes: GI });
    for (const id of ['one', 'two', 'three']) assert.equal((await Effect.runPromise(b.engine.view(id))).waits, undefined, id);
  });
  s.test('the next pass starts the three, and still has no room: what they asked is not yet in what the kernel shows', async () => {
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(started(b.sessions), [nameFor('one', 1), nameFor('three', 1), nameFor('two', 1)]);
    assert.equal(pass.views.find((v) => v.id === 'four')?.admission, 'queued');
  });
  s.test('the three at work on a machine with 3Gi available now: the live reading keeps the fourth waiting, its room 2Gi', async () => {
    machine.availableBytes = 3 * GI;
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(pass.views.find((v) => v.id === 'four')?.waits, { for: 'memory', needBytes: 3 * GI, roomBytes: 2 * GI });
    assert.deepEqual((await Effect.runPromise(b.engine.view('four'))).waits, { for: 'memory', needBytes: 3 * GI, roomBytes: 2 * GI });
  });
  s.test(
    'with 8Gi available, the requests fit the total (9Gi + 3Gi of 15Gi) and the newcomer what is free: it is admitted, its wait gone',
    async () => {
      machine.availableBytes = 8 * GI;
      const pass = await Effect.runPromise(b.engine.tick());
      const four = pass.views.find((v) => v.id === 'four');
      assert.equal(four?.admission, 'admitted');
      assert.equal(four?.waits, undefined);
      assert.equal((await Effect.runPromise(b.engine.view('four'))).waits, undefined);
    },
  );
});

describe("admission with no reserve given reads no machine: the ceiling alone admits, and a task its pool's ceiling holds says it waits for a slot", () => {
  test('no reserve: all four of a 3Gi limit are admitted on a machine of 11Gi available', async () => {
    const b = machineBoard(undefined, { totalBytes: 16 * GI, availableBytes: 11 * GI });
    for (const [i, id] of ['one', 'two', 'three', 'four'].entries()) await fileLimited(b.journal, id, i, i % 2 ? 'checks' : 'a', '3Gi');
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(admissions(pass.views), { one: 'admitted', two: 'admitted', three: 'admitted', four: 'admitted' });
  });
  test("a ceiling of 1: the second of a pool waits for a slot, naming its pool and the ceiling, the other pool's admitted", async () => {
    const b = machineBoard('1Gi', { totalBytes: 16 * GI, availableBytes: 11 * GI }, 1);
    await fileLimited(b.journal, 'first', 1, 'a', '1Gi');
    await fileLimited(b.journal, 'second', 2, 'a', '1Gi');
    await fileLimited(b.journal, 'check', 3, 'checks', '1Gi');
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(admissions(pass.views), { first: 'admitted', second: 'queued', check: 'admitted' });
    assert.deepEqual((await Effect.runPromise(b.engine.view('second'))).waits, { for: 'slot', pool: 'claude', ceiling: 1 });
  });
  test('a machine that answers no reading admits by the ceiling alone, that pass', async () => {
    const journal = memoryJournal();
    const sessions = new Map<string, Sighting>();
    const engine = builtEngine(
      Engine.layer({
        root: scratch('ae-admission-root-'),
        journal: asyncStore(journal),
        harnesses: { a: asyncOps(fake(sessions)) },
        defaultHarness: 'a',
        maxConcurrent: 6,
        reserved: { memory: '1Gi' },
        machine: () => undefined,
      }),
    );
    await fileLimited(journal, 'big', 1, 'a', '64Gi');
    const pass = await Effect.runPromise(engine.tick());
    assert.equal(pass.views.find((v) => v.id === 'big')?.admission, 'admitted');
  });
});

test('a wait is journalled only when it changes by a grain: passes on a machine whose room moves under 256 MiB write one `waits` entry', async () => {
  const machine = { totalBytes: 16 * GI, availableBytes: 3 * GI };
  const b = machineBoard('1Gi', machine);
  await fileLimited(b.journal, 'big', 1, 'a', '4Gi');
  for (const mib of [0, 10, 100, 200]) {
    machine.availableBytes = 3 * GI + mib * 2 ** 20;
    await Effect.runPromise(b.engine.tick());
  }
  const waits = (await b.journal.read('big')).filter((e) => e.kind === 'waits');
  assert.equal(waits.length, 1, 'one entry for four passes inside one grain');
  machine.availableBytes = 4 * GI;
  await Effect.runPromise(b.engine.tick());
  assert.equal((await b.journal.read('big')).filter((e) => e.kind === 'waits').length, 2, 'a grain moved: a second');
});

test('a paused engine says why on every queued task, once: while it is unschedulable a task waiting for memory says it waits for that, journalled once, and the judged wait comes back on resume', async () => {
  const machine = { totalBytes: 16 * GI, availableBytes: 3 * GI };
  let paused = false;
  const b = machineBoard('1Gi', machine, 6, () => paused);
  await fileLimited(b.journal, 'big', 1, 'a', '4Gi');
  await Effect.runPromise(b.engine.tick());
  assert.equal((await Effect.runPromise(b.engine.view('big'))).waits?.for, 'memory', 'judged: it waits for memory');
  paused = true;
  const pass = await Effect.runPromise(b.engine.tick());
  assert.equal(pass.views.find((v) => v.id === 'big')?.waits?.for, 'unschedulable', 'paused: its view says so');
  assert.equal((await Effect.runPromise(b.engine.view('big'))).waits?.for, 'unschedulable', 'and so does the record');
  assert.equal((await Effect.runPromise(b.engine.view('big'))).admission, 'queued', 'still queued');
  const said = (await b.journal.read('big')).filter((e) => e.kind === 'waits').length;
  await Effect.runPromise(b.engine.tick());
  await Effect.runPromise(b.engine.tick());
  assert.equal((await b.journal.read('big')).filter((e) => e.kind === 'waits').length, said, 'journalled once while paused');
  paused = false;
  await Effect.runPromise(b.engine.tick());
  assert.equal((await Effect.runPromise(b.engine.view('big'))).waits?.for, 'memory', 'judged again: the wait is back');
});

test('a pass with no ceiling judges nothing and takes a recorded wait off', async () => {
  const journal = memoryJournal();
  await fileAt(journal, 'q', '2026-10-04T09:00:00.000Z');
  await journal.append('q', { kind: 'waits', at: '2026-10-04T09:00:01.000Z', wait: { for: 'slot', pool: 'a', ceiling: 1 } });
  const engine = builtEngine(
    Engine.layer({
      root: scratch('ae-admission-root-'),
      journal: asyncStore(journal),
      harnesses: { a: asyncOps(fake(new Map())) },
      defaultHarness: 'a',
    }),
  );
  assert.equal((await Effect.runPromise(engine.view('q'))).waits?.for, 'slot', 'on record before the pass');
  await Effect.runPromise(engine.tick());
  assert.equal((await Effect.runPromise(engine.view('q'))).waits, undefined, 'taken off: no ceiling judged it');
});

test('the memory gate under a memo that verifies every task it skips: a pass that journals a wait and an admission skips no change', async () => {
  const machine = { totalBytes: 16 * GI, availableBytes: 6 * GI, reservedBytes: GI };
  const sessions = new Map<string, Sighting>();
  const layer = Layer.mergeAll(
    Journal.test(),
    Runner.test({ sessions }),
    tickMemoLayer({ verify: true }),
    Layer.succeed(Admission)({ ceiling: 6, poolOf: ownPool, machine: () => ({ ...machine }) }),
  );
  const run = <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.runPromise(e.pipe(Effect.provide(layer)));
  for (const id of ['p', 'q', 'r'])
    await run(file({ id, brief: id, cwd: '/r', queued: true, resources: { limits: { memory: '4Gi' }, requests: { memory: '2Gi' } } }));
  const first = await run(tick());
  assert.deepEqual(
    admissions(first.views),
    { p: 'admitted', q: 'admitted', r: 'queued' },
    'counted at its 2Gi request, not its 4Gi limit: 5Gi of room, two of three',
  );
  assert.deepEqual(first.views.find((v) => v.id === 'r')?.waits, { for: 'memory', needBytes: 2 * GI, roomBytes: GI });
  for (let i = 0; i < 3; i++) await run(tick());
  machine.availableBytes = 12 * GI;
  await run(tick());
  const last = await run(tick());
  assert.equal(last.views.find((v) => v.id === 'r')?.waits, undefined);
  assert.equal((await run(view('r', new Map()))).waits, undefined, 'admitted or started: no wait on record');
});

/**
 * An engine over `journal` and `machine` whose sessions are `sessions`, holding `defaults` as its default limit and request: the
 * daemon as one unit sets it, a resize being another engine on the same store. Each spawn request its harness is asked is kept.
 */
const resizedBoard = (
  journal: AsyncJournal,
  sessions: Map<string, Sighting>,
  machine: { totalBytes: number; availableBytes: number },
  defaults: { limit: string; request?: string },
) => {
  const asked: SpawnRequest[] = [];
  const runner = fake(sessions);
  const engine = builtEngine(
    Engine.layer({
      root: scratch('ae-admission-root-'),
      journal: asyncStore(journal),
      harnesses: { a: asyncOps({ ...runner, spawn: async (r) => (asked.push(r), runner.spawn(r)) }) },
      defaultHarness: 'a',
      maxConcurrent: 5,
      reserved: { memory: '1Gi' },
      machine: () => ({ ...machine }),
      defaultLimits: { memory: defaults.limit },
      ...(defaults.request ? { defaultRequests: { memory: defaults.request } } : {}),
    }),
  );
  return { engine, asked };
};

describe("a task queued under one default and admitted under a smaller one counts at the smaller: the engine's defaults land on a task with none of its own as its attempt starts, as a LimitRange's on a Pod when it is created, and a session already started keeps its own", () => {
  let journal!: AsyncJournal;
  let sessions!: Map<string, Sighting>;
  let before!: { engine: import('../src/index.ts').EngineShape; asked: SpawnRequest[] };
  let after!: { engine: import('../src/index.ts').EngineShape; asked: SpawnRequest[] };
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    journal = memoryJournal();
    sessions = new Map<string, Sighting>();
    before = resizedBoard(journal, sessions, machine, { limit: '8Gi' });
    after = resizedBoard(journal, sessions, machine, { limit: '8Gi', request: '2560Mi' });
    id = await Effect.runPromise(before.engine.file({ brief: 'land', cwd: '/r', queued: true }));
    return t.end;
  });
  const s = story(test);
  const machine = { totalBytes: 16 * GI, availableBytes: 6 * GI };
  s.test('filed under an 8Gi default and no request, it waits for memory counted at 8Gi, and its filing carries no resources', async () => {
    const pass = await Effect.runPromise(before.engine.tick());
    assert.deepEqual(pass.views.find((v) => v.id === id)?.waits, { for: 'memory', needBytes: 8 * GI, roomBytes: 5 * GI });
    assert.equal((await journal.read(id)).find((e) => e.kind === 'filed')?.resources, undefined);
    assert.equal((await Effect.runPromise(before.engine.view(id))).state.resources, undefined);
  });
  s.test('the engine resized to a 2560Mi default request: the same queued task now says it needs 2560Mi', async () => {
    machine.availableBytes = 3 * GI;
    const pass = await Effect.runPromise(after.engine.tick());
    assert.deepEqual(pass.views.find((v) => v.id === id)?.waits, { for: 'memory', needBytes: 2560 * MI, roomBytes: 2 * GI });
  });
  s.test('with the room an 8Gi count never had, it is admitted at 2560Mi', async () => {
    machine.availableBytes = 6 * GI;
    const pass = await Effect.runPromise(after.engine.tick());
    assert.equal(pass.views.find((v) => v.id === id)?.admission, 'admitted');
  });
  s.test('it starts under the defaults in force then: its `starting` entry, its attempt and its spawn request say the same', async () => {
    await Effect.runPromise(after.engine.tick());
    const resized = { limits: { memory: '8Gi' }, requests: { memory: '2560Mi' } };
    assert.deepEqual((await journal.read(id)).find((e) => e.kind === 'starting')?.resources, resized);
    assert.deepEqual((await Effect.runPromise(after.engine.view(id))).state.attempts[0]?.resources, resized);
    assert.deepEqual(
      after.asked.map((r) => r.resources),
      [resized],
    );
  });
  s.test(
    'resized again to a 6Gi request, the running session is still counted at the 2560Mi it started under: a 10Gi task of its own fits the 12.5Gi that leaves, where 9Gi would not hold it',
    async () => {
      machine.availableBytes = 14 * GI;
      const again = resizedBoard(journal, sessions, machine, { limit: '8Gi', request: '6Gi' });
      const big = await Effect.runPromise(
        again.engine.file({ brief: 'big', cwd: '/r', queued: true, resources: { limits: { memory: '10Gi' } } }),
      );
      const pass = await Effect.runPromise(again.engine.tick());
      assert.equal(pass.views.find((v) => v.id === big)?.admission, 'admitted');
      assert.deepEqual((await Effect.runPromise(again.engine.view(big))).state.resources, { limits: { memory: '10Gi' } }, 'its own kept');
    },
  );
});

describe("a task that asks 64Mi is admitted while the room is under the engine's default request, one with none of its own waits for memory, judged after it in id order within the millisecond, and the small one starts under its request and the engine's default limit, as a LimitRange's default limit lands on a container that names a request alone", () => {
  let journal!: AsyncJournal;
  let sessions!: Map<string, Sighting>;
  let b!: { engine: import('../src/index.ts').EngineShape; asked: SpawnRequest[] };
  let small!: string;
  let plain!: string;
  beforeAll(async () => {
    const t = teardowns();
    journal = memoryJournal();
    sessions = new Map<string, Sighting>();
    b = resizedBoard(journal, sessions, machine, { limit: '8Gi', request: '2560Mi' });
    small = await Effect.runPromise(
      b.engine.file({ id: 'a-receipt', brief: 'receipt', cwd: '/r', queued: true, resources: { requests: { memory: '64Mi' } } }),
    );
    plain = await Effect.runPromise(b.engine.file({ id: 'b-session', brief: 'session', cwd: '/r', queued: true }));
    return t.end;
  });
  const s = story(test);
  const machine = { totalBytes: 16 * GI, availableBytes: 2 * GI };
  s.test(
    'on 1Gi of room, the one asking 64Mi is admitted, and the one with none waits for memory, told 2560Mi on the 960Mi the small one leaves',
    async () => {
      const pass = await Effect.runPromise(b.engine.tick());
      assert.equal(pass.views.find((v) => v.id === small)?.admission, 'admitted');
      assert.deepEqual(pass.views.find((v) => v.id === plain)?.waits, { for: 'memory', needBytes: 2560 * MI, roomBytes: GI - 64 * MI });
    },
  );
  s.test("it starts under its own request and the engine's default limit beside it", async () => {
    await Effect.runPromise(b.engine.tick());
    const under = { limits: { memory: '8Gi' }, requests: { memory: '64Mi' } };
    assert.deepEqual((await journal.read(small)).find((e) => e.kind === 'starting')?.resources, under);
    assert.deepEqual(
      b.asked.map((r) => r.resources),
      [under],
    );
  });
});

test("a task that asks no memory, '0', is admitted on a machine with no room, where one that asks 64Mi waits for memory", async () => {
  const t = teardowns();
  const full = { totalBytes: 16 * GI, availableBytes: 0 };
  const { engine } = resizedBoard(memoryJournal(), new Map<string, Sighting>(), full, { limit: '8Gi', request: '2560Mi' });
  const file = (id: string, memory: string) =>
    Effect.runPromise(engine.file({ id, brief: id, cwd: '/r', queued: true, resources: { requests: { memory } } }));
  const verdict = await file('a-verdict', '0');
  const small = await file('b-small', '64Mi');
  const { views } = await Effect.runPromise(engine.tick());
  assert.equal(views.find((v) => v.id === verdict)?.admission, 'admitted');
  assert.equal(views.find((v) => v.id === small)?.waits?.for, 'memory');
  await t.end();
});

describe("the engine's defaults, as its admission holds them: a harness that runs a process here takes them, a remote agent's task and a harness the engine does not have none, and an engine with none gives none", () => {
  let sized!: ((harness: string | undefined) => import('../src/core/state.ts').TaskResources | undefined) | undefined;
  beforeAll(() => {
    sized = defaultsOf({ defaultLimits: { memory: '8Gi' }, defaultRequests: { memory: '2560Mi' } });
  });
  const harnesses: Record<string, HarnessConfig> = { a: asyncOps(fake(new Map())), remote: { url: 'https://a.example' } };
  const defaultsOf = (options: Pick<EngineOptions, 'defaultLimits' | 'defaultRequests'>) =>
    Effect.runSync(Effect.provide(Effect.service(Admission), admissionOf({ root: '/r', ...options }, harnesses))).defaultsOf;
  test('a harness here', () => assert.deepEqual(sized?.('a'), { limits: { memory: '8Gi' }, requests: { memory: '2560Mi' } }));
  test('a request alone', () =>
    assert.deepEqual(defaultsOf({ defaultRequests: { memory: '1Gi' } })?.('a'), { requests: { memory: '1Gi' } }));
  test("a remote agent's", () => assert.equal(sized?.('remote'), undefined));
  test('a harness it does not have, and none', () => {
    assert.equal(sized?.('gone'), undefined);
    assert.equal(sized?.(undefined), undefined);
  });
  test('no defaults', () => assert.equal(defaultsOf({}), undefined));
});

const T0 = Date.parse('2026-10-04T10:00:00.000Z');
const at = (sec: number) => new Date(T0 + sec * 1000).toISOString();
const queued = (id: string, filed: number, harness = 'a', priority?: number) =>
  ({
    id,
    phase: 'pending',
    admission: 'queued',
    state: { harness, filedAt: at(filed), ...(priority !== undefined ? { priority } : {}) },
  }) satisfies AdmissionView;
const live = (id: string, phase: TaskPhase, harness = 'a') => ({ id, phase, state: { harness, filedAt: at(0) } }) satisfies AdmissionView;
const under = (ceiling: number, poolOf = ownPool) => ({ ceiling, poolOf });
/** `toAdmit` at `sec` seconds after `T0`, `T0` itself where not given. */
const toAdmit = (views: readonly AdmissionView[], rule: AdmissionRule, sec = 0) => toAdmitAt(views, rule, T0 + sec * 1000);
/** The ids `toAdmit` admits, in turn. */
const admittedIds = (views: readonly AdmissionView[], rule: AdmissionRule) => toAdmit(views, rule).admit;
const sharing = (harness: string | undefined) => (harness === 'b' ? 'a' : ownPool(harness));

describe('toAdmit and holdsSlot: which queued tasks a pass admits — per pool, by priority, filing and id, counted at once — and which views hold a slot', () => {
  test('holdsSlot: a session at work or quiescent, one starting, and one admitted and not yet started hold a slot; one waiting on a person, held, idle, restarting, between attempts, ending or settled none', () => {
    for (const phase of ['working', 'quiescent', 'starting', 'stopping'] as const) assert.equal(holdsSlot({ phase }), true, phase);
    assert.equal(holdsSlot({ phase: 'pending', admission: 'admitted' }), true);
    assert.equal(holdsSlot({ phase: 'pending', admission: 'queued' }), false);
    assert.equal(holdsSlot({ phase: 'pending' }), false);
    for (const phase of [
      'needs-human',
      'input-required',
      'idle',
      'restarting',
      'between-attempts',
      'ending',
      'succeeded',
      'failed',
      'stopped',
    ] as const)
      assert.equal(holdsSlot({ phase }), false, phase);
  });
  test('a task counts at what it runs under: one with none of its own at the defaults the rule holds now, one with its own at them whatever the defaults, a started attempt at what it recorded, and an attempt an older runtime started at its filing', () => {
    const room = { totalBytes: 16 * GI, availableBytes: 16 * GI, reservedBytes: 15 * GI };
    const rule: AdmissionRule = {
      ceiling: 5,
      poolOf: ownPool,
      machine: () => room,
      defaultsOf: () => ({ limits: { memory: '4Gi' }, requests: { memory: '2Gi' } }),
    };
    const waitOf = (view: AdmissionView, holders: AdmissionView[] = []) =>
      toAdmit([...holders, view], rule).waits.find((w) => w.id === view.id)?.wait;
    assert.deepEqual(waitOf(queued('bare', 1)), { for: 'memory', needBytes: 2 * GI, roomBytes: GI });
    const own = queued('own', 1);
    assert.deepEqual(waitOf({ ...own, state: { ...own.state, resources: { limits: { memory: '3Gi' } } } }), {
      for: 'memory',
      needBytes: 3 * GI,
      roomBytes: GI,
    });
    const started = (resources?: { limits: { memory: string } }) =>
      ({
        ...live('held', 'starting'),
        state: {
          harness: 'a',
          resources: { limits: { memory: '512Mi' } },
          attempts: [{ ended: null, ...(resources ? { resources } : {}) }],
        },
      }) satisfies AdmissionView;
    const small = { ...queued('small', 2), state: { ...queued('small', 2).state, resources: { limits: { memory: '256Mi' } } } };
    assert.deepEqual(waitOf(small, [started({ limits: { memory: '1Gi' } })]), { for: 'memory', needBytes: GI / 4, roomBytes: 0 });
    assert.equal(waitOf(small, [started()]), undefined, 'counted at its filed 512Mi: 768Mi of 1Gi');
  });
  test("toAdmit: a stopping holder's memory is not reserved again, as a working one's is not, and unlike a starting one's", () => {
    const room = { totalBytes: 16 * GI, availableBytes: 3 * GI, reservedBytes: 0 };
    const rule: AdmissionRule = { ceiling: 5, poolOf: ownPool, machine: () => room };
    const own = { resources: { limits: { memory: '2Gi' }, requests: { memory: '2Gi' } } };
    const holder = (phase: TaskPhase) =>
      ({ ...live('held', phase), state: { ...live('held', phase).state, ...own } }) satisfies AdmissionView;
    const waiter = { ...queued('next', 1), state: { ...queued('next', 1).state, ...own } };
    assert.deepEqual(admittedIds([holder('working'), waiter], rule), ['next']);
    assert.deepEqual(admittedIds([holder('stopping'), waiter], rule), ['next']);
    assert.deepEqual(admittedIds([holder('starting'), waiter], rule), []);
  });
  test('toAdmit: a harness that shares a pool counts against its ceiling, listed first so a pool by harness name alone reads two', () => {
    const views = [live('b-1', 'working', 'b'), live('a-1', 'working'), queued('a-2', 1), queued('b-2', 2, 'b')];
    assert.deepEqual(admittedIds(views, under(2, sharing)), []);
    assert.deepEqual(admittedIds(views, under(3, sharing)), ['a-2']);
    assert.deepEqual(admittedIds(views, under(2)), ['a-2', 'b-2'], 'each its own pool');
  });
  test('toAdmit: the ceiling is counted per pool, and a task with no harness counts in `default`', () => {
    const views = [
      live('x-1', 'working', 'x'),
      live('x-2', 'working', 'x'),
      live('k-1', 'working', 'k'),
      queued('a-1', 1),
      queued('x-3', 2, 'x'),
      queued('k-2', 3, 'k'),
      queued('k-3', 4, 'k'),
      queued('f-1', 5, 'f'),
    ];
    assert.deepEqual(admittedIds(views, under(2)), ['a-1', 'k-2', 'f-1']);
    const bare = (id: string, admission?: 'queued') =>
      ({
        id,
        phase: admission ? 'pending' : 'working',
        ...(admission ? { admission } : {}),
        state: {},
      }) satisfies AdmissionView;
    assert.deepEqual(admittedIds([bare('d-1'), bare('d-2', 'queued'), queued('def', 1, 'default')], under(1)), [], '`default` is full');
    assert.deepEqual(admittedIds([bare('d-1'), queued('a-1', 1)], under(1)), ['a-1']);
  });
  test('toAdmit: each task admitted is counted at once, a full pool admits nothing more, and it drains one for one', () => {
    const waiting = [queued('a-1', 1), queued('a-2', 2), queued('a-3', 3)];
    assert.deepEqual(admittedIds(waiting, under(2)), ['a-1', 'a-2']);
    const next = [{ ...waiting[0], admission: 'admitted' as const }, { ...waiting[1], admission: 'admitted' as const }, waiting[2]];
    assert.deepEqual(admittedIds(next, under(2)), [], 'the pass after: those two hold their slots');
    assert.deepEqual(admittedIds([next[0], next[2]], under(2)), ['a-3'], 'one ended: exactly one more');
  });
  test('toAdmit: a session blocked on a person holds no slot, and counts again once it works again', () => {
    assert.deepEqual(admittedIds([live('a-1', 'needs-human'), live('a-2', 'input-required'), queued('a-3', 1)], under(1)), ['a-3']);
    assert.deepEqual(admittedIds([live('a-1', 'working'), live('a-2', 'input-required'), queued('a-3', 1)], under(1)), []);
  });
  test('toAdmit: the higher priority first, then the earlier filing, then the lower id, each against the order it is given in', () => {
    assert.deepEqual(
      admittedIds([queued('first', 1, 'a', 0), queued('after', 9, 'a', 1)], under(1)),
      ['after'],
      'priority over the filing',
    );
    assert.deepEqual(admittedIds([queued('first', 1), queued('after', 9)], under(1)), ['first'], 'with none, filing order');
    assert.deepEqual(admittedIds([queued('low', 1, 'a', -1), queued('none', 2)], under(1)), ['none'], 'no priority is 0, above -1');
    assert.deepEqual(admittedIds([queued('a-a', 20), queued('a-b', 10)], under(1)), ['a-b'], 'the later id filed first');
    assert.deepEqual(admittedIds([queued('a-b', 5), queued('a-a', 5)], under(1)), ['a-a']);
    assert.deepEqual(admittedIds([queued('a-a', 5), queued('a-b', 5)], under(1)), ['a-a']);
    const garbled = { ...queued('a-a', 0), state: { harness: 'a', filedAt: 'garbage' } };
    assert.deepEqual(admittedIds([garbled, queued('a-b', 50)], under(1)), ['a-b'], 'a time that does not parse goes last');
  });
  test('toAdmit: no ceiling admits nothing, and a task admitted or not queued is never admitted again', () => {
    assert.deepEqual(admittedIds([queued('w', 1)], { poolOf: ownPool }), []);
    assert.deepEqual(
      admittedIds(
        [
          { ...queued('a-1', 1), admission: 'admitted' as const },
          { ...queued('a-2', 2), admission: undefined },
        ],
        under(5),
      ),
      [],
    );
  });
  test('toAdmit: a rule unschedulable admits nothing while it says so, and admits again once it does not, asked each time', () => {
    const waiting = [queued('a-1', 1), queued('a-2', 2)];
    let unschedulable = true;
    const rule = { ...under(2), unschedulable: () => unschedulable };
    assert.deepEqual(admittedIds(waiting, rule), [], 'unschedulable: nothing admitted, though the pool has room');
    unschedulable = false;
    assert.deepEqual(admittedIds(waiting, rule), ['a-1', 'a-2'], 'schedulable again: the same rule admits as a ceiling does');
  });
});

/**
 * The laws of a whole pass, which sum over its waiters: `contracts/admission.contract.ts` proves `admitOne`, what `admitting`
 * decides of each waiter, and the verifier proves no sum over an array without a loop's invariant in the code, which imports nothing
 * of it. Each law here is one design wrote of `admitting`, but `admittedInTurn`, held on every pass `passes` builds.
 */
const sumOf = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const admittedNeed = (pass: AdmissionPass, out: Admitted) =>
  sumOf(pass.waiting.filter((w) => out.admit.includes(w.id)).map((w) => w.needBytes));
const promised = (pass: AdmissionPass) => sumOf(pass.holders.map((h) => h.needBytes));
const unseen = (pass: AdmissionPass) => sumOf(pass.holders.filter((h) => !h.running).map((h) => h.needBytes));
const heldInPool = (pass: AdmissionPass, pool: string) => pass.holders.filter((h) => h.pool === pool).length;
const admittedIn = (pass: AdmissionPass, out: Admitted, pool: string, kept?: boolean) =>
  pass.waiting.filter((w) => w.pool === pool && out.admit.includes(w.id) && (kept === undefined || w.kept === kept)).length;
const inPoolAfter = (pass: AdmissionPass, out: Admitted, pool: string) => heldInPool(pass, pool) + admittedIn(pass, out, pool);
const keptHeldIn = (pass: AdmissionPass, pool: string) => pass.holders.filter((h) => h.pool === pool && h.kept).length;
/** The kept places of `pool` taken: by its kept holders first, then its kept waiters admitted, up to the places kept. */
const keptTakenAfter = (pass: AdmissionPass, out: Admitted, pool: string) =>
  Math.min(pass.kept.slots, keptHeldIn(pass, pool) + admittedIn(pass, out, pool, true));
const underCeilingBefore = (pass: AdmissionPass, pool: string) =>
  heldInPool(pass, pool) - Math.min(pass.kept.slots, keptHeldIn(pass, pool));
const underCeilingAfter = (pass: AdmissionPass, out: Admitted, pool: string) =>
  inPoolAfter(pass, out, pool) - keptTakenAfter(pass, out, pool);
/** The kept memory still free once the kept holders' needs are counted against it. */
const keptFreeBefore = (pass: AdmissionPass) =>
  Math.max(0, pass.kept.bytes - sumOf(pass.holders.filter((h) => h.kept).map((h) => h.needBytes)));
/** What the floor still keeps off the available memory: less what is used outside the slice, or all of it with no slice read. */
const floorKept = (m: MachineMemory) =>
  m.slice === undefined ? m.reservedBytes : Math.max(0, m.reservedBytes - Math.max(0, m.totalBytes - m.availableBytes - m.slice.usedBytes));
const roomAfter = (pass: AdmissionPass, m: MachineMemory, out: Admitted) => roomOf(m, pass.holders) - admittedNeed(pass, out);
/**
 * The most any room could give a waiter once every holder ended: the room before the pass and their needs, within the machine's total
 * less the floor and the slice's ceiling.
 */
const mostRoom = (pass: AdmissionPass, m: MachineMemory) =>
  Math.min(roomOf(m, pass.holders) + promised(pass), m.totalBytes - m.reservedBytes, m.slice?.maxBytes ?? Infinity);
/**
 * The memory held for a waiter by the waiters before it of a higher priority that waited for memory, each a need some room could give,
 * less what the holders of a higher priority than its own give back as they end.
 */
const heldAhead = (pass: AdmissionPass, out: Admitted, id: string) => {
  const at = pass.waiting.findIndex((w) => w.id === id);
  const m = pass.machine;
  if (m === null) return 0;
  const me = pass.waiting[at];
  const back = sumOf(pass.holders.filter((h) => h.ends && !h.kept && h.priority > (me?.priority ?? 0)).map((h) => h.needBytes));
  const held = sumOf(
    pass.waiting
      .slice(0, at)
      .filter((w) => waitOf(out, w.id)?.for === 'memory' && w.needBytes <= mostRoom(pass, m) && w.priority > (me?.priority ?? 0))
      .map((w) => w.needBytes),
  );
  return Math.max(0, held - back);
};
/** The memory held ahead that the waiter `id` must leave: none for a small need. */
const aheadOf = (pass: AdmissionPass, out: Admitted, id: string) =>
  (pass.waiting.find((w) => w.id === id)?.needBytes ?? 0) <= SMALL_NEED_BYTES ? 0 : heldAhead(pass, out, id);
/** What the pass admitted before the waiter `id`, in bytes. */
const admittedBefore = (pass: AdmissionPass, out: Admitted, id: string) =>
  sumOf(
    pass.waiting
      .slice(
        0,
        pass.waiting.findIndex((w) => w.id === id),
      )
      .filter((w) => out.admit.includes(w.id))
      .map((w) => w.needBytes),
  );
/** The kept memory still free when the pass came to the waiter `id`: what the kept waiters admitted before it need is off it too. */
const keptFreeAt = (pass: AdmissionPass, out: Admitted, id: string) =>
  Math.max(0, keptFreeBefore(pass) - admittedBefore({ ...pass, waiting: pass.waiting.filter((w) => w.kept || w.id === id) }, out, id));
const waitOf = (out: Admitted, id: string) => out.waits.find((x) => x.id === id)?.wait satisfies AdmissionWait | undefined;

/** The ceiling of a pool in a pass: its own where the pass names one (null for none), else the pass's. */
const ceilingOf = (pass: AdmissionPass, pool: string) =>
  Object.hasOwn(pass.ceilings, pool) ? (pass.ceilings[pool] ?? null) : pass.ceiling;

/** Each law of a whole pass, by design's name: true where the pass keeps it. */
const PASS_LAWS: Record<string, (pass: AdmissionPass, out: Admitted) => boolean> = {
  eachWaiterAnsweredOnce: (pass, out) =>
    out.admit.length + out.waits.length === pass.waiting.length &&
    pass.waiting.every((w) => out.admit.includes(w.id) !== out.waits.some((x) => x.id === w.id)),
  admittedInTurn: (pass, out) =>
    out.admit.join(',') ===
    pass.waiting
      .filter((w) => out.admit.includes(w.id))
      .map((w) => w.id)
      .join(','),
  ceilingKept: (pass, out) =>
    pass.waiting.every((w) => {
      const ceiling = ceilingOf(pass, w.pool);
      return (
        ceiling === null ||
        (underCeilingAfter(pass, out, w.pool) <= Math.max(ceiling, underCeilingBefore(pass, w.pool)) &&
          admittedIn(pass, out, w.pool, false) <= Math.max(0, ceiling - underCeilingBefore(pass, w.pool)) &&
          inPoolAfter(pass, out, w.pool) <= Math.max(underCeilingBefore(pass, w.pool), ceiling) + pass.kept.slots)
      );
    }),
  noCeilingNoSlotWait: (pass, out) => pass.waiting.every((w) => ceilingOf(pass, w.pool) !== null || waitOf(out, w.id)?.for !== 'slot'),
  workLeavesTheKeptMemory: (pass, out) =>
    pass.waiting.every((w) => {
      if (pass.machine === null || w.kept || w.lent || w.needBytes === 0 || !out.admit.includes(w.id)) return true;
      const left = roomOf(pass.machine, pass.holders) - admittedBefore(pass, out, w.id);
      return w.needBytes <= left - keptFreeAt(pass, out, w.id);
    }),
  requestsFitTheMachine: (pass, out) =>
    pass.machine === null || admittedNeed(pass, out) <= Math.max(0, pass.machine.totalBytes - pass.machine.reservedBytes - promised(pass)),
  availableCoversTheNewcomers: (pass, out) =>
    pass.machine === null || admittedNeed(pass, out) <= Math.max(0, pass.machine.availableBytes - floorKept(pass.machine) - unseen(pass)),
  theSliceHoldsWhatIsAdmitted: (pass, out) => {
    const slice = pass.machine?.slice;
    return (
      slice === undefined ||
      (admittedNeed(pass, out) <= Math.max(0, slice.maxBytes - promised(pass)) &&
        admittedNeed(pass, out) <= Math.max(0, slice.maxBytes - slice.usedBytes - unseen(pass)))
    );
  },
  theTurnsAheadKeepTheirMemory: (pass, out) =>
    pass.machine === null ||
    pass.waiting.every((w) => {
      if (!out.admit.includes(w.id) || w.needBytes === 0) return true;
      const ahead = aheadOf(pass, out, w.id);
      return ahead === 0 || w.needBytes + ahead <= roomOf(pass.machine as MachineMemory, pass.holders) - admittedBefore(pass, out, w.id);
    }),
  slotWaitMeansAFullPool: (pass, out) =>
    pass.waiting.every((w) => {
      const wait = waitOf(out, w.id);
      return (
        wait?.for !== 'slot' ||
        (wait.pool === w.pool &&
          wait.ceiling === ceilingOf(pass, w.pool) &&
          underCeilingAfter(pass, out, w.pool) >= wait.ceiling &&
          (!w.kept || keptTakenAfter(pass, out, w.pool) >= pass.kept.slots))
      );
    }),
  memoryWaitMeansItDidNotFit: (pass, out) =>
    pass.waiting.every((w) => {
      const wait = waitOf(out, w.id);
      if (wait?.for !== 'memory') return true;
      if (pass.machine === null) return false;
      const left = roomAfter(pass, pass.machine, out) - (wait.keptBytes ?? 0) - aheadOf(pass, out, w.id);
      return (
        (wait.keptBytes === undefined || (!w.kept && !w.lent && wait.keptBytes > 0)) &&
        wait.needBytes === w.needBytes &&
        w.needBytes > left &&
        wait.roomBytes >= Math.max(0, left) &&
        wait.roomBytes < wait.needBytes &&
        Number.isInteger(wait.roomBytes)
      );
    }),
  unreadMachineAdmitsByTheCeilingAlone: (pass, out) => pass.machine !== null || out.waits.every((x) => x.wait.for === 'slot'),
  stopsAtTheFloorOfAvailableOverTheLimit: (pass, out) => {
    const m = pass.machine;
    const first = pass.waiting[0];
    if (m === null || first === undefined || pass.holders.length > 0 || pass.kept.bytes > 0) return true;
    const need = first.needBytes;
    const alike = pass.waiting.every((w) => w.needBytes === need && w.pool === first.pool && w.priority === first.priority);
    if (m.slice !== undefined || !alike || need <= 0 || pass.ceiling < pass.waiting.length || m.totalBytes < m.availableBytes) return true;
    return out.admit.length === Math.min(pass.waiting.length, Math.floor(Math.max(0, m.availableBytes - m.reservedBytes) / need));
  },
};

/** No room kept. */
const NO_KEPT = { slots: 0, bytes: 0 };

/** A generator of whole numbers from a seed (mulberry32): the same passes on every run. */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return (below: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
};

/** The unit the passes count memory in: half the small bound, so a need of 1 or 2 is small and one of 3 or 5 is not. */
const UNIT = SMALL_NEED_BYTES / 2;

/**
 * Passes over two pools and a few needs, on a machine read or not: `count` of every shape, and as many of the shape
 * `stopsAtTheFloorOfAvailableOverTheLimit` speaks of (nothing held, alike waiters under a ceiling that leaves the memory to decide).
 */
const passes = (seed: number, count: number) => {
  const n = seeded(seed);
  const NEEDS = [0, 1, 2, 3, 4, 5].map((units) => units * UNIT);
  const POOLS = ['a', 'b'];
  const machine = () => {
    const total = n(16);
    const base = { totalBytes: total * UNIT, availableBytes: n(total + 3) * UNIT, reservedBytes: n(4) * UNIT };
    if (n(3) !== 0) return base satisfies MachineMemory;
    const max = n(total + 2);
    return { ...base, slice: { maxBytes: max * UNIT, usedBytes: n(max + 2) * UNIT } } satisfies MachineMemory;
  };
  const pick = <T>(xs: readonly T[]) => xs[n(xs.length)] satisfies T;
  const out: AdmissionPass[] = [];
  for (let i = 0; i < count; i++) {
    const holders: Holder[] = Array.from({ length: n(4) }, () => ({
      pool: pick(POOLS),
      needBytes: pick(NEEDS),
      running: n(2) === 0,
      kept: n(3) === 0,
      priority: n(4),
      ends: n(4) !== 0,
    }));
    const waiting: Waiter[] = Array.from({ length: n(6) }, (_, k) => ({
      id: `w${k}`,
      pool: pick(POOLS),
      needBytes: pick(NEEDS),
      kept: n(3) === 0,
      lent: n(3) === 0,
      priority: n(4),
    }));
    const kept = n(3) === 0 ? NO_KEPT : { slots: n(3), bytes: n(5) * UNIT };
    const ceilings = n(3) === 0 ? { [pick(POOLS)]: n(2) === 0 ? null : 1 + n(3) } : {};
    out.push({ ceiling: 1 + n(3), ceilings, kept, machine: n(4) === 0 ? null : machine(), holders, waiting });
    const need = (1 + n(4)) * UNIT;
    const pool = pick(POOLS);
    const alike: Waiter[] = Array.from({ length: n(6) }, (_, k) => ({
      id: `w${k}`,
      pool,
      needBytes: need,
      kept: false,
      lent: false,
      priority: 0,
    }));
    const m = machine();
    out.push({
      ceiling: alike.length + n(2) + 1,
      ceilings: {},
      kept: NO_KEPT,
      machine: { ...m, availableBytes: Math.min(m.availableBytes, m.totalBytes) },
      holders: [],
      waiting: alike,
    });
  }
  return out satisfies AdmissionPass[];
};

describe("admitting, the whole pass: each law design wrote of it, and the order it admits in, holds on 4000 passes from a seed, `admitOne`'s laws being proved by the contract", () => {
  let all!: AdmissionPass[];
  beforeAll(() => {
    all = passes(20261113, 2000);
  });
  for (const [law, holds] of Object.entries(PASS_LAWS)) {
    test(law, () => {
      const broken = all.find((pass) => !holds(pass, admitting(pass)));
      assert.equal(broken, undefined, `${law} is broken on ${JSON.stringify(broken)}`);
    });
  }
  test('the passes reach every answer: an admission, a slot wait and a memory wait, on a machine read and not', () => {
    const answers = all.map(admitting);
    assert.ok(answers.some((o) => o.admit.length > 0));
    assert.ok(answers.some((o) => o.waits.some((x) => x.wait.for === 'slot')));
    assert.ok(
      all.some((p, i) => p.waiting.some((w) => ceilingOf(p, w.pool) === null && answers[i]?.admit.includes(w.id))),
      'a pool with no ceiling admits',
    );
    assert.ok(answers.some((o) => o.waits.some((x) => x.wait.for === 'memory')));
    assert.ok(
      all.some((p, i) =>
        p.waiting.some(
          (w) =>
            aheadOf(p, answers[i] ?? { admit: [], waits: [] }, w.id) > 0 &&
            waitOf(answers[i] ?? { admit: [], waits: [] }, w.id)?.for === 'memory',
        ),
      ),
      'a wait that memory held for a higher waiter ahead caused',
    );
    assert.ok(
      all.some((p, i) => p.machine?.slice !== undefined && answers[i]?.waits.some((x) => x.wait.for === 'memory')),
      'a wait on a machine with a slice',
    );
    assert.ok(
      all.some((p, i) =>
        p.waiting.some(
          (w) => w.needBytes > 0 && aheadOf(p, answers[i] ?? { admit: [], waits: [] }, w.id) > 0 && answers[i]?.admit.includes(w.id),
        ),
      ),
      'a waiter admitted beside memory held ahead',
    );
    assert.ok(
      all.some((p, i) =>
        p.waiting.some((w) => {
          const out = answers[i] ?? { admit: [], waits: [] };
          if (p.machine === null || w.needBytes === 0 || !out.admit.includes(w.id)) return false;
          const ahead = heldAhead(p, out, w.id);
          return ahead > 0 && w.needBytes + ahead > roomOf(p.machine, p.holders) - admittedBefore(p, out, w.id);
        }),
      ),
      'a small need admitted into memory held ahead',
    );
    assert.ok(
      all.some((p, i) =>
        p.waiting.some((w) => ceilingOf(p, w.pool) === null && waitOf(answers[i] ?? { admit: [], waits: [] }, w.id)?.for === 'memory'),
      ),
      'a pool with no ceiling reaches a memory wait',
    );
    assert.ok(answers.some((o) => o.waits.some((x) => x.wait.for === 'memory' && x.wait.keptBytes !== undefined)));
    assert.ok(all.some((p, i) => p.kept.slots > 0 && p.waiting.some((w) => w.kept && answers[i]?.admit.includes(w.id))));
    assert.ok(
      all.some((p, i) =>
        p.waiting.some(
          (w) =>
            p.machine !== null &&
            w.lent &&
            !w.kept &&
            answers[i]?.admit.includes(w.id) &&
            w.needBytes > roomOf(p.machine, p.holders) - admittedBefore(p, answers[i], w.id) - keptFreeAt(p, answers[i], w.id),
        ),
      ),
      'a lent waiter started in the kept memory',
    );
    assert.ok(all.some((p, i) => p.machine === null && (answers[i]?.admit.length ?? 0) > 0));
    const floorCases = all.filter(
      (p) =>
        p.holders.length === 0 &&
        p.machine !== null &&
        p.waiting.length > 1 &&
        p.waiting.every((w) => w.pool === p.waiting[0]?.pool && w.needBytes === p.waiting[0]?.needBytes && w.needBytes > 0) &&
        p.ceiling >= p.waiting.length,
    );
    assert.ok(
      floorCases.some((p) => {
        const k = admitting(p).admit.length;
        return k > 0 && k < p.waiting.length;
      }),
      'a floor below the waiters',
    );
  });
});

describe('a slice bounds admission, and a check that waits for memory keeps its place: three 3Gi checks at priority 2 on a slice with 7Gi left admit two, the third waits, a newer 1Gi session at priority 1 takes the 1Gi the checks at work leave, and the next session waits behind the third', () => {
  let b!: { engine: import('../src/index.ts').EngineShape; sessions: Map<string, Sighting>; journal: AsyncJournal };
  const machine = { totalBytes: 16 * GI, availableBytes: 16 * GI, slice: { maxBytes: 8 * GI, usedBytes: GI } };
  beforeAll(async () => {
    const t = teardowns();
    b = machineBoard('1Gi', machine);
    for (const [i, id] of ['check-1', 'check-2', 'check-3'].entries()) await fileLimited(b.journal, id, i + 1, 'checks', '3Gi', 2);
    await fileLimited(b.journal, 'session', 4, 'a', '1Gi', 1);
    await fileLimited(b.journal, 'session-2', 5, 'a', '1Gi', 1);
    return t.end;
  });
  const s = story(test);
  s.test('one pass admits two checks: the slice, not the machine, leaves room for no third', async () => {
    const pass = await Effect.runPromise(b.engine.tick());
    assert.equal(pass.views.find((v) => v.id === 'check-1')?.admission, 'admitted');
    assert.equal(pass.views.find((v) => v.id === 'check-2')?.admission, 'admitted');
    assert.deepEqual(pass.views.find((v) => v.id === 'check-3')?.waits, { for: 'memory', needBytes: 3 * GI, roomBytes: GI });
  });
  s.test('the newer session waits behind the third on that pass: no check is at work yet to give memory back', async () => {
    const view = await Effect.runPromise(b.engine.view('session'));
    assert.equal(view.admission, 'queued');
    assert.deepEqual(view.waits, { for: 'memory', needBytes: GI, roomBytes: 0 });
  });
  s.test('the two checks start, and the newer session takes the 1Gi free: the third check has its 3Gi once one of them ends', async () => {
    const pass = await Effect.runPromise(b.engine.tick());
    assert.deepEqual(started(b.sessions), [nameFor('check-1', 1), nameFor('check-2', 1)]);
    assert.equal(pass.views.find((v) => v.id === 'check-3')?.admission, 'queued');
    assert.equal(pass.views.find((v) => v.id === 'session')?.admission, 'admitted');
    assert.equal(pass.views.find((v) => v.id === 'session-2')?.admission, 'queued');
  });
  s.test('the first check ends: the third is admitted on that pass, before the next session, which waits for what is left', async () => {
    b.sessions.set(nameFor('check-1', 1), { ...b.sessions.get(nameFor('check-1', 1))!, state: 'completed' });
    machine.slice = { maxBytes: 8 * GI, usedBytes: 4 * GI };
    const pass = await Effect.runPromise(b.engine.tick());
    assert.equal(pass.views.find((v) => v.id === 'check-3')?.admission, 'admitted');
    assert.equal(pass.views.find((v) => v.id === 'session-2')?.admission, 'queued');
  });
  s.test('the third check starts and the second ends: room is left beside the third, and the next session is admitted', async () => {
    machine.slice = { maxBytes: 8 * GI, usedBytes: 5 * GI };
    const started3 = await Effect.runPromise(b.engine.tick());
    assert.equal(
      started3.views.find((v) => v.id === 'session-2')?.admission,
      'queued',
      'the third check is not yet in what the slice shows',
    );
    b.sessions.set(nameFor('check-2', 1), { ...b.sessions.get(nameFor('check-2', 1))!, state: 'completed' });
    machine.slice = { maxBytes: 8 * GI, usedBytes: 2 * GI };
    const pass = await Effect.runPromise(b.engine.tick());
    assert.equal(pass.views.find((v) => v.id === 'session-2')?.admission, 'admitted');
  });
});

describe('admitting and roomOf: the rows a person reads the whole pass by', () => {
  const machine = (totalBytes: number, availableBytes: number, reservedBytes: number) =>
    ({
      totalBytes,
      availableBytes,
      reservedBytes,
    }) satisfies MachineMemory;
  test('roomOf: the lesser of the total less the floor and every holder, and the available less the floor and the unseen', () => {
    const holders: Holder[] = [
      { pool: 'a', needBytes: 3, running: true, kept: false, priority: 0, ends: true },
      { pool: 'b', needBytes: 2, running: false, kept: false, priority: 0, ends: true },
    ];
    assert.equal(roomOf(machine(16, 11, 1), holders), Math.min(16 - 1 - 5, 11 - 1 - 2));
    assert.equal(roomOf(machine(16, 4, 1), holders), 4 - 1 - 2, 'the available memory the lesser');
    assert.equal(roomOf(machine(6, 11, 1), holders), 6 - 1 - 5, 'the promised the lesser');
    assert.equal(roomOf(machine(2, 2, 1), holders), 2 - 1 - 5, 'below nothing where the machine is already past it');
    assert.equal(roomOf(machine(16, 11, 1), []), 10);
  });
  test('roomOf: a slice smaller than the machine gives its own room, its ceiling less the requests and less its working set and the unseen, no floor off it', () => {
    const holders: Holder[] = [{ pool: 'a', needBytes: 3, running: false, kept: false, priority: 0, ends: true }];
    assert.equal(roomOf({ ...machine(16, 16, 1), slice: { maxBytes: 8, usedBytes: 2 } }, holders), Math.min(15 - 3, 8 - 3, 8 - 2 - 3));
    assert.equal(roomOf({ ...machine(16, 16, 1), slice: { maxBytes: 8, usedBytes: 0 } }, holders), 5);
    assert.equal(
      roomOf({ ...machine(16, 16, 1), slice: { maxBytes: 99, usedBytes: 0 } }, holders),
      12,
      'a slice larger than the machine changes nothing',
    );
  });
  test("roomOf: what the daemon and the machine use already fills the floor, so it is kept off the available memory once: a server's reading", () => {
    const MI = 2 ** 20;
    const server = { ...machine(15608 * MI, 9011 * MI, 3072 * MI), slice: { maxBytes: 12536 * MI, usedBytes: 1300 * MI } };
    const implement = { pool: 'a', needBytes: 4096 * MI, running: true, kept: false, priority: 1, ends: true };
    const programs = { pool: 'program', needBytes: 2048 * MI, running: true, kept: false, priority: 0, ends: false };
    assert.equal(roomOf(server, [implement, programs]), (15608 - 3072 - 6144) * MI, '5297Mi are used outside the slice: no floor is left');
    const quiet = { ...server, availableBytes: 13308 * MI };
    assert.equal(roomOf(quiet, []), (13308 - 3072 + 1000) * MI, '1000Mi used outside it: the rest of the floor is kept');
    const { slice: _slice, ...bare } = server;
    assert.equal(roomOf(bare, [implement, programs]), (9011 - 3072) * MI, 'with no slice read, the whole floor');
  });
  test('a waiter that waits for memory holds its need against a lower priority and no other: a smaller one of its own priority passes, one of a lower priority waits, and a need no room could give holds nothing', () => {
    const base = { ceiling: 9, ceilings: {}, kept: NO_KEPT, holders: [] };
    const w = (id: string, gi: number, priority: number) => ({ id, pool: 'a', needBytes: gi * GI, kept: false, lent: false, priority });
    const running: Holder[] = [{ pool: 'a', needBytes: 2 * GI, running: true, kept: false, priority: 0, ends: true }];
    const held = admitting({
      ...base,
      holders: running,
      machine: machine(16 * GI, 4 * GI, GI),
      waiting: [w('check', 5, 2), w('same', 2, 2), w('lower', 2, 1)],
    });
    assert.deepEqual(held.admit, ['same']);
    assert.deepEqual(held.waits[1], { id: 'lower', wait: { for: 'memory', needBytes: 2 * GI, roomBytes: 0 } });
    const never = admitting({
      ...base,
      holders: running,
      machine: machine(16 * GI, 4 * GI, GI),
      waiting: [w('huge', 20, 2), w('lower', 2, 1)],
    });
    assert.deepEqual(never.admit, ['lower']);
    const idle = admitting({ ...base, machine: machine(16 * GI, 4 * GI, GI), waiting: [w('check', 5, 2), w('lower', 2, 1)] });
    assert.deepEqual(idle.admit, ['lower'], 'with nothing running to end, memory the runtime does not hold is not waited for');
    const sliced = admitting({
      ...base,
      machine: { ...machine(16 * GI, 16 * GI, GI), slice: { maxBytes: 4 * GI, usedBytes: 0 } },
      waiting: [w('huge', 5, 2), w('lower', 2, 1)],
    });
    assert.deepEqual(sliced.admit, ['lower']);
  });
  test("a waiter of a lower priority takes the room free now where the need ahead still fits once the holders above it end, and no more; a long-lived or a kept holder's memory is not counted on", () => {
    const w = (id: string, gi: number, priority: number) => ({ id, pool: 'a', needBytes: gi * GI, kept: false, lent: false, priority });
    const check: Holder = { pool: 'b', needBytes: 4 * GI, running: true, kept: false, priority: 2, ends: true };
    const beside = (holder: Holder, lower: readonly number[]) =>
      admitting({
        ceiling: 9,
        ceilings: {},
        kept: NO_KEPT,
        machine: machine(8 * GI, 8 * GI, GI),
        holders: [holder],
        waiting: [w('check', 4, 2), ...lower.map((need, i) => w(`lower-${i}`, need, 1))],
      }).admit;
    assert.deepEqual(beside(check, [2]), ['lower-0'], '3 are free and 4 come back: the 4 the check needs still fit beside 2');
    assert.deepEqual(beside(check, [2, 2]), ['lower-0'], '1 is free then, and a second needs 2');
    assert.deepEqual(beside({ ...check, priority: 1 }, [2]), [], "a holder of the waiter's own priority gives it nothing to count on");
    assert.deepEqual(beside({ ...check, ends: false }, [2]), []);
    assert.deepEqual(beside({ ...check, kept: true }, [2]), []);
  });
  describe('a small need behind a waiter of 4Gi and a higher priority', () => {
    const w = (id: string, needBytes: number, priority: number, pool = 'a') =>
      ({ id, pool, needBytes, kept: false, lent: false, priority }) satisfies Waiter;
    const holder = (needBytes: number, pool = 'a') =>
      ({ pool, needBytes, running: true, kept: false, priority: 1, ends: true }) satisfies Holder;
    const pass = (free: number, holders: readonly Holder[], waiting: readonly Waiter[]) =>
      admitting({ ceiling: 4, ceilings: {}, kept: NO_KEPT, machine: machine(16 * GI, free, 0), holders, waiting });
    const big = w('big', 4 * GI, 2);
    const free = 3277 * MI;
    test('with 3.2Gi free, one of 64Mi is admitted, and one a byte over the bound still waits, told nothing is free to it', () => {
      const out = pass(free, [holder(2 * GI)], [big, w('tiny', 64 * MI, 1), w('over', 64 * MI + 1, 1)]);
      assert.deepEqual(out, {
        admit: ['tiny'],
        waits: [
          { id: 'big', wait: { for: 'memory', needBytes: 4 * GI, roomBytes: free } },
          { id: 'over', wait: { for: 'memory', needBytes: 64 * MI + 1, roomBytes: 0 } },
        ],
      });
    });
    test('one that does not fit the room free now waits, told that room', () => {
      const out = pass(40 * MI, [holder(8 * GI)], [big, w('tiny', 64 * MI, 1)]);
      assert.deepEqual(out.waits[1], { id: 'tiny', wait: { for: 'memory', needBytes: 64 * MI, roomBytes: 40 * MI } });
    });
    test('a stream of them, as many as their pool takes at work on every pass, never keeps the 4Gi out once its room is back', () => {
      const tiny = [0, 1, 2, 3].map((k) => w(`tiny-${k}`, 64 * MI, 1, 'short'));
      const bigGoesAt = (ends: number) => {
        let atWork: Holder[] = [];
        for (let k = 0; k < 20; k++) {
          const build = k < ends ? [holder(2 * GI)] : [];
          const used = sumOf([...build, ...atWork].map((h) => h.needBytes));
          const out = pass(free + 2 * GI - used, [...build, ...atWork], [big, ...tiny]);
          if (out.admit.includes('big')) return k;
          const room = 4 - atWork.length;
          assert.equal(out.admit.length, room, 'the stream runs on beside the wait, to its ceiling');
          atWork = [...atWork.slice(room === 0 ? 1 : 0), ...out.admit.map(() => holder(64 * MI, 'short'))];
        }
        return undefined;
      };
      assert.deepEqual([1, 6, 11].map(bigGoesAt), [1, 6, 11], 'admitted on the pass that finds the room back, the stream still at work');
    });
  });
  test('a waiter that does not fit is passed by a smaller one behind it, and a need of nothing always fits', () => {
    const out = admitting({
      ceiling: 5,
      ceilings: {},
      kept: NO_KEPT,
      machine: machine(16, 4, 1),
      holders: [],
      waiting: [
        { id: 'big', pool: 'a', needBytes: 5, kept: false, lent: false, priority: 0 },
        { id: 'small', pool: 'a', needBytes: 2, kept: false, lent: false, priority: 0 },
        { id: 'next', pool: 'a', needBytes: 2, kept: false, lent: false, priority: 0 },
        { id: 'none', pool: 'a', needBytes: 0, kept: false, lent: false, priority: 0 },
      ],
    });
    assert.deepEqual(out.admit, ['small', 'none']);
    assert.deepEqual(out.waits, [
      { id: 'big', wait: { for: 'memory', needBytes: 5, roomBytes: 3 } },
      { id: 'next', wait: { for: 'memory', needBytes: 2, roomBytes: 1 } },
    ]);
  });
  test('a full pool says slot before memory, and the room told is never below nothing', () => {
    const out = admitting({
      ceiling: 1,
      ceilings: {},
      kept: NO_KEPT,
      machine: machine(4, 4, 1),
      holders: [{ pool: 'a', needBytes: 6, running: true, kept: false, priority: 0, ends: true }],
      waiting: [
        { id: 'a-1', pool: 'a', needBytes: 1, kept: false, lent: false, priority: 0 },
        { id: 'b-1', pool: 'b', needBytes: 1, kept: false, lent: false, priority: 0 },
      ],
    });
    assert.deepEqual(out.admit, []);
    assert.deepEqual(out.waits, [
      { id: 'a-1', wait: { for: 'slot', pool: 'a', ceiling: 1 } },
      { id: 'b-1', wait: { for: 'memory', needBytes: 1, roomBytes: 0 } },
    ]);
  });
});

describe("toAdmit with room kept for a person's turn: places beyond the ceiling and memory within the room, kept by admission alone", () => {
  const PERSON = 1000;
  const working = (id: string, priority?: number, resources?: { requests: { memory: string } }) =>
    ({
      id,
      phase: 'working',
      state: { harness: 'a', filedAt: at(0), ...(priority !== undefined ? { priority } : {}), ...(resources ? { resources } : {}) },
    }) satisfies AdmissionView;
  const asking = (id: string, filed: number, priority?: number, memory?: string) => {
    const v = queued(id, filed, 'a', priority);
    return { ...v, state: { ...v.state, ...(memory ? { resources: { requests: { memory } } } : {}) } } satisfies AdmissionView;
  };
  const keeping = (ceiling: number, slots: number, bytes = 0, machine?: MachineMemory) =>
    ({
      ceiling,
      poolOf: ownPool,
      kept: () => ({ priority: PERSON, slots, bytes }),
      ...(machine ? { machine: () => machine } : {}),
    }) satisfies AdmissionRule;
  test("a person's turn takes the kept place beyond a full ceiling; the work behind it waits for a slot", () => {
    const out = toAdmit([working('w'), asking('work', 1), asking('person', 2, PERSON)], keeping(1, 1));
    assert.deepEqual(out.admit, ['person']);
    assert.deepEqual(out.waits, [{ id: 'work', wait: { for: 'slot', pool: 'a', ceiling: 1 } }]);
  });
  test("the work keeps its full count while a person's turn runs in the kept place", () => {
    assert.deepEqual(toAdmit([working('p', PERSON), working('w'), asking('work', 1)], keeping(2, 1)).admit, ['work']);
  });
  test("a second person's turn, the kept place taken, waits for a slot but goes ahead of work filed before it", () => {
    const views = [working('p', PERSON), asking('work', 1), asking('second', 2, PERSON)];
    const full = toAdmit([...views, working('w')], keeping(1, 1));
    assert.deepEqual(full.admit, []);
    assert.deepEqual(
      full.waits.map((w) => w.id),
      ['second', 'work'],
      'in turn: the person first',
    );
    assert.deepEqual(toAdmit(views, keeping(1, 1)).admit, ['second'], 'a place under the ceiling free: the person takes it first');
  });
  test("the kept memory is withheld from the work and given to a person's turn", () => {
    const machine = { totalBytes: 64 * GI, availableBytes: 5 * GI, reservedBytes: GI };
    const rule = keeping(5, 1, 2.5 * GI, machine);
    const work = toAdmit([asking('work', 1, undefined, '2Gi')], rule);
    assert.deepEqual(work.waits, [{ id: 'work', wait: { for: 'memory', needBytes: 2 * GI, roomBytes: 1.5 * GI, keptBytes: 2.5 * GI } }]);
    assert.deepEqual(toAdmit([asking('person', 1, PERSON, '2Gi')], rule).admit, ['person']);
  });
  test("a person's turn at work uses the kept memory up first, so the work sees the whole room left", () => {
    const machine = { totalBytes: 64 * GI, availableBytes: 7.5 * GI, reservedBytes: GI };
    const views = [working('p', PERSON, { requests: { memory: '2560Mi' } }), asking('work', 1, undefined, '2Gi')];
    assert.deepEqual(toAdmit(views, keeping(5, 1, 2.5 * GI, machine)).admit, ['work']);
  });
  test("the machine's memory all promised to sessions at work and every place free: a person's answer starts on the next pass from the kept room, and the work still waits", () => {
    const machine = { totalBytes: 16 * GI, availableBytes: 16 * GI, reservedBytes: 2 * GI };
    const busy = [1, 2, 3].map((k) => working(`w${k}`, 0, { requests: { memory: '3584Mi' } }));
    const answered = {
      ...asking('intake', 0, 0, '2Gi'),
      state: { ...asking('intake', 0, 0, '2Gi').state, inputs: [{ priority: PERSON }] },
    } satisfies AdmissionView;
    const out = toAdmit([...busy, asking('build', 1, 1, '2Gi'), answered], keeping(6, 1, 2.5 * GI, machine));
    assert.deepEqual(out.admit, ['intake']);
    assert.equal(out.waits.find((w) => w.id === 'build')?.wait.for, 'memory');
  });
  test("an answered turn goes at its answer's priority: filed at 0 and answered at a person's, it is admitted before work filed earlier at 1", () => {
    const answered = { ...queued('held', 5), state: { ...queued('held', 5).state, inputs: [{}, { priority: PERSON }] } };
    assert.deepEqual(toAdmit([answered, queued('work', 1, 'a', 1)], under(1)).admit, ['held']);
    const plain = { ...queued('held', 5), state: { ...queued('held', 5).state, inputs: [{ priority: PERSON }, {}] } };
    assert.deepEqual(toAdmit([plain, queued('work', 1, 'a', 1)], under(1)).admit, ['work'], 'its last answer gave none: its filing');
  });
  test('unschedulable for one pool: its tasks wait for that and hold no memory, and the other pool is judged as ever, each asked once', () => {
    const asked: string[] = [];
    const machine = { totalBytes: 8 * GI, availableBytes: 8 * GI, reservedBytes: GI };
    const views = [asking('held', 1, PERSON, '7Gi'), asking('held-too', 2, PERSON, '7Gi')].concat(
      ['own', 'own-late'].map((id, k) => ({
        ...asking(id, 3 + k, 0, '4Gi'),
        state: { ...asking(id, 3 + k, 0, '4Gi').state, harness: 'b' },
      })),
    );
    const pass = toAdmit(views, {
      ...under(5),
      machine: () => machine,
      unschedulable: (pool) => {
        asked.push(pool);
        return pool === 'a';
      },
    });
    assert.deepEqual(pass, {
      admit: ['own'],
      waits: [
        { id: 'held', wait: { for: 'unschedulable' } },
        { id: 'held-too', wait: { for: 'unschedulable' } },
        { id: 'own-late', wait: { for: 'memory', needBytes: 4 * GI, roomBytes: 3 * GI } },
      ],
    });
    assert.deepEqual(asked, ['a', 'b']);
  });
  test('an engine unschedulable says so of every queued task, and with no ceiling it still says nothing', () => {
    const views = [queued('a-1', 1), queued('a-2', 2), working('w')];
    const paused = toAdmit(views, { ...under(5), unschedulable: () => true });
    assert.deepEqual(paused, {
      admit: [],
      waits: [
        { id: 'a-1', wait: { for: 'unschedulable' } },
        { id: 'a-2', wait: { for: 'unschedulable' } },
      ],
    });
    assert.deepEqual(toAdmit(views, { poolOf: ownPool, unschedulable: () => true }), { admit: [], waits: [] });
  });
  describe('the kept memory lent to a pool: its tasks start there, in no kept place, and no other work does', () => {
    const inPool = (view: AdmissionView, harness: string) => ({ ...view, state: { ...view.state, harness } }) satisfies AdmissionView;
    const lending = (slots: number, availableBytes: number) => {
      const machine = { totalBytes: 64 * GI, availableBytes, reservedBytes: GI };
      return {
        ...keeping(1, slots, 2 * GI, machine),
        kept: () => ({ priority: PERSON, slots, bytes: 2 * GI, memoryLentTo: ['short'] }),
      } satisfies AdmissionRule;
    };
    const short = (id: string, filed: number, memory: string) => inPool(asking(id, filed, 2, memory), 'short');
    test('with only the kept memory free a task of the pool starts, and one of the same size in another waits, told the kept memory', () => {
      const out = toAdmit([asking('work', 1, 2, '2Gi'), short('check', 2, '2Gi')], lending(1, 3 * GI));
      assert.deepEqual(out.admit, ['check']);
      assert.deepEqual(out.waits, [{ id: 'work', wait: { for: 'memory', needBytes: 2 * GI, roomBytes: 0, keptBytes: 2 * GI } }]);
    });
    test('beyond its own ceiling it waits for a slot though a kept place is free', () => {
      const out = toAdmit([inPool(working('at-work'), 'short'), short('check', 1, '1Gi')], lending(1, 32 * GI));
      assert.deepEqual(out.waits, [{ id: 'check', wait: { for: 'slot', pool: 'short', ceiling: 1 } }]);
    });
    test("a person's turn that waits for memory keeps a lent task behind it from starting", () => {
      const atWork = working('w', 0, { requests: { memory: '2Gi' } });
      const out = toAdmit([atWork, asking('person', 2, PERSON, '3Gi'), short('check', 1, '1Gi')], lending(1, 3 * GI));
      assert.deepEqual(out.admit, []);
    });
    test('with a lent task at work in the kept memory, other work still sees the whole of it withheld', () => {
      const check = inPool(working('check', 2, { requests: { memory: '2Gi' } }), 'short');
      const out = toAdmit([check, asking('work', 1, 1, '1Gi')], lending(1, 2 * GI));
      assert.deepEqual(out.waits, [{ id: 'work', wait: { for: 'memory', needBytes: GI, roomBytes: 0, keptBytes: 2 * GI } }]);
    });
  });
  test('no room kept, or a rule that answers none: a pass is what it was', () => {
    const views = [working('p', PERSON), working('w'), asking('work', 1), asking('person', 2, PERSON)];
    const plain = toAdmit(views, under(2));
    assert.deepEqual(toAdmit(views, { ...under(2), kept: () => undefined }), plain);
    assert.deepEqual(toAdmit(views, keeping(2, 0)), plain);
    assert.deepEqual(plain.admit, []);
  });
});

describe('toAdmit with a long wait raised: a task of a low priority is never kept waiting for good by higher ones that keep coming', () => {
  const HALF_HOUR = 1800;
  const PERSON = 1000;
  const raising = { ...under(1), raised: { priority: 1, afterMs: HALF_HOUR * 1000 } };
  const first = queued('first', 0, 'a', 0);
  test('a second short of the wait, a later step filed after it still goes before it', () => {
    const later = queued('later', HALF_HOUR - 2, 'a', 1);
    assert.deepEqual(toAdmit([first, later], raising, HALF_HOUR - 1).admit, ['later']);
  });
  test('at the wait it goes at their priority, and before them, filed first; with no raise given it never does', () => {
    const later = queued('later', 1, 'a', 1);
    assert.deepEqual(toAdmit([first, later], raising, HALF_HOUR).admit, ['first']);
    assert.deepEqual(toAdmit([first, later], under(1), HALF_HOUR * 100).admit, ['later']);
  });
  test("by memory: 4Gi of room goes to the raised task, not to the later step's 4Gi, whose need is held against it no more", () => {
    const ask = (id: string, filed: number, priority: number) => {
      const view = queued(id, filed, 'a', priority);
      return { ...view, state: { ...view.state, resources: { requests: { memory: '4Gi' } } } } satisfies AdmissionView;
    };
    const machine = () => ({ totalBytes: 4 * GI, availableBytes: 4 * GI, reservedBytes: 0 });
    const views = [ask('later', 1, 1), ask('first', 0, 0)];
    const rule = { ...raising, ceiling: 5, machine };
    assert.deepEqual(toAdmit(views, rule, HALF_HOUR - 1).admit, ['later']);
    assert.deepEqual(toAdmit(views, rule, HALF_HOUR).admit, ['first']);
  });
  test('raised above the steps in flight, its memory is held for it: small ones behind it wait, where raised level with them they take it', () => {
    const ask = (id: string, filed: number, priority: number, memory: string) => {
      const view = queued(id, filed, 'a', priority);
      return { ...view, state: { ...view.state, resources: { requests: { memory } } } } satisfies AdmissionView;
    };
    const small = [ask('review', 2, 1, '1Gi'), ask('another', 3, 1, '1Gi')];
    const build = live('build', 'working');
    const running = { ...build, state: { ...build.state, resources: { requests: { memory: '4Gi' } } } } satisfies AdmissionView;
    const waiting = [ask('first', 0, 0, '4Gi'), ...small];
    const views = [running, ...waiting];
    const machine = () => ({ totalBytes: 7 * GI, availableBytes: 3 * GI, reservedBytes: 0 });
    const level = { ...under(5), machine, raised: { priority: 1, afterMs: HALF_HOUR * 1000 } };
    assert.deepEqual(toAdmit(views, level, HALF_HOUR).admit, ['review', 'another']);
    const above = { ...level, raised: { ...level.raised, priority: 2 } };
    assert.deepEqual(toAdmit(views, above, HALF_HOUR).admit, []);
    const ended = { ...above, machine: () => ({ ...machine(), availableBytes: 7 * GI }) };
    assert.deepEqual(toAdmit(waiting, ended, HALF_HOUR).admit, ['first', 'review', 'another']);
  });
  test("a check's and a person's turn still go before it, and it takes no room kept for a person", () => {
    const check = queued('check', 9, 'a', 2);
    assert.deepEqual(toAdmit([first, check], raising, HALF_HOUR).admit, ['check']);
    const kept = { ...raising, kept: () => ({ priority: PERSON, slots: 1, bytes: 0 }) };
    assert.deepEqual(toAdmit([live('w', 'working'), first], kept, HALF_HOUR).admit, []);
  });
  test('a turn answered counts from its answer, not from the filing', () => {
    const answered = { ...first, state: { ...first.state, inputs: [{ at: at(HALF_HOUR) }] } } satisfies AdmissionView;
    const later = queued('later', HALF_HOUR, 'a', 1);
    assert.deepEqual(toAdmit([answered, later], raising, HALF_HOUR + 1).admit, ['later']);
    assert.deepEqual(toAdmit([answered, later], raising, HALF_HOUR * 2).admit, ['first']);
  });
});

describe('raiseWaiting: an engine raises a long wait only as given, and refuses what it cannot hold', () => {
  const builds = (raiseWaiting: unknown) => () =>
    builtEngine(
      Engine.layer({
        root: scratch('ae-admission-root-'),
        journal: asyncStore(memoryJournal()),
        raiseWaiting: raiseWaiting as EngineOptions['raiseWaiting'],
      }),
    );
  for (const [name, given] of [
    ['a priority beyond int32', { priority: 2 ** 31, afterMs: 1 }],
    ['a priority not whole', { priority: 1.5, afterMs: 1 }],
    ['a time below nothing', { priority: 1, afterMs: -1 }],
    ['a time left out', { priority: 1 }],
    ['a key it does not take', { priority: 1, afterMs: 1, slots: 1 }],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.throws(builds(given)));
  }
  test('held: the rule carries it as given', () => {
    const raiseWaiting = { priority: 1, afterMs: 5 };
    const rule = Effect.runSync(Effect.provide(Effect.service(Admission), admissionOf({ root: '/r', raiseWaiting }, {})));
    assert.deepEqual(rule.raised, raiseWaiting);
    builds(raiseWaiting)();
  });
});

describe('keptRoom: an engine keeps room only as given, and refuses what it cannot hold', () => {
  const builds = (keptRoom: unknown) => () =>
    builtEngine(
      Engine.layer({
        root: scratch('ae-admission-root-'),
        journal: asyncStore(memoryJournal()),
        keptRoom: keptRoom as EngineOptions['keptRoom'],
      }),
    );
  for (const [name, given] of [
    ['a priority beyond int32', { priority: 2 ** 31, sessions: 1 }],
    ['a priority not whole', { priority: 1.5, sessions: 1 }],
    ['sessions below nothing', { priority: 1000, sessions: -1 }],
    ['a memory no quantity', { priority: 1000, sessions: 1, memory: 'lots' }],
    ['a key it does not take', { priority: 1000, sessions: 1, slots: 1 }],
    ['memory lent to a word, not a list', { priority: 1000, sessions: 1, memory: '1Gi', memoryLentTo: 'short' }],
    ['memory lent to a number', { priority: 1000, sessions: 1, memory: '1Gi', memoryLentTo: [1] }],
    ['memory lent to an empty name', { priority: 1000, sessions: 1, memoryLentTo: [''] }],
  ] as const) {
    test(`REFUSED: ${name}`, () => assert.throws(builds(given)));
  }
  test('held: the rule keeps its places, its memory in bytes and the pools it is lent to', () => {
    const keptRoom = { priority: 1000, sessions: 2, memory: '1Gi' };
    const ruleOf = (room: EngineOptions['keptRoom']) =>
      Effect.runSync(Effect.provide(Effect.service(Admission), admissionOf({ root: '/r', keptRoom: room }, {})));
    assert.deepEqual(ruleOf(keptRoom).kept?.(), { priority: 1000, slots: 2, bytes: GI });
    assert.deepEqual(ruleOf({ ...keptRoom, memoryLentTo: ['short'] }).kept?.(), {
      priority: 1000,
      slots: 2,
      bytes: GI,
      memoryLentTo: ['short'],
    });
    builds({ priority: 1000, sessions: 0 })();
  });
});

test('REFUSED at shipped defaults: an `unschedulable` that is not a function builds no engine', () => {
  assert.throws(() =>
    builtEngine(
      Engine.layer({
        root: scratch('ae-admission-root-'),
        journal: asyncStore(memoryJournal()),
        unschedulable: true as never,
      }),
    ),
  );
});
