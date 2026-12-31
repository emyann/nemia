/**
 * The rows of the strays (`strays`), the bytes the store keeps that no row names: their one writer. What is done with each is
 * `strayFate`'s, asked in the transaction that acts, of the owners read in it.
 *
 * A finding is written with the feed's line that says it. A removal is marked on the row before the bytes go, and the row goes with the
 * feed's line that says them removed, so one cut short in between is finished and said by the next sweep. Whatever cannot be read is
 * `Unsure`, never nobody's: a store with no keyspace open judges nothing.
 */
import { Clock, Effect } from 'effect';
import { FILE_KEPT_FOR } from 'objects';
import { feedLinesPut } from '../feed/feed.store.ts';
import { strayLine, type FeedAppended } from '../feed/index.ts';
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { Marking } from '../runs/marks.store.ts';
import { runRests, runsLetGo, runsSaid, runToList, type RowReads } from '../runs/rows.store.ts';
import { runsOfTasks } from './folders.store.ts';
import {
  foundNote,
  isPart,
  removedNote,
  stepFileOf,
  strayBound,
  strayFate,
  strayKey,
  strayMost,
  transcriptOf,
  uploadOf,
  uploadOwner,
  waitsNote,
  STRAY_KEPT,
  type StrayHeld,
  type StrayKind,
  type StrayName,
  type StrayOwner,
  type StraySized,
} from './index.ts';
import { closeoutTaken, fileTaken, stepOfFolder, strayLooked, strayTaken, uploadTaken } from './paths.store.ts';

/** A finding as its row holds it. */
export type Stray = StraySized & StrayHeld;

/**
 * What a sweep looked at of one that may be a stray: `unread` where it could not be told what is there, or whose it is, and `named` where
 * the runtime says a task names it. An upload's says when its bytes were last written, null where nothing says so.
 */
export type StrayLook = StraySized & {
  readonly there: boolean;
  readonly checkout: boolean;
  readonly unread: boolean;
  readonly named?: boolean;
  readonly writtenMs?: number | null;
};

/** How many strays one transaction takes at most, so the daemon answers between two. */
export const STRAY_BATCH = 500;

/** `body` over `all` a batch at a time, the thread given up between two: what each answered. */
const batched = <T, A, E>(all: readonly T[], body: (some: readonly T[]) => Effect.Effect<A, E>) =>
  Effect.forEach(
    Array.from({ length: Math.ceil(all.length / STRAY_BATCH) }, (_, n) => all.slice(n * STRAY_BATCH, (n + 1) * STRAY_BATCH)),
    (some) => Effect.tap(body(some), () => Effect.yieldNow),
  );

/** What a judgement of strays wrote: the feed's lines, by transaction, those whose bytes are to go, and those that went already. */
type StraysJudged = { readonly said: readonly FeedAppended[]; readonly take: readonly StraySized[]; readonly gone: readonly StraySized[] };

/** The Run door's strays: what is found, what is judged of it, and its removal. */
export type StrayMethods = {
  /** Every finding, by kind and name; undefined where the store has no keyspace open. */
  readonly strays: () => Effect.Effect<readonly Stray[] | undefined, Refusal>;
  /**
   * What was looked at judged against the rows as they are now, and written: each finding kept or let go, each removal due marked. `bytes`
   * is what the store's files take, by which the clock is bound (`strayMost`): the bound is told of all of them first, and they are then
   * written `STRAY_BATCH` at a time, the findings of a transaction with the line that says them.
   */
  readonly straysJudged: (looks: readonly StrayLook[], bytes: number, now: number) => Effect.Effect<StraysJudged, Refusal>;
  /** Those waiting on a person, among those looked at, marked to be removed on that person's word, but a git checkout: which they are. */
  readonly straysLet: (looks: readonly StrayLook[]) => Effect.Effect<readonly StraySized[], Refusal>;
  /**
   * The bytes of a stray whose removal is marked removed where still no row names them and no git checkout is in them: whether they are
   * gone. No transcript is taken, nor a closeout, which is `closeoutsTaken`'s.
   */
  readonly strayTaken: (stray: StrayName) => Effect.Effect<boolean, Refusal>;
  /** Those of the closeouts `strays` whose removal is marked and that no row names removed, as `strayTaken` does one: which went. */
  readonly closeoutsTaken: (strays: readonly StraySized[]) => Effect.Effect<readonly StraySized[], Refusal>;
  /** The findings of those removed taken away, and said on the feed in one line; null where another sweep did so. */
  readonly straysGone: (strays: readonly StraySized[], at: string) => Effect.Effect<FeedAppended | null, Refusal>;
};

/** A finding's row. */
type StrayRow = StraySized & { readonly foundMs: number; readonly waits: number; readonly removing: number };

const straysAt = (tx: RowReads) =>
  Effect.map(
    tx.rows.all<StrayRow>('SELECT kind, name, size, found_ms AS foundMs, waits, removing FROM strays ORDER BY kind, name'),
    (rows) => rows.map((row) => ({ ...row, waits: row.waits === 1, removing: row.removing === 1 }) satisfies Stray),
  );

/** Those of the runs `ids` a row names: one of the run itself, or one of the folders and files it left. */
const runsNamed = (tx: RowReads, ids: readonly string[]) =>
  Effect.gen(function* () {
    const left = yield* tx.rows.all<{ readonly name: string }>(
      `SELECT n.value AS name FROM json_each(?) AS n WHERE EXISTS (SELECT 1 FROM product_folders AS f WHERE f.run = n.value)
         OR EXISTS (SELECT 1 FROM run_folders AS f WHERE f.run = n.value)`,
      [JSON.stringify(ids)],
    );
    return new Set([...(yield* runsSaid(tx, ids)), ...left.map((row) => row.name)]);
  });

/** Whose the files `names` of the steps of the run `id` are: nobody can say while it is in play, or before its files were listed. */
const filesOwners = (tx: RowReads, id: string, names: readonly string[]) =>
  Effect.gen(function* () {
    const all = (owner: StrayOwner) => names.map((name) => [strayKey({ kind: 'step-file', name }), owner] as const);
    const run = yield* runToList(tx, id);
    if (run === undefined || run.removed === 1 || run.revision > run.seen || !(yield* runRests(tx, id))) return all('Unsure');
    const asked = names.map((name) => {
      const { folder, path } = stepFileOf(name);
      return [name, stepOfFolder(folder), path];
    });
    const rows = yield* tx.rows.all<{ readonly name: string; readonly going: number; readonly named: number }>(
      `SELECT n.value ->> 0 AS name, f.removing IS NOT NULL AS going, p.path IS NOT NULL AS named FROM json_each(?) AS n
       LEFT JOIN product_folders AS f ON f.run = ? AND f.run_created = ? AND f.step = n.value ->> 1
       LEFT JOIN products AS p ON p.folder = f.id AND p.path = n.value ->> 2`,
      [JSON.stringify(asked), id, run.created],
    );
    return rows.map(({ name, going, named }) => {
      const owner: StrayOwner = named === 1 ? 'Row' : going === 1 ? 'Unsure' : 'Nobody';
      return [strayKey({ kind: 'step-file', name }), owner] as const;
    });
  });

/**
 * Those of `sessions` whose transcript is a run's: one its row says is there, announced to go or not, and one of a run whose transcripts
 * were let go, which is the teardown's to finish whatever is left of it.
 */
const sessionsNamed = (tx: RowReads, sessions: readonly string[]) =>
  Effect.gen(function* () {
    const rows = yield* tx.rows.all<{ readonly name: string; readonly run: string; readonly there: number }>(
      `SELECT n.value AS name, f.run, f.state = 'there' AS there FROM json_each(?) AS n
       JOIN run_folders AS f ON f.kind = 'transcript' AND f.name = n.value`,
      [JSON.stringify(sessions)],
    );
    const letGo = yield* runsLetGo(tx, [...new Set(rows.flatMap(({ run, there }) => (there === 1 ? [] : [run])))]);
    return new Set(rows.flatMap(({ name, run, there }) => (there === 1 || letGo.has(run) ? [name] : [])));
  });

/** Whose the bytes of `uploads` are: a row's, of whatever factory, or nobody's once a send would have ended (`uploadOwner`). */
const uploadsOwners = (tx: RowReads, uploads: readonly Asked[]) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const asked = uploads.map(({ name }) => [name, uploadOf(name).namespace, uploadOf(name).file]);
    const rows = yield* tx.rows.all<{ readonly name: string }>(
      `SELECT n.value ->> 0 AS name FROM json_each(?) AS n JOIN files AS f ON f.namespace = n.value ->> 1 AND f.name = n.value ->> 2`,
      [JSON.stringify(asked)],
    );
    const named = new Set(rows.map((row) => row.name));
    return uploads.map(
      ({ name, writtenMs }) =>
        [
          strayKey({ kind: 'upload', name }),
          uploadOwner({ named: named.has(name), writtenMs: writtenMs ?? now }, now, FILE_KEPT_FOR),
        ] as const,
    );
  });

/** A stray whose owner is asked, and when its bytes were last written where it is an upload's. */
type Asked = StrayName & Pick<StrayLook, 'writtenMs'>;

/** Whose each of `strays` is, as the rows say now, by `strayKey`. */
const ownersOf = (tx: RowReads, strays: readonly Asked[]) =>
  Effect.gen(function* () {
    const owners = new Map<string, StrayOwner>();
    const of = (kind: StrayKind) => strays.filter((one) => one.kind === kind).map((one) => one.name);
    const told = (kind: StrayKind, names: readonly string[], has: (name: string) => boolean) => {
      for (const name of names) owners.set(strayKey({ kind, name }), has(name) ? 'Row' : 'Nobody');
    };
    const [folders, trees] = [of('run-folder'), of('run-worktrees')];
    if (folders.length + trees.length > 0) {
      const named = yield* runsNamed(tx, [...new Set([...folders, ...trees])]);
      told('run-folder', folders, (name) => named.has(name));
      told('run-worktrees', trees, (name) => named.has(name));
    }
    const closeouts = of('check-closeout');
    if (closeouts.length > 0) {
      const tasks = yield* runsOfTasks(tx);
      told('check-closeout', closeouts, (task) => tasks.has(task));
    }
    const transcripts = of('transcript');
    if (transcripts.length > 0) {
      const named = yield* sessionsNamed(tx, [...new Set(transcripts.map((name) => transcriptOf(name).session))]);
      told('transcript', transcripts, (name) => named.has(transcriptOf(name).session));
    }
    const uploads = strays.filter((one) => one.kind === 'upload');
    if (uploads.length > 0) for (const [key, owner] of yield* uploadsOwners(tx, uploads)) owners.set(key, owner);
    const byRun = new Map<string, string[]>();
    for (const name of of('step-file')) byRun.set(stepFileOf(name).run, [...(byRun.get(stepFileOf(name).run) ?? []), name]);
    for (const [id, names] of byRun) for (const [key, owner] of yield* filesOwners(tx, id, names)) owners.set(key, owner);
    return owners;
  });

/** The rows of `strays` written, each found at `now`, over those there. */
const straysPut = (tx: KeyTxn, strays: readonly StraySized[], now: number, waits: boolean) =>
  tx.rows.run(
    `INSERT INTO strays (kind, name, size, found_ms, waits) SELECT n.value ->> 0, n.value ->> 1, n.value ->> 2, ?, ? FROM json_each(?) AS n
     WHERE true ON CONFLICT (kind, name) DO UPDATE SET size = excluded.size, found_ms = excluded.found_ms, waits = excluded.waits`,
    [now, waits ? 1 : 0, JSON.stringify(strays.map(({ kind, name, size }) => [kind, name, size]))],
  );

/** The removal of `strays` marked on their rows, with the size each was last seen at. */
const straysMarked = (tx: KeyTxn, strays: readonly StraySized[]) =>
  tx.rows.run(
    `UPDATE strays SET removing = 1, size = COALESCE(n.value ->> 2, size) FROM json_each(?) AS n
     WHERE strays.kind = n.value ->> 0 AND strays.name = n.value ->> 1`,
    [JSON.stringify(strays.map(({ kind, name, size }) => [kind, name, size]))],
  );

const straysForgotten = (tx: KeyTxn, strays: readonly StrayName[]) =>
  tx.rows.run('DELETE FROM strays WHERE (kind, name) IN (SELECT n.value ->> 0, n.value ->> 1 FROM json_each(?) AS n)', [
    JSON.stringify(strays.map(({ kind, name }) => [kind, name])),
  ]);

/** Whose what was looked at is: a task's where the runtime says so, and nobody can say of what did not read. */
const ownerOf = (look: StrayLook, owners: ReadonlyMap<string, StrayOwner>) => {
  if (look.named === true) return 'Row' satisfies StrayOwner;
  return (look.unread ? 'Unsure' : (owners.get(strayKey(look)) ?? 'Unsure')) satisfies StrayOwner;
};

/**
 * What the strays of a sweep come to, for the clock's bound: those that are there with no row, and each finding held that this sweep could
 * not tell of. The bytes of a git checkout are not counted, since no clock takes it, but a run's folder with one in it is a run's folder no
 * row names all the same. The part of an upload is not counted either, since no row ever names one, however right the rows are. One whose
 * removal has begun is not counted, since that is decided.
 */
const metOf = (looks: readonly StrayLook[], held: ReadonlyMap<string, Stray>, owners: ReadonlyMap<string, StrayOwner>) => {
  const looked = new Set(looks.map(strayKey));
  const begun = (one: StrayName) => held.get(strayKey(one))?.removing === true;
  const counted = [
    ...looks.filter((look) => {
      const owner = ownerOf(look, owners);
      return (
        look.there &&
        (!look.checkout || look.kind === 'run-folder') &&
        (owner === 'Nobody' || (owner === 'Unsure' && held.has(strayKey(look))))
      );
    }),
    ...[...held.values()].filter((one) => !looked.has(strayKey(one))),
  ].filter((one) => !begun(one) && !isPart(one)) satisfies StraySized[];
  return {
    runFolders: counted.filter((one) => one.kind === 'run-folder').length,
    bytes: counted.reduce(
      (sum, one) => sum + ('checkout' in one && one.checkout === true ? 0 : (one.size ?? held.get(strayKey(one))?.size ?? 0)),
      0,
    ),
  };
};

/** Who lets the strays of a sweep go, told of all `looks` as the rows are now. */
const boundOf = (ks: RowReads, looks: readonly StrayLook[], bytes: number) =>
  Effect.gen(function* () {
    const held = new Map((yield* straysAt(ks)).map((one) => [strayKey(one), one]));
    const owners = new Map((yield* batched(looks, (some) => ownersOf(ks, some))).flatMap((some) => [...some]));
    return strayBound(metOf(looks, held, owners), strayMost(bytes));
  });

/** `looks` judged, `by` saying who lets them go, and what comes of it written, in one transaction. */
const judgedIn = (tx: KeyTxn, looks: readonly StrayLook[], by: ReturnType<typeof strayBound>, now: number) =>
  Effect.gen(function* () {
    const held = new Map((yield* straysAt(tx)).map((one) => [strayKey(one), one]));
    const owners = yield* ownersOf(tx, looks);
    const fated = looks.map((look) => {
      const seen = { there: look.there, checkout: look.checkout, owner: ownerOf(look, owners) };
      const row = held.get(strayKey(look));
      const stray: StraySized = { kind: look.kind, name: look.name, size: look.size ?? row?.size ?? null };
      return { stray, begun: row?.removing === true, fate: strayFate(seen, row ?? null, by, now, STRAY_KEPT) };
    });
    const to = (fate: (typeof fated)[number]['fate']) => fated.filter((one) => one.fate === fate).map((one) => one.stray);
    const [found, waiting, forgotten, take] = [to('find'), to('wait'), to('forget'), to('remove')];
    const at = new Date(now).toISOString();
    if (found.length > 0) yield* straysPut(tx, found, now, false);
    if (waiting.length > 0) yield* straysPut(tx, waiting, now, true);
    if (forgotten.length > 0) yield* straysForgotten(tx, forgotten);
    const begins = fated.filter((one) => one.fate === 'remove' && !one.begun).map((one) => one.stray);
    if (begins.length > 0) yield* straysMarked(tx, begins);
    const lines = [
      ...(found.length > 0 ? [strayLine('StrayFilesFound', foundNote(found, now + STRAY_KEPT), at, false)] : []),
      ...(waiting.length > 0 ? [strayLine('StrayFilesFound', waitsNote(waiting), at, true)] : []),
    ];
    return { said: lines.length > 0 ? [yield* feedLinesPut(tx, lines)] : [], take, gone: to('say') } satisfies StraysJudged;
  });

/** Whether the removal of a stray is marked and still no row names it, as `tx` reads it. */
const goesStill = (tx: RowReads, stray: Asked) =>
  Effect.gen(function* () {
    const [row] = yield* tx.rows.all('SELECT 1 FROM strays WHERE kind = ? AND name = ? AND removing = 1', [stray.kind, stray.name]);
    return row !== undefined && (yield* ownersOf(tx, [stray])).get(strayKey(stray)) === 'Nobody';
  });

/** The closeouts among `strays` still marked and named by no row removed, in the transaction that read so, their tasks read once. */
const closeoutsIn = (home: string, tx: RowReads, strays: readonly StraySized[]) =>
  Effect.gen(function* () {
    const marked = new Set((yield* straysAt(tx)).filter((one) => one.removing).map(strayKey));
    const owners = yield* ownersOf(tx, strays);
    const goes = strays.filter((one) => marked.has(strayKey(one)) && owners.get(strayKey(one)) === 'Nobody');
    return yield* Effect.sync(() => goes.filter((one) => one.kind === 'check-closeout' && closeoutTaken(home, one.name)));
  });

/**
 * The bytes of one stray, no closeout, removed: a step's file and an upload's inside the transaction that read its owner, anything else
 * right after it.
 */
const takenOnce = (home: string, { inside }: Marking, { kind, name }: StrayName) =>
  Effect.gen(function* () {
    if (kind === 'transcript' || kind === 'check-closeout') return false;
    const look = yield* Effect.promise(() => strayLooked(home, kind, name));
    if (look.checkout) return false;
    if (kind === 'upload') {
      const { writtenMs = null } = look;
      return yield* inside((tx) =>
        Effect.gen(function* () {
          if (look.there && !(yield* goesStill(tx, { kind, name, writtenMs }))) return false;
          yield* Effect.sync(() => uploadTaken(home, name));
          return true;
        }),
      );
    }
    if (kind === 'step-file') {
      const { run, folder, path } = stepFileOf(name);
      return yield* inside((tx) =>
        Effect.gen(function* () {
          if (!(yield* goesStill(tx, { kind, name }))) return false;
          return yield* Effect.sync(() => fileTaken(home, run, stepOfFolder(folder), path, () => 'unlink').why === null);
        }),
      );
    }
    if (!(yield* inside((tx) => goesStill(tx, { kind, name })))) return false;
    yield* Effect.promise(() => strayTaken(home, kind, name));
    return true;
  });

/** Of `strays`, those whose removal is marked still, their rows taken away and the feed's line put. */
const goneIn = (tx: KeyTxn, strays: readonly StraySized[], at: string) =>
  Effect.gen(function* () {
    const marked = new Set((yield* straysAt(tx)).filter((one) => one.removing).map(strayKey));
    const gone = strays.filter((one) => marked.has(strayKey(one)));
    if (gone.length === 0) return null;
    yield* straysForgotten(tx, gone);
    return yield* feedLinesPut(tx, [strayLine('StrayFilesRemoved', removedNote(gone), at, false)]);
  });

/** Those of `looks` a person lets go marked, in one transaction. */
const letIn = (tx: KeyTxn, looks: readonly StrayLook[]) =>
  Effect.gen(function* () {
    const waiting = new Set((yield* straysAt(tx)).filter((one) => one.waits || one.removing).map(strayKey));
    const owners = yield* ownersOf(tx, looks);
    const goes = looks.filter((look) => waiting.has(strayKey(look)) && look.there && !look.checkout && ownerOf(look, owners) === 'Nobody');
    if (goes.length > 0) yield* straysMarked(tx, goes);
    return goes satisfies readonly StraySized[];
  });

/**
 * The Run door's strays, over where to write inside one transaction and where to read.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 */
export const strayMethods = (home: string, marking: Marking) => {
  const from = <A>(ask: (ks: Keyspace) => Effect.Effect<A, Refusal>, none: A) =>
    Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed(none) : ask(ks)));
  return {
    strays: () => from<readonly Stray[] | undefined>(straysAt, undefined),
    straysJudged: (looks, bytes, now) =>
      from<StraysJudged>(
        (ks) =>
          Effect.gen(function* () {
            const by = yield* boundOf(ks, looks, bytes);
            const judged = yield* batched(looks, (some) => marking.inside((tx) => judgedIn(tx, some, by, now)));
            const all = <K extends keyof StraysJudged>(key: K) => judged.flatMap((one) => one[key] as readonly StraysJudged[K][number][]);
            return { said: all('said'), take: all('take'), gone: all('gone') };
          }),
        { said: [], take: [], gone: [] },
      ),
    straysLet: (looks) =>
      from<readonly StraySized[]>(
        () =>
          Effect.map(
            batched(looks, (some) => marking.inside((tx) => letIn(tx, some))),
            (let_) => let_.flat(),
          ),
        [],
      ),
    closeoutsTaken: (strays) =>
      from<readonly StraySized[]>(
        () =>
          Effect.map(
            batched(strays, (some) => marking.inside((tx) => closeoutsIn(home, tx, some))),
            (went) => went.flat(),
          ),
        [],
      ),
    strayTaken: (stray) => from(() => takenOnce(home, marking, stray), false),
    straysGone: (strays, at) => from<FeedAppended | null>(() => marking.inside((tx) => goneIn(tx, strays, at)), null),
  } satisfies StrayMethods as StrayMethods;
};
