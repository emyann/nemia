/**
 * The import of the runtime's journal files into the store's rows (`journalsImported`) and the removal of their copy
 * (`importedCopyRemoved`), on a scratch store; and the runtime's own journal over the rows (`taskStoreOps`), whose bodies stay files.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Journal, TaskId } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { taskStoreOps } from '../src/runtime-client.ts';
import { importedCopyRemoved, importedDir, journalsImported, taskEventRows } from '../src/task-events/task-events.store.ts';

const at = '2026-12-10T10:00:00.000Z';
const line = (entry: object) => `${JSON.stringify(entry)}\n`;
const filed = { kind: 'filed', at, brief: 'Do it.', cwd: '/code', maxAttempts: 1, harness: 'claude' };
const starting = { kind: 'starting', at, attempt: 1 };
const spawned = { kind: 'spawned', at, attempt: 1 };

/** A scratch store with its journals of before: `a` of three lines and a torn fourth, `b` whole and marked, and the feed. */
const before = () => {
  const root = scratch('wf-journal-import-');
  const engine = path.join(root, 'engine');
  fs.mkdirSync(path.join(engine, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(engine, 'tasks', 'a.jsonl'), `${line(filed)}${line(starting)}${line(spawned)}{"kind":"star`);
  const whole = `${line(filed)}${line(starting)}`;
  fs.writeFileSync(path.join(engine, 'tasks', 'b.jsonl'), whole);
  fs.writeFileSync(path.join(engine, 'feed.jsonl'), line({ taskId: 'b', event: filed }));
  fs.writeFileSync(path.join(engine, 'settled.jsonl'), line({ taskId: 'b', attempts: 1, bytes: Buffer.byteLength(whole) }));
  const keyspace = Effect.runSync(keyspaceAt(keyspaceFile(root)));
  return { root, engine, keyspace, rows: taskEventRows(Effect.succeed(keyspace)) };
};
const imports = (keyspace: Effect.Success<ReturnType<typeof keyspaceAt>>) =>
  Effect.runSync(
    keyspace.rows.all<{ tasks: number; events: number; skipped: number }>('SELECT tasks, events, skipped FROM task_imports'),
  ).map((row) => ({ ...row }));

test('the journals are imported once: their lines are rows, a torn line is skipped, a mark that holds is kept, every file is moved aside', () => {
  const { engine, keyspace, rows } = before();
  const done = Effect.runSync(journalsImported(engine, keyspace));
  assert.deepEqual([done.tasks, done.events, done.skipped], [2, 5, 1]);
  assert.equal(Effect.runSync(rows.read('a')).length, 3);
  assert.deepEqual(Effect.runSync(rows.marked), [{ taskId: 'b', attempts: 1 }]);
  assert.equal(fs.existsSync(path.join(engine, 'tasks')), false);
  for (const moved of ['tasks/a.jsonl', 'tasks/b.jsonl', 'feed.jsonl', 'settled.jsonl'])
    assert.ok(fs.existsSync(path.join(importedDir(engine), moved)), moved);
  assert.deepEqual(imports(keyspace), [{ tasks: 2, events: 5, skipped: 1 }]);
  const again = Effect.runSync(journalsImported(engine, keyspace));
  assert.deepEqual([again.tasks, again.events, again.moved], [0, 0, 0]);
  assert.equal(imports(keyspace).length, 1, 'a second call writes no row');
});

test('an import cut short is finished: the rows already held are not taken twice', () => {
  const { engine, keyspace, rows } = before();
  Effect.runSync(
    keyspace.within((tx) =>
      Effect.gen(function* () {
        yield* tx.rows.run("INSERT INTO tasks (id, events) VALUES ('a', 2)");
        yield* tx.rows.run("INSERT INTO task_events (task, seq, doc) VALUES ('a', 1, ?)", [JSON.stringify(filed)]);
        yield* tx.rows.run("INSERT INTO task_events (task, seq, doc) VALUES ('a', 2, ?)", [JSON.stringify(starting)]);
      }),
    ),
  );
  const done = Effect.runSync(journalsImported(engine, keyspace));
  assert.equal(done.events, 3, 'the third line of a and the two of b');
  assert.deepEqual(Effect.runSync(rows.read('a')), [filed, starting, spawned]);
});

test('after the import no journal file is read: one planted in tasks/ is no task until the import runs again', () => {
  const { engine, keyspace, rows } = before();
  Effect.runSync(journalsImported(engine, keyspace));
  fs.mkdirSync(path.join(engine, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(engine, 'tasks', 'late.jsonl'), line(filed));
  assert.deepEqual(Effect.runSync(rows.list), ['a', 'b']);
  Effect.runSync(journalsImported(engine, keyspace));
  assert.deepEqual(Effect.runSync(rows.list), ['a', 'b', 'late']);
});

test('the copy is kept while the latest import is within the hold, removed once it is past, and not while a journal waits', () => {
  const { engine, keyspace } = before();
  Effect.runSync(journalsImported(engine, keyspace));
  const [imported] = Effect.runSync(keyspace.rows.all<{ at: string }>('SELECT at FROM task_imports'));
  const day = 24 * 60 * 60 * 1000;
  const when = Date.parse(imported!.at);
  assert.equal(Effect.runSync(importedCopyRemoved(engine, keyspace, when + day, 14 * day)), false);
  assert.ok(fs.existsSync(importedDir(engine)));
  fs.mkdirSync(path.join(engine, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(engine, 'tasks', 'waiting.jsonl'), line(filed));
  assert.equal(Effect.runSync(importedCopyRemoved(engine, keyspace, when + 15 * day, 14 * day)), false);
  fs.rmSync(path.join(engine, 'tasks'), { recursive: true });
  assert.equal(Effect.runSync(importedCopyRemoved(engine, keyspace, when + 15 * day, 14 * day)), true);
  assert.equal(fs.existsSync(importedDir(engine)), false);
});

test('through the runtime, a brief past the body threshold is a file, the row names it and holds no text, and a read gives it whole', async () => {
  const root = scratch('wf-journal-bodies-');
  const brief = 'Write the long brief out in full. '.repeat(100);
  const id = TaskId.read('long');
  const keyspace = Effect.runSync(keyspaceAt(keyspaceFile(root)));
  await Effect.runPromise(
    Effect.gen(function* () {
      const journal = yield* Journal;
      yield* journal.append(id, { kind: 'filed', at, brief, cwd: '/code', maxAttempts: 1, harness: 'claude' } as never);
      const events = yield* journal.read(id);
      assert.equal((events[0] as { brief: string }).brief, brief);
    }).pipe(Effect.provide(Journal.layer(taskStoreOps(root)))),
  );
  const [row] = Effect.runSync(keyspace.rows.all<{ doc: string }>("SELECT doc FROM task_events WHERE task = 'long'"));
  assert.ok(!row!.doc.includes('Write the long brief'), 'the row holds a reference, not the text');
  assert.ok(fs.readdirSync(path.join(root, 'engine', 'bodies')).length > 0, 'the body is a file under the engine folder');
});
