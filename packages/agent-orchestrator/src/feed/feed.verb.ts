/**
 * The feed's verbs and its live readers: `emitFeed` writes a pass's lines once — appended to the feed, logged, and published to the
 * readers in its process (`FeedHub`) — as `emitDaemonStarted` writes a daemon's, and `followFeed` reads them as they come, from the hub
 * where it can and from the file where it must. The file stays the record: the hub is in memory, in one process, keeps nothing for a
 * reader that comes late, and drops what a slow reader has not taken, so a reader reads the file for every line no item of the hub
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
  feedSaidWords,
  freshMemo,
  isRunLine,
  isStoreLine,
  isFactoryLine,
  type DaemonLine,
  type FeedCloseout,
  type FeedLine,
  type FeedMemo,
  type FeedPause,
  type FeedResumed,
  type FeedLevels,
  type FeedConflicts,
  type FeedMissing,
  type FeedClashes,
  type FeedWaits,
  type FeedNemia,
  type FeedReadiness,
  type FeedWords,
  type StoreLine,
} from './feed.ts';
import { publishedOf, type FeedPublished } from './published.ts';
import { FeedDoor, feedPass } from './feed.store.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';

/**
 * This process's fold of the feed, as far as it has read it (`feedPass`): a restarted daemon starts from none, and reads the feed once.
 * Reset by `feedPass` where the door's end names another generation than the one it read — a feed cut and put back — or its cursor is one
 * the feed refuses.
 */
const feedMemo: FeedMemo = freshMemo();

/**
 * The live readers' hub in this process: a sliding `PubSub` of the lines `emitFeed` wrote, or none. None by default: a process that
 * provides no hub (`feedHubLayer`) writes and logs its lines, and its readers read the file.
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

/** The beats of the live readers: each a stat of the file, which reads it only when it is not where the reader is (`wake`). */
export const FEED_FOLLOW_BEATS = Metric.counter('feed.follow.beats', {
  description: 'the beats of the live readers of the workflow feed, each a stat of its file',
  incremental: true,
});

/**
 * The reads of the file the live readers made: the first of each reader, and one for each wake that found the file not where the reader
 * is, or that tried again.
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
 * Logs one line of the feed at Info, annotated with its labels as a filing's spans and logs are (`stepLabels`) — the run, its factory and
 * its workflow, and on a step's line the step and its agent — its daemon's pid where it is a daemon's, its store where it is the store's,
 * the reason a machine selects on,
 * how serious it is, and its word.
 */
const logged = (line: FeedLine) => Effect.logInfo(feedSaidWords(line)).pipe(Effect.annotateLogs(lineFields(line)));

/**
 * What a line's log record is annotated with (`logged`): its labels, its run and step, its daemon, its store or its factory, its reason,
 * type, try and word.
 */
const lineFields = (line: FeedLine) => ({
  ...line.labels,
  ...(isRunLine(line)
    ? { run: line.run, ...(line.step !== undefined ? { step: line.step } : {}) }
    : isStoreLine(line)
      ? { store: line.store }
      : isFactoryLine(line)
        ? { factory: line.factory }
        : { daemon: line.daemon }),
  ...(line.reason !== undefined ? { reason: line.reason } : {}),
  ...(line.type !== undefined ? { type: line.type } : {}),
  ...(line.try !== undefined ? { try: line.try } : {}),
  word: line.word,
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
 * its run, step and try), every other as its words (`logged`).
 */
const loggedOf = (now: ReadonlyMap<string, FeedWords>) => (line: FeedLine) => {
  const closeout =
    isRunLine(line) && line.reason === 'ClosedOut'
      ? now.get(line.run)?.closeouts?.find((c) => c.step === line.step && c.try === line.try)
      : undefined;
  return closeout ? closeoutLogged(line, closeout) : logged(line);
};

/**
 * A pass's words written to the feed where they changed (`feedPass`, over this process's fold, `feedMemo`), with the store's pause put or
 * lifted where the pass hands the pause it read (`pause`) and each factory's level changed where it hands the levels (`levels`) and its
 * conflicts turned where it hands them (`conflicts`), its library adds gone missing where it hands them (`missing`), the inbox's cards
 * clashing where it hands them (`clashes`), its cards whose wait only a person can release where it hands them (`waits`), and the
 * store's readiness where it moved where it hands the daemon's read (`readiness`), her session's definition where it hands its read
 * (`nemia`), each line written logged (`loggedOf`: a `closed out`
 * line as its closeout, every other as its words) and, where the process has a hub
 * (`FeedHub`), published to it with the bytes it was written at (`publishedOf`): none when another writer's bytes arrived among them.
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
    unjudged?: ReadonlySet<string>;
    pause?: FeedPause;
    resumed?: FeedResumed;
    levels?: FeedLevels;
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
 * A daemon's line appended to the feed through its door (`FeedDoor`), logged, and published to the process's hub where it has one, as
 * `emitFeed` does a pass's. Fails with a refusal of the store, and dies of anything else it threw.
 */
export const emitDaemonStarted = Effect.fn('emitDaemonStarted')(function* (line: DaemonLine) {
  const appended = yield* withinEffect('act', (yield* FeedDoor).lines.append([line]));
  yield* logged(line);
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
});

/**
 * The store's lines a daemon's part writes itself: the free sweep's (`leftEndedLine`), one per finished run whose left processes it ended,
 * and the keeper's (`unkeptLine`), one where its beats begin to fail, appended to the feed through its door
 * (`FeedDoor`), logged, and published to the process's hub where it has one, as `emitDaemonStarted` does a daemon's. Fails with a
 * refusal of the store, and dies of anything else it threw.
 */
export const emitStoreLines = Effect.fn('emitStoreLines')(function* (lines: readonly StoreLine[]) {
  if (lines.length === 0) return;
  const appended = yield* withinEffect('act', (yield* FeedDoor).lines.append(lines));
  yield* Effect.forEach(lines, logged, { discard: true });
  const hub = yield* FeedHub;
  if (hub) yield* PubSub.publishAll(hub, publishedOf(appended));
});

/**
 * What a live reader of the feed is handed: a line with the cursor just after it; a read of the file that failed, in words, said once
 * until one works; and the first read that works after it.
 */
export type Followed = { kind: 'line'; line: FeedLine; cursor: number } | { kind: 'unreadable'; error: string } | { kind: 'readable' };

/** Where a reader is: the byte it has handed every line before, and whether its last read failed. */
type Following = { cursor: number; failing: boolean };

/** What one wake hands on, and where the reader is after it. */
type Woken = Effect.Effect<readonly [Following, Followed[]], Refusal>;

/**
 * A read of the file from the reader's cursor to its end, counted (`FEED_FOLLOW_READS`): each line with its cursor, `readable` first when
 * the read before it failed. A refusal (exit 2, the feed cut under the cursor) fails the stream; any other failure is said once, and the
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
              const cursor = got.ends[i];
              return cursor === undefined ? [] : [{ kind: 'line', line, cursor } as const];
            }),
          ],
        ] as const),
    }),
  ) satisfies Woken as Woken;

/**
 * One wake of a reader at `at`: an item of the hub (`published`), or a beat (undefined). An item that ends at or before the cursor was
 * handed on already, by a read; one that starts at the cursor is handed on without a read; one past it means lines no item brought —
 * dropped by the hub, or written by another process — and the file is read from the cursor. A beat costs one stat, counted
 * (`FEED_FOLLOW_BEATS`): the file is read only when its size is not the cursor, so a cut (smaller) is refused by the read. A reader whose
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
      onSuccess: (end) => ((end?.cursor ?? 0) === at.cursor ? Effect.succeed([at, []] as const) : readOn(at)),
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
 * one read of the file are handed on as one chunk.
 *
 * It subscribes to the process's hub (`FeedHub`) before it reads anything, so no line written after its first read is missed; reads the
 * file from the cursor (`readOn`); and only then is counted in `FEED_FOLLOWERS`, so a reader counted is one that will be handed every line
 * from then on. It then wakes on each item of the hub and on each `beat`, the first a beat after it opened (`wake`). The beat brings every
 * line no item did: one the sliding hub dropped while the reader lagged and none came after, one another process wrote (a `nemia tick` by
 * hand), and every line where the process has no hub. The subscription and the count are held in the stream's scope. Each line is
 * counted as it is handed on (`FEED_FOLLOW_LINES`), its chunk kept whole.
 *
 * Fails with the refusal of a cursor the feed cannot be read from (exit 2): not a whole number, inside a line, or past the end — a feed
 * cut under the cursor, truncated below it or replaced, whether before the stream opens or while it is open.
 * @param from The cursor to read from, in bytes of the feed.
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
