/**
 * A person's markers beside a run, as columns of its row in the `runs` table (`cancelled`, `pruned`, `hold`, `unheld`, `lifted`,
 * `assignee`, `unassigned`, `refresh`, `released`, `labels`), each the text its file held, the words said to a step before it was filed in
 * `run_said`, and `nemia delete runs`'s marker as a row of `run_forgetting`, which outlives the run's row. Each write is the put of the
 * run's row (`runPut`, `rows.store.ts`) in one transaction with whatever else it changes, asking the marks' machine (`runMarkMove`) where
 * it reads first. The Run door (`records.store.ts`) composes them onto each run.
 */
import { Effect, Option, Schema } from 'effect';
import { actorWords, type Actor } from 'objects';
import { KeyRefused, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { pauseStands } from '../pause/pause.store.ts';
import { Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';
import type { Labels } from '../labels/labels.ts';
import { filesAt, keptBeside } from '../store-files/paths.store.ts';
import { besideKept, filesDropped, productMethods, type ProductMethods } from '../store-files/products.store.ts';
import { approvalHoldLifts } from '../step-asks/step-asks.ts';
import { assigneeIn, cancelledIn, holdIn, labelsIn, liftedIn, prunedIn, saidIn } from '../record/record.store.ts';
import {
  liftedWith,
  stepTaskId,
  type Assignee,
  type Hold,
  type LetGo,
  type Pruned,
  type Released,
  type RunStore,
  type SaidBefore,
} from '../record/record.ts';
import { fromThrow, type DoorOf } from '../door/door.store.ts';
import { runMarkMove, runMarkOf } from '../run-marks/run-marks.ts';
import type { RunId } from '../record/record.model.ts';
import { type RunMarker } from './run-keys.ts';
import { runPartNamed } from './run-names.ts';
import { FilingCheck } from '../task-events/task-events.store.ts';
import { dutyMethods, setupReopenedIn } from './duties.store.ts';
import { eventMethods } from './events.store.ts';
import { runPutIfThere, standsAt } from './rows.store.ts';
import { ENDED } from './ended.ts';
import type { TeardownLooked } from './run-asked.ts';
import type { RunPart } from '../run-status/index.ts';

/**
 * The Run door's shape: each method of the run store answering an Effect, a run's id taken as `RunId`; and `said.handed`, which runs an
 * Effect of its caller's, and `products`, whose listing reads the disk a while, so neither is of the store's plain interface.
 */
export type Shape = DoorOf<RunStore, RunId> & {
  readonly products: ProductMethods;
  readonly said: {
    /**
     * File the first try of the step `step` by `file`, handed the words kept for it: what `file` answers. No transaction is open while
     * `file` runs. The one that writes the task asks whether the words are still those handed (`FilingCheck`), and where more were kept
     * since, writes nothing, and `file` is run again with them all. So a word is in the brief filed, or `said.put` answers null for it.
     */
    readonly handed: (
      id: RunId,
      step: string,
      file: (words: readonly SaidBefore[]) => Effect.Effect<string>,
    ) => Effect.Effect<string, Refusal>;
  };
};

/**
 * The run a key of the registry is of: its id, the third segment of `/registry/<table>/<id>`; undefined for a key that names none.
 * @param key The keyspace's key.
 */
const runOfKey = (key: string) => {
  const [, registry, , id] = key.split('/');
  return registry === 'registry' && id ? id : undefined;
};

/**
 * A keyspace's refusal of a write the door did not foresee, as a refusal naming its key.
 * @param err The keyspace's refusal.
 */
export const raced = (err: { readonly key: string; readonly refusal?: string; readonly pointer?: string | null }) =>
  new Conflict({
    details: {
      ...(runOfKey(err.key) === undefined ? {} : { kind: 'Run', name: runOfKey(err.key) }),
      causes: [{ reason: 'Raced', field: err.key }],
    },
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
  lifted: 'lifted',
  letGo: 'letGo',
  assignee: 'assignee',
  unassigned: 'unassigned',
  labels: 'labels',
  refresh: 'refresh',
  released: 'released',
} as const satisfies Record<RunMarker, string>;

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
export type Marking = {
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

/**
 * A hold put on the run in `tx`, as the machine allows: the hold as written, or null where the run takes none — held already, cancelled or
 * pruned, but for a prune the same transaction takes back.
 * @param tx The transaction the hold is one write of.
 * @param id The run's id.
 * @param put What the hold waits on, the approval that puts it where one does, why, and who puts it.
 * @param unprune Whether the transaction takes the run's pruned mark back too.
 */
export const holdPutIn = (tx: KeyTxn, id: string, put: Omit<Hold, 'at'>, unprune = false) =>
  Effect.gen(function* () {
    const marks = yield* marksIn(tx, id);
    const back = unprune ? runMarkMove(marks, 'unprune') : undefined;
    if (runMarkMove(back?.kind === 'edge' ? back.to : marks, 'hold').kind !== 'edge') return null as Hold | null;
    const { until, cards, gate, why, by, actor } = put;
    const hold: Hold = {
      at: new Date().toISOString(),
      until: [...until],
      ...(cards?.length ? { cards: [...cards] } : {}),
      ...(gate ? { gate } : {}),
      ...(why ? { why } : {}),
      ...(by ? { by } : {}),
      ...(actor ? { actor } : {}),
    };
    yield* marked(tx, id, 'hold', 'hold', JSON.stringify(hold, null, 2));
    return hold;
  });

/**
 * Whether the transcript of the session of `task` was let go, in `tx`: what the write of an ask that continues it is refused on.
 * @param tx The transaction the ask is written in.
 * @param id The run's id.
 * @param task The task whose session the ask continues.
 */
export const letGoIn = (tx: KeyTxn, id: string, task: string) =>
  Effect.map(
    tx.rows.all(
      "SELECT 1 FROM runs, json_each(CASE WHEN json_valid(letGo) THEN letGo ELSE '{}' END, '$.tasks') AS t WHERE runs.namespace = '' AND runs.name = ? AND t.value = ?",
      [id, task],
    ),
    (rows) => rows.length > 0,
  );

/**
 * Whether the run carries a pruned mark, in `tx`: what the write of an ask that takes none back is refused on.
 * @param tx The transaction the ask is written in.
 * @param id The run's id.
 */
export const pruneStandsIn = (tx: KeyTxn, id: string) => Effect.map(markerIn(tx, id, 'pruned'), (there) => there !== undefined);

/**
 * The run's pruned mark put, or taken back where `marker` is undefined, in `tx`, as the machine allows: nothing where it does not. Once
 * its worktrees are gone what its setup made is too, so putting the mark has its setup duties asked again before it goes on.
 * @param tx The transaction the mark is one write of.
 * @param id The run's id.
 * @param marker The mark, or undefined to take it back.
 */
export const prunedPutIn = (tx: KeyTxn, id: string, marker: Pruned | undefined) =>
  Effect.gen(function* () {
    if (runMarkMove(yield* marksIn(tx, id), marker ? 'prune' : 'unprune').kind === 'refused') return;
    yield* marked(tx, id, 'pruned', 'pruned', marker ? JSON.stringify(marker, null, 2) : null);
    if (marker) yield* setupReopenedIn(tx, id);
  });

/**
 * The run's hold taken off in `tx`, from when to when it stood kept with it (`lifted`), and who took it off where known (`unheld`), which
 * the feed's lift of it carries: answers the moment it lifted.
 */
const holdOffIn = (tx: KeyTxn, id: string, hold: Hold, actor: Actor | undefined) =>
  Effect.gen(function* () {
    const to = new Date().toISOString();
    const before = liftedIn((yield* markerIn(tx, id, 'lifted')) ?? '[]');
    yield* marked(tx, id, 'hold', 'hold', null, {
      lifted: JSON.stringify(liftedWith(before, hold, to)),
      ...(actor ? { unheld: JSON.stringify({ since: hold.at, actor }, null, 2) } : {}),
    });
    return to;
  });

/**
 * The hold `approval` put on the run lifted in `tx`, as the approval is taken back (`approvalHoldLifts`): a hold a person put, or another
 * approval did, stays.
 * @param tx The transaction the approval is taken back in.
 * @param id The run's id.
 * @param approval The approval taken back, by its step and try.
 * @param actor Who took it back, where known.
 */
export const approvalHoldOffIn = (tx: KeyTxn, id: string, approval: { step: string; try: number }, actor: Actor | undefined) =>
  Effect.gen(function* () {
    const there = yield* markerIn(tx, id, 'hold');
    const hold = there === undefined ? undefined : holdIn(there);
    if (hold === undefined || !approvalHoldLifts(approval, hold.gate ?? null)) return;
    if (runMarkMove(yield* marksIn(tx, id), 'lift').kind !== 'edge') return;
    yield* holdOffIn(tx, id, hold, actor);
  });

/** The run's hold, put and lifted as the machine allows. */
const holdMethods = ({ inside, held }: Marking) =>
  ({
    lift: (id, at, actor?: Actor) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (runMarkMove(yield* marksIn(tx, id), 'lift').kind !== 'edge') return null as string | null;
          const there = yield* markerIn(tx, id, 'hold');
          const hold = there === undefined ? undefined : holdIn(there);
          if (hold === undefined || hold.at !== at) return null;
          return yield* holdOffIn(tx, id, hold, actor);
        }),
      ),
    put: (id, until, said) => inside((tx) => holdPutIn(tx, id, { ...said, until })),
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

/** The words kept for the step `step` of the run `id`, in the order said. */
const wordsFor = (rows: Keyspace['rows'], id: string, step: string) =>
  Effect.map(
    rows.all<{ readonly text: string }>('SELECT text FROM run_said WHERE run = ? ORDER BY n', [id]),
    (kept) => saidIn(kept.map((row) => row.text))?.[step] ?? [],
  );

/** The refusal of a filing whose brief lacks words kept since it was composed: `said.handed` composes it again. */
const wordsMoved = (id: string, step: string) =>
  new Invalid({
    message: `Words were said to ${step} of ${id} while its brief was composed: compose it again with them.`,
    details: { kind: 'Run', name: id, causes: [{ reason: 'Raced', field: `steps[${step}]` }] },
  });

/** The words said to a step, the labels and the refresh ask of a run. */
const smallMethods = ({ inside, held }: Marking) =>
  ({
    said: {
      put: (id, step, text, actor) =>
        inside((tx) =>
          Effect.gen(function* () {
            const filed = yield* tx.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM tasks WHERE id = ?', [
              stepTaskId({ id }, step),
            ]);
            if (filed.length > 0) return null;
            const [last] = yield* tx.rows.all<{ readonly n: number | null }>('SELECT MAX(n) AS n FROM run_said WHERE run = ?', [id]);
            const kept = {
              at: new Date().toISOString(),
              text,
              ...(actor === undefined ? {} : { by: actorWords(actor), actor }),
            } satisfies SaidBefore;
            yield* tx.rows.run('INSERT INTO run_said (run, n, text) VALUES (?, ?, ?)', [
              id,
              (last?.n ?? 0) + 1,
              JSON.stringify({ step, ...kept }, null, 2),
            ]);
            yield* runPutIfThere(tx, id, 'said');
            return kept;
          }),
        ),
      handed: Effect.fnUntraced(function* (id, step, file) {
        while (true) {
          const words = yield* Effect.flatMap(held, (ks) => (ks === undefined ? Effect.succeed([]) : wordsFor(ks.rows, id, step)));
          let moved = false;
          const unmoved = (tx: KeyTxn) =>
            Effect.flatMap(wordsFor(tx.rows, id, step), (now) => {
              moved = now.length !== words.length;
              return moved ? Effect.fail(wordsMoved(id, step)) : Effect.void;
            });
          const filed = yield* Effect.exit(Effect.provideService(file(words), FilingCheck, unmoved));
          if (!moved) return yield* filed;
        }
      }),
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

/** Whether the hold standing is `past`, the one an approval put: the same moment, step and try. A hold no approval put is never it. */
const sameHold = (standing: Hold, past: Pick<Hold, 'at' | 'gate'> | undefined) =>
  past?.gate !== undefined && standing.at === past.at && standing.gate?.step === past.gate.step && standing.gate.try === past.gate.try;

/** The run's cancellation and pruning, and whether it was called off. */
const calledMethods = (home: string, { inside, held }: Marking) =>
  ({
    calledOff: (id, past) =>
      Effect.gen(function* () {
        const ks = yield* held;
        const rows =
          ks === undefined || !ownKey(id)
            ? []
            : yield* ks.rows.all<{ readonly off: number; readonly hold: string | null }>(
                "SELECT (cancelled IS NOT NULL OR pruned IS NOT NULL) AS off, hold FROM runs WHERE namespace = '' AND name = ? AND (cancelled IS NOT NULL OR pruned IS NOT NULL OR hold IS NOT NULL)",
                [id],
              );
        return (
          rows.some((row) => row.off === 1 || (row.hold !== null && !sameHold(holdIn(row.hold), past))) ||
          (yield* fromThrow(() => pauseStands(home)))
        );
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
    prune: (id, marker?: Pruned, stamp?: string) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (stamp !== undefined && !(yield* standsAt(tx, id, stamp))) return false;
          yield* prunedPutIn(tx, id, marker);
          return true;
        }),
      ),
    letGo: (id, letGo: LetGo, stamp: string) =>
      inside((tx) =>
        Effect.gen(function* () {
          if (!(yield* standsAt(tx, id, stamp))) return false;
          return yield* runPutIfThere(tx, id, 'letGo', { letGo: JSON.stringify(letGo) });
        }),
      ),
    pruned: (id) =>
      Effect.map(markerHeld(held, id, 'pruned'), (there) => (there === undefined ? undefined : (prunedIn(there) as Pruned | undefined))),
  }) satisfies Pick<Shape['runs'], 'calledOff' | 'cancel' | 'prune' | 'letGo' | 'pruned'>;

/**
 * The ended runs of a factory made due for a look, in the transaction that writes its days: none is left waiting on the days before.
 * @param tx The transaction.
 * @param factory The factory whose days are written.
 */
export const foldersDueIn = (tx: KeyTxn, factory: string) =>
  tx.rows.run(`UPDATE runs SET teardown_due = 0 WHERE namespace = '' AND run_namespace = ? AND ${ENDED}`, [factory]);

/**
 * What the teardown sweep found of each run it looked at, written in one transaction: only while the run's row is at the stamp it was
 * judged at, so a run moved since is judged again, and with no revision where nothing it says has changed. Answers the runs written.
 */
const teardownMethods = ({ inside }: Marking) =>
  ({
    looked: (all: readonly TeardownLooked[]) =>
      inside((tx) =>
        Effect.gen(function* () {
          const written: string[] = [];
          for (const { id, stamp, found, again } of all) {
            const [row] = yield* tx.rows.all<{ readonly teardown: string | null }>(
              "SELECT teardown FROM runs WHERE namespace = '' AND name = ? AND stamp_revision = ?",
              [id, Number(stamp)],
            );
            if (row === undefined) continue;
            const doc = JSON.stringify(found);
            if (row.teardown === doc) yield* tx.rows.run("UPDATE runs SET teardown_due = ? WHERE namespace = '' AND name = ?", [again, id]);
            else yield* runPutIfThere(tx, id, 'teardown', { teardown: doc, teardown_due: again });
            written.push(id);
          }
          return written;
        }),
      ),
  }) satisfies Pick<Shape['runs'], 'looked'>;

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
    ...teardownMethods(marking),
    filesAt: (id: string) => fromThrow(() => filesAt(home, id)),
    dropFiles: (id: string) => filesDropped(home, marking, id),
    keepBeside: (id: string, within: string, at: string) => besideKept(home, marking, id, within, at),
    keptBeside: (id: string) => fromThrow(() => keptBeside(home, id)),
    holds: holdMethods(marking),
    released: releasedMethods(marking),
    assignees: assigneeMethods(marking),
    said,
    labels,
    refresh,
    forgetting: forgettingMethods(marking),
    duties: dutyMethods(marking),
    events: eventMethods(marking),
    products: productMethods(home, marking),
  };
}
