/**
 * The Run door's whole list, read from the run's tables: callers that overlap each answer what a lone list answers, and a list after a
 * write answers it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, PubSub } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace, runsKept } from './runs.store.ts';
import { doorFrom, done } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';
import { RunId } from '../record/record.model.ts';
import type { Run } from '../record/record.ts';
import { StoreWrites } from '../pace/pace.store.ts';
import { runKey, runOfKey, runStatusKey } from './run-keys.ts';
import fs from 'node:fs';
import { metered } from '../meter/tally.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { keptCount } from './kept-runs.store.ts';
import { pauseFile, putPause } from '../pause/pause.store.ts';
import { configGiven } from '../../test/config-given.ts';

/** The runs a store holds: enough that a read of them all outlasts the other callers' way to it.*/
const IDS = Array.from({ length: 600 }, (_, i) => `r-${String(i).padStart(3, '0')}`);

/** A store of its own with the runs made through the door. */
const stored = () => {
  const root = scratch('wf-records-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  for (const id of IDS) done(door.runs.create(aRun(id)));
  const every = Effect.provideService(
    runsKept({}, (run) => [run]),
    RunDoor,
    door,
  );
  const all = (n: number) =>
    Effect.runPromise(
      Effect.all(
        Array.from({ length: n }, () => every),
        { concurrency: 'unbounded' },
      ),
    );
  return { door, all, every };
};

test('walks of every run that overlap each answer what a lone one does, in the order of the ids', async () => {
  const s = stored();
  const lone = await s.all(1);
  const answers = await s.all(4);
  for (const answer of answers) assert.deepEqual(answer, lone[0]);
  assert.deepEqual(
    answers[0]?.map((r) => r.id),
    IDS,
  );
});

test('a walk after a write answers it, whatever walk was under way', async () => {
  const s = stored();
  const [, after] = await Effect.runPromise(
    Effect.all([s.every, Effect.andThen(Effect.yieldNow, Effect.andThen(s.door.runs.create(aRun('r-x')), s.every))], {
      concurrency: 'unbounded',
    }),
  );
  assert.equal(after.length, IDS.length + 1);
});

test("a write of any part of a run is announced at the run's key, which wakes the run controller, and never at its status key", async () => {
  const root = scratch('wf-records-wake-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  const hub = Effect.runSync(PubSub.sliding<string>(64));
  const announced = <E>(write: Effect.Effect<unknown, E>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const sub = yield* PubSub.subscribe(hub);
          yield* write;
          return yield* PubSub.takeBetween(sub, 0, 100);
        }),
      ).pipe(Effect.provideService(StoreWrites, hub)),
    );
  const id = RunId.read('r-wake');
  const parts = {
    record: () => door.runs.create(aRun('r-wake')),
    ask: () => door.asks.write(id, { kind: 'approve', of: 'gate', ask: { step: 'implement', try: 1, at: '2026-11-01T00:00:00.000Z' } }),
    marker: () => door.runs.cancel(id),
    said: () => door.said.put(id, 'implement', 'Widen the scope.'),
    child: () => door.runs.create({ ...aRun('r-wake-child'), startedBy: { run: 'r-wake', node: 'review' } }),
  };
  for (const [part, write] of Object.entries(parts)) {
    const keys = await announced(write());
    assert.ok(keys.length > 0, part);
    assert.ok(
      keys.some((key) => runOfKey(key) === 'r-wake'),
      part,
    );
    assert.ok(keys.includes(runKey('r-wake')), part);
    assert.ok(!keys.includes(runStatusKey('r-wake')), part);
  }
});

test('settling an approval that is over keeps the files it accepted on its step, in the same write, and one of no files keeps none', () => {
  const door = doorFrom(RunDoor, runDoorKeyspace(scratch('wf-records-files-')));
  const id = RunId.read('r-files');
  done(door.runs.create(aRun('r-files')));
  const name = 'implement';
  const accepted = [{ path: 'docs/a.md', content: '1' }];
  const gateFiles = (path: string) => ({
    taskId: 'r-files-implement',
    base: 'b',
    head: 'h',
    owed: [{ path, change: 'modified' as const, content: '1' }],
    asked: '',
  });
  const settle = (path: string, met: Partial<Run['steps'][string]> = {}) => {
    const run = done(door.runs.read(id));
    const steps = { ...run.steps, [name]: { ...run.steps[name], taskId: 'r-files-implement', gateFiles: gateFiles(path), ...met } };
    return done(door.runs.settle({ ...run, steps }, { asks: [], rounds: [], write: true }));
  };
  settle('docs/a.md');
  const whole = { step: name, try: 1, at: '2026-12-25T00:00:00.000Z' };
  done(door.asks.write(id, { kind: 'approve', of: 'gate', ask: whole }));
  settle('docs/a.md');
  const settled = done(door.runs.read(id));
  assert.deepEqual([settled.approvals ?? [], settled.steps[name]?.filesAccepted], [[], undefined], 'over, and it names no file to keep');
  const filesAnswer = {
    try: 1,
    at: whole.at,
    base: 'b',
    head: 'h',
    files: [{ path: 'docs/a.md', content: '1', change: 'modified' as const, answer: 'accept' as const }],
  };
  const ask = { ...whole, files: accepted, filesAnswer };
  done(door.asks.write(id, { kind: 'approve', of: 'gate', ask }));
  settle('docs/a.md');
  assert.equal(done(door.runs.read(id)).steps[name]?.filesAccepted, undefined, 'the approval stands, and holds its files itself');
  settle('docs/b.md', { filesAnswered: [filesAnswer] });
  const after = done(door.runs.read(id));
  assert.deepEqual(after.steps[name]?.filesAccepted, accepted);
  assert.deepEqual(
    after.steps[name]?.filesAnswered,
    [filesAnswer],
    'its answer is kept once, though the pass kept it before the store met it',
  );
  assert.deepEqual(after.approvals ?? [], []);
});

/** A store of three runs made through the door, whose door is rebuilt over the same keyspace for each call, as `rootedDoor` does. */
const keptStore = () => {
  const root = scratch('wf-records-kept-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  for (const id of ['k-a', 'k-b', 'k-c']) done(door.runs.create(aRun(id)));
  const records = async (program: () => Promise<unknown>) => (await metered(program)).tallies?.records ?? 0;
  return { root, door, records };
};

describe('a run kept at its row stamp is handed back with no record parsed, whichever read asks', () => {
  test('find and read of an unchanged run parse nothing and hand back the very run, and so does a page, which keeps none it reads', async () => {
    const { door, records } = keptStore();
    const id = RunId.read('k-a');
    const first = done(door.runs.find(id));
    assert.ok(first);
    assert.equal(await records(async () => assert.equal(done(door.runs.find(id)), first)), 0, 'find');
    assert.equal(await records(async () => assert.equal(done(door.runs.read(id)), first)), 0, 'read');
    assert.equal(await records(async () => done(door.runs.page({}))), 2, 'the page reads the two runs not kept');
    assert.equal(
      await records(async () =>
        assert.equal(
          done(door.runs.page({})).items.find((r) => r.id === 'k-a'),
          first,
        ),
      ),
      2,
      'and reads them again, since a page keeps no run',
    );
    done(door.labels.put(id, { team: 'core' }));
    assert.equal(
      await records(async () => {
        const moved = done(door.runs.find(id));
        assert.notEqual(moved, first);
        assert.deepEqual(moved?.labels, { team: 'core' });
      }),
      1,
    );
    assert.equal(await records(async () => done(door.runs.page({}))), 2, 'the moved one is kept again');
  });

  test('a kept run is frozen all through, so a reader that changes one in place is refused where it does', () => {
    const { door } = keptStore();
    const run = done(door.runs.find(RunId.read('k-b')));
    assert.ok(run);
    assert.throws(() => {
      (run as { labels?: unknown }).labels = {};
    }, TypeError);
    for (const step of Object.values(run.steps)) assert.ok(Object.isFrozen(step));
  });

  test("the store's pause written after a run was kept shows on the next read, and is gone with its lifting", () => {
    const { root, door } = keptStore();
    const id = RunId.read('k-c');
    assert.equal(done(door.runs.find(id))?.pause, undefined);
    putPause(root, { why: 'testing' });
    assert.equal(done(door.runs.find(id))?.pause?.why, 'testing');
    assert.equal(
      done(door.runs.page({})).items.every((r) => r.pause?.why === 'testing'),
      true,
    );
    fs.rmSync(pauseFile(root), { force: true });
    assert.equal(done(door.runs.find(id))?.pause, undefined);
  });

  test('a run forgotten is let go of the memo by the next read of the stamps, so the memo holds the runs there are', async () => {
    const { root, door } = keptStore();
    const ks = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
    const id = RunId.read('k-a');
    for (const kept of ['k-a', 'k-b', 'k-c']) done(door.runs.find(RunId.read(kept)));
    assert.equal(keptCount(ks), 3);
    done(door.runs.forget(id));
    assert.deepEqual([...done(door.runs.stamps()).keys()].sort(), ['k-b', 'k-c']);
    assert.equal(keptCount(ks), 2, 'the forgotten run is no longer held');
  });

  test('a program that verifies (WF_VERIFY_REST) reads every run afresh', async () => {
    const { root, door, records } = keptStore();
    const id = RunId.read('k-a');
    const verified = <A, E>(program: Effect.Effect<A, E>) =>
      Effect.runSync(Effect.provide(program, configGiven(root, { WF_VERIFY_REST: '1' })));
    verified(door.runs.find(id));
    assert.equal(await records(async () => verified(door.runs.find(id))), 1);
    assert.equal(await records(async () => verified(door.runs.page({}))), 3);
  });
});

test('a pass that writes back a run as its row says it already moves no stamp, and one that changed it does', () => {
  const door = doorFrom(RunDoor, runDoorKeyspace(scratch('wf-records-same-')));
  const id = RunId.read('r-same');
  done(door.runs.create(aRun('r-same')));
  const settle = (run: Run) => done(door.runs.settle(run, { asks: [], rounds: [], write: true }));
  settle(done(door.runs.read(id)));
  const stamp = done(door.runs.stamp(id));
  assert.equal(settle(done(door.runs.read(id))), true, 'the run is there');
  assert.equal(done(door.runs.stamp(id)), stamp);
  settle({ ...done(door.runs.read(id)), slotHeldAt: '2026-12-23T08:00:00.000Z' });
  assert.notEqual(done(door.runs.stamp(id)), stamp);
});
