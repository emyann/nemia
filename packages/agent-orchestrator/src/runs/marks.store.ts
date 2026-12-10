/**
 * A person's markers beside a run, as columns of its row in the `runs` table (`cancelled`, `pruned`, `hold`, `unheld`, `assignee`,
 * `unassigned`, `refresh`, `released`, `labels`), each the text its file held, the words said to a step before it was filed in
 * `run_said`, and `nemia delete runs`'s marker as a row of `run_forgetting`, which outlives the run's row. Each write is the put of the
 * run's row (`runPut`, `rows.store.ts`) in one transaction with whatever else it changes, asking the marks' machine (`runMarkMove`) where
 * it reads first. A store kept before them has its marker files imported by the kind `RUN_MARK_FILES`, moved aside under
 * `<root>/imported/`, never deleted, and taken up into the tables by the move (`moved.store.ts`). The Run door (`records.store.ts`)
 * composes them onto each run.
 */
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import type { Actor } from 'objects';
import { asideOf, entriesIn, namesIn, type ImportKind } from '../keyspace/import.store.ts';
import { KeyRefused, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { pauseStands } from '../pause/pause.store.ts';
import { Conflict, type Refusal } from '../refusal/refusal.ts';
import type { Labels } from '../labels/labels.ts';
import { dropFiles, filesAt } from '../record/files.store.ts';
import { assigneeIn, cancelledIn, holdIn, isSaid, labelsIn, prunedIn, runsDir } from '../record/record.store.ts';
import type { Assignee, Hold, Pruned, Released, RunStore, SaidBefore } from '../record/record.ts';
import { fromThrow, type DoorOf } from '../door/door.store.ts';
import { runMarkMove, runMarkOf } from '../run-marks/run-marks.ts';
import type { RunId } from '../record/record.model.ts';
import { forgettingKey, RUN_MARKERS, runMarkKey, saidKey, type RunMarker } from './run-keys.ts';
import { runPartNamed } from './run-names.ts';
import { runPutIfThere } from './rows.store.ts';
import type { RunPart } from '../run-status/index.ts';

/** The Run door's shape: each method of the run store answering an Effect, a run's id taken as `RunId`. */
type Shape = DoorOf<RunStore, RunId>;

/**
 * A write that makes its key.
 * @param value The text the key holds.
 */
export const create = (value: string) => ({ verb: 'create', expected: null, value }) as const;

/**
 * A write that overwrites its key, naming no revision.
 * @param value The text the key holds.
 */
export const overwrite = (value: string) => ({ verb: 'update', expected: null, value }) as const;

/** A write that deletes its key, naming no revision. */
export const remove = { verb: 'delete', expected: null, value: '' } as const;

/**
 * A keyspace's refusal of a write the door did not foresee, as a refusal naming its key.
 * @param err The keyspace's refusal.
 */
export const raced = (err: { readonly key: string; readonly refusal?: string; readonly pointer?: string | null }) =>
  new Conflict({
    message:
      err.refusal === 'dangling'
        ? `${err.key} names frozen content that is not kept (${err.pointer ?? 'a frozen key'}): start or refresh the run again, which keeps it first.`
        : `${err.key} changed while it was written: run the command again.`,
  }) satisfies Refusal as Refusal;

/** The keyspace a write writes, opened and its files imported. */
export type Opened = Effect.Effect<Keyspace, Refusal>;

/** The keyspace a read reads, or undefined where there is none. */
export type Held = Effect.Effect<Keyspace | undefined, Refusal>;

/**
 * A keyspace's refusal inside a transaction, as the door's `raced` refusal.
 * @param effect The program run in the transaction.
 */
export const racedOn = <A, E, R>(effect: Effect.Effect<A, E | KeyRefused, R>) =>
  Effect.catchIf(
    effect,
    (err): err is KeyRefused => err instanceof KeyRefused,
    (err) => Effect.fail(raced(err)),
  );

/**
 * Whether `id` names a row of its own: one holding a `/` would name another's, so names no run.
 * @param id The run's id.
 */
export const ownKey = (id: string) => id !== '' && !id.includes('/');

/** The columns that hold a marker's text, by the marker: a run's markers but its said words, which are rows of their own. */
const COLUMNS = {
  cancelled: 'cancelled',
  pruned: 'pruned',
  hold: 'hold',
  unheld: 'unheld',
  assignee: 'assignee',
  unassigned: 'unassigned',
  labels: 'labels',
  refresh: 'refresh',
  released: 'released',
} as const satisfies Record<Exclude<RunMarker, never>, string>;

/** The marks a run carries now, by which of its three columns hold one, in a transaction `tx`. */
const marksIn = (tx: KeyTxn, id: string) =>
  Effect.gen(function* () {
    const [row] = yield* tx.rows.all<{ readonly cancelled: string | null; readonly pruned: string | null; readonly hold: string | null }>(
      "SELECT cancelled, pruned, hold FROM runs WHERE namespace = '' AND name = ?",
      [id],
    );
    return runMarkOf({ cancelled: row?.cancelled != null, pruned: row?.pruned != null, held: row?.hold != null });
  });

/** The text of one marker of the run, undefined where it has none, in `tx`. */
const markerIn = (tx: KeyTxn, id: string, marker: RunMarker) =>
  Effect.map(
    tx.rows.all<{ readonly text: string | null }>(`SELECT ${COLUMNS[marker]} AS text FROM runs WHERE namespace = '' AND name = ?`, [id]),
    (rows) => rows[0]?.text ?? undefined,
  );

/** A marker of the run written (`text`) or taken away (null) in `tx`, the run's row put for `part`, with `more` set beside it. */
const marked = (
  tx: KeyTxn,
  id: string,
  part: RunPart,
  marker: RunMarker,
  text: string | null,
  more: Readonly<Record<string, string | null>> = {},
) => runPutIfThere(tx, id, part, { [COLUMNS[marker]]: text, ...more });

/** What a marker method needs: where to write inside one transaction, and where to read. */
type Marking = {
  readonly inside: <A>(body: (tx: KeyTxn) => Effect.Effect<A, KeyRefused>) => Effect.Effect<A, Refusal>;
  readonly held: Held;
};

/** Whether the keyspace read holds the marker of the run `id`, false where there is no keyspace or `id` names no row of its own. */
const holds = (held: Held, id: string, marker: RunMarker) =>
  Effect.flatMap(held, (ks) =>
    ks === undefined || !ownKey(id)
      ? Effect.succeed(false)
      : Effect.map(
          ks.rows.all<{ readonly one: number }>(
            `SELECT 1 AS one FROM runs WHERE namespace = '' AND name = ? AND ${COLUMNS[marker]} IS NOT NULL`,
            [id],
          ),
          (rows) => rows.length > 0,
        ),
  );

/** The text of the run's marker as the keyspace read holds it, undefined where it has none. */
const markerHeld = (held: Held, id: string, marker: RunMarker) =>
  Effect.flatMap(held, (ks) =>
    ks === undefined || !ownKey(id)
      ? Effect.succeed(undefined as string | undefined)
      : Effect.map(
          ks.rows.all<{ readonly text: string | null }>(`SELECT ${COLUMNS[marker]} AS text FROM runs WHERE namespace = '' AND name = ?`, [
            id,
          ]),
          (rows) => rows[0]?.text ?? undefined,
        ),
  );

/** The run's hold, put and lifted as the machine allows. */
const holdMethods = ({ inside, held }: Marking) =>
  ({
    lift: (id, at, actor?: Actor) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (runMarkMove(yield* marksIn(tx, id), 'lift').kind !== 'edge') return false;
          const there = yield* markerIn(tx, id, 'hold');
          if (there === undefined || holdIn(there).at !== at) return false;
          yield* marked(tx, id, 'hold', 'hold', null, actor ? { unheld: JSON.stringify({ since: at, actor }, null, 2) } : {});
          return true;
        }),
      ),
    put: (id, until, said) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (runMarkMove(yield* marksIn(tx, id), 'hold').kind !== 'edge') return null as Hold | null;
          const { why, by, actor } = said;
          const hold: Hold = {
            at: new Date().toISOString(),
            until: [...until],
            ...(why ? { why } : {}),
            ...(by ? { by } : {}),
            ...(actor ? { actor } : {}),
          };
          yield* marked(tx, id, 'hold', 'hold', JSON.stringify(hold, null, 2));
          return hold;
        }),
      ),
    stands: (id) => holds(held, id, 'hold'),
  }) satisfies Shape['holds'];

/** The run's assignee: put exclusively, ended only while the one put at `at` stands, its receipt written in the same transaction. */
const assigneeMethods = ({ inside, held }: Marking) =>
  ({
    put: (id, said) =>
      inside((tx) =>
        Effect.gen(function* () {
          if ((yield* markerIn(tx, id, 'assignee')) !== undefined) return null as Assignee | null;
          const { forMs, name, why, actor } = said;
          const assignee: Assignee = {
            at: new Date().toISOString(),
            forMs,
            ...(name ? { name } : {}),
            ...(why ? { why } : {}),
            ...(actor ? { actor } : {}),
          };
          yield* marked(tx, id, 'assignee', 'assignee', JSON.stringify(assignee, null, 2));
          return assignee;
        }),
      ),
    end: (id, at, how, actor?: Actor) =>
      inside((tx) =>
        Effect.gen(function* () {
          const there = yield* markerIn(tx, id, 'assignee');
          if (there === undefined || assigneeIn(there).at !== at) return false;
          yield* marked(tx, id, 'unassigned', 'assignee', null, {
            unassigned: JSON.stringify({ since: at, how, ...(actor ? { actor } : {}) }, null, 2),
          });
          return true;
        }),
      ),
    stands: (id) => holds(held, id, 'assignee'),
  }) satisfies Shape['assignees'];

/** The release of the run's waiters: written once, never taken back. */
const releasedMethods = ({ inside }: Marking) =>
  ({
    put: (id, actor) =>
      inside((tx) =>
        Effect.gen(function* () {
          if ((yield* markerIn(tx, id, 'released')) !== undefined) return null as Released | null;
          const released: Released = { at: new Date().toISOString(), ...(actor ? { actor } : {}) };
          yield* marked(tx, id, 'released', 'released', JSON.stringify(released, null, 2));
          return released;
        }),
      ),
  }) satisfies Shape['released'];

/** What `nemia delete runs` writes of a run it forgets: any key beside these is left unread. */
const forgettingIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ run: Schema.String, taskIds: Schema.Array(Schema.String) })),
);

/** What `nemia delete runs` wrote down of the tasks of a run it forgets, a row of `run_forgetting`. */
const forgettingMethods = ({ inside, held }: Marking) =>
  ({
    write: (id, taskIds) =>
      inside((tx) =>
        Effect.gen(function* () {
          const there = yield* tx.rows.all<{ readonly one: number }>(
            "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
            [id],
          );
          yield* tx.put('run_forgetting', {
            verb: there.length === 0 ? 'create' : 'update',
            namespace: '',
            name: id,
            expected: null,
            columns: { doc: JSON.stringify({ run: id, taskIds: [...taskIds] }, null, 2) },
            files: [],
          });
        }),
      ),
    read: (id) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined || !ownKey(id)
          ? Effect.succeed(undefined as string[] | undefined)
          : Effect.map(
              ks.rows.all<{ readonly doc: string }>("SELECT doc FROM run_forgetting WHERE namespace = '' AND name = ?", [id]),
              (rows) => {
                const marker = rows[0] === undefined ? undefined : Option.getOrUndefined(forgettingIn(rows[0].doc));
                return marker !== undefined && marker.run === id ? [...marker.taskIds] : undefined;
              },
            ),
      ),
    list: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(
              ks.rows.all<{ readonly name: string }>("SELECT name FROM run_forgetting WHERE namespace = '' ORDER BY name"),
              (rows) => rows.map((row) => row.name),
            ),
      ),
    lift: (id) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined || !ownKey(id)
          ? Effect.void
          : Effect.asVoid(
              racedOn(
                ks.within((tx) =>
                  Effect.gen(function* () {
                    const there = yield* tx.rows.all<{ readonly one: number }>(
                      "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
                      [id],
                    );
                    if (there.length > 0)
                      yield* tx.put('run_forgetting', { verb: 'delete', namespace: '', name: id, expected: null, columns: {}, files: [] });
                  }),
                ),
              ),
            ),
      ),
    where: (id) => Effect.succeed(runPartNamed(id, 'forgetting')),
  }) satisfies Shape['forgetting'];

/** The words said to a step, the labels and the refresh ask of a run. */
const smallMethods = ({ inside, held }: Marking) =>
  ({
    said: {
      put: (id, step, text) =>
        inside((tx) =>
          Effect.gen(function* () {
            const [last] = yield* tx.rows.all<{ readonly n: number | null }>('SELECT MAX(n) AS n FROM run_said WHERE run = ?', [id]);
            const kept = { at: new Date().toISOString(), text } satisfies SaidBefore;
            yield* tx.rows.run('INSERT INTO run_said (run, n, text) VALUES (?, ?, ?)', [
              id,
              (last?.n ?? 0) + 1,
              JSON.stringify({ step, ...kept }, null, 2),
            ]);
            yield* runPutIfThere(tx, id, 'said');
            return kept;
          }),
        ),
    },
    labels: {
      of: (id) => Effect.map(markerHeld(held, id, 'labels'), (there) => (there === undefined ? {} : (labelsIn(there) ?? {}))),
      put: (id, labels: Labels) =>
        inside((tx) =>
          Effect.asVoid(marked(tx, id, 'labels', 'labels', Object.keys(labels).length === 0 ? null : JSON.stringify(labels, null, 2))),
        ),
    },
    refresh: {
      put: (id) =>
        inside((tx) =>
          Effect.gen(function* () {
            if ((yield* markerIn(tx, id, 'refresh')) !== undefined) return null;
            const ask = { at: new Date().toISOString() };
            yield* marked(tx, id, 'refresh', 'refresh', JSON.stringify(ask, null, 2));
            return ask;
          }),
        ),
      lift: (id) =>
        inside((tx) =>
          Effect.gen(function* () {
            if ((yield* markerIn(tx, id, 'refresh')) === undefined) return false;
            yield* marked(tx, id, 'refresh', 'refresh', null);
            return true;
          }),
        ),
      stands: (id) => holds(held, id, 'refresh'),
    },
  }) satisfies Pick<Shape, 'said' | 'labels' | 'refresh'>;

/** The run's cancellation and pruning, and whether it was called off. */
const calledMethods = (home: string, { inside, held }: Marking) =>
  ({
    calledOff: (id) =>
      Effect.gen(function* () {
        const ks = yield* held;
        const rows =
          ks === undefined || !ownKey(id)
            ? []
            : yield* ks.rows.all<{ readonly one: number }>(
                "SELECT 1 AS one FROM runs WHERE namespace = '' AND name = ? AND (cancelled IS NOT NULL OR pruned IS NOT NULL OR hold IS NOT NULL)",
                [id],
              );
        return rows.length > 0 || (yield* fromThrow(() => pauseStands(home)));
      }),
    cancel: (id, actor?: Actor) =>
      inside((tx) =>
        Effect.gen(function* () {
          const at = new Date().toISOString();
          if (runMarkMove(yield* marksIn(tx, id), 'cancel').kind !== 'edge') {
            const there = yield* markerIn(tx, id, 'cancelled');
            return (there && cancelledIn(there).at) || at;
          }
          yield* marked(tx, id, 'cancelled', 'cancelled', actor ? JSON.stringify({ at, actor }) : at);
          return at;
        }),
      ),
    prune: (id, marker?: Pruned) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (runMarkMove(yield* marksIn(tx, id), marker ? 'prune' : 'unprune').kind === 'refused') return;
          yield* marked(tx, id, 'pruned', 'pruned', marker ? JSON.stringify(marker, null, 2) : null);
        }),
      ),
    pruned: (id) =>
      Effect.map(markerHeld(held, id, 'pruned'), (there) => (there === undefined ? undefined : (prunedIn(there) as Pruned | undefined))),
  }) satisfies Pick<Shape['runs'], 'calledOff' | 'cancel' | 'prune' | 'pruned'>;

/**
 * The Run door's markers beside a run: written in `open`, read from `held`; the store's pause and a run's files directory are read in
 * `home`.
 * @param home The store's root folder.
 * @param open The keyspace a write writes, opened and its files imported.
 * @param held The keyspace a read reads, or undefined where there is none.
 */
export function markerMethods(home: string, open: Opened, held: Held) {
  const marking = {
    inside: <A>(body: (tx: KeyTxn) => Effect.Effect<A, KeyRefused>) => Effect.flatMap(open, (ks) => racedOn(ks.within(body))),
    held,
  } satisfies Marking;
  const { said, labels, refresh } = smallMethods(marking);
  return {
    ...calledMethods(home, marking),
    filesAt: (id: string) => fromThrow(() => filesAt(home, id)),
    dropFiles: (id: string) => fromThrow(() => dropFiles(home, id)),
    holds: holdMethods(marking),
    released: releasedMethods(marking),
    assignees: assigneeMethods(marking),
    said,
    labels,
    refresh,
    forgetting: forgettingMethods(marking),
  };
}

/** Where `nemia delete runs` wrote down the engine's tasks of the runs it forgot, `forgetting/<id>.json` each. */
const forgettingAt = (home: string) => path.join(home, 'forgetting');

/** The marker files a run had beside its record, by the ending its file's name has: what the kind's import reads. */
const MARKER_ENDINGS = RUN_MARKERS.map((marker) => ({ marker, end: `.${marker}` }));

/**
 * The entries of `runs/` that are no marker, no record, no asks folder and no run's own directory: a name with a `.` in it the import
 * never takes up.
 */
const strayMarks = (home: string) =>
  entriesIn(runsDir(home))
    .filter((entry) => !entry.startsWith('.') && entry.includes('.'))
    .filter((entry) => !entry.endsWith('.json') && !entry.endsWith('.asks') && !entry.endsWith('.said'))
    .filter((entry) => !MARKER_ENDINGS.some(({ end }) => entry.endsWith(end)))
    .map((entry) => ({
      entry: path.join(runsDir(home), entry),
      why: 'a run keeps a file beside its record only as one of its markers (cancelled, pruned, hold, unheld, assignee, unassigned, labels, refresh, released, said)',
    }));

/**
 * How a marker's file reads as its record: its text, but for the labels, which must be a JSON object of strings for the run to be read
 * labelled by them.
 */
const markerRead = (marker: RunMarker) => (text: string) =>
  marker === 'labels' && labelsIn(text) === undefined && text.trim() !== '{}'
    ? { unreadable: 'it is no JSON object of strings' }
    : { value: text };

/**
 * The marker files of a store from before the keyspace: each `runs/<id>.<marker>` (`cancelled`, `pruned`, `hold`, `unheld`, `assignee`,
 * `unassigned`,
 * `labels`, `refresh`) at `/registry/runmarks/<id>/<marker>`, each word of `runs/<id>.said/<n>.json` at `.../said/<n>`, and each
 * `forgetting/<id>.json`
 * of a run `nemia delete runs` forgot at `/registry/forgetting/<id>`: what the kind's import takes up, in the text each held.
 * A labels file that
 * is no
 * object of strings, a word that is no `{ step, at, text }` and a forgetting file naming another run stay where they are, said in the
 * log, as
 * does each other file beside a run's record (`strays`).
 */
export const RUN_MARK_FILES: ImportKind = {
  name: 'run-marks',
  folders: (home) => [runsDir(home), forgettingAt(home)],
  files: (home) => [
    ...MARKER_ENDINGS.flatMap(({ marker, end }) =>
      namesIn(runsDir(home), end)
        .filter((id) => id !== '')
        .map((id) => {
          const file = path.join(runsDir(home), `${id}${end}`);
          return { file, key: runMarkKey(id, marker), aside: asideOf(home, file), read: markerRead(marker) };
        }),
    ),
    ...entriesIn(runsDir(home))
      .filter((entry) => entry.endsWith('.said') && entry !== '.said')
      .flatMap((entry) => {
        const id = entry.slice(0, -'.said'.length);
        return entriesIn(path.join(runsDir(home), entry)).flatMap((name) => {
          const [, n] = /^(\d+)\.json$/.exec(name) ?? [];
          if (n === undefined) return [];
          const file = path.join(runsDir(home), entry, name);
          return [
            {
              file,
              key: saidKey(id, Number(n)),
              aside: asideOf(home, file),
              read: (text: string) =>
                isSaid(text) ? { value: text } : { unreadable: 'it is no word kept for a step ({ step, at, text })' },
            },
          ];
        });
      }),
    ...entriesIn(forgettingAt(home))
      .filter((entry) => entry.endsWith('.json') && !entry.startsWith('.'))
      .map((entry) => {
        const id = entry.slice(0, -'.json'.length);
        const file = path.join(forgettingAt(home), entry);
        return {
          file,
          key: forgettingKey(id),
          aside: asideOf(home, file),
          read: (text: string) => {
            const marker = Option.getOrUndefined(forgettingIn(text));
            return marker !== undefined && marker.run === id ? { value: text } : { unreadable: 'it is no marker of its run' };
          },
        };
      }),
  ],
  strays: strayMarks,
};
