/**
 * The programs' controller's record, a row of `program_tasks` in the store's database for each task it keeps: the program it runs, and the
 * factories it serves and those it was told to leave and may still work for. What a reader finds a factory's program's task by, and what
 * says which factories a shared program may act in now. The controller is its one writer, and a write moves no revision.
 */
import { Effect, Option, Schema } from 'effect';
import { storeKeyspace, storeKeyspaceHeld, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { rowsMoved, type KeptRow } from '../keyspace/rows-moved.ts';
import { KeptProgramSchema, type KeptProgram } from './record.model.ts';

export type { KeptProgram } from './record.model.ts';

/** The task a row holds, or none where its text does not read as one. */
const taskIn = Schema.decodeUnknownOption(Schema.fromJsonString(KeptProgramSchema));

const HELD = 'SELECT id AS key, doc AS text FROM program_tasks ORDER BY rowid';

/**
 * The tasks the controller keeps, in the order it first kept them; a row that does not read is left out.
 * @param home The store's root folder.
 */
export const programsKept = Effect.fn('programsKept')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows = keyspace === undefined ? [] : yield* keyspace.rows.all<KeptRow>(HELD);
  return rows.flatMap(({ text }) => Option.toArray(taskIn(text)));
});

const written = Effect.fnUntraced(function* (rows: KeyTxn['rows'], now: readonly KeptRow[]) {
  const { put, drop } = rowsMoved(yield* rows.all<KeptRow>(HELD), now);
  for (const { key, text } of put)
    yield* rows.run('INSERT INTO program_tasks (id, doc) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET doc = excluded.doc', [key, text]);
  for (const key of drop) yield* rows.run('DELETE FROM program_tasks WHERE id = ?', [key]);
});

/**
 * The record written where it moved, in one transaction committed before this answers: a daemon killed while it writes leaves the one
 * before, never an empty one, which would forget the tasks it filed and leave their processes running beside their successors.
 * @param home The store's root folder.
 * @param kept The tasks the controller keeps.
 */
export const programsWritten = Effect.fn('programsWritten')(function* (home: string, kept: readonly KeptProgram[]) {
  const keyspace = yield* storeKeyspace(home);
  const now = kept.map((one) => ({ key: one.id, text: JSON.stringify(one) }));
  const { put, drop } = rowsMoved(yield* keyspace.rows.all<KeptRow>(HELD), now);
  if (put.length + drop.length === 0) return;
  yield* keyspace.within((tx) => written(tx.rows, now)).pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});

/**
 * The factories the task `task` serves now, none where the controller keeps none under that id: what a shared program may act in.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const factoriesServed = Effect.fn('factoriesServed')(function* (home: string, task: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const [row] =
    keyspace === undefined ? [] : yield* keyspace.rows.all<{ doc: string }>('SELECT doc FROM program_tasks WHERE id = ?', [task]);
  return Option.getOrUndefined(taskIn(row?.doc))?.factories ?? [];
});
