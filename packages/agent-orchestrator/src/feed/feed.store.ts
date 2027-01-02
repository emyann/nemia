/**
 * The Feed door: the one way a program reads and appends to the feed (`feed.ts`) — an Effect service, `FeedDoor`, whose one group,
 * `lines`, answers where the feed ends (`end`: the id of its last row, 0 for none) and where it stands (`span`: its floor beside its
 * end), the lines after a row (`read`) and the lines written (`append`), the fold it carries (`folded`) and the drop of its oldest lines
 * (`drop`), each an Effect failing with a refusal. Its pattern is the Card door's (`src/door/door.store.ts`). No line is ever rewritten.
 *
 * The feed is bounded: past its room (`FEED_ROOM`, `floor.ts`) `drop` folds the oldest lines onto the fold the feed carries, the one row of
 * `feed_folded` (`folded.model.ts`) beside the id of the last line dropped, the floor, and deletes them, in one transaction. A pass
 * compares with the fold of every line ever written (`feedPass`), so the fold carried and then moved on by the lines kept is what lets a
 * restarted daemon say no old word again. A reader's cursor from before the floor is answered expired (`feedCursorRead`).
 *
 * The feed is the `feed` table of the store's keyspace (`src/keyspace/keyspace.store.ts`, `<store>/db/state.db`), one row a line, its id
 * handed out once and never again (`AUTOINCREMENT`), so a cursor is a position: the id of the row a reader has read to, which the api and
 * the CLI hand out as opaque text (`src/feed/cursor.ts`). It is no kind: its rows are written by a plain insert in the keyspace's
 * transaction, and move neither the store's revision nor its change log. A store whose write owes the feed a line writes both in one
 * transaction (`feedLinesPut`), so neither is there without the other, and logs the line once it is committed (`lineLogged`).
 *
 * Two layers, one code (`feedRows`, over a keyspace): the store's (`feedDoorAt`, and the rooted default), and the stand-in over `:memory:`
 * (`feedDoorMemory`, `memory.store.ts`). Both are built by `feedDoorOver`, so the door's checks are one on both: a read's cursor is a
 * `FeedCursor` (`FeedCursor.OnCreate`), or `Invalid`; each line appended decodes through the model's `FeedLine`, or `Invalid`
 * names the line
 * and nothing of the append is written. The walks of `test/feed-walks.ts` hold both layers to one table.
 *
 * A store's feed file from before the table (`<store>/feed.jsonl`) is imported by the rooted layer at the next call that reaches the
 * store (`feedImported`): each line that reads, in file order, and the file's digest, in one transaction, then the file is deleted. A
 * digest already recorded imports nothing, so a restart between the commit and the delete finishes it and a line is never imported twice.
 * The file is renamed aside before it is read, so a line appended meanwhile starts a new file instead of being deleted with the old one;
 * that new file is taken up in the same call, after the first, so a call leaves no file of before behind.
 *
 * A layer carries nothing between passes: the fold of the feed a process has read so far (`FeedMemo`) is its caller's, kept by `emitFeed`
 * (`feed.verb.ts`) and handed to `feedPass` with the door.
 *
 * Beneath the verbs, beside `record.store.ts`: it imports neither the engine nor a verb, and `runner.ts` re-exports it.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, Option, Schema } from 'effect';
import { Decided } from 'objects';
import { StoredActor } from '../caller/stored-actor.model.ts';
import { brokenBy, doorOf, rootedDoor, type DoorOf } from '../door/door.store.ts';
import {
  DAEMON_STARTED,
  feedChanges,
  foldFeed,
  freshMemo,
  isFactoryLine,
  isProposalLine,
  isRunLine,
  isStoreLine,
  type FeedLine,
  type FeedMemo,
  type FeedPause,
  type FeedResumed,
  type FeedConflicts,
  type FeedMissing,
  type FeedClashes,
  type FeedWaits,
  type FeedNemia,
  type FeedReadiness,
  type FeedWords,
  lineAsRead,
} from './feed.ts';
import { feedFloor, type FeedRoom, type FeedSpan } from './floor.ts';
import { foldedRead, foldedText } from './folded.model.ts';
import { feedSaidWords } from './said.ts';
import type { FeedAppended } from './published.ts';
import { FeedCursor, FeedLine as FeedLineModel } from './feed.model.ts';
import { Invalid, type Refusal } from '../refusal/refusal.ts';
import { keyspaceAt, keyspaceFile, type KeyTxn, type Keyspace } from '../keyspace/keyspace.store.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';

/**
 * The lines after a cursor, each with the id of its row (`ids`, one for each of `lines`), and the cursor to read on from: the id
 * of the last row read.
 */
export type FeedRead = { lines: FeedLine[]; ids: number[]; cursor: number };

/** A layer of the Feed door: each method an Effect over the feed's rows. */
export type FeedLayer = {
  readonly lines: {
    /** The id of the feed's last row, 0 for a feed with none. */
    readonly end: () => Effect.Effect<number, Refusal>;
    /** Where the feed stands, read at once: the id of the last line dropped, 0 for none, and that of its last row. */
    readonly span: () => Effect.Effect<FeedSpan, Refusal>;
    /**
     * Every line after the row `after` (`FeedRead`) — or the first `limit` of them where it is given; the door has checked the
     * cursor. A row no
     * reader can decode keeps no id, and moves the cursor all the same.
     */
    readonly read: (after: number, limit?: number) => Effect.Effect<FeedRead, Refusal>;
    /** `lines` appended in one transaction, and the ids of their rows (`FeedAppended`). */
    readonly append: (lines: readonly FeedLine[]) => Effect.Effect<FeedAppended, Refusal>;
    /** What a pass that has read no line starts from: the fold of the lines dropped, its cursor the floor; a fresh one where none was. */
    readonly folded: () => Effect.Effect<FeedMemo, Refusal>;
    /** The oldest lines past `room` folded onto the carried fold and deleted, in one transaction: how many went, 0 with nothing written. */
    readonly drop: (room: FeedRoom) => Effect.Effect<number, Refusal>;
  };
};

/** The Feed door's shape: each method of `FeedLayer` answering an Effect. The feed has no id. */
export type FeedDoorShape = DoorOf<FeedLayer, string>;

/** A read's cursor, as `FeedCursor.OnCreate` checks it: a whole number, at least 0. */
const cursorChecked = (after: number) => {
  const broken = brokenBy(FeedCursor.OnCreate, after);
  return broken === null
    ? Effect.void
    : Effect.fail(
        new Invalid({
          message: `a feed cursor is a whole number from 0, as one a read printed (${after}: ${broken}): pass none to read from the start`,
          details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.after' }] },
        }),
      );
};

/** Each line of an append, decoded through the model's `FeedLine`: `Invalid` naming the first that breaks it, before any is written. */
const linesChecked = (lines: readonly FeedLine[]) => {
  for (const [i, line] of lines.entries()) {
    const broken = brokenBy(FeedLineModel, line);
    if (broken !== null)
      return Effect.fail(
        new Invalid({
          message: `line ${i + 1} of ${lines.length} is no line of the feed, so none of them is written: ${broken} — a line is a run's, a daemon's, the store's, a factory's or a proposal's (FeedLine, src/feed/feed.model.ts)`,
          details: { causes: [{ reason: 'FieldValueInvalid', field: `lines[${i}]` }] },
        }),
      );
  }
  return Effect.void;
};

/**
 * The door over `layer`: each method as `doorOf` makes it, a read's cursor checked first and each appended line before any is written.
 * @param layer The Feed door's layer the door's methods run on: the store's, or the stand-in in memory.
 */
export function feedDoorOver(layer: FeedLayer) {
  const door = doorOf<FeedLayer, string>(layer);
  return {
    lines: {
      ...door.lines,
      read: (after, limit) => Effect.andThen(cursorChecked(after), door.lines.read(after, limit)),
      append: (lines) => Effect.andThen(linesChecked(lines), door.lines.append(lines)),
    },
  } satisfies FeedDoorShape;
}

/** What every key a line does not name is kept as, so a line a newer `nemia` wrote keeps it through a read and a write back. */
const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

/**
 * What a v1 line signs itself with (`Line` in `feed.ts`), each key optional so a line written before this version still decodes and is
 * upgraded on read (`upgraded`) rather than dropped.
 *
 * Every one of them is as loose as the JSON it came from — a string where this version writes a literal — on purpose: a `nemia` newer
 * than this one may name a reason, a type or a source this one does not, and a closed literal here would drop its line whole and leave
 * the fold reading a feed with a hole in it. Its `labels` are the closed five and the labels a person put on the run (`FeedLabels`),
 * the rest a `Record` a `Struct` alone would strip.
 */
const LINE_KEYS = {
  apiVersion: Schema.optionalKey(Schema.String),
  involved: Schema.optionalKey(Schema.Struct({ kind: Schema.String, name: Schema.String })),
  labels: Schema.optionalKey(
    Schema.StructWithRest(
      Schema.Struct({
        run: Schema.optionalKey(Schema.String),
        factory: Schema.optionalKey(Schema.String),
        workflow: Schema.optionalKey(Schema.String),
        step: Schema.optionalKey(Schema.String),
        agent: Schema.optionalKey(Schema.String),
      }),
      [Schema.Record(Schema.String, Schema.String)],
    ),
  ),
  reason: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(Schema.String),
  waits: Schema.optionalKey(Schema.String),
  source: Schema.optionalKey(Schema.String),
  message: Schema.optionalKey(Schema.String),
  call: Schema.optionalKey(Schema.String),
  try: Schema.optionalKey(Schema.Finite),
  lifecycle: Schema.optionalKey(Schema.String),
  blockers: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ reason: Schema.optionalKey(Schema.String), message: Schema.String, remedy: Schema.optionalKey(Schema.String) }),
    ),
  ),
  questions: Schema.optionalKey(Schema.Finite),
  toDo: Schema.optionalKey(Schema.Finite),
};

/**
 * A line of the feed as the door's appends write one (`FeedLine`): a run's, a daemon's, the store's, a factory's or a proposal's, each with
 * what a v1 line signs itself with. `StructWithRest`, so a key this version does not name survives a read and a write back — a digest the
 * deliverer keeps holds whole lines (`subscription.store.ts`, which decodes with this very schema).
 */
export const FeedLineSchema = Schema.Union([
  Schema.StructWithRest(
    Schema.Struct({
      at: Schema.String,
      run: Schema.String,
      step: Schema.optionalKey(Schema.String),
      word: Schema.String,
      note: Schema.optionalKey(Schema.String),
      ...LINE_KEYS,
    }),
    Rest,
  ),
  Schema.StructWithRest(
    Schema.Struct({
      at: Schema.String,
      daemon: Schema.Finite,
      word: Schema.Literal(DAEMON_STARTED),
      note: Schema.optionalKey(Schema.String),
      ...LINE_KEYS,
    }),
    Rest,
  ),
  Schema.StructWithRest(
    Schema.Struct({
      at: Schema.String,
      store: Schema.String,
      word: Schema.String,
      note: Schema.optionalKey(Schema.String),
      by: Schema.optionalKey(Schema.String),
      why: Schema.optionalKey(Schema.String),
      ...LINE_KEYS,
    }),
    Rest,
  ),
  Schema.StructWithRest(
    Schema.Struct({
      at: Schema.String,
      factory: Schema.String,
      word: Schema.String,
      note: Schema.optionalKey(Schema.String),
      ...LINE_KEYS,
    }),
    Rest,
  ),
  Schema.StructWithRest(
    Schema.Struct({
      at: Schema.String,
      proposal: Schema.String,
      word: Schema.String,
      note: Schema.optionalKey(Schema.String),
      ...LINE_KEYS,
    }),
    Rest,
  ),
]);

/** Whether a value read off the feed is one of its lines; a key the line does not name is kept, as a newer `nemia` may write one. */
const isFeedLine = Schema.is(FeedLineSchema);

/** The actor a line names, read as `StoredActor` reads it; none for a value that is no actor. */
const actorRead = Schema.decodeUnknownOption(StoredActor);

/** Whose decision a line says an answer was; none for a value that says neither. */
const decidedRead = Schema.decodeUnknownOption(Decided);

/**
 * A line with who acted read as every record's actor is (`StoredActor`: the person of before users is the user `owner`), and whose
 * decision it was as objects' `Decided`, each left out where its value does not read; a line that names neither is answered as it is.
 * @param line The line, as the JSON of its row held it.
 */
const answererAsRead = (line: Readonly<Record<string, unknown>>) => {
  if (line.actor === undefined && line.decided === undefined) return line;
  const { actor, decided, ...said } = line;
  return {
    ...said,
    ...Option.match(actorRead(actor), { onNone: () => ({}), onSome: (read) => ({ actor: read }) }),
    ...Option.match(decidedRead(decided), { onNone: () => ({}), onSome: (read) => ({ decided: read }) }),
  };
};

/**
 * A line of the feed as it was written, upgraded to a v1 signal (`lineAsRead`) — or nothing for text that is no line.
 *
 * **Every reader downstream of this sees v1 alone**, the fold included, so a feed of old lines and one of new fold to the same state and
 * no reader upgrades a line a second way. Nothing in the table is rewritten.
 *
 * The decoded line goes through the one door between the loose shape the JSON held and the typed line (`lineAsRead`), which fills in from
 * the word and the note every key that is missing, and passes on a line a newer `nemia` signed as its writer judged it.
 * @param text The JSON a row of the feed holds.
 */
export function parseLine(text: string) {
  if (!text) return [];
  const line = Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));
  return isFeedLine(line) ? [lineAsRead(answererAsRead(line))] : [];
}

/** A row of `feed` as a read selects it. */
type FeedRow = { readonly id: number; readonly line: string };

/** The id of the last row ever written: `AUTOINCREMENT` keeps it in `sqlite_sequence`, which has no row for a feed never written. */
const LAST_ID = `SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'feed'), 0) AS id`;

/** The id of the last row of the keyspace's `feed` table, 0 for none. */
const lastIdOf = (rows: Pick<Keyspace['rows'], 'all'>) => Effect.map(rows.all<{ id: number }>(LAST_ID), ([row]) => row?.id ?? 0);

/** Where the keyspace's feed stands, read in one statement: its floor (`feed_folded`) and the id of its last row. */
const spanOf = (rows: Pick<Keyspace['rows'], 'all'>) =>
  Effect.map(
    rows.all<FeedSpan>(`SELECT COALESCE((SELECT floor FROM feed_folded), 0) AS floor, (${LAST_ID}) AS "end"`),
    ([row]) => ({ floor: row?.floor ?? 0, end: row?.end ?? 0 }) satisfies FeedSpan,
  );

/**
 * The fold the keyspace's feed carries, its cursor the floor, or a fresh one where no line was dropped. Refused `Invalid` where the row
 * does not read: the lines it was folded from are gone, and a fresh fold in its place would have every old word told again.
 */
const foldedOf = (rows: Pick<Keyspace['rows'], 'all'>) =>
  Effect.gen(function* () {
    const [row] = yield* rows.all<{ floor: number; doc: string }>('SELECT floor, doc FROM feed_folded');
    if (row === undefined) return freshMemo() satisfies FeedMemo;
    const fold = foldedRead(row.doc);
    if ('unread' in fold)
      return yield* Effect.fail(
        new Invalid({
          message: `the row of the store's table feed_folded, what the feed said before its line ${row.floor}, does not read (${fold.unread}), so the feed is not written: put back a copy of db/state.db from before it broke`,
          details: { causes: [{ reason: 'FieldValueInvalid', field: 'feed_folded' }] },
        }),
      );
    return { cursor: row.floor, fold } satisfies FeedMemo;
  });

/** The lines the rows of the feed hold, each with the id of its row, a row no reader can decode left out. */
const linesOf = (rows: readonly FeedRow[]) => {
  const lines: FeedLine[] = [];
  const ids: number[] = [];
  for (const row of rows)
    for (const line of parseLine(row.line)) {
      lines.push(line);
      ids.push(row.id);
    }
  return { lines, ids };
};

/**
 * The oldest lines past `room` dropped in the transaction `tx`: judged from where the feed stands now, folded onto the carried fold, the
 * fold written with its new floor, and the lines deleted. Answers how many went.
 */
const droppedIn = (tx: KeyTxn, room: FeedRoom) =>
  Effect.gen(function* () {
    const span = yield* spanOf(tx.rows);
    const floor = feedFloor(span, room);
    if (floor === span.floor) return 0;
    const { fold } = yield* foldedOf(tx.rows);
    const gone = yield* tx.rows.all<FeedRow>('SELECT id, line FROM feed WHERE id <= ? ORDER BY id', [floor]);
    foldFeed(fold, linesOf(gone).lines);
    yield* tx.rows.run('DELETE FROM feed_folded');
    yield* tx.rows.run('INSERT INTO feed_folded (floor, doc) VALUES (?, ?)', [floor, foldedText(fold)]);
    yield* tx.rows.run('DELETE FROM feed WHERE id <= ?', [floor]);
    return gone.length;
  });

/**
 * `lines` written as rows of the feed in the transaction `tx`, which its caller holds: they are there once it commits, or not at all.
 * @param tx The transaction the rows are written in.
 * @param lines The lines, in the order they are to be read.
 */
export const feedLinesPut = (tx: KeyTxn, lines: readonly FeedLine[]) =>
  Effect.gen(function* () {
    const before = yield* lastIdOf(tx.rows);
    for (const line of lines) yield* tx.rows.run('INSERT INTO feed (line) VALUES (?)', [JSON.stringify(line)]);
    const rows = yield* tx.rows.all<{ id: number }>('SELECT id FROM feed WHERE id > ? ORDER BY id', [before]);
    return { lines: [...lines], ids: rows.map((row) => row.id), before } satisfies FeedAppended;
  });

/** What a line is about, under the key that names it: its run and step, its store, its factory, its proposal or its daemon. */
const aboutOf = (line: FeedLine) =>
  isRunLine(line)
    ? { run: line.run, ...(line.step !== undefined ? { step: line.step } : {}) }
    : isStoreLine(line)
      ? { store: line.store }
      : isFactoryLine(line)
        ? { factory: line.factory }
        : isProposalLine(line)
          ? { proposal: line.proposal }
          : { daemon: line.daemon };

/**
 * What a line's log record is annotated with (`lineLogged`): its labels, its run and step, its daemon, its store, its factory or its
 * proposal, its reason, type and try, the version of its promise on a lifecycle event, and its word.
 * @param line The line logged.
 */
export const lineFields = (line: FeedLine) => ({
  ...line.labels,
  ...aboutOf(line),
  ...(line.reason !== undefined ? { reason: line.reason } : {}),
  ...(line.type !== undefined ? { type: line.type } : {}),
  ...(line.try !== undefined ? { try: line.try } : {}),
  ...(line.lifecycle !== undefined ? { lifecycle: line.lifecycle } : {}),
  word: line.word,
});

/**
 * Logs one line of the feed at Info, once it is written, annotated with its labels as a filing's spans and logs are (`stepLabels`) — the
 * run, its factory and its workflow, and on a step's line the step and its agent — and with what it is about, the reason a machine selects
 * on, how serious it is, and its word (`lineFields`).
 * @param line The line written.
 */
export const lineLogged = (line: FeedLine) => Effect.logInfo(feedSaidWords(line)).pipe(Effect.annotateLogs(lineFields(line)));

/**
 * The Feed door's layer over a keyspace: the rows of its `feed` table. A keyspace refusing the transaction of an append is a defect: the
 * feed has no write the keyspace judges.
 * @param open Opens the keyspace the rows are in.
 */
export function feedRows(open: Effect.Effect<Keyspace, Invalid>) {
  return {
    lines: {
      end: () => Effect.flatMap(open, (keyspace) => lastIdOf(keyspace.rows)),
      span: () => Effect.flatMap(open, (keyspace) => spanOf(keyspace.rows)),
      read: (after, limit) =>
        Effect.flatMap(open, (keyspace) =>
          Effect.map(
            keyspace.rows.all<FeedRow>('SELECT id, line FROM feed WHERE id > ? ORDER BY id LIMIT ?', [after, limit ?? -1]),
            (rows) => ({ ...linesOf(rows), cursor: rows.at(-1)?.id ?? after }),
          ),
        ),
      append: (lines) =>
        Effect.flatMap(open, (keyspace) =>
          keyspace.within((tx) => feedLinesPut(tx, lines)).pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err))),
        ),
      folded: () => Effect.flatMap(open, (keyspace) => foldedOf(keyspace.rows)),
      drop: (room) =>
        Effect.flatMap(open, (keyspace) =>
          Effect.gen(function* () {
            const span = yield* spanOf(keyspace.rows);
            if (feedFloor(span, room) === span.floor) return 0;
            return yield* keyspace.within((tx) => droppedIn(tx, room)).pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
          }),
        ),
    },
  } satisfies FeedLayer;
}

/** The feed file of before the table, in the store `root`. */
const legacyFile = (root: string) => path.join(root, 'feed.jsonl');

/** The feed file of before the table once it is taken aside to be imported: what a writer appends from then on lands in a new file. */
const asideFile = (root: string) => path.join(root, 'feed.jsonl.importing');

/**
 * The store `root`'s feed file of before the table, taken up where there is one: renamed aside first (`feed.jsonl.importing`), so that a
 * writer appending from then on starts a new file, taken up at the next call, and no line lands between the read and the delete. Then each
 * of its complete lines that reads, in file order, and the file's digest (`feed_imports`), in one transaction — a digest already there
 * inserts nothing — and then the renamed file deleted. A line that does not read, and the last one a writer died in the middle of, are
 * counted skipped. Level-triggered: judged from the files and the table at each call, so a restart between the rename, the commit and the
 * delete finishes it, and two processes importing at once are serialized by the rename and the transaction. A writer that held the file
 * open across the rename still writes into the renamed file: the old `nemia` appends by opening it each time. No file costs two `stat`s.
 * @param root The store's root folder.
 * @param keyspace The store's keyspace.
 */
export const feedImported = (root: string, keyspace: Keyspace) =>
  Effect.suspend(() => {
    const file = legacyFile(root);
    const aside = asideFile(root);
    const there = (path: string) => fs.statSync(path, { throwIfNoEntry: false }) !== undefined;
    if (!there(aside) && !there(file)) return Effect.void;
    const take = Effect.gen(function* () {
      if (!there(aside)) yield* Effect.try({ try: () => fs.renameSync(file, aside), catch: () => undefined }).pipe(Effect.ignore);
      const bytes = yield* Effect.try({ try: () => fs.readFileSync(aside), catch: () => undefined }).pipe(
        Effect.orElseSucceed(() => undefined),
      );
      if (bytes === undefined) return;
      const digest = crypto.createHash('sha256').update(bytes).digest('hex');
      const text = bytes.toString('utf8');
      const complete = text.slice(0, text.lastIndexOf('\n') + 1).split('\n');
      const torn = text.slice(text.lastIndexOf('\n') + 1).length > 0 ? 1 : 0;
      const counted = yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const [known] = yield* tx.rows.all<{ n: number }>('SELECT COUNT(*) AS n FROM feed_imports WHERE digest = ?', [digest]);
            if ((known?.n ?? 0) > 0) return undefined;
            let imported = 0;
            let skipped = torn;
            for (const row of complete) {
              if (row === '') continue;
              const [line] = parseLine(row);
              if (line === undefined) skipped++;
              else {
                yield* tx.rows.run('INSERT INTO feed (line) VALUES (?)', [JSON.stringify(line)]);
                imported++;
              }
            }
            yield* tx.rows.run('INSERT INTO feed_imports (digest, lines, skipped, at) VALUES (?, ?, ?, ?)', [
              digest,
              imported,
              skipped,
              new Date().toISOString(),
            ]);
            return { imported, skipped };
          }),
        )
        .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
      yield* Effect.try({ try: () => fs.rmSync(aside, { force: true }), catch: (err) => err }).pipe(Effect.orDie);
      if (counted !== undefined)
        yield* Effect.logInfo(
          `the feed file ${file} was imported into the store's feed table (${counted.imported} lines, ${counted.skipped} skipped, ${bytes.length} bytes) and deleted`,
        );
    });
    return Effect.andThen(
      take,
      Effect.suspend(() => (there(file) ? take : Effect.void)),
    );
  });

/**
 * The Feed door's layer over the store `root`'s keyspace: its feed file of before taken up first (`feedImported`), at every method.
 * @param root The store's root folder.
 */
export const feedRowsAt = (root: string) =>
  feedRows(Effect.tap(keyspaceAt(keyspaceFile(root)), (keyspace) => feedImported(root, keyspace)));

/**
 * The Feed door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the store at the root
 * the program is given, refused `Invalid` where it was given none — and a test gives `feedDoorMemory()` with no root at all.
 */
export const FeedDoor = Context.Reference<FeedDoorShape>('agent-orchestrator/FeedDoor', {
  defaultValue: () => rootedDoor((root) => feedDoorOver(feedRowsAt(root)), 'Feed door'),
});

/**
 * The Feed door over the store `root`, as a layer: for a program that names its root by the door, not by `StoreRoot`.
 * @param root The store's root folder.
 */
export const feedDoorAt = (root: string) => Layer.succeed(FeedDoor)(feedDoorOver(feedRowsAt(root)));

/**
 * One pass's words written on `door` where they are not what the feed said of them last: the lines written, and the ids of their rows
 * (`FeedAppended`). `now` is the runs reconciled since the last emit, and `gone` the runs the store no longer has, which the feed says
 * removed (`feedChanges`). `pause` is the store's pause as the pass read it
 * (`readPause`), whose put and lift the feed says once each; a caller that read none gives none, and nothing is said of the store.
 * `conflicts` is each factory's `ConflictsPending` condition as the pass read it (`conflictsNow`), whose turns the feed says
 * (`conflictLines`); none given, none said. `missing` is each recorded factory's library adds as the pass read them
 * (`addsMissingNow`), whose missing adds the feed says (`addsLines`); none given, none said. `readiness` is the store's readiness as the
 * daemon last read it, whose moves the feed says (`readinessLines`); none given, none said. `nemia` is whether her session runs an older
 * definition than the one built in, as the daemon last read it, whose moves the feed says (`nemiaLines`); none given, none said.
 *
 * `memo` is the fold its caller has read so far, which this moves: it is read on to the end of the feed first — the lines the caller wrote
 * last pass, and any another wrote — and started again from the fold the feed carries (`folded`) where its cursor is before the feed's
 * floor, as a restarted daemon's is, or past its end (a store rebuilt under the process). It is not moved past what this call writes: the
 * next call reads those lines back, so what it compares against is always what the feed says.
 * @param door The Feed door the pass reads the feed from and writes its lines to.
 * @param memo The fold its caller has read so far, moved by this call.
 * @param now The words of every run the pass judged, by run id.
 */
export const feedPass = (
  door: FeedDoorShape,
  memo: FeedMemo,
  now: ReadonlyMap<string, FeedWords>,
  {
    at = new Date().toISOString(),
    gone = new Set<string>(),
    pause,
    resumed,
    conflicts,
    missing,
    readiness,
    clashes,
    waits,
    ungranted,
    nemia,
  }: {
    at?: string;
    gone?: ReadonlySet<string>;
    pause?: FeedPause;
    resumed?: FeedResumed;
    conflicts?: FeedConflicts;
    missing?: FeedMissing;
    readiness?: FeedReadiness;
    clashes?: FeedClashes;
    waits?: FeedWaits;
    ungranted?: readonly UngrantedRecord[];
    nemia?: FeedNemia;
  } = {},
) =>
  Effect.gen(function* () {
    const { floor, end } = yield* door.lines.span();
    if (memo.cursor < floor || memo.cursor > end) Object.assign(memo, yield* door.lines.folded());
    const read = yield* door.lines.read(memo.cursor);
    foldFeed(memo.fold, read.lines);
    memo.cursor = read.cursor;
    const lines = feedChanges(memo.fold, now, at, gone, pause, conflicts, readiness, resumed, missing, clashes, waits, ungranted, nemia);
    if (!lines.length) return { lines, ids: [], before: end } satisfies FeedAppended;
    return yield* door.lines.append(lines);
  });
