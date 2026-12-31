/**
 * The teardown sweep's part for the transcripts of ended runs and the work folders of folder runs: what is removed, and how a removal cut
 * short is finished. Each is marked on the run's row before the first file goes (`let_go`; `pruned.work`), only while the row is at the stamp
 * it was judged at, so no try is taken that needs what is going, and a later sweep that finds the mark and the files finishes at once. A
 * transcript goes through the runtime (`Engine.removeRecords`), which leaves one in the machine user's own folder; a work folder by the
 * store's own paths.
 */
import { Effect, Exit } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { emitStoreLines } from '../feed/feed.verb.ts';
import { foldersLine } from '../feed/index.ts';
import { freedBytes } from '../forget/prune/freed.store.ts';
import { whyOf } from '../pace/paced.verb.ts';
import { RunId } from '../record/record.model.ts';
import { runTasks, type LetGo } from '../record/record.ts';
import { EngineService } from '../runtime-client.ts';
import type { EndedRow, TeardownFound, TranscriptsFound } from '../runs/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { workFoldersOf, workRemoved } from '../store-files/paths.store.ts';
import type { Retention } from './retention.verb.ts';
import { foldersNews, transcriptsLook, transcriptsStay } from './teardown.ts';

/** The most runs one sweep lets the transcripts of go: they go in one call of the runtime, which reads every journal once for all. */
const TRANSCRIPTS_A_SWEEP = 20;

/** What a sweep reads once of what bears on the folders of every run. */
type FoldersSweep = {
  readonly now: number;
  readonly keeps: boolean;
  readonly retentionIn: (factory: string) => Retention;
  readonly followed: ReadonlySet<string>;
};

/** A run whose transcripts are to go: its row, and every task of it the engine keeps, so none of its own still names a session. */
type ToLetGo = { readonly row: EndedRow; readonly tasks: readonly string[] };

/** The bytes the transcripts of `row` that are there take, as last measured. */
const letGoBytes = (row: EndedRow) => row.transcripts.reduce((sum, t) => sum + (t.there ? (t.size ?? 0) : 0), 0);

/** The tasks of the run at `row` the engine keeps, or null where one of them is not settled. */
const tasksToLetGo = Effect.fnUntraced(function* (row: EndedRow) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(row.id));
  const named = [...new Set([...runTasks(run), ...row.transcripts.flatMap((t) => (t.task === null ? [] : [t.task]))])];
  const { views, unreadable } = yield* (yield* EngineService).list(named);
  if (unreadable.length > 0 || views.some((view) => !view.state.settled)) return null;
  return views.map((view) => view.state.taskId);
});

/** What one call of the runtime left of the transcripts of the tasks asked: why, by session. */
const recordsGoneOf = Effect.fnUntraced(function* (tasks: readonly string[]) {
  const report = yield* (yield* EngineService).removeRecords(tasks, { yes: true });
  const left = new Map<string, { readonly shared: boolean; readonly message: string }>();
  for (const { sessions } of report.tasks)
    for (const { sessionId, left: stays } of sessions) {
      const [first] = stays;
      if (first === undefined) continue;
      const shared = stays.every((l) => l.reason === 'Named');
      const by = stays.flatMap((l) => l.tasks ?? []);
      left.set(sessionId, {
        shared,
        message: shared
          ? `the session ${sessionId} is also ${by.join(', ')}'s, whose transcript is still kept`
          : `${first.path} was left where it is (${first.reason})`,
      });
    }
  return left;
});

/** The transcripts of `going` removed, each run marked already: what is found of each after. One refusal of the batch is asked run by run. */
const letGo = Effect.fnUntraced(function* (going: readonly ToLetGo[], now: number) {
  const { products } = yield* RunDoor;
  const found = new Map<string, TranscriptsFound>();
  const together = yield* Effect.exit(recordsGoneOf(going.flatMap(({ tasks }) => tasks)));
  for (const { row, tasks } of going) {
    const exit = Exit.isSuccess(together) ? together : yield* Effect.exit(recordsGoneOf(tasks));
    if (Exit.isFailure(exit)) {
      found.set(row.id, transcriptsStay(row, { shared: false, message: whyOf(exit.cause) }, now));
      continue;
    }
    const there = row.transcripts.flatMap((t) => (t.there ? [t.session] : []));
    const stays = there.flatMap((session) => exit.value.get(session) ?? []);
    yield* products.removed(RunId.read(row.id), { kinds: ['transcript'], sessions: there.filter((session) => !exit.value.has(session)) });
    const [first] = stays;
    found.set(
      row.id,
      first === undefined
        ? { state: 'done', reason: null, message: null, bytes: row.letGo?.bytes ?? 0, again: null }
        : transcriptsStay(row, { shared: stays.every((s) => s.shared), message: first.message }, now),
    );
  }
  return found;
});

/** The run at `row` marked as letting its transcripts go, while it is where it was judged: the row as it is then, or null where it moved. */
const markedLetGo = Effect.fnUntraced(function* (row: EndedRow, mark: LetGo) {
  const { runs } = yield* RunDoor;
  if (!(yield* runs.letGo(RunId.read(row.id), mark, row.stamp))) return null;
  const [now] = yield* runs.ended([row.id]);
  return now === undefined ? null : ({ ...row, stamp: now.stamp, closed: now.closed, letGo: mark } satisfies EndedRow);
});

/**
 * The transcripts of the runs due for a look: where each run's stand, with those whose days are over removed, `TRANSCRIPTS_A_SWEEP` runs
 * at most, the others left due. Answers the rows as they are after, without those that moved meanwhile, and what was found by run.
 * @param rows The ended runs due for a look.
 * @param sweep What the sweep read once.
 */
export const transcriptsSwept = Effect.fn('teardown.transcripts')(function* (rows: readonly EndedRow[], sweep: FoldersSweep) {
  const { now, keeps, retentionIn, followed } = sweep;
  const at = new Date(now).toISOString();
  const found = new Map<string, TranscriptsFound>();
  const after = new Map<string, EndedRow>(rows.map((row) => [row.id, row]));
  const going: ToLetGo[] = [];
  for (const row of rows) {
    const look = transcriptsLook(row, { days: retentionIn(row.factory).transcripts.days, keeps, followed: followed.has(row.id), now });
    if (look === 'none') continue;
    if (look === 'go') {
      if (going.length === TRANSCRIPTS_A_SWEEP) {
        found.set(row.id, { state: 'owed', reason: null, message: null, again: now });
        continue;
      }
      const tasks = yield* tasksToLetGo(row);
      if (tasks === null) {
        found.set(row.id, transcriptsStay(row, { shared: false, message: 'a task of the run is not settled' }, now));
        continue;
      }
      const covered = tasks.every((task) => row.letGo?.tasks.includes(task) ?? false);
      const marked = covered ? row : yield* markedLetGo(row, { at, tasks, bytes: letGoBytes(row) });
      if (marked === null) after.delete(row.id);
      else after.set(row.id, marked);
      if (marked !== null) going.push({ row: marked, tasks });
      continue;
    }
    if (!('gone' in look)) {
      found.set(row.id, look);
      continue;
    }
    const tasks = [...new Set([...(row.letGo?.tasks ?? []), ...row.transcripts.flatMap((t) => (t.task === null ? [] : [t.task]))])];
    const marked = yield* markedLetGo(row, { at, tasks, bytes: 0, ...(look.gone === 'early' ? { early: true as const } : {}) });
    if (marked === null) after.delete(row.id);
    else {
      after.set(row.id, marked);
      const done = transcriptsLook(marked, { days: 0, keeps, followed: false, now });
      if (typeof done === 'object' && 'state' in done) found.set(row.id, done);
    }
  }
  if (going.length > 0) for (const [id, one] of yield* letGo(going, now)) found.set(id, one);
  yield* Effect.annotateCurrentSpan({ looked: rows.length, let_go: going.length });
  return { rows: [...after.values()], found };
});

/**
 * The work folder of the folder run at `row` removed, with its cache: the run marked first, while it is where it was judged, but for one
 * marked before, whose removal is finished. Answers why it still stands where it does, or null where the run moved.
 * @param row The ended run's row.
 * @param now The time now, in milliseconds since the epoch.
 */
export const workFolderRemoved = Effect.fn('teardown.workFolder')(function* (row: EndedRow, now: number) {
  const home = yield* StoreRoot;
  const { runs, products } = yield* RunDoor;
  const id = RunId.read(row.id);
  if (row.work === null) {
    const bytes = (yield* freedBytes(workFoldersOf(home, row.id))).reduce((sum, n) => sum + n, 0);
    const at = new Date(now).toISOString();
    if (!(yield* runs.prune(id, { at, worktrees: [], work: { at, bytes } }, row.stamp))) return null;
  }
  const exit = yield* Effect.exit(Effect.tryPromise(() => workRemoved(home, row.id)));
  if (Exit.isSuccess(exit)) yield* products.removed(id, { kinds: ['work', 'cache'] });
  return { left: Exit.isSuccess(exit) ? [] : [{ path: workFoldersOf(home, row.id)[0] ?? '', unread: whyOf(exit.cause) }] };
});

/**
 * What the feed is told of the folders of runs looked at, before what was found is written: the looks whose lines were taken, or that had
 * none. One whose line the feed would not take is left out, so nothing is written as announced that nobody was told.
 * @param looks Each run's row, and what is to be written of it.
 */
export const foldersTold = Effect.fn('teardown.told')(function* <L extends { readonly row: EndedRow; readonly wrote: { readonly found: TeardownFound } }>(
  looks: readonly L[],
) {
  const at = new Date().toISOString();
  const news = looks.map((look) => ({ look, lines: foldersNews(look.row, look.wrote.found) }));
  const lines = news.flatMap(({ look, lines: said }) => said.map(({ reason, note }) => foldersLine(reason, look.row.id, note, at)));
  if (lines.length === 0) return looks;
  const exit = yield* Effect.exit(emitStoreLines(lines));
  if (Exit.isSuccess(exit)) return looks;
  yield* Effect.logWarning(`the feed's lines of the folders that are to go were not written, so none goes: ${whyOf(exit.cause)}`);
  return news.filter((one) => one.lines.length === 0).map(({ look }) => look);
});
