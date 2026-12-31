/**
 * The rows of the folders runs leave behind: the one writer of `run_folders`. Two readers of the disk feed it, and one pure function judges
 * both (`folderWritten`): a look, which reads names alone and says what is there (`foldersFollowed`), and the disk sweep's walk, which says
 * how large each is (`measured`). The look is taken again before a size is written, so a walk from before a clean-up brings no
 * folder back. What a step left in its work folder is counted once a sign-off (`leftDue`), and kept on that folder's row.
 *
 * Every write is one transaction that finds the run's row where the look read it, and is taken again where another write came between
 * (`overtaken`). It is announced once, under the run, and only where something changed.
 *
 * A folder is said by its kind and its name (`runFolderOf`), never by a path, so no caller can hand one of a person's.
 */
import type { Refusal } from '../refusal/refusal.ts';
import { Effect } from 'effect';
import type { Storage, WorkLeft } from 'objects';
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { Marking } from '../runs/marks.store.ts';
import {
  runLookedAt,
  runPlaces,
  runPutIfThere,
  runRow,
  runToList,
  standsAt,
  transcriptsToLook,
  type RowReads,
  type RunToList,
  type StepFiled,
} from '../runs/rows.store.ts';
import {
  folderClass,
  folderWritten,
  isLeftBehind,
  leftDue,
  type FolderMeasure,
  type FolderRow,
  type RunFolder,
  type RunFolderKind,
  type RunFolderState,
  type StepAt,
} from './index.ts';
import { checkTaskOf, stepTaskId } from '../record/record.ts';
import { runFoldersThere, workFilesNow, workFolderNamed } from './paths.store.ts';

/** A transcript a harness keeps of a session in a folder it was handed: the session's id, its task, and its bytes, null if not measured. */
export type Transcript = { readonly session: string; readonly task: string; readonly size: number | null };

/** What the disk sweep read of a run at rest, or of its transcripts alone where it is at work. */
export type Measured = {
  /** The run's stamp as the sweep read it: a run that moved since is written no size. */
  readonly stamp: string;
  /** The size of each folder walked, by `folderKey`, null for one a name of which did not read; empty for a run at work. */
  readonly sizes: ReadonlyMap<string, FolderMeasure | null>;
  /** Every transcript of the run, or null where the runtime could not say them all: none is then judged gone. */
  readonly transcripts: readonly Transcript[] | null;
};

/** Whose a run is, its stamp, whether its row says it is at rest, finished or closed, and whether a row says a folder of it is there. */
type RunHeld = { readonly factory: string; readonly stamp: string; readonly atRest: boolean; readonly folders: boolean };

/** What the disk sweep reads of the rows: every run, and the run of each task of a step or of a check. */
export type Holders = { readonly runs: ReadonlyMap<string, RunHeld>; readonly runOfTask: ReadonlyMap<string, string> };

/** A run of a factory and the bytes its files and folders hold. */
type LargeRun = { readonly run: string; readonly size: number };

/** The Run door's folders: what is written of them, and what their rows say. */
export type FolderMethods = {
  /** Write what the disk sweep read of the run's folders, over a look taken now. */
  readonly measured: (id: string, read: Measured) => Effect.Effect<void, Refusal>;
  /** Ask for a look at the run, whose folders a caller changed. */
  readonly lookAgain: (id: string) => Effect.Effect<void, Refusal>;
  /** Write the folders of these kinds gone, or, for transcripts, those of these sessions, which the caller removed. */
  readonly removed: (
    id: string,
    gone: { readonly kinds: readonly RunFolderKind[]; readonly sessions?: readonly string[] },
  ) => Effect.Effect<void, Refusal>;
  /** Every run the store has, and the run of each task. */
  readonly holders: () => Effect.Effect<Holders, Refusal>;
  /** What the steps of the run left in their work folders, by the task that signed off last there. */
  readonly workLeft: (id: string) => Effect.Effect<ReadonlyMap<string, WorkLeft>, Refusal>;
  /** What the run's files and folders come to. */
  readonly storage: (id: string) => Effect.Effect<Storage, Refusal>;
  /** What the files and folders of every run of a factory come to, and its `largest` runs. */
  readonly factoryStorage: (
    factory: string,
    largest: number,
  ) => Effect.Effect<Storage & { readonly largest: readonly LargeRun[] }, Refusal>;
};

/**
 * A folder's kind and name as one key.
 */
export const folderKey = ({ kind, name }: RunFolder) => `${kind}/${name}`;

/** A folder's row as it is judged. */
type FolderAt = {
  readonly kind: RunFolderKind;
  readonly name: string;
  readonly state: RunFolderState;
  readonly size: number | null;
  readonly files: number | null;
  readonly leftStep: string | null;
  readonly leftTry: number | null;
  readonly leftTask: string | null;
  readonly leftFiles: number | null;
};

const foldersAt = (tx: RowReads, id: string, created: number) =>
  tx.rows.all<FolderAt>(
    `SELECT kind, name, state, size, files, left_step AS leftStep, left_try AS leftTry, left_task AS leftTask, left_files AS leftFiles
     FROM run_folders WHERE run = ? AND run_created = ? ORDER BY kind, name`,
    [id, created],
  );

/** A try of a step, or a check of one, by its name: its task, null in a row written before rows named it. */
type TaskAt = {
  readonly run: string;
  readonly step: string;
  readonly try: number;
  readonly name: string | null;
  readonly task: string | null;
};

/** The tries of steps and their checks. */
const TASKS = `SELECT run, step, try, NULL AS name, task FROM tries UNION ALL SELECT run, step, try, name, task FROM checks`;

/** The task of a try or of a check: the one its row names, else the id it was filed under. */
const taskOf = (at: TaskAt) => {
  if (at.task !== null) return at.task;
  const own = stepTaskId({ id: at.run }, at.step, at.try);
  return at.name === null ? own : checkTaskOf(own, at.name);
};

/** The tasks of the run's steps and of their checks. */
const tasksOf = (tx: RowReads, id: string) =>
  Effect.map(tx.rows.all<TaskAt>(`SELECT * FROM (${TASKS}) WHERE run = ?`, [id]), (rows) => [...new Set(rows.map(taskOf))]);

/** One folder as a look found it, and the session's task where it is a transcript. */
type Seen = RunFolder & { readonly task: string | null; readonly measure: FolderMeasure | null };

/** What became of a write: the run is gone, another write came between, or it is written, the run's row then at `revision`. */
type Wrote = 'gone' | 'overtaken' | { readonly revision: number; readonly wrote: boolean };

/**
 * `body` run in one transaction where the run's row is as it was read (`run`), which answers whether it changed what a reader is told; the
 * run is then put once for its files, and stays looked at where it was.
 */
const whereItStands = ({ inside }: Marking, id: string, run: RunToList, body: (tx: KeyTxn) => Effect.Effect<boolean>) =>
  inside((tx) =>
    Effect.gen(function* () {
      const now = yield* runToList(tx, id);
      if (now === undefined || now.created !== run.created) return 'gone' as const;
      if (now.revision !== run.revision) return 'overtaken' as const;
      const wrote = yield* body(tx);
      if (!wrote) return { revision: now.revision, wrote };
      yield* runPutIfThere(tx, id, 'products');
      if (now.seen === now.revision) yield* runLookedAt(tx, id);
      return { revision: (yield* runRow(tx, id))?.revision ?? now.revision, wrote };
    }),
  ) satisfies Effect.Effect<Wrote, unknown>;

/** A folder's row to be written: which folder, whose session's it is where it is a transcript, and what the row then says. */
type FolderPut = RunFolder & { readonly task: string | null; readonly row: FolderRow };

/** What a look at the folders writes of their rows: `seen` is what it found, and a row of a kind `judges` takes and not in it is gone. */
const putsOf = (rows: readonly FolderAt[], seen: readonly Seen[], judges: (kind: RunFolderKind) => boolean) => {
  const held = new Map(rows.map((row) => [folderKey(row), row]));
  const found = new Map(seen.map((one) => [folderKey(one), one]));
  const puts: FolderPut[] = [];
  for (const key of new Set([...held.keys(), ...found.keys()])) {
    const [row, one] = [held.get(key), found.get(key)];
    const folder = one ?? row;
    if (folder === undefined || !judges(folder.kind)) continue;
    const write = folderWritten(
      row === undefined ? null : { state: row.state, measure: row.size === null ? null : { size: row.size, files: row.files } },
      { there: one !== undefined, measure: one?.measure ?? null },
    );
    if (write.kind === 'put') puts.push({ kind: folder.kind, name: folder.name, task: one?.task ?? null, row: write.row });
  }
  return puts;
};

/**
 * The rows `puts` names written where the run is as it was read (`whereItStands`), which every write of a row moves, so what was judged
 * before the transaction holds in it. Nothing to write opens none.
 */
const foldersPut = (marking: Marking, id: string, run: RunToList, puts: readonly FolderPut[]) =>
  puts.length === 0
    ? Effect.succeed<Wrote>({ revision: run.revision, wrote: false })
    : whereItStands(marking, id, run, (tx) =>
        Effect.gen(function* () {
          for (const { kind, name, task, row } of puts)
            yield* tx.rows.run(
              `INSERT INTO run_folders (run, run_created, factory, factory_created, kind, name, task, state, size, files, measured_at, gone_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, CASE WHEN ?9 IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END, NULL)
               ON CONFLICT (run, run_created, kind, name) DO UPDATE SET state = excluded.state, size = excluded.size, files = excluded.files,
                 measured_at = CASE WHEN excluded.state = 'gone' THEN measured_at ELSE excluded.measured_at END,
                 gone_at = CASE WHEN excluded.state = 'gone' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END,
                 left_step = CASE WHEN state = 'there' THEN left_step END, left_try = CASE WHEN state = 'there' THEN left_try END,
                 left_task = CASE WHEN state = 'there' THEN left_task END, left_files = CASE WHEN state = 'there' THEN left_files END,
                 left_bytes = CASE WHEN state = 'there' THEN left_bytes END`,
              [
                id,
                run.created,
                run.factory,
                run.factoryCreated,
                kind,
                name,
                task,
                row.state,
                row.measure?.size ?? null,
                row.measure?.files ?? null,
              ],
            );
          if (puts.some(({ kind, row }) => kind === 'transcript' && row.state === 'there')) yield* transcriptsToLook(tx, id);
          return true;
        }),
      );

/** What a read of the disk rejects with, as the defect it is: the caller says it and goes on to the next run. */
const read = <A>(ask: () => Promise<A>) => Effect.promise(ask);

/** The folders there are of the run now, none measured. */
const lookOf = (home: string, ks: Keyspace, id: string) =>
  Effect.gen(function* () {
    const tasks = yield* tasksOf(ks, id);
    return yield* read(() => runFoldersThere(home, id, tasks));
  });

/** The last try that signed off in each work folder of the run, by the folder's name, null where none did, and each that works there. */
const workersOf = (id: string, steps: readonly StepFiled[]) => {
  const folders = new Map<string, { readonly last: StepFiled | null; readonly steps: readonly string[] }>();
  for (const step of steps) {
    const name = workFolderNamed(id, step.workspace);
    if (name === null) continue;
    const { last, steps: others } = folders.get(name) ?? { last: null, steps: [] };
    const later = step.signed === 1 && (last === null || (step.filedAt ?? '') >= (last.filedAt ?? ''));
    folders.set(name, { last: later ? step : last, steps: [...others, step.step] });
  }
  return folders;
};

/** The try a work folder was last counted at, null for one never counted. */
const countedAt = ({ leftStep, leftTry, leftTask }: FolderAt) =>
  (leftStep === null || leftTry === null || leftTask === null
    ? null
    : { step: leftStep, try: leftTry, task: leftTask }) satisfies StepAt | null;

/** A work folder counted: the try that signed off last there, and what it left. */
type Counted = { readonly name: string; readonly at: StepAt; readonly files: number; readonly bytes: number; readonly before: number };

/** What was left in each work folder of the run whose last sign-off was not counted yet. */
const leftNow = (home: string, ks: Keyspace, id: string, run: RunToList, steps: readonly StepFiled[]) =>
  Effect.gen(function* () {
    const workers = workersOf(id, steps);
    if (workers.size === 0) return [];
    const counted: Counted[] = [];
    for (const row of yield* foldersAt(ks, id, run.created)) {
      const worked = row.kind === 'work' && row.state === 'there' ? workers.get(row.name) : undefined;
      if (worked === undefined) continue;
      const last =
        worked.last === null ? null : ({ step: worked.last.step, try: worked.last.try, task: worked.last.task } satisfies StepAt);
      if (last === null || !leftDue(last, countedAt(row))) continue;
      const files = yield* read(() => workFilesNow(home, id, row.name, worked.steps));
      const left = files.filter(({ file, copies }) => (copies.length === 0 ? [null] : copies).every((copy) => isLeftBehind(file, copy)));
      const bytes = left.reduce((sum, { file }) => sum + file.size, 0);
      counted.push({ name: row.name, at: last, files: left.length, bytes, before: row.leftFiles ?? 0 });
    }
    return counted;
  });

/** What was counted written on the rows of the work folders: whether a reader is told something else than before. */
const leftWritten = (tx: KeyTxn, id: string, run: RunToList, counted: readonly Counted[]) =>
  Effect.gen(function* () {
    for (const { name, at, files, bytes } of counted)
      yield* tx.rows.run(
        `UPDATE run_folders SET left_step = ?, left_try = ?, left_task = ?, left_files = ?, left_bytes = ?
         WHERE run = ? AND run_created = ? AND kind = 'work' AND name = ?`,
        [at.step, at.try, at.task, files, bytes, id, run.created, name],
      );
    return counted.some(({ files, before }) => files > 0 || before > 0);
  });

/**
 * One look at the run's folders: a row for each there is, each that is gone said so, and what was left counted in each work folder whose
 * last sign-off was not counted. No size is read. Transcripts are left as they are, since the runtime alone finds them.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 * @param ks The keyspace.
 * @param id The run's id.
 * @param run The run's row as it was read before this look.
 * @param steps The steps of the run that filed a task, read with it.
 */
export const foldersFollowed = (home: string, marking: Marking, ks: Keyspace, id: string, run: RunToList, steps: readonly StepFiled[]) =>
  Effect.gen(function* () {
    const there = yield* lookOf(home, ks, id);
    const seen = there.map((folder) => ({ ...folder, task: null, measure: null }) satisfies Seen);
    const rows = yield* foldersAt(ks, id, run.created);
    const looked: Wrote = yield* foldersPut(
      marking,
      id,
      run,
      putsOf(rows, seen, (kind) => kind !== 'transcript'),
    );
    if (typeof looked === 'string') return looked;
    const at = { ...run, revision: looked.revision };
    const counted = yield* leftNow(home, ks, id, at, steps);
    if (counted.length === 0) return looked;
    const wrote: Wrote = yield* whereItStands(marking, id, at, (tx) => leftWritten(tx, id, at, counted));
    return typeof wrote === 'string' ? wrote : { ...wrote, wrote: looked.wrote || wrote.wrote };
  });

/** What the disk sweep read of the run's folders written over a look taken now; `overtaken` where another write came between. */
const measuredOnce = (home: string, marking: Marking, id: string, { stamp, sizes, transcripts }: Measured) =>
  Effect.gen(function* () {
    const ks = yield* marking.held;
    const run = ks === undefined ? undefined : yield* runToList(ks, id);
    if (ks === undefined || run === undefined) return 'gone' as const;
    const there = yield* lookOf(home, ks, id);
    const seen: Seen[] = [
      ...there.map((folder) => ({ ...folder, task: null, measure: sizes.get(folderKey(folder)) ?? null })),
      ...(transcripts ?? []).map(({ session, task, size }) => ({
        kind: 'transcript' as const,
        name: session,
        task,
        measure: size === null ? null : { size, files: null },
      })),
    ];
    const stands = yield* standsAt(ks, id, stamp);
    const said = stands ? seen : seen.map((one) => ({ ...one, measure: null }));
    const rows = yield* foldersAt(ks, id, run.created);
    return yield* foldersPut(
      marking,
      id,
      run,
      putsOf(rows, said, (kind) => transcripts !== null || kind !== 'transcript'),
    );
  });

/**
 * The run of each task of a step or of a check.
 * @param tx Where to read, a transaction or the keyspace.
 */
export const runsOfTasks = (tx: RowReads) =>
  Effect.map(tx.rows.all<TaskAt>(TASKS), (tasks) => new Map(tasks.map((at) => [taskOf(at), at.run])));

/** The rows of the folders a caller removed, said gone: those of `kinds`, of `sessions` alone where they are named. */
const removedOf = ({ inside }: Marking, id: string, kinds: readonly RunFolderKind[], sessions: readonly string[] | undefined) =>
  inside((tx) =>
    Effect.gen(function* () {
      const row = yield* runRow(tx, id);
      if (row === undefined) return;
      yield* tx.rows.run(
        `UPDATE run_folders SET state = 'gone', gone_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE run = ?1 AND run_created = ?4 AND state = 'there'
           AND kind IN (SELECT value FROM json_each(?2)) AND (?3 IS NULL OR name IN (SELECT value FROM json_each(?3)))`,
        [id, JSON.stringify(kinds), sessions === undefined ? null : JSON.stringify(sessions), row.created],
      );
      yield* runPutIfThere(tx, id, 'products');
    }),
  );

/** Every run, and the run of each task of a step or of a check. */
const holdersOf = (ks: RowReads) =>
  Effect.gen(function* () {
    const runs = yield* runPlaces(ks);
    const holding = new Set(
      (yield* ks.rows.all<{ readonly at: string }>(
        "SELECT DISTINCT run || '/' || run_created AS at FROM run_folders WHERE state = 'there'",
      )).map(({ at }) => at),
    );
    return {
      runs: new Map(
        runs.map(({ name, factory, stamp, created, rests }) => [
          name,
          { factory, stamp: String(stamp), atRest: rests === 1, folders: holding.has(`${name}/${created}`) },
        ]),
      ),
      runOfTask: yield* runsOfTasks(ks),
    } satisfies Holders;
  });

const NOTHING = { count: 0, size: 0 };

/** What no file and no folder comes to. */
const NO_STORAGE = {
  products: NOTHING,
  byproducts: { ...NOTHING, unmeasured: 0 },
  uploads: { ...NOTHING, unmeasured: 0 },
} satisfies Storage;

/** What folders of one kind come to. */
type KindSum = { readonly kind: RunFolderKind; readonly count: number; readonly size: number; readonly unmeasured: number };

/** The sums of the kept files and of the folders of each kind, as an object says them, each kind under its class. */
const storageOf = (products: Storage['products'] | undefined, kinds: readonly KindSum[]) => {
  const of = (wanted: ReturnType<typeof folderClass>) =>
    kinds
      .filter(({ kind }) => folderClass(kind) === wanted)
      .reduce((sum, one) => ({ count: sum.count + one.count, size: sum.size + one.size, unmeasured: sum.unmeasured + one.unmeasured }), {
        count: 0,
        size: 0,
        unmeasured: 0,
      });
  return { products: { ...(products ?? NOTHING) }, byproducts: of('byproduct'), uploads: of('upload') } satisfies Storage;
};

/** The sums of the folders `d` there are, by kind. */
const KIND_SUMS = `SELECT d.kind, COUNT(*) AS count, COALESCE(SUM(d.size), 0) AS size, COUNT(*) - COUNT(d.size) AS unmeasured FROM run_folders AS d`;

/** The sums of the kept files `p` of the files folders `f`. */
const PRODUCT_SUMS = `SELECT COUNT(*) AS count, COALESCE(SUM(p.size), 0) AS size
  FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id AND p.state = 'kept'`;

const runStorage = (ks: RowReads, id: string) =>
  Effect.gen(function* () {
    const at = [id, (yield* runRow(ks, id))?.created ?? null];
    const [products] = yield* ks.rows.all<Storage['products']>(`${PRODUCT_SUMS} WHERE f.run = ? AND f.run_created = ?`, at);
    const kinds = yield* ks.rows.all<KindSum>(
      `${KIND_SUMS} WHERE d.run = ? AND d.run_created = ? AND d.state = 'there' GROUP BY d.kind`,
      at,
    );
    return storageOf(products, kinds);
  });

/** The sums of the runs of a factory as it is now: one made before under its name is another. */
const factorySums = (ks: RowReads, factory: string, largest: number) =>
  Effect.gen(function* () {
    const [row] = yield* ks.rows.all<{ readonly created: number }>(
      "SELECT created_revision AS created FROM factories WHERE namespace = '' AND name = ?",
      [factory],
    );
    const at = [factory, row?.created ?? null];
    const [products] = yield* ks.rows.all<Storage['products']>(`${PRODUCT_SUMS} WHERE f.factory = ? AND f.factory_created IS ?`, at);
    const kinds = yield* ks.rows.all<KindSum>(
      `${KIND_SUMS} WHERE d.factory = ? AND d.factory_created IS ? AND d.state = 'there' GROUP BY d.kind`,
      at,
    );
    const runs = yield* ks.rows.all<LargeRun>(
      `SELECT run, SUM(size) AS size FROM (
         SELECT d.run, d.size FROM run_folders AS d WHERE d.factory = ?1 AND d.factory_created IS ?2 AND d.state = 'there'
         UNION ALL SELECT f.run, p.size FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id AND p.state = 'kept'
           WHERE f.factory = ?1 AND f.factory_created IS ?2)
       GROUP BY run HAVING SUM(size) > 0 ORDER BY size DESC, run LIMIT ?3`,
      [...at, largest],
    );
    return { ...storageOf(products, kinds), largest: runs };
  });

const workLeftOf = (ks: RowReads, id: string) =>
  Effect.gen(function* () {
    const rows = yield* ks.rows.all<WorkLeft & { readonly task: string }>(
      `SELECT left_task AS task, left_files AS files, left_bytes AS size FROM run_folders
       WHERE run = ? AND run_created = ? AND kind = 'work' AND state = 'there' AND left_files > 0`,
      [id, (yield* runRow(ks, id))?.created ?? null],
    );
    return new Map(rows.map(({ task, files, size }) => [task, { files, size }]));
  });

/**
 * What the steps of the run at `runs` left in their work folders, as one JSON text beside its row: a list of `{task, files, size}`, each
 * the task that signed off last in its folder.
 */
export const WORK_LEFT_OF = `(SELECT json_group_array(json_object('task', w.left_task, 'files', w.left_files, 'size', w.left_bytes))
  FROM run_folders AS w WHERE w.run = runs.name AND w.run_created = runs.created_revision AND w.kind = 'work' AND w.state = 'there'
    AND w.left_files > 0) AS work_left`;

/**
 * The Run door's folders, over where to write inside one transaction and where to read.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 */
export const folderMethods = (home: string, marking: Marking) => {
  const from = <A>(ask: (ks: Keyspace) => Effect.Effect<A, Refusal>, none: A) =>
    Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed(none) : ask(ks)));
  return {
    measured: (id, read) =>
      Effect.gen(function* () {
        while ((yield* measuredOnce(home, marking, id, read)) === 'overtaken');
      }),
    lookAgain: (id) => from(() => Effect.asVoid(marking.inside((tx) => runPutIfThere(tx, id, 'products'))), undefined),
    removed: (id, { kinds, sessions }) => from(() => removedOf(marking, id, kinds, sessions), undefined),
    holders: () => from<Holders>(holdersOf, { runs: new Map(), runOfTask: new Map() }),
    workLeft: (id) => from<ReadonlyMap<string, WorkLeft>>((ks) => workLeftOf(ks, id), new Map()),
    storage: (id) => from<Storage>((ks) => runStorage(ks, id), NO_STORAGE),
    factoryStorage: (factory, largest) => from((ks) => factorySums(ks, factory, largest), { ...NO_STORAGE, largest: [] as LargeRun[] }),
  } satisfies FolderMethods as FolderMethods;
};

/**
 * Every row of the run's folders removed, in `tx`, those of a run made before under its id too.
 * @param tx The transaction that removes the run.
 * @param id The run's id.
 */
export const foldersForgotten = (tx: KeyTxn, id: string) => tx.rows.run('DELETE FROM run_folders WHERE run = ?', [id]);
