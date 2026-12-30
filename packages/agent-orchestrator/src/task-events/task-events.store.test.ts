/**
 * The runtime's tasks as rows (`taskEventRows`), over a scratch store's keyspace: the order of a task's rows, what an append refuses and
 * leaves unwritten, the feed read by row id, what a forget takes, the settled marks, a warm task read past what a process holds, a
 * task whose last seq did not move read from what the process holds, and all of these for a task packed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { journalsOfPack, packWritten, quietTasks } from './packs.store.ts';
import { FilingCheck, FORGOTTEN_SQL, taskEntriesInserted, taskEventRows, TaskRefused } from './task-events.store.ts';

/** A fresh store's rows layer, and a second over the same keyspace, as another process's would be. */
const rows = () => {
  const root = scratch('wf-task-events-');
  const open = keyspaceAt(keyspaceFile(root));
  return { root, rows: taskEventRows(open), another: taskEventRows(open), open };
};
const done = <A>(effect: Effect.Effect<A, unknown>) => Effect.runSync(effect);
/** What an append answered: nothing, or the refusal's reason. */
const refusal = (effect: Effect.Effect<void, TaskRefused | { readonly _tag: string }>) =>
  Effect.runSync(
    Effect.match(effect, {
      onSuccess: () => undefined,
      onFailure: (err) => (err instanceof TaskRefused ? err.reason : err._tag),
    }),
  );
const filed = { kind: 'filed', at: '2026-12-10T10:00:00.000Z', brief: 'Do it — whole.' };
const event = (n: number) => ({ kind: 'starting', at: '2026-12-10T10:00:00.000Z', attempt: n });
const counts = (s: ReturnType<typeof rows>) =>
  done(
    Effect.flatMap(s.open, (k) =>
      k.rows.all<{ tasks: number; events: number }>('SELECT (SELECT COUNT(*) FROM tasks) AS tasks, COUNT(*) AS events FROM task_events'),
    ),
  ).map((row) => ({ ...row }))[0];

test('a task filed and two events read back in the order they were appended', () => {
  const s = rows();
  for (const entry of [filed, event(1), event(2)]) assert.equal(refusal(s.rows.append('a', entry)), undefined);
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1), event(2)]);
  assert.deepEqual(done(s.rows.list), ['a']);
});

test('an append to a task with no row, and a second filing, are refused with nothing written', () => {
  const s = rows();
  assert.equal(refusal(s.rows.append('a', event(1))), 'NotFiled');
  assert.deepEqual(counts(s), { tasks: 0, events: 0 });
  assert.equal(refusal(s.rows.append('a', filed)), undefined);
  assert.equal(refusal(s.rows.append('a', filed)), 'FiledTwice');
  assert.deepEqual(counts(s), { tasks: 1, events: 1 });
});

test('a filing its `FilingCheck` refuses writes nothing, and no other entry asks it', () => {
  const s = rows();
  const checked = (entry: unknown) =>
    refusal(
      Effect.provideService(s.rows.append('a', entry), FilingCheck, () => Effect.fail(new Invalid({ message: 'Compose it again.' }))),
    );
  assert.equal(checked(filed), 'Invalid');
  assert.deepEqual(counts(s), { tasks: 0, events: 0 });
  assert.equal(refusal(s.rows.append('a', filed)), undefined);
  assert.equal(checked(event(1)), undefined);
});

test('words kept for an attempt are taken before its start and refused after it, and a start out of its order is refused', () => {
  const s = rows();
  const ahead = (attempt: number) => ({
    kind: 'said',
    at: '2026-12-10T10:00:00.000Z',
    attempt,
    text: 'Mind the flag.',
    after: null,
    ahead: true,
  });
  done(s.rows.append('a', filed));
  assert.equal(refusal(s.rows.append('a', ahead(1))), undefined);
  assert.equal(refusal(s.rows.append('a', event(2))), 'AttemptOutOfOrder');
  assert.equal(refusal(s.another.append('a', event(1))), undefined);
  assert.equal(refusal(s.rows.append('a', ahead(1))), 'AttemptOutOfOrder');
  assert.equal(refusal(s.rows.append('a', event(1))), 'AttemptOutOfOrder');
  assert.deepEqual(counts(s), { tasks: 1, events: 3 });
});

test('the feed gives every entry with its task in the order written, and answers where it ends', () => {
  const s = rows();
  assert.equal(done(s.rows.feed(7)).cursor, 7, 'a store with nothing written answers the cursor it was given');
  done(s.rows.append('a', filed));
  done(s.rows.append('b', filed));
  done(s.rows.append('a', event(1)));
  const all = done(s.rows.feed(0));
  assert.deepEqual(
    all.entries.map((entry) => entry.taskId),
    ['a', 'b', 'a'],
  );
  assert.equal(all.cursor, 3);
  const rest = done(s.rows.feed(all.cursor));
  assert.deepEqual([rest.entries.length, rest.cursor], [0, 3]);
  assert.equal(done(s.rows.feed(Number.MAX_SAFE_INTEGER)).cursor, 3, 'a cursor past the end asks where it ends');
  assert.equal(done(s.rows.feed(1)).entries.length, 2);
});

test('forgetting a task takes its rows and no other, and a feed read after says nothing of them', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('a', event(1)));
  done(s.rows.append('b', filed));
  assert.deepEqual(done(s.rows.feedLines(['a', 'b', 'c'])), { a: 2, b: 1, c: 0 });
  const taken = done(s.rows.forget(['a']));
  const bytes = [filed, event(1)].reduce((sum, entry) => sum + Buffer.byteLength(JSON.stringify(entry)), 0);
  assert.deepEqual(taken, { linesForgotten: 2, bytesForgotten: bytes, linesByTask: { a: 2 } });
  assert.deepEqual(done(s.rows.read('a')), []);
  assert.deepEqual(done(s.rows.list), ['b']);
  assert.deepEqual(done(s.rows.feedLines(['a', 'b'])), { a: 0, b: 1 });
  assert.equal(done(s.rows.feed(0)).entries.length, 1);
  assert.equal(done(s.rows.feed(Number.MAX_SAFE_INTEGER)).cursor, 3, 'the cursors of the rows forgotten are not handed out again');
});

test('what a forget counts is read through the index of its tasks, never by a scan of the journal', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  const plan = done(
    Effect.flatMap(s.open, (k) => k.rows.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${FORGOTTEN_SQL(['a', 'b'])}`, ['a', 'b'])),
  ).map((row) => row.detail);
  assert.ok(
    plan.some((line) => line.startsWith('SEARCH task_events')) && plan.every((line) => !line.startsWith('SCAN task_events')),
    plan.join('; '),
  );
});

test('a mark is answered until one more event is appended to its task', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(
    s.rows.mark([
      { taskId: 'a', attempts: 1 },
      { taskId: 'gone', attempts: 1 },
    ]),
  );
  assert.deepEqual(done(s.rows.marked), [{ taskId: 'a', attempts: 1 }]);
  done(s.rows.append('a', event(1)));
  assert.deepEqual(done(s.rows.marked), []);
});

test('a warm task reads the rows another writer appended since, and a task forgotten and filed again reads afresh', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  s.rows.warm(['a']);
  assert.deepEqual(done(s.rows.read('a')), [filed]);
  done(s.another.append('a', event(1)));
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1)]);
  done(s.another.forget(['a']));
  assert.deepEqual(done(s.rows.read('a')), [], 'forgotten, a warm task reads none');
  done(s.another.append('a', filed));
  done(s.another.forget(['a']));
  const refiled = { ...filed, again: true };
  for (const entry of [refiled, event(1), event(2)]) done(s.another.append('a', entry));
  assert.deepEqual(
    done(s.rows.read('a')),
    [refiled, event(1), event(2)],
    'forgotten and filed again between two reads, with more rows than were held, it reads the new rows alone',
  );
});

test("a task's stamp moves with an append and with a task forgotten and filed again, and stands otherwise", () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('b', filed));
  const first = done(s.rows.stamps);
  assert.deepEqual([...first.keys()].sort(), ['a', 'b']);
  assert.deepEqual(done(s.rows.stamps), first, 'nothing was written: every stamp stands');
  done(s.another.append('a', event(1)));
  const appended = done(s.rows.stamps);
  assert.notEqual(appended.get('a'), first.get('a'));
  assert.equal(appended.get('b'), first.get('b'));
  done(s.another.forget(['b']));
  assert.equal(done(s.rows.stamps).has('b'), false);
  done(s.another.append('b', filed));
  assert.notEqual(done(s.rows.stamps).get('b'), first.get('b'), 'as many entries as before, and another task');
});

test('a task read once is read from its rows each time, and is not kept for the read after', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('a', event(1)));
  assert.deepEqual(done(s.rows.readOnce('a')), [filed, event(1)]);
  rewritten(s, 'a', 1, { kind: 'filed', rewritten: true });
  const now = [{ kind: 'filed', rewritten: true }, event(1)];
  assert.deepEqual(done(s.rows.read('a')), now, 'the read after holds nothing of it: it reads the rows');
  rewritten(s, 'a', 2, { kind: 'starting', rewritten: true });
  assert.deepEqual(
    done(s.rows.readOnce('a')),
    [now[0], { kind: 'starting', rewritten: true }],
    'and it answers the rows, not what a read holds',
  );
  assert.deepEqual(done(s.rows.readOnce('gone')), []);
});

/** Writes `doc` over the task's row `seq` in place, as no append does: a read that answers it read the row again. */
const rewritten = (s: ReturnType<typeof rows>, task: string, seq: number, doc: unknown) =>
  done(
    Effect.flatMap(s.open, (k) =>
      k.within((tx) => tx.rows.run('UPDATE task_events SET doc = ? WHERE task = ? AND seq = ?', [JSON.stringify(doc), task, seq])),
    ),
  );

test('a task whose last seq did not move is answered from what the process holds, from one moving pass to the next', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('a', event(1)));
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1)]);
  rewritten(s, 'a', 1, { kind: 'filed', rewritten: true });
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1)], 'its seq did not move: no row is read again');
  done(s.another.append('a', event(2)));
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1), event(2)], 'its seq moved: the new row alone is read');
  const held = [filed, event(1), event(2)];
  s.rows.warm([]);
  assert.deepEqual(done(s.rows.read('a')), held, "a pass's first tick, then its reads");
  s.rows.warm([]);
  s.rows.warm([]);
  s.rows.warm([]);
  assert.deepEqual(done(s.rows.read('a')), held, 'two hand-off ticks and the next pass first: read again, it is still held');
  for (let call = 0; call < 4; call++) s.rows.warm([]);
  assert.deepEqual(
    done(s.rows.read('a')),
    [{ kind: 'filed', rewritten: true }, event(1), event(2)],
    'neither warm nor read through four calls, it is dropped and read afresh',
  );
  for (let call = 0; call < 5; call++) s.rows.warm(['a']);
  rewritten(s, 'a', 2, { kind: 'starting', rewritten: true });
  assert.deepEqual(done(s.rows.read('a')), [{ kind: 'filed', rewritten: true }, event(1), event(2)], 'warm, it is kept unread');
});

/** The tasks marked settled, then packed together with `summaryOf` said of each: one pack. */
const packed = (s: ReturnType<typeof rows>, tasks: readonly string[], summaryOf: (entries: readonly unknown[]) => unknown = () => null) => {
  done(s.rows.mark(tasks.map((taskId) => ({ taskId, attempts: 1 }))));
  const events = done(s.rows.feedLines(tasks));
  return done(
    Effect.flatMap(s.open, (k) =>
      packWritten(
        k,
        tasks.map((id) => ({ id, events: events[id] ?? 0 })),
        summaryOf,
      ),
    ),
  );
};

/** The journals of every pack the store holds, by task. */
const packs = (s: ReturnType<typeof rows>) =>
  done(Effect.flatMap(s.open, (k) => k.rows.all<{ doc: Uint8Array }>('SELECT doc FROM task_packs ORDER BY id'))).map((row) =>
    Object.fromEntries(journalsOfPack(row.doc)),
  );

test('a settled task packed reads back entry for entry, a line that is no JSON among them, its stamp unmoved and its rows gone', () => {
  const s = rows();
  done(Effect.flatMap(s.open, (k) => taskEntriesInserted(k, 'a', [filed, 'torn {line', event(1)])));
  done(s.rows.append('b', filed));
  const stamps = done(s.rows.stamps);
  assert.equal(packed(s, ['a'], (entries) => entries.length).journals, 1);
  assert.deepEqual(counts(s), { tasks: 2, events: 1 });
  const whole = [filed, 'torn {line', event(1)];
  assert.deepEqual(done(s.rows.read('a')), whole);
  assert.deepEqual(done(s.another.readOnce('a')), whole);
  assert.deepEqual(done(s.rows.stamps), stamps);
  assert.deepEqual([...done(s.rows.summaries)], [['a', { stamp: stamps.get('a'), summary: '3' }]]);
  assert.deepEqual(done(s.rows.feedLines(['a'])), { a: 3 });
  assert.equal(packed(s, ['a']).journals, 0, 'packed already, it is not packed again');
});

test('a task that moved after it was found quiet is left whole by the packing, and the one beside it is packed', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('b', filed));
  done(s.rows.mark(['a', 'b'].map((taskId) => ({ taskId, attempts: 1 }))));
  const found = done(Effect.flatMap(s.open, (k) => quietTasks(k.rows)));
  assert.deepEqual(
    found.map(({ id }) => id),
    ['a', 'b'],
  );
  done(s.rows.append('a', event(1)));
  const pack = (tasks: readonly { id: string; events: number }[]) =>
    done(Effect.flatMap(s.open, (k) => packWritten(k, tasks, () => null))).journals;
  assert.equal(pack(found), 1);
  assert.equal(pack([{ id: 'a', events: 2 }]), 0, 'nor is it packed as it stands now, since it is not settled');
  assert.deepEqual(packs(s), [{ b: [JSON.stringify(filed)] }]);
  assert.deepEqual(counts(s), { tasks: 2, events: 2 }, 'its rows are where they were');
  assert.deepEqual(done(s.another.read('a')), [filed, event(1)]);
});

test('an entry appended to a packed task reads after the packed ones, and a start out of its order is refused by the starts packed', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('a', event(1)));
  done(s.rows.read('a'));
  packed(s, ['a']);
  assert.equal(refusal(s.rows.append('a', event(1))), 'AttemptOutOfOrder');
  assert.equal(refusal(s.rows.append('a', event(2))), undefined);
  assert.deepEqual(done(s.rows.read('a')), [filed, event(1), event(2)], 'read on from what this process held');
  assert.deepEqual(done(s.another.read('a')), [filed, event(1), event(2)], 'and read afresh');
  assert.deepEqual(done(s.rows.marked), []);
  assert.equal(refusal(s.rows.append('a', filed)), 'FiledTwice');
});

test('forgetting a task takes it out of its pack, says what it took and leaves the others whole; the last one takes the pack', () => {
  const s = rows();
  const secret = { ...filed, brief: 'Only a said this.' };
  done(s.rows.append('a', secret));
  done(s.rows.append('b', filed));
  packed(s, ['a', 'b']);
  assert.deepEqual(done(s.rows.read('a')), [secret]);
  assert.deepEqual(done(s.rows.forget(['a'])), {
    linesForgotten: 1,
    bytesForgotten: Buffer.byteLength(JSON.stringify(secret)),
    linesByTask: { a: 1 },
  });
  assert.deepEqual(packs(s), [{ b: [JSON.stringify(filed)] }]);
  assert.deepEqual(done(s.rows.read('a')), []);
  assert.deepEqual(done(s.rows.read('b')), [filed]);
  done(s.rows.append('a', filed));
  assert.deepEqual(done(s.rows.read('a')), [filed], 'filed again, it is another task');
  done(s.rows.forget(['b']));
  assert.deepEqual(packs(s), []);
});

test('a cursor from before a packed entry has expired, and is read on from past it; one at it or after has not', () => {
  const s = rows();
  done(s.rows.append('open', filed));
  done(s.rows.append('a', filed));
  done(s.rows.append('a', event(1)));
  const end = done(s.rows.feed(Number.MAX_SAFE_INTEGER)).cursor;
  packed(s, ['a']);
  assert.equal(done(s.rows.feed(Number.MAX_SAFE_INTEGER)).cursor, end, 'the feed ends where it did');
  const kept = [{ taskId: 'open', event: filed }];
  assert.deepEqual(done(s.rows.feed(0)), { entries: kept, cursor: 3, expired: 3 }, 'read on from past the packed entries, not again');
  assert.deepEqual(done(s.rows.feed(2)), { entries: [], cursor: 3, expired: 3 });
  assert.deepEqual(done(s.rows.feed(3)), { entries: [], cursor: 3 });
});

test('a packing that dies once its pack is written leaves every row and no pack', () => {
  const s = rows();
  done(s.rows.append('a', filed));
  done(s.rows.append('b', filed));
  let said = 0;
  assert.throws(() =>
    packed(s, ['a', 'b'], () => {
      if (++said === 2) throw new Error('the process died here');
      return null;
    }),
  );
  assert.equal(said, 2, 'the pack and the first task were written');
  assert.deepEqual(counts(s), { tasks: 2, events: 2 });
  assert.deepEqual(packs(s), []);
  assert.deepEqual(done(s.rows.read('a')), [filed]);
});
