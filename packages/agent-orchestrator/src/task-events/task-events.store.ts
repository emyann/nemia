/**
 * The runtime's tasks as rows of the store's keyspace (`<store>/db/state.db`): `tasks`, one row a task, and `task_events`, one row an
 * event, in order (`seq`), its row id (`cursor`) the place a reader of the engine's feed has read to. A row's `doc` is the stored entry as
 * the runtime's `split` leaves it, a body's reference in the body's place; the bodies are files, kept by the runtime (`runtime-client.ts`).
 * The rows are no kind: written by a plain insert in the keyspace's transaction, they move neither the store's revision nor its change log.
 *
 * This file speaks plain types and imports nothing of the runtime (`test/boundary.test.ts`): the runtime client adapts `taskEventRows` to
 * the runtime's journal. An append is one transaction that reads the task's row first, so it is refused (`TaskRefusal`)
 * with nothing written. A read reads only the rows past the ones this process holds of the task, and none where its last `seq` did not
 * move; the process holds the tasks the engine's last pass named warm (`warm`) and those read within its last `HELD_CALLS` calls, and
 * no other.
 *
 * The journal of a task settled some days ago is packed (`packs.store.ts`): its entries leave `task_events` for a compressed pack, and
 * the layer reads them, then any row appended since, as one journal, its stamp unmoved. The feed holds the rows alone, so a cursor from
 * before a packed entry has expired.
 *
 * The journals of before (`<store>/engine/tasks/<id>.jsonl`, `feed.jsonl`, `feed.sealed.jsonl`, `settled.jsonl`) are imported once,
 * at the daemon's start (`journalsImported`): level-triggered, from the files and the rows, so a task already imported is skipped and a
 * restart finishes an import cut short. After each batch commits the files are moved under `<store>/engine/imported/`, which is kept
 * as a copy until `importedCopyRemoved` removes it, once the latest import is older than the hold.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Data, Effect, Option, Schema } from 'effect';
import { keyspaceAt, keyspaceFile, type Cell, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import type { Invalid } from '../refusal/refusal.ts';
import { jsonOf, packedDocs, packedSummaries, packedTo, packsWithoutGone, taskDocs, type PackKept } from './packs.store.ts';
import { fileLinesOf, journalImportOf } from './task-events.ts';

/**
 * Why an append was refused: the task has no row (`NotFiled`), its `filed` came to a task that has one (`FiledTwice`), or the entry is an
 * attempt's start, or words kept for one (`said` with `ahead`), and that attempt is not the one after those started (`AttemptOutOfOrder`).
 */
export type TaskRefusal = 'NotFiled' | 'FiledTwice' | 'AttemptOutOfOrder';

/** An append refused, with nothing written. */
export class TaskRefused extends Data.TaggedError('TaskRefused')<{ readonly taskId: string; readonly reason: TaskRefusal }> {}

/**
 * What else must hold for a task to be filed, asked in the transaction that writes its `filed`: an `Invalid` it fails with refuses the
 * filing, nothing written. Nothing is asked unless the program that files provides it, for what its brief was composed from.
 */
export const FilingCheck = Context.Reference<(tx: KeyTxn) => Effect.Effect<void, Invalid>>('agent-orchestrator/FilingCheck', {
  defaultValue: () => () => Effect.void,
});

/** A mark of a settled task: its attempts. */
export type TaskMark = { readonly taskId: string; readonly attempts: number };

/** What `forget` took: the lines (rows and packed entries), the bytes of their entries, and the lines of each task. */
export type TaskForgotten = {
  readonly linesForgotten: number;
  readonly bytesForgotten: number;
  readonly linesByTask: Readonly<Record<string, number>>;
};

const CHUNK = 500;

/** The id of the last event row ever written (`AUTOINCREMENT` keeps it), 0 for none. */
const END = `SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'task_events'), 0) AS id`;

const marks = (ids: readonly string[]) => ids.map(() => '?').join(', ');

const chunks = <A>(items: readonly A[]) => {
  const out: A[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
};

/**
 * The SQL of what a forget of tasks takes, the ids its parameters: the rows of each task and the bytes of their entries, read through the
 * tasks' index (`task`, `seq`), so a forget costs what those tasks wrote and not what the journal holds.
 * @param ids The tasks to forget.
 */
export const FORGOTTEN_SQL = (ids: readonly string[]) =>
  `SELECT task, COUNT(*) AS n, SUM(LENGTH(CAST(doc AS BLOB))) AS bytes FROM task_events WHERE task IN (${marks(ids)}) GROUP BY task`;

/** The kind an entry names, or undefined where it names none. */
const kindOf = (entry: unknown) =>
  typeof entry === 'object' && entry !== null && 'kind' in entry && typeof entry.kind === 'string' ? entry.kind : undefined;

/** The attempt an entry must come before the start of, or be the start of: a `starting`'s, and that of words kept ahead; else undefined. */
const attemptAwaited = (entry: unknown) =>
  typeof entry === 'object' &&
  entry !== null &&
  'attempt' in entry &&
  (kindOf(entry) === 'starting' || (kindOf(entry) === 'said' && 'ahead' in entry && entry.ahead === true))
    ? entry.attempt
    : undefined;

const STARTED = `SELECT COUNT(*) AS n FROM task_events WHERE task = ? AND json_extract(doc, '$.kind') = 'starting'`;

/** The cursor of the first entry of a row of `tasks`, packed or not: what tells a task from one forgotten and filed again. */
const FIRST = `COALESCE((SELECT first_cursor FROM packed_tasks WHERE task = tasks.id),
  (SELECT cursor FROM task_events WHERE task = tasks.id AND seq = 1), 0)`;

/** A journal's stamp: how many entries it has and the cursor of its first. */
const stampOf = (events: number, first: number) => `${events}/${first}`;

/**
 * The `warm` calls a task read and not warm is kept through: an orchestrator's pass ticks the engine up to three times (`tickedOnce`, then
 * `ENGINE_AGAIN` hand-offs, `src/tick/tick.verb.ts`), each naming warm, and reads its tasks between the first and the second, so three
 * calls can fall between two reads of a task in two passes, and the fourth with no read drops it.
 */
const HELD_CALLS = 4;

/**
 * What a process keeps between calls: the entries of the tasks the engine's last pass named warm and of those read within the last
 * `HELD_CALLS` `warm` calls, the call each was last read at (`readAt`), the calls so far, which the warm ones are, and the pack it read
 * last.
 */
type Kept = PackKept & {
  readonly entries: Map<string, unknown[]>;
  readonly firsts: Map<string, number>;
  readonly readAt: Map<string, number>;
  calls: number;
  warm: ReadonlySet<string>;
};

/** The entries of a task after its first `from`, in order, packed or in their rows. */
const entriesAfter = (open: Effect.Effect<Keyspace, Invalid>, kept: Kept, task: string, from: number) =>
  Effect.flatMap(open, ({ rows }) => Effect.map(taskDocs(rows, task, from, kept), (docs) => docs.map((doc) => jsonOf(doc))));

/** What the layer reads of a task: the ids, a task's entries (past what this process holds), and which are warm. */
const readsOver = (open: Effect.Effect<Keyspace, Invalid>, kept: Kept) => ({
  /** Every task's id, in order. */
  list: Effect.flatMap(open, (keyspace) =>
    Effect.map(keyspace.rows.all<{ id: string }>('SELECT id FROM tasks ORDER BY id'), (rows) => rows.map((row) => row.id)),
  ),
  /**
   * Each task's stamp, by its id: how many entries it has and the row of its first, so it moves with an append and with a task forgotten
   * and filed again, and stands as the task is packed. No entry is read.
   */
  stamps: Effect.flatMap(open, (keyspace) =>
    Effect.map(
      keyspace.rows.all<{ id: string; events: number; first: number }>(`SELECT id, events, ${FIRST} AS first FROM tasks`),
      (rows) => new Map(rows.map((row) => [row.id, stampOf(row.events, row.first)])),
    ),
  ),
  /**
   * What was said of each packed journal as it was packed (`packWritten`), by task, with the stamp the task had then: one that stands at
   * that stamp says so still. No pack is read.
   */
  summaries: Effect.flatMap(open, (keyspace) =>
    Effect.map(
      packedSummaries(keyspace.rows),
      (rows) => new Map(rows.map((row) => [row.task, { stamp: stampOf(row.events, row.first), summary: row.summary }])),
    ),
  ),
  /**
   * The task's entries in order; none for a task with no row. They are read past those this process holds, and not at all where
   * the task's last `seq` (`events`) did not move since.
   * @param taskId The task.
   */
  read: (taskId: string) =>
    Effect.gen(function* () {
      const keyspace = yield* open;
      const [row] = yield* keyspace.rows.all<{ events: number; first: number }>(
        `SELECT events, ${FIRST} AS first FROM tasks WHERE id = ?`,
        [taskId],
      );
      const held = kept.entries.get(taskId) ?? [];
      if (row === undefined) {
        kept.entries.delete(taskId);
        kept.firsts.delete(taskId);
        kept.readAt.delete(taskId);
        return [];
      }
      const refiled = row.events < held.length || (held.length > 0 && kept.firsts.get(taskId) !== row.first);
      const entries = refiled
        ? yield* entriesAfter(open, kept, taskId, 0)
        : row.events === held.length
          ? held
          : [...held, ...(yield* entriesAfter(open, kept, taskId, held.length))];
      kept.entries.set(taskId, entries);
      kept.firsts.set(taskId, row.first);
      kept.readAt.set(taskId, kept.calls);
      return [...entries];
    }),
  /**
   * The task's entries in order, all read from its pack and its rows and none kept: what a walk of every task reads each through, so
   * that it leaves no store of finished tasks in memory.
   * @param taskId The task.
   */
  readOnce: (taskId: string) => entriesAfter(open, kept, taskId, 0),
  /**
   * The tasks the engine's last pass left unsettled, which it reads again: kept in memory from now on, with those read within the last
   * `HELD_CALLS` calls; every other dropped.
   * @param taskIds The tasks to keep.
   */
  warm: (taskIds: readonly string[]) => {
    kept.warm = new Set(taskIds);
    kept.calls++;
    for (const id of kept.entries.keys())
      if (!kept.warm.has(id) && kept.calls - (kept.readAt.get(id) ?? -HELD_CALLS) >= HELD_CALLS) {
        kept.entries.delete(id);
        kept.firsts.delete(id);
        kept.readAt.delete(id);
      }
  },
});

/** What the layer writes of a task: an append, refused with nothing written, and a forget. */
const writesOver = (open: Effect.Effect<Keyspace, Invalid>, kept: Kept) => ({
  /**
   * Appends `entry` as the task's next row, in one transaction; refused `TaskRefused`, or a `filed` as `FilingCheck` says, with nothing
   * written.
   * @param taskId The task.
   * @param entry The stored entry.
   */
  append: (taskId: string, entry: unknown) =>
    Effect.flatMap(open, (keyspace) =>
      keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const [row] = yield* tx.rows.all<{ events: number }>('SELECT events FROM tasks WHERE id = ?', [taskId]);
            const filed = kindOf(entry) === 'filed';
            if (!filed && row === undefined) return yield* Effect.fail(new TaskRefused({ taskId, reason: 'NotFiled' }));
            if (filed && row !== undefined) return yield* Effect.fail(new TaskRefused({ taskId, reason: 'FiledTwice' }));
            if (filed) yield* (yield* FilingCheck)(tx);
            const attempt = attemptAwaited(entry);
            if (attempt !== undefined) {
              const [started] = yield* tx.rows.all<{ n: number }>(STARTED, [taskId]);
              const packed = (yield* packedDocs(tx.rows, taskId, kept)).filter((doc) => kindOf(jsonOf(doc)) === 'starting').length;
              if (attempt !== packed + (started?.n ?? 0) + 1)
                return yield* Effect.fail(new TaskRefused({ taskId, reason: 'AttemptOutOfOrder' }));
            }
            const seq = (row?.events ?? 0) + 1;
            if (row === undefined) yield* tx.rows.run('INSERT INTO tasks (id, events) VALUES (?, 0)', [taskId]);
            yield* tx.rows.run('INSERT INTO task_events (task, seq, doc) VALUES (?, ?, ?)', [taskId, seq, JSON.stringify(entry)]);
            yield* tx.rows.run('UPDATE tasks SET events = ? WHERE id = ?', [seq, taskId]);
          }),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err))),
    ),
  /**
   * Removes the tasks, their rows and what the packs hold of them, and says what it took.
   * @param taskIds The tasks to forget.
   */
  forget: (taskIds: readonly string[]) =>
    Effect.flatMap(open, (keyspace) =>
      keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const linesByTask: Record<string, number> = {};
            let bytesForgotten = 0;
            const packs = new Set<number>();
            for (const ids of chunks(taskIds)) {
              for (const row of yield* tx.rows.all<{ task: string; n: number; bytes: number }>(FORGOTTEN_SQL(ids), ids)) {
                linesByTask[row.task] = row.n;
                bytesForgotten += row.bytes;
              }
              for (const row of yield* tx.rows.all<{ task: string; pack: number; events: number; bytes: number }>(
                `SELECT task, pack, events, bytes FROM packed_tasks WHERE task IN (${marks(ids)})`,
                ids,
              )) {
                linesByTask[row.task] = (linesByTask[row.task] ?? 0) + row.events;
                bytesForgotten += row.bytes;
                packs.add(row.pack);
              }
              yield* tx.rows.run(`DELETE FROM packed_tasks WHERE task IN (${marks(ids)})`, ids);
              yield* tx.rows.run(`DELETE FROM task_events WHERE task IN (${marks(ids)})`, ids);
              yield* tx.rows.run(`DELETE FROM tasks WHERE id IN (${marks(ids)})`, ids);
            }
            yield* packsWithoutGone(tx, [...packs]);
            kept.last = undefined;
            for (const id of taskIds) {
              kept.entries.delete(id);
              kept.firsts.delete(id);
              kept.readAt.delete(id);
            }
            const linesForgotten = Object.values(linesByTask).reduce((a, b) => a + b, 0);
            return { linesForgotten, bytesForgotten, linesByTask } satisfies TaskForgotten;
          }),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err))),
    ),
});

/** What the layer reads of the engine's feed: the entries after a row, and the entries each task has. */
const feedOver = (open: Effect.Effect<Keyspace, Invalid>) => ({
  /**
   * Every entry after the row `after`, each with its task, and the cursor to read on from: the last row read; at the feed's end the
   * last row ever written, and with none ever written `after` itself. An entry packed has left the feed: a cursor from before the last
   * one packed is answered `expired`, that entry's cursor, with the rows kept after `after`, and is read on from past it. The rows are
   * read before the packs, so a packing between the two is said and never missed.
   * @param after The id of the row to read after.
   */
  feed: (after: number) =>
    Effect.flatMap(open, (keyspace) =>
      Effect.gen(function* () {
        const rows = yield* keyspace.rows.all<{ cursor: number; task: string; doc: string }>(
          'SELECT cursor, task, doc FROM task_events WHERE cursor > ? ORDER BY cursor',
          [after],
        );
        const entries = rows.map((row) => ({ taskId: row.task, event: jsonOf(row.doc) }));
        const floor = yield* packedTo(keyspace.rows);
        const expired = after < floor ? { expired: floor } : {};
        const last = rows.at(-1)?.cursor;
        if (last !== undefined) return { entries, cursor: Math.max(last, floor), ...expired };
        const [end] = yield* keyspace.rows.all<{ id: number }>(END);
        return { entries, cursor: end !== undefined && end.id > 0 ? end.id : after, ...expired };
      }),
    ),
  /**
   * How many entries each of `taskIds` has, packed ones included since a forget takes them too, 0 for a task with none.
   * @param taskIds The tasks.
   */
  feedLines: (taskIds: readonly string[]) =>
    Effect.flatMap(open, (keyspace) =>
      Effect.gen(function* () {
        const counts: Record<string, number> = Object.fromEntries(taskIds.map((id) => [id, 0]));
        for (const ids of chunks(taskIds))
          for (const row of yield* keyspace.rows.all<{ id: string; events: number }>(
            `SELECT id, events FROM tasks WHERE id IN (${marks(ids)})`,
            ids,
          ))
            counts[row.id] = row.events;
        return counts;
      }),
    ),
});

/** The settled marks the layer keeps: each of a task nothing was appended to since. */
const marksOver = (open: Effect.Effect<Keyspace, Invalid>) => ({
  /** The marks of the tasks nothing was appended to since their mark was written. */
  marked: Effect.flatMap(open, (keyspace) =>
    Effect.map(
      keyspace.rows.all<{ id: string; marked_attempts: number }>(
        'SELECT id, marked_attempts FROM tasks WHERE marked_attempts IS NOT NULL AND marked_events = events',
      ),
      (rows) => rows.map((row) => ({ taskId: row.id, attempts: row.marked_attempts }) satisfies TaskMark),
    ),
  ),
  /**
   * A mark for each of `taken` whose task has a row, naming the events it has now.
   * @param taken The marks to keep.
   */
  mark: (taken: readonly TaskMark[]) =>
    Effect.flatMap(open, (keyspace) =>
      keyspace
        .within((tx) =>
          Effect.forEach(
            taken,
            ({ taskId, attempts }) =>
              tx.rows.run('UPDATE tasks SET marked_attempts = ?, marked_events = events WHERE id = ?', [attempts, taskId]),
            { discard: true },
          ),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err))),
    ),
});

/**
 * The rows layer over a keyspace. It keeps, per process, the entries of the tasks the engine's last pass named warm and of those read
 * within its last `HELD_CALLS` calls.
 * @param open Opens the keyspace the rows are in.
 */
export const taskEventRows = (open: Effect.Effect<Keyspace, Invalid>) => {
  const kept: Kept = { entries: new Map(), firsts: new Map(), readAt: new Map(), calls: 0, warm: new Set(), last: undefined };
  return { ...readsOver(open, kept), ...writesOver(open, kept), ...feedOver(open), ...marksOver(open) };
};

/**
 * The rows layer of the tasks, as `taskEventRows` builds it.
 * @public
 */
export type TaskEventRows = ReturnType<typeof taskEventRows>;

/**
 * The ids of the store's tasks that begin with `start`, in order, by a range of the primary key: no entry is read.
 * @param home The store's root folder.
 * @param start What the ids begin with, one character at least.
 */
export const taskIdsFrom = (home: string, start: string) =>
  Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) => {
    const last = start.length - 1;
    const past = `${start.slice(0, last)}${String.fromCharCode(start.charCodeAt(last) + 1)}`;
    return Effect.map(
      keyspace.rows.all<{ id: string }>('SELECT id FROM tasks WHERE id >= ? AND id < ? ORDER BY id', [start, past]),
      (rows) => rows.map((row) => row.id),
    );
  });

/** What an import did: the tasks it took, the event rows, the lines skipped (torn), and the files it moved. */
export type JournalsImported = { readonly tasks: number; readonly events: number; readonly skipped: number; readonly moved: number };

/**
 * The folder the copy of the journals is kept in, under the engine's root.
 * @param engineRoot The runtime's store folder, `<store>/engine`.
 */
export const importedDir = (engineRoot: string) => path.join(engineRoot, 'imported');

const ENGINE_FILES = ['feed.jsonl', 'feed.sealed.jsonl', 'settled.jsonl'] as const;

/** A line of the marks file: a task, its attempts and its journal's size in bytes when the mark was written. */
const MarkLine = Schema.Struct({ taskId: Schema.String, attempts: Schema.Int, bytes: Schema.Int });

/** The marks file's last line of each task: its attempts and the journal's size when it was written. */
const fileMarks = (engineRoot: string) => {
  const marks = new Map<string, { attempts: number; bytes: number }>();
  let text = '';
  try {
    text = fs.readFileSync(path.join(engineRoot, 'settled.jsonl'), 'utf8');
  } catch {
    return marks;
  }
  for (const line of text.split('\n')) {
    const mark = Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(MarkLine))(line));
    if (mark !== undefined) marks.set(mark.taskId, { attempts: mark.attempts, bytes: mark.bytes });
  }
  return marks;
};

/** Moves `file` under `dir`, to a name not taken. */
const movedInto = (dir: string, file: string) => {
  fs.mkdirSync(dir, { recursive: true });
  let target = path.join(dir, path.basename(file));
  if (fs.existsSync(target)) target = `${target}.${Date.now()}`;
  fs.renameSync(file, target);
};

/**
 * Imports the journals of before under `engineRoot` into the rows, 500 tasks to a transaction, and moves each file under
 * `imported/` once its batch commits. Level-triggered: each file's complete lines past the rows the task holds are inserted
 * (`journalImportOf`), so a task imported is skipped and a restart between a commit and the move inserts nothing twice. A torn last line is
 * counted skipped. Once `tasks/` holds no journal the feed files and the marks follow, and where anything moved a `task_imports` row says
 * the counts.
 * @param engineRoot The runtime's store folder, `<store>/engine`.
 * @param keyspace The store's keyspace.
 */
export const journalsImported = (engineRoot: string, keyspace: Keyspace) =>
  Effect.gen(function* () {
    const dir = path.join(engineRoot, 'tasks');
    const names = fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((name) => name.endsWith('.jsonl'))
          .sort()
      : [];
    const loose = ENGINE_FILES.filter((name) => fs.existsSync(path.join(engineRoot, name)));
    const total = { tasks: 0, events: 0, skipped: 0, moved: 0 };
    if (names.length === 0 && loose.length === 0) return total satisfies JournalsImported;
    const marked = names.length > 0 ? fileMarks(engineRoot) : new Map<string, { attempts: number; bytes: number }>();
    for (const batch of Array.from({ length: Math.ceil(names.length / 500) }, (_, i) => names.slice(i * 500, i * 500 + 500))) {
      const read = batch.map((name) => {
        const bytes = fs.readFileSync(path.join(dir, name));
        return { name, id: name.slice(0, -6), size: bytes.length, ...fileLinesOf(bytes.toString('utf8')) };
      });
      const done = yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            let events = 0;
            let skipped = 0;
            for (const file of read) {
              const [row] = yield* tx.rows.all<{ events: number }>('SELECT events FROM tasks WHERE id = ?', [file.id]);
              const held = row?.events ?? 0;
              const take = journalImportOf(
                { lines: file.lines.length, torn: file.torn, size: file.size, mark: marked.get(file.id) ?? null },
                held,
              );
              if (row === undefined) yield* tx.rows.run('INSERT INTO tasks (id, events) VALUES (?, 0)', [file.id]);
              for (let i = take.from; i < take.from + take.count; i++)
                yield* tx.rows.run('INSERT INTO task_events (task, seq, doc) VALUES (?, ?, ?)', [
                  file.id,
                  i + 1,
                  docOfLine(file.lines[i] ?? ''),
                ] satisfies Cell[]);
              events += take.count;
              if (file.torn) skipped++;
              if (take.count > 0 || row === undefined)
                yield* tx.rows.run('UPDATE tasks SET events = ? WHERE id = ?', [held + take.count, file.id]);
              if (take.mark !== null)
                yield* tx.rows.run('UPDATE tasks SET marked_attempts = ?, marked_events = ? WHERE id = ?', [
                  take.mark.attempts,
                  take.mark.events,
                  file.id,
                ]);
            }
            return { events, skipped };
          }),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
      for (const file of read) movedInto(path.join(importedDir(engineRoot), 'tasks'), path.join(dir, file.name));
      total.tasks += read.length;
      total.events += done.events;
      total.skipped += done.skipped;
      total.moved += read.length;
    }
    if (fs.existsSync(dir) && fs.readdirSync(dir).some((name) => name.endsWith('.jsonl'))) return total satisfies JournalsImported;
    for (const name of ENGINE_FILES)
      if (fs.existsSync(path.join(engineRoot, name))) {
        movedInto(importedDir(engineRoot), path.join(engineRoot, name));
        total.moved++;
      }
    if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    if (total.moved > 0)
      yield* keyspace
        .within((tx) =>
          tx.rows.run('INSERT INTO task_imports (at, tasks, events, skipped) VALUES (?, ?, ?, ?)', [
            new Date().toISOString(),
            total.tasks,
            total.events,
            total.skipped,
          ]),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
    return total satisfies JournalsImported;
  });

/**
 * Removes the copy under `<engineRoot>/imported/` once the latest import is `holdMs` old, and not while a journal waits in `tasks/`.
 * Level-triggered: judged from the rows and the folder at each call. Answers whether it removed the copy.
 * @param engineRoot The runtime's store folder, `<store>/engine`.
 * @param keyspace The store's keyspace.
 * @param now The time now, in milliseconds.
 * @param holdMs How long the copy is kept after the latest import, in milliseconds.
 */
export const importedCopyRemoved = (engineRoot: string, keyspace: Keyspace, now: number, holdMs: number) =>
  Effect.gen(function* () {
    const copy = importedDir(engineRoot);
    if (!fs.existsSync(copy)) return false;
    const tasks = path.join(engineRoot, 'tasks');
    if (fs.existsSync(tasks) && fs.readdirSync(tasks).some((name) => name.endsWith('.jsonl'))) return false;
    const [latest] = yield* keyspace.rows.all<{ at: string | null }>('SELECT MAX(at) AS at FROM task_imports');
    if (latest?.at == null || now - Date.parse(latest.at) < holdMs) return false;
    fs.rmSync(copy, { recursive: true, force: true });
    return true;
  });

/**
 * A journal line as a row's `doc`: its JSON as it is, or, where it is none, its text as a JSON string, for the runtime's decoder to refuse
 * by place as it does a line of a file.
 * @param line One line of a journal file.
 */
export const docOfLine = (line: string) =>
  Option.isSome(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(line)) ? line : JSON.stringify(line);

/** How long the copy of the journals is kept after the latest import: fourteen days, in milliseconds. */
const IMPORTED_COPY_HOLD_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The store `home`'s journals imported (`journalsImported`), each count logged, and the copy removed where it is old enough
 * (`importedCopyRemoved`): what the daemon does at its start.
 * @param home The store's root folder.
 */
export const journalsMoved = (home: string) =>
  Effect.gen(function* () {
    const engineRoot = path.join(home, 'engine');
    const keyspace = yield* keyspaceAt(keyspaceFile(home));
    const done = yield* journalsImported(engineRoot, keyspace);
    if (done.moved > 0)
      yield* Effect.logInfo(
        `the runtime's journals were imported into the store's tasks (${done.tasks} tasks, ${done.events} events, ${done.skipped} lines skipped) and moved to ${importedDir(engineRoot)}, which is removed once the import is fourteen days old.`,
      );
    yield* importedCopySwept(home);
  });

/**
 * The copy of the journals under the store `home` removed where the latest import is older than the hold (`IMPORTED_COPY_HOLD_MS`), said
 * once when it is.
 * @param home The store's root folder.
 */
export const importedCopySwept = (home: string) =>
  Effect.gen(function* () {
    const engineRoot = path.join(home, 'engine');
    const keyspace = yield* keyspaceAt(keyspaceFile(home));
    if (yield* importedCopyRemoved(engineRoot, keyspace, Date.now(), IMPORTED_COPY_HOLD_MS))
      yield* Effect.logInfo(
        `the copy of the runtime's journals under ${importedDir(engineRoot)} was removed: the import held for fourteen days.`,
      );
  });

/**
 * Entries written as the task's next rows, creating its row where it has none, with none of the door's checks: for a test that stands a
 * store up. A string is a line's text, kept as the import keeps one (`docOfLine`); any other entry is its JSON.
 * @param keyspace The store's keyspace.
 * @param taskId The task.
 * @param entries The entries to write, in order.
 */
export const taskEntriesInserted = (keyspace: Keyspace, taskId: string, entries: readonly unknown[]) =>
  keyspace
    .within((tx) =>
      Effect.gen(function* () {
        const [row] = yield* tx.rows.all<{ events: number }>('SELECT events FROM tasks WHERE id = ?', [taskId]);
        let seq = row?.events ?? 0;
        if (row === undefined) yield* tx.rows.run('INSERT INTO tasks (id, events) VALUES (?, 0)', [taskId]);
        for (const entry of entries)
          yield* tx.rows.run('INSERT INTO task_events (task, seq, doc) VALUES (?, ?, ?)', [
            taskId,
            ++seq,
            typeof entry === 'string' ? docOfLine(entry) : JSON.stringify(entry),
          ]);
        yield* tx.rows.run('UPDATE tasks SET events = ? WHERE id = ?', [seq, taskId]);
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
