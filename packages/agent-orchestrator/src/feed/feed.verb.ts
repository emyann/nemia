/**
 * The feed's verbs and its live readers: `emitFeed` writes a pass's lines once — appended to the feed, logged, and published to the
 * readers in its process (`FeedHub`) — as `emitDaemonStarted` writes a daemon's, and `followFeed` reads them as they come, from the hub
 * where it can and from the table where it must. The table stays the record: the hub is in memory, in one process, keeps nothing for a
 * reader that comes late, and drops what a slow reader has not taken, so a reader reads the table for every line no item of the hub
 * brought it.
 *
 * A verb: it reaches the feed through its door (`FeedDoor`), and is run by the tick, `up` and the api's stream, each given the
 * store's root. The fold of the feed this process has read (`feedMemo`) is kept here, never in the door's layer, which carries nothing
 * between passes.
 */
import { Cause, Context, Effect, Layer, Metric, PubSub, Stream, type Duration } from 'effect';
import type { NonEmptyReadonlyArray } from 'effect/Array';
import type { Refusal } from '../refusal/refusal.ts';
import { withinEffect } from '../meter/tally.store.ts';
import {
  freshMemo,
  isRunLine,
  type DaemonLine,
  type FeedCloseout,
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
  type StoreLine,
} from './feed.ts';
import { publishedOf, type FeedAppended, type FeedPublished } from './published.ts';
import { FeedDoor, feedPass, lineFields, lineLogged } from './feed.store.ts';
import { FEED_ROOM } from './floor.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';

/**
 * This process's fold of the feed, as far as it has read it (`feedPass`): a restarted daemon starts from none, which `feedPass` makes the
 * fold the feed carries of the lines it dropped, and reads the lines kept once. Started again the same way where its cursor is past the
 * door's end: a store rebuilt under the process.
 */
const feedMemo: FeedMemo = freshMemo();

/**
 * The live readers' hub in this process: a sliding `PubSub` of the lines `emitFeed` wrote, or none. None by default: a process that
 * provides no hub (`feedHubLayer`) writes and logs its lines, and its readers read the table.
 */
export const FeedHub = Context.Reference<PubSub.PubSub<FeedPublished> | undefined>('nemia/FeedHub', {
  defaultValue: () => undefined,
});

/**
 * One hub for the process, made once by its layer and shut down as the layer's scope closes: sliding, so a publish never waits for a
 * reader, and a reader that takes nothing costs at most `capacity` lines of memory, the oldest dropped first.
 * @param capacity The most lines the hub holds for a reader that lags, 1024 where not given.
 */
export const feedHubLayer = (capacity = 1024) =>
  Layer.effect(FeedHub, Effect.acquireRelease(PubSub.sliding<FeedPublished>(capacity), PubSub.shutdown));

/** The live readers of the feed in this process, each counted while its stream is open (`followFeed`). */
export const FEED_FOLLOWERS = Metric.gauge('feed.followers', { description: 'the live readers of the workflow feed, each an open stream' });

/** The beats of the live readers: each a read of the feed's end, which reads the table only when it is not where the reader is (`wake`). */
export const FEED_FOLLOW_BEATS = Metric.counter('feed.follow.beats', {
  description: 'the beats of the live readers of the workflow feed, each a read of its end',
  incremental: true,
});

/**
 * The reads of the table the live readers made: the first of each reader, and one for each wake that found the feed's end not where the
 * reader is, or that tried again.
 */
export const FEED_FOLLOW_READS = Metric.counter('feed.follow.reads', {
  description: 'the reads of the workflow feed its live readers made',
  incremental: true,
});

/**
 * The lines the live readers handed on, as each leaves its reader (`followFeed`): from its first read, from the hub and from a later read
 * alike. A beat, a failed read and an item already handed are no line.
 */
export const FEED_FOLLOW_LINES = Metric.counter('feed.follow.lines', {
  description: 'the lines of the workflow feed its live readers handed on',
  incremental: true,
});

/**
 * Logs a `closed out` line as the closeout it marks: the closeout as the run read it, whole, as a JSON object in the message — so Loki's
 * `| json` parses it — annotated as the line is (`lineFields`: the step's labels and its try) and with its `outcome`, at Info for `done`
 * and Warning for `blocked`. One the run could not read is logged at Warning, its message what came back (`said`) and why it was refused
 * (`error`, `parseCloseout`'s). This record is the line's one record: the feed's file keeps the line alone, and never the closeout.
 */
const closeoutLogged = (line: FeedLine, c: FeedCloseout) => {
  const fields = lineFields(line);
  if ('error' in c.read) return Effect.logWarning(JSON.stringify({ error: c.read.error, said: c.said })).pipe(Effect.annotateLogs(fields));
  const message = JSON.stringify(c.read);
  const annotated = { ...fields, outcome: c.read.outcome };
  return (c.read.outcome === 'blocked' ? Effect.logWarning(message) : Effect.logInfo(message)).pipe(Effect.annotateLogs(annotated));
};

/**
 * Logs each line a pass wrote: a `closed out` line as the closeout the pass read beside it (`closeoutLogged`, off `now`'s `closeouts` by
 * its run, step and try), every other as its words (`lineLogged`).
 */
const loggedOf = (now: ReadonlyMap<string, FeedWords>) => (line: FeedLine) => {
  const closeout =
    isRunLine(line) && line.reason === 'ClosedOut'
      ? now.get(line.run)?.closeouts?.find((c) => c.step === line.step && c.try === line.try)
      : undefined;
  return closeout ? closeoutLogged(line, closeout) : lineLogged(line);
};

/**
 * A pass's words written to the feed where they changed (`feedPass`, over this process's fold, `feedMemo`), with the store's pause put or
 * lifted where the pass hands the pause it read (`pause`) and its
 * conflicts turned where it hands them (`conflicts`), its library adds gone missing where it hands them (`missing`), the inbox's cards
 * clashing where it hands them (`clashes`), its cards whose wait only a person can release where it hands them (`waits`), and the
 * store's readiness where it moved where it hands the daemon's read (`readiness`), her session's definition where it hands its read
 * (`nemia`), each line written logged (`loggedOf`: a `closed out`
 * line as its closeout, every other as its words) and, where the process has a hub
 * (`FeedHub`), published to it with the ids of its rows (`publishedOf`).
 * Answers with the lines written. `memo` is for a test, which starts one afresh to be a restarted daemon. Fails with a refusal of the store
 * — the door's, given no store root among them — and dies of anything else it threw.
 */
export const emitFeed = Effect.fn('emitFeed')(function* (
  now: ReadonlyMap<string, FeedWords>,
  {
    memo = feedMemo,
    ...pass
  }: {
    at?: string;
    memo?: FeedMemo;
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
) {
  const appended = yield* withinEffect('act', feedPass(yield* FeedDoor, memo, now, pass));
  yield* Effect.forEach(appended.lines, loggedOf(now), { discard: true });
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
  return appended.lines;
});

/**
 * The feed's oldest lines dropped where it is past its room (the door's `drop`), said once a drop in the log, and how many went.
 * Level-triggered: judged from the lines there are now, so a pass cut short is finished by the next. Run by the tick before it writes the
 * feed, so the feed's one writer is the one that drops.
 */
export const feedSwept = Effect.fn('feedSwept')(function* () {
  const door = yield* FeedDoor;
  const dropped = yield* door.lines.drop(FEED_ROOM);
  if (dropped > 0)
    yield* Effect.logInfo(
      `the feed dropped its ${dropped} oldest lines, up to ${(yield* door.lines.span()).floor}: it keeps the newest ${FEED_ROOM.lines}`,
    );
  return dropped;
});

/**
 * A daemon's line appended to the feed through its door (`FeedDoor`), logged, and published to the process's hub where it has one, as
 * `emitFeed` does a pass's. Fails with a refusal of the store, and dies of anything else it threw.
 */
export const emitDaemonStarted = Effect.fn('emitDaemonStarted')(function* (line: DaemonLine) {
  const appended = yield* withinEffect('act', (yield* FeedDoor).lines.append([line]));
  yield* lineLogged(line);
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
});

/**
 * The store's lines a daemon's part writes itself: the teardown sweep's (`leftEndedLine`, `foldersLine`), one per finished run whose left processes it
 * ended or whose folders are to go or went, and the keeper's (`unkeptLine`), one where its beats begin to fail, appended to the feed through its door
 * (`FeedDoor`), logged, and published to the process's hub where it has one, as `emitDaemonStarted` does a daemon's. Fails with a
 * refusal of the store, and dies of anything else it threw.
 */
export const emitStoreLines = Effect.fn('emitStoreLines')(function* (lines: readonly StoreLine[]) {
  if (lines.length === 0) return;
  const appended = yield* withinEffect('act', (yield* FeedDoor).lines.append(lines));
  yield* Effect.forEach(lines, lineLogged, { discard: true });
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
});

/**
 * Lines a store wrote in a transaction of its own (`feedLinesPut`), once it is committed: each logged, and published to the process's hub
 * where it has one.
 * @param appended The lines, with the ids of their rows.
 */
export const committedLines = Effect.fn('committedLines')(function* (appended: FeedAppended) {
  yield* Effect.forEach(appended.lines, lineLogged, { discard: true });
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
});

/**
 * What a live reader of the feed is handed: a line with the cursor just after it; a read of the file that failed, in words, said once
 * until one works; and the first read that works after it.
 */
export type Followed = { kind: 'line'; line: FeedLine; cursor: number } | { kind: 'unreadable'; error: string } | { kind: 'readable' };

/** Where a reader is: the id of the row it has handed every line up to, and whether its last read failed. */
type Following = { cursor: number; failing: boolean };

/** What one wake hands on, and where the reader is after it. */
type Woken = Effect.Effect<readonly [Following, Followed[]], Refusal>;

/**
 * A read of the table from the reader's cursor to its end, counted (`FEED_FOLLOW_READS`): each line with its cursor, `readable` first when
 * the read before it failed. A refusal fails the stream; any other failure is said once, and the
 * next wake reads again.
 */
const readOn = (at: Following) =>
  Metric.update(FEED_FOLLOW_READS, 1).pipe(
    Effect.andThen(Effect.flatMap(FeedDoor, (door) => door.lines.read(at.cursor))),
    Effect.matchCauseEffect({
      onFailure: (cause) => {
        const refusal = cause.reasons.find(Cause.isFailReason);
        if (refusal) return Effect.fail(refusal.error);
        const err = Cause.squash(cause);
        return Effect.succeed([
          { ...at, failing: true },
          at.failing ? [] : [{ kind: 'unreadable', error: err instanceof Error ? err.message : String(err) }],
        ] as const);
      },
      onSuccess: (got) =>
        Effect.succeed([
          { cursor: got.cursor, failing: false },
          [
            ...(at.failing ? [{ kind: 'readable' } as const] : []),
            ...got.lines.flatMap((line, i) => {
              const cursor = got.ids[i];
              return cursor === undefined ? [] : [{ kind: 'line', line, cursor } as const];
            }),
          ],
        ] as const),
    }),
  ) satisfies Woken as Woken;

/**
 * One wake of a reader at `at`: an item of the hub (`published`), or a beat (undefined). An item that ends at or before the cursor was
 * handed on already, by a read; one that starts at the cursor is handed on without a read; one past it means lines no item brought —
 * dropped by the hub, or written by another process — and the table is read from the cursor. A beat costs one read of the feed's end,
 * counted (`FEED_FOLLOW_BEATS`): the table is read only when its end is not the cursor. A reader whose
 * last read failed reads on every wake.
 */
const wake = (at: Following, published: FeedPublished | undefined) => {
  if (at.failing) return readOn(at) satisfies Woken;
  if (published) {
    if (published.to <= at.cursor) return Effect.succeed([at, []] as const) satisfies Woken;
    if (published.from === at.cursor)
      return Effect.succeed([
        { ...at, cursor: published.to },
        [{ kind: 'line', line: published.line, cursor: published.to }],
      ] as const) satisfies Woken;
    return readOn(at) satisfies Woken;
  }
  return Metric.update(FEED_FOLLOW_BEATS, 1).pipe(
    Effect.andThen(Effect.flatMap(FeedDoor, (door) => door.lines.end())),
    Effect.matchCauseEffect({
      onFailure: () => readOn(at),
      onSuccess: (end) => (end === at.cursor ? Effect.succeed([at, []] as const) : readOn(at)),
    }),
  ) satisfies Woken;
};

/**
 * One take of a reader at `at`: the items of the hub taken at once, or a beat, each woken in order (`wake`), what each hands on handed on
 * together.
 */
const wakeAll = (at: Following, taken: NonEmptyReadonlyArray<FeedPublished | undefined>) =>
  Effect.reduce(
    taken,
    () => [at, []] satisfies readonly [Following, Followed[]] as readonly [Following, Followed[]],
    ([now, handed], published) => Effect.map(wake(now, published), ([next, more]) => [next, [...handed, ...more]] as const),
  ) satisfies Woken as Woken;

/**
 * The feed from `from`, live: every line after the cursor, then each as it is written, once each and in order, each with the cursor just
 * after it — until the stream is closed. The items of one take of the hub, as the lines of one pass published together, and the lines of
 * one read of the table are handed on as one chunk.
 *
 * It subscribes to the process's hub (`FeedHub`) before it reads anything, so no line written after its first read is missed; reads the
 * table from the cursor (`readOn`); and only then is counted in `FEED_FOLLOWERS`, so a reader counted is one that will be handed every line
 * from then on. It then wakes on each item of the hub and on each `beat`, the first a beat after it opened (`wake`). The beat brings every
 * line no item did: one the sliding hub dropped while the reader lagged and none came after, one another process wrote (a `nemia tick` by
 * hand), and every line where the process has no hub. The subscription and the count are held in the stream's scope. Each line is
 * counted as it is handed on (`FEED_FOLLOW_LINES`), its chunk kept whole.
 *
 * Fails with the refusal of a cursor the feed cannot be read from (exit 2): not a whole number from 0. A cursor past the feed's end or
 * before its floor, or a byte offset of the feed of before, is answered expired by the reader that took it (`feedCursorRead`), before
 * this stream runs.
 * @param from The cursor to read from: the id of the last row already read, 0 to read from the start.
 */
export const followFeed = (from: number, { beat = '1 second' }: { beat?: Duration.Input } = {}) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const hub = yield* FeedHub;
      const published: Stream.Stream<FeedPublished | undefined> = hub
        ? Stream.fromSubscription(yield* PubSub.subscribe(hub))
        : Stream.empty;
      const [following, caught] = yield* readOn({ cursor: from, failing: false });
      yield* Effect.acquireRelease(Metric.modify(FEED_FOLLOWERS, 1), () => Metric.modify(FEED_FOLLOWERS, -1));
      const beats = Stream.tick(beat).pipe(
        Stream.drop(1),
        Stream.map(() => undefined),
      );
      const live = Stream.merge(published, beats).pipe(Stream.mapAccumArrayEffect(() => following satisfies Following, wakeAll));
      return Stream.concat(Stream.fromIterable(caught), live).pipe(
        Stream.mapArrayEffect((chunk) =>
          Metric.update(FEED_FOLLOW_LINES, chunk.filter((f) => f.kind === 'line').length).pipe(Effect.as(chunk)),
        ),
      );
    }),
  ) satisfies Stream.Stream<Followed, Refusal>;
