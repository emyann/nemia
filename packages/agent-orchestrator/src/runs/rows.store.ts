/**
 * A run's rows, written and read inside a transaction of the keyspace (`KeyTxn`): the run's row in `runs` and the rows that hang from it
 * — its asks (`run_asks`), the words said before a step was filed (`run_said`), the duties programs hold of it (`run_duties`), what was
 * told of its lifecycle events (`run_events`), the claims its nodes hold on the runs they started (`run_children`). Every write that
 * names a run puts the run's row in the same transaction (`runPut`), through the shared table write, and what it moves of the row besides
 * its revision is `runWriteMoves`' (`run-status/run-row.ts`). The Run door's layers are built on these.
 */
import { Clock, Effect, Option, Schema } from 'effect';
import { KeyRefused, type Cell, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { tableKeyOf, tableRowOf } from '../keyspace/index.ts';
import { ENDED } from './ended.ts';
import { runStatusKey } from './run-keys.ts';
import { runWriteMoves, type RunPart } from '../run-status/index.ts';

/** The namespace every run's row is in: runs are cluster-scoped, their own namespace a column of the row. */
const NAMESPACE = '';

/** What a read of the rows needs: the transaction's, or the keyspace's, `rows.all`. */
export type RowReads = { readonly rows: { readonly all: KeyTxn['rows']['all'] } };

/**
 * The revision of the run's row and the one it was made at, which tells it from another made under its id; undefined where it has none.
 * @param tx The transaction, or the keyspace.
 * @param id The run's id.
 */
export const runRow = (tx: RowReads, id: string) =>
  Effect.map(
    tx.rows.all<{ readonly revision: number; readonly created: number }>(
      'SELECT revision, created_revision AS created FROM runs WHERE namespace = ? AND name = ?',
      [NAMESPACE, id],
    ),
    (rows) => rows[0],
  );

/**
 * Whether the run is at rest, so nothing of it reads or writes its files: it finished, and no write opened it again since.
 * @param tx The transaction, or the keyspace.
 * @param id The run's id.
 */
export const runRests = (tx: RowReads, id: string) =>
  Effect.map(
    tx.rows.all("SELECT 1 FROM runs WHERE namespace = ? AND name = ? AND open = 0 AND state = 'finished'", [NAMESPACE, id]),
    (rows) => rows.length > 0,
  );

/**
 * Whether the run's row still is at `stamp`, as `tx` reads it.
 * @param tx Where to read, a transaction or the keyspace.
 * @param id The run's id.
 * @param stamp The stamp it was read at.
 */
export const standsAt = (tx: RowReads, id: string, stamp: string) =>
  Effect.map(
    tx.rows.all<{ readonly n: number }>("SELECT COUNT(*) AS n FROM runs WHERE namespace = '' AND name = ? AND stamp_revision = ?", [
      id,
      Number(stamp),
    ]),
    ([row]) => (row?.n ?? 0) > 0,
  );

/** What is left of a factory's runs: how many, those not finished, each with whether it is called off, and the first finished ones. */
export type FactoryRunsLeft = {
  readonly count: number;
  readonly unfinished: readonly { readonly run: string; readonly cancelled: boolean }[];
  readonly finished: readonly string[];
};

/**
 * The runs of a factory that are still there: counted, those not finished, one a pass has not judged yet among them, and the newest of
 * the finished, so a run that waits on another goes before the one it waits on.
 * @param tx Where to read, a transaction or the keyspace.
 * @param factory The factory's name.
 * @param most How many finished runs are named at most.
 */
export const factoryRunsLeft = (tx: RowReads, factory: string, most: number) =>
  Effect.gen(function* () {
    const of = "FROM runs WHERE namespace = '' AND run_namespace = ?";
    const [counted] = yield* tx.rows.all<{ readonly n: number }>(`SELECT COUNT(*) AS n ${of}`, [factory]);
    const unfinished = yield* tx.rows.all<{ readonly name: string; readonly cancelled: string | null }>(
      `SELECT name, cancelled ${of} AND state IS NOT 'finished' ORDER BY name`,
      [factory],
    );
    const finished =
      most === 0
        ? []
        : yield* tx.rows.all<{ readonly name: string }>(`SELECT name ${of} AND state = 'finished' ORDER BY created_revision DESC LIMIT ?`, [
            factory,
            most,
          ]);
    return {
      count: counted?.n ?? 0,
      unfinished: unfinished.map(({ name, cancelled }) => ({ run: name, cancelled: cancelled !== null })),
      finished: finished.map(({ name }) => name),
    } satisfies FactoryRunsLeft;
  });

/** A run as the disk sweep places what it finds under it: `rests` is 1 once it is over or was never opened. */
export type RunPlace = {
  readonly name: string;
  readonly factory: string;
  readonly stamp: number;
  readonly created: number;
  readonly rests: number;
};

/**
 * Every run's place: its factory, the stamp its row stands at, the revision it was made at, and whether it is at rest.
 * @param tx Where to read, a transaction or the keyspace.
 */
export const runPlaces = (tx: RowReads) =>
  tx.rows.all<RunPlace>(
    `SELECT name, run_namespace AS factory, stamp_revision AS stamp, created_revision AS created,
       (open = 0 OR COALESCE(state = 'finished', 0)) AS rests
     FROM runs WHERE namespace = ''`,
  );

/**
 * The frozen records a run's record names, which a live run keeps (`run_frozen`): each must be there, and is named by one row.
 * @param tx The transaction.
 * @param id The run's id.
 * @param points The keys of the frozen records.
 */
const pointedTo = (tx: KeyTxn, id: string, points: readonly string[]) =>
  Effect.gen(function* () {
    const targets = [...new Set(points)];
    for (const target of targets)
      if ((yield* tx.docGet(target)) === undefined)
        return yield* new KeyRefused({ refusal: 'dangling', key: tableKeyOf('runs', NAMESPACE, id), at: null, pointer: target });
    yield* tx.rows.run('DELETE FROM run_frozen WHERE run_namespace = ? AND run = ?', [NAMESPACE, id]);
    for (const target of targets)
      yield* tx.rows.run('INSERT INTO run_frozen (run_namespace, run, frozen_namespace, frozen) VALUES (?, ?, ?, ?)', [
        NAMESPACE,
        id,
        NAMESPACE,
        tableRowOf(target)?.name ?? target,
      ]);
  });

/**
 * The run's row written: made where it has none, else changed in the columns given, its revision moved, its stamp moved where `part`
 * moves them and the run opened again where it opens it (`runWriteMoves`), and its change logged, all in `tx`. A write that moves the
 * stamp makes the teardown sweep look at the run at once, and one that is activity starts its delay again and forgets what was found.
 * A status write, one of what the teardown sweep found, or a listing of the run's files, is announced under the key the run
 * controller's own writes are (`runStatusKey`), which wakes no run.
 * @param tx The transaction.
 * @param id The run's id.
 * @param part The part of the run the write changes.
 * @param columns The columns the write sets; a row made needs its `doc` and `run_namespace`.
 * @param points The keys of the frozen records the run's record names, where the write is of the record: kept pointed to, which it
 * fails `KeyRefused` for where one is not live.
 */
export const runPut = (tx: KeyTxn, id: string, part: RunPart, columns: Readonly<Record<string, Cell>>, points?: readonly string[]) =>
  Effect.gen(function* () {
    const there = yield* runRow(tx, id);
    const moves = runWriteMoves(part);
    const now = yield* Clock.currentTimeMillis;
    const put = yield* tx.put('runs', {
      verb: there === undefined ? 'create' : 'update',
      namespace: NAMESPACE,
      name: id,
      expected: null,
      columns: {
        ...columns,
        ...(moves.opens ? { open: 1 } : {}),
        ...(moves.stamp ? { teardown_due: now } : {}),
        ...(moves.activity ? { active_ms: now, teardown: null } : {}),
      },
      files: [],
      revisionColumns: moves.stamp ? ['stamp_revision'] : [],
      ...(part === 'status' || part === 'teardown' || part === 'products' ? { published: runStatusKey(id) } : {}),
    });
    if (points !== undefined) yield* pointedTo(tx, id, points);
    return put;
  });

/**
 * The run's row written for `part` where it has one: false, nothing written, where it has none.
 * @param tx The transaction.
 * @param id The run's id.
 * @param part The part of the run the write changes.
 * @param columns The columns the write sets.
 */
export const runPutIfThere = (tx: KeyTxn, id: string, part: RunPart, columns: Readonly<Record<string, Cell>> = {}) =>
  Effect.gen(function* () {
    if ((yield* runRow(tx, id)) === undefined) return false;
    yield* runPut(tx, id, part, columns);
    return true;
  });

/**
 * The run's row due a look of the teardown sweep now, where none was found of its transcripts yet.
 * @param tx The transaction.
 * @param id The run's id.
 */
export const transcriptsToLook = (tx: KeyTxn, id: string) =>
  tx.rows.run(
    "UPDATE runs SET teardown_due = 0 WHERE namespace = '' AND name = ? AND (teardown_due IS NULL OR teardown -> '$.transcripts' IS NULL)",
    [id],
  );

/**
 * The run's row and every row that hangs from it removed, in `tx`: its asks, its words, its duties, what was told of its events, the
 * claims it holds as a parent and the one its parent holds on it, its labels and the frozen records it names. The rows that hang from an id
 * with no row of its own go too (the asks and words a run left behind); false where there was no row of the run itself.
 * @param tx The transaction.
 * @param id The run's id.
 */
export const runRemoved = (tx: KeyTxn, id: string) =>
  Effect.gen(function* () {
    const there = (yield* runRow(tx, id)) !== undefined;
    if (there) yield* tx.put('runs', { verb: 'delete', namespace: NAMESPACE, name: id, expected: null, columns: {}, files: [] });
    yield* tx.rows.run('DELETE FROM run_asks WHERE run = ?', [id]);
    yield* tx.rows.run('DELETE FROM run_said WHERE run = ?', [id]);
    yield* tx.rows.run('DELETE FROM run_duties WHERE run = ?', [id]);
    yield* tx.rows.run('DELETE FROM run_events WHERE run = ?', [id]);
    yield* tx.rows.run('DELETE FROM run_children WHERE parent = ? OR child = ?', [id, id]);
    yield* tx.rows.run("DELETE FROM labels WHERE kind = 'runs' AND namespace = ? AND name = ?", [NAMESPACE, id]);
    yield* tx.rows.run('DELETE FROM run_frozen WHERE run_namespace = ? AND run = ?', [NAMESPACE, id]);
    return there;
  });

/** What a listing of the run's files reads of its row: which run it is, whose, how many tasks it filed, what is said of its folders. */
export type RunToList = {
  readonly revision: number;
  readonly seen: number;
  readonly created: number;
  readonly factory: string;
  readonly factoryCreated: number | null;
  readonly finished: number;
  readonly filed: number;
  readonly removed: number;
};

/**
 * The run's row as a listing of its files reads it, undefined where it has none.
 * @param tx The transaction, or the keyspace.
 * @param id The run's id.
 */
export const runToList = (tx: RowReads, id: string) =>
  Effect.map(
    tx.rows.all<RunToList>(
      `SELECT r.revision, r.products_seen AS seen, r.created_revision AS created, r.run_namespace AS factory,
         (SELECT f.created_revision FROM factories AS f WHERE f.namespace = '' AND f.name = r.factory) AS factoryCreated,
         COALESCE(r.state = 'finished', 0) AS finished,
         (SELECT COALESCE(SUM(COALESCE(json_array_length(e.value, '$.tries'), 0) + (e.value ->> '$.taskId' IS NOT NULL)), 0)
          FROM json_each(CASE WHEN json_valid(r.doc) THEN r.doc ELSE '{}' END, '$.steps') AS e WHERE e.type = 'object') AS filed,
         CASE WHEN json_valid(r.pruned) THEN json_type(r.pruned, '$.artifacts') IS NOT NULL ELSE 0 END AS removed
       FROM runs AS r WHERE r.namespace = '' AND r.name = ?`,
      [id],
    ),
    ([row]) => row,
  );

/**
 * Those of the runs `ids` a row of the Run door still says, one whose own row is gone too: its asks, what was said to it, a run it started
 * or was started by, or its deletion under way.
 * @param tx The transaction, or the keyspace.
 * @param ids The runs' ids.
 */
export const runsSaid = (tx: RowReads, ids: readonly string[]) =>
  Effect.map(
    tx.rows.all<{ readonly name: string }>(
      `SELECT n.value AS name FROM json_each(?) AS n WHERE EXISTS (SELECT 1 FROM runs AS r WHERE r.namespace = '' AND r.name = n.value)
         OR EXISTS (SELECT 1 FROM run_forgetting AS r WHERE r.namespace = '' AND r.name = n.value)
         OR EXISTS (SELECT 1 FROM run_asks AS r WHERE r.run = n.value) OR EXISTS (SELECT 1 FROM run_said AS r WHERE r.run = n.value)
         OR EXISTS (SELECT 1 FROM run_children AS r WHERE r.parent = n.value) OR EXISTS (SELECT 1 FROM run_children AS r WHERE r.child = n.value)`,
      [JSON.stringify(ids)],
    ),
    (rows) => rows.map((row) => row.name),
  );

/**
 * Those of the runs `ids` whose transcripts were let go once their days were over (`letGo`), not `early` by another hand.
 * @param tx The transaction, or the keyspace.
 * @param ids The runs' ids.
 */
export const runsLetGo = (tx: RowReads, ids: readonly string[]) =>
  Effect.map(
    tx.rows.all<{ readonly name: string }>(
      "SELECT name FROM runs WHERE namespace = '' AND json_valid(letGo) AND letGo ->> '$.early' IS NULL AND name IN (SELECT value FROM json_each(?))",
      [JSON.stringify(ids)],
    ),
    (rows) => new Set(rows.map((row) => row.name)),
  );

/**
 * A step that filed a task, as the run's record and the rows of its try say it: 1 for signed once what it named was collected, and for
 * ended once its session did; and how many of its checks ended. A check at work reads `unfinished`, as one stopped does, so that word is
 * counted once the run is over, when none is at work; and whether one is at work, which none is once the run is over. Beside them, the
 * folder it works in, and when its try was filed, null where no row of the try is there yet.
 */
export type StepFiled = {
  readonly step: string;
  readonly task: string;
  readonly try: number;
  readonly signed: number;
  readonly ended: number;
  readonly checked: number;
  readonly checking: number;
  readonly workspace: string | null;
  readonly filedAt: string | null;
};

/**
 * The run's steps that filed a task, each at its last try.
 * @param tx The transaction, or the keyspace.
 * @param id The run's id.
 */
export const stepsFiled = (tx: RowReads, id: string) =>
  tx.rows.all<StepFiled>(
    `SELECT s.step, s.task, s.try, s.signed, s.workspace,
       (SELECT t.filed_at FROM tries AS t WHERE t.run = ?1 AND t.step = s.step AND t.try = s.try) AS filedAt,
       COALESCE((SELECT t.ended FROM tries AS t WHERE t.run = ?1 AND t.step = s.step AND t.try = s.try), 0) AS ended,
       (SELECT COUNT(*) FROM checks AS c WHERE c.run = ?1 AND c.step = s.step AND c.try = s.try
         AND (c.verdict <> 'unfinished' OR (c.verdict = 'unfinished' AND s.over))) AS checked,
       (NOT s.over AND EXISTS (SELECT 1 FROM checks AS c WHERE c.run = ?1 AND c.step = s.step AND c.try = s.try
         AND c.verdict = 'unfinished')) AS checking
     FROM (SELECT COALESCE(r.state = 'finished', 0) AS over, e.key AS step, e.value ->> '$.taskId' AS task, e.value ->> '$.workspace' AS workspace, COALESCE(json_array_length(e.value, '$.tries'), 0) + 1 AS try,
         COALESCE(e.value ->> '$.handedOff' = e.value ->> '$.taskId', 0)
           OR COALESCE(e.value ->> '$.filesRead.taskId' = e.value ->> '$.taskId', 0) AS signed
       FROM runs AS r, json_each(CASE WHEN json_valid(r.doc) THEN r.doc ELSE '{}' END, '$.steps') AS e
       WHERE r.namespace = '' AND r.name = ?1 AND e.type = 'object') AS s
     WHERE s.task IS NOT NULL`,
    [id],
  );

/**
 * The runs whose row moved since a listing of their files last looked at them, those at work first.
 * @param tx The transaction, or the keyspace.
 */
export const runsToLookAt = (tx: RowReads) =>
  Effect.map(
    tx.rows.all<{ readonly name: string }>('SELECT name FROM runs WHERE revision > products_seen ORDER BY open DESC, name'),
    (rows) => rows.map((row) => row.name),
  );

/**
 * The run said looked at by a listing of its files, in `tx`, its revision not moved.
 * @param tx The transaction.
 * @param id The run's id.
 * @param revision The revision its row was read at; the one it is at now where not given.
 */
export const runLookedAt = (tx: KeyTxn, id: string, revision?: number) =>
  tx.rows.run("UPDATE runs SET products_seen = COALESCE(?, revision) WHERE namespace = '' AND name = ?", [revision ?? null, id]);

/** A run's ask as its row holds it. */
export type AskRow = { readonly run: string; readonly name: string; readonly spent: number; readonly doc: string };

/**
 * The run's asks, waiting and spent.
 * @param tx The transaction, or the keyspace.
 * @param id The run's id.
 */
export const asksOf = (tx: RowReads, id: string) =>
  tx.rows.all<AskRow>('SELECT run, name, spent, doc FROM run_asks WHERE run = ? ORDER BY spent, name', [id]);

/** The kind, step and number an ask's name says (`retry-implement-2`), each null where it names none. */
const askPlace = (name: string) => {
  const [, of, step, n] = /^([a-z]+)-(.+)-(\d+)$/.exec(name) ?? [];
  return { of: of ?? null, step: step ?? null, n: n === undefined ? null : Number(n) } satisfies Record<string, Cell>;
};

const askAtIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ at: Schema.String })));

/**
 * The time an ask's text says it was written, or null where it says none.
 * @param doc The ask's text.
 */
export const askAt = (doc: string) => Option.match(askAtIn(doc), { onNone: () => null, onSome: (held) => held.at });

/**
 * A waiting ask of the run written, over the one there where `over`, in `tx`: false, nothing written, where one is there and `over` is not
 * asked.
 * @param tx The transaction.
 * @param id The run's id.
 * @param name The ask's name.
 * @param doc What it holds.
 * @param over Whether the ask there is written over.
 */
export const askWritten = (tx: KeyTxn, id: string, name: string, doc: string, over: boolean) =>
  Effect.gen(function* () {
    const there = yield* tx.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM run_asks WHERE run = ? AND spent = 0 AND name = ?', [
      id,
      name,
    ]);
    if (there.length > 0 && !over) return false;
    const place = askPlace(name);
    if (there.length > 0)
      yield* tx.rows.run('UPDATE run_asks SET doc = ?, at = ? WHERE run = ? AND spent = 0 AND name = ?', [doc, askAt(doc), id, name]);
    else
      yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, 0, ?, ?, ?, ?, ?)', [
        id,
        name,
        place.of,
        place.step,
        place.n,
        askAt(doc),
        doc,
      ]);
    yield* runPutIfThere(tx, id, 'ask');
    return true;
  });

/**
 * The first name under the run's spent asks no ask holds: the plain name, else `.2`, `.3`, …
 * @param held The names of the spent asks.
 * @param name The ask's plain name.
 */
const doneNameFree = (held: ReadonlySet<string>, name: string) => {
  for (let k = 1; k <= 1000; k++) {
    const done = k === 1 ? name : `${name}.${k}`;
    if (!held.has(done)) return done;
  }
  return `${name}.1001`;
};

/**
 * Each named waiting ask of the run moved to its spent asks, in `tx`, its text made by `value` where given: one already gone is
 * passed over.
 * Answers the names the asks were spent under.
 * @param tx The transaction.
 * @param id The run's id.
 * @param names The asks' names.
 * @param value What a spent ask holds, given what it held; its own text where not given.
 */
export const asksSetAside = (tx: KeyTxn, id: string, names: readonly string[], value?: (text: string) => string) =>
  Effect.gen(function* () {
    const moved: string[] = [];
    if (names.length === 0) return moved;
    const rows = yield* asksOf(tx, id);
    const held = new Set(rows.filter((r) => r.spent === 1).map((r) => r.name));
    for (const name of new Set(names)) {
      const at = rows.find((r) => r.spent === 0 && r.name === name);
      if (at === undefined) continue;
      const done = doneNameFree(held, name);
      held.add(done);
      yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, 1, NULL, NULL, NULL, NULL, ?)', [
        id,
        done,
        value === undefined ? at.doc : value(at.doc),
      ]);
      yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = 0 AND name = ?', [id, name]);
      moved.push(done);
    }
    if (moved.length > 0) yield* runPutIfThere(tx, id, 'ask');
    return moved;
  });

/**
 * The ended runs of a factory made due for a look, in the transaction that writes its days: none is left waiting on the days before.
 * @param tx The transaction.
 * @param factory The factory whose days are written.
 */
export const foldersDueIn = (tx: KeyTxn, factory: string) =>
  tx.rows.run(`UPDATE runs SET teardown_due = 0 WHERE namespace = '' AND run_namespace = ? AND ${ENDED}`, [factory]);
