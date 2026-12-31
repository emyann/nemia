/**
 * The rows of the strays (`strays`), the bytes the store keeps that no row names: their one writer. What is done with each is
 * `strayFate`'s, asked in the transaction that acts, of the owners read in it.
 *
 * A finding is written with the feed's line that says it. A removal is marked on the row before the bytes go, and the row goes with the
 * feed's line that says them removed, so one cut short in between is finished and said by the next sweep. Whatever cannot be read is
 * `Unsure`, never nobody's: a store with no keyspace open judges nothing.
 */
import { Effect } from 'effect';
import { feedLinesPut } from '../feed/feed.store.ts';
import { strayLine, type FeedAppended } from '../feed/index.ts';
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { Marking } from '../runs/marks.store.ts';
import { runRests, runToList, type RowReads } from '../runs/rows.store.ts';
import { runsOfTasks } from './folders.store.ts';
import {
  foundNote,
  removedNote,
  stepFileOf,
  strayBound,
  strayFate,
  strayKey,
  strayMost,
  transcriptOf,
  waitsNote,
  STRAY_KEPT,
  type StrayHeld,
  type StrayKind,
  type StrayName,
  type StrayOwner,
  type StraySized,
} from './index.ts';
import { fileTaken, stepOfFolder, strayLooked, strayTaken } from './paths.store.ts';

/** A finding as its row holds it. */
export type Stray = StraySized & StrayHeld;

/** What a sweep looked at of one that may be a stray: `unread` where it could not be told what is there, or whose it is. */
export type StrayLook = StraySized & { readonly there: boolean; readonly checkout: boolean; readonly unread: boolean };

/** What a judgement of strays wrote: the feed's lines, null for none, those whose bytes are to go, and those that went already. */
type StraysJudged = { readonly said: FeedAppended | null; readonly take: readonly StraySized[]; readonly gone: readonly StraySized[] };

/** The Run door's strays: what is found, what is judged of it, and its removal. */
export type StrayMethods = {
  /** Every finding, by kind and name; undefined where the store has no keyspace open. */
  readonly strays: () => Effect.Effect<readonly Stray[] | undefined, Refusal>;
  /**
   * What was looked at judged against the rows as they are now, and written: each finding kept or let go, each removal due marked. `bytes`
   * is what the store's files take, by which the clock is bound (`strayMost`).
   */
  readonly straysJudged: (looks: readonly StrayLook[], bytes: number, now: number) => Effect.Effect<StraysJudged, Refusal>;
  /** The findings that wait on a person, of those looked at, marked to be removed as that person says, but a git checkout: which they are. */
  readonly straysLet: (looks: readonly StrayLook[]) => Effect.Effect<readonly StraySized[], Refusal>;
  /** The bytes of a stray whose removal is marked removed where still no row names them: whether they are gone. No transcript is taken. */
  readonly strayTaken: (stray: StrayName) => Effect.Effect<boolean, Refusal>;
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

/** Those of the runs `ids` a row names, one of a run whose own row is gone too. */
const runsNamed = (tx: RowReads, ids: readonly string[]) =>
  tx.rows.all<{ readonly name: string }>(
    `SELECT n.value AS name FROM json_each(?) AS n WHERE EXISTS (SELECT 1 FROM runs AS r WHERE r.namespace = '' AND r.name = n.value)
       OR EXISTS (SELECT 1 FROM run_forgetting AS r WHERE r.namespace = '' AND r.name = n.value)
       OR EXISTS (SELECT 1 FROM run_asks AS r WHERE r.run = n.value) OR EXISTS (SELECT 1 FROM run_said AS r WHERE r.run = n.value)
       OR EXISTS (SELECT 1 FROM run_children AS r WHERE r.parent = n.value) OR EXISTS (SELECT 1 FROM run_children AS r WHERE r.child = n.value)
       OR EXISTS (SELECT 1 FROM product_folders AS r WHERE r.run = n.value) OR EXISTS (SELECT 1 FROM run_folders AS r WHERE r.run = n.value)`,
    [JSON.stringify(ids)],
  );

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

/** Whose each of `strays` is, as the rows say now, by `strayKey`. */
const ownersOf = (tx: RowReads, strays: readonly StrayName[]) =>
  Effect.gen(function* () {
    const owners = new Map<string, StrayOwner>();
    const of = (kind: StrayKind) => strays.filter((one) => one.kind === kind).map((one) => one.name);
    const told = (kind: StrayKind, names: readonly string[], has: (name: string) => boolean) => {
      for (const name of names) owners.set(strayKey({ kind, name }), has(name) ? 'Row' : 'Nobody');
    };
    const [folders, trees] = [of('run-folder'), of('run-worktrees')];
    if (folders.length + trees.length > 0) {
      const named = new Set((yield* runsNamed(tx, [...new Set([...folders, ...trees])])).map((row) => row.name));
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
      const sessions = yield* tx.rows.all<{ readonly name: string }>(
        `SELECT n.value AS name FROM json_each(?) AS n
         WHERE EXISTS (SELECT 1 FROM run_folders AS f WHERE f.kind = 'transcript' AND f.name = n.value AND f.state = 'there')`,
        [JSON.stringify(transcripts.map((name) => transcriptOf(name).session))],
      );
      const named = new Set(sessions.map((row) => row.name));
      told('transcript', transcripts, (name) => named.has(transcriptOf(name).session));
    }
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

/** Whose what was looked at is: nobody can say of what did not read. */
const ownerOf = (look: StrayLook, owners: ReadonlyMap<string, StrayOwner>) =>
  (look.unread ? 'Unsure' : (owners.get(strayKey(look)) ?? 'Unsure')) satisfies StrayOwner as StrayOwner;

/**
 * What the strays of a sweep come to, for the clock's bound: those that are there with no row, and each finding held that this sweep could
 * not tell of. A git checkout is not counted, since no clock takes it, nor is one whose removal has begun, which is decided.
 */
const metOf = (looks: readonly StrayLook[], held: ReadonlyMap<string, Stray>, owners: ReadonlyMap<string, StrayOwner>) => {
  const looked = new Set(looks.map(strayKey));
  const begun = (one: StrayName) => held.get(strayKey(one))?.removing === true;
  const counted = [
    ...looks.filter((look) => {
      const owner = ownerOf(look, owners);
      return look.there && !look.checkout && (owner === 'Nobody' || (owner === 'Unsure' && held.has(strayKey(look))));
    }),
    ...[...held.values()].filter((one) => !looked.has(strayKey(one))),
  ].filter((one) => !begun(one)) satisfies StraySized[];
  return {
    runFolders: counted.filter((one) => one.kind === 'run-folder').length,
    bytes: counted.reduce((sum, one) => sum + (one.size ?? held.get(strayKey(one))?.size ?? 0), 0),
  };
};

/** `looks` judged and what comes of it written, in one transaction. */
const judgedIn = (tx: KeyTxn, looks: readonly StrayLook[], bytes: number, now: number) =>
  Effect.gen(function* () {
    const held = new Map((yield* straysAt(tx)).map((one) => [strayKey(one), one]));
    const owners = yield* ownersOf(tx, looks);
    const by = strayBound(metOf(looks, held, owners), strayMost(bytes));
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
    return { said: lines.length > 0 ? yield* feedLinesPut(tx, lines) : null, take, gone: to('say') } satisfies StraysJudged;
  });

/** Whether the removal of a stray is marked and still no row names it, as `tx` reads it. */
const goesStill = (tx: RowReads, stray: StrayName) =>
  Effect.gen(function* () {
    const [row] = yield* tx.rows.all('SELECT 1 FROM strays WHERE kind = ? AND name = ? AND removing = 1', [stray.kind, stray.name]);
    return row !== undefined && (yield* ownersOf(tx, [stray])).get(strayKey(stray)) === 'Nobody';
  });

/** The bytes of one stray removed: a step's file inside the transaction that read its owner, anything else right after it. */
const takenOnce = (home: string, { inside }: Marking, { kind, name }: StrayName) =>
  Effect.gen(function* () {
    if (kind === 'transcript') return false;
    if (kind === 'step-file') {
      const { run, folder, path } = stepFileOf(name);
      return yield* inside((tx) =>
        Effect.gen(function* () {
          if (!(yield* goesStill(tx, { kind, name }))) return false;
          return yield* Effect.sync(() => fileTaken(home, run, stepOfFolder(folder), path, () => 'unlink').why === null);
        }),
      );
    }
    if ((yield* Effect.promise(() => strayLooked(home, kind, name))).checkout) return false;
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
    const let_ = looks.filter((look) => waiting.has(strayKey(look)) && look.there && !look.checkout && ownerOf(look, owners) === 'Nobody');
    if (let_.length > 0) yield* straysMarked(tx, let_);
    return let_ satisfies readonly StraySized[];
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
        () => (looks.length === 0 ? Effect.succeed(NONE) : marking.inside((tx) => judgedIn(tx, looks, bytes, now))),
        NONE,
      ),
    straysLet: (looks) => from<readonly StraySized[]>(() => marking.inside((tx) => letIn(tx, looks)), []),
    strayTaken: (stray) => from(() => takenOnce(home, marking, stray), false),
    straysGone: (strays, at) => from<FeedAppended | null>(() => marking.inside((tx) => goneIn(tx, strays, at)), null),
  } satisfies StrayMethods as StrayMethods;
};

/** What a judgement of nothing comes to. */
const NONE: StraysJudged = { said: null, take: [], gone: [] };
