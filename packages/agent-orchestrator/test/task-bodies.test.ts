/** The runtime's own journal over the store's rows (`taskStoreOps`), on a scratch store: a long body stays a file, and its row names it. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Journal, TaskId } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { taskStoreOps } from '../src/runtime-client.ts';

const at = '2026-12-10T10:00:00.000Z';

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
  assert.ok(!row.doc.includes('Write the long brief'), 'the row holds a reference, not the text');
  assert.ok(fs.readdirSync(path.join(root, 'engine', 'bodies')).length > 0, 'the body is a file under the engine folder');
});
