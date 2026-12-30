/**
 * The daemon's deliverer of subscriptions: for each subscription on disk, the feed followed from where its deliverer was (`followFeed`),
 * and each read of it delivered as one: the wake lines it holds said to its task at once, in one message through the engine's `say`, with
 * the digest that rides them, and each routine line folded into the digest, said alone once `digestEvery` minutes have passed with no wake
 * (`readDelivered`, `messageOf`, `digestOf`, `digestDue`).
 *
 * A read is everything the feed's reader has handed on since the deliverer last took, at least one item: a pass's lines come together, and
 * lines that come while a `say` is in flight or waits on its backoff are gathered for the next message, up to the hub's 1024 items. No
 * window waits for more: the first line of a wake is said as soon as the deliverer is free.
 *
 * Where it is with each is written after each read, and after a read that holds a wake only once its `say` resolved, so a restart, read
 * from the deliverer's file, drops no line: a message is told at least once, to the harness's inbox, and said again whole by a deliverer
 * stopped before its cursor was written. The file is stamped with the subscription it is for, so one put again under the same name starts
 * from its own `from`. A `say` that fails is said again whole, for ever, on a capped exponential backoff, each failure a warning; the feed
 * read meanwhile waits for the next message. A cursor that expired starts again from the feed's end. Each beat the subscriptions are
 * read again: one gone is stopped and its deliverer's file dropped, one new or changed is started (`FiberMap`). Each is read and written
 * through the Subscription door (`SubscriptionDoor`), and a file of it that does not read is a warning said once for as long as the
 * deliverer runs.
 *
 * A scoped subscription carries only the lines of runs and proposals whose factory a binding naming its agent reaches (`scope.agent`), read
 * as each line comes: the run's factory once per run, frozen at its start, a proposal's off its line, and the agent's bindings each time,
 * so a binding made or taken away counts at once. A line of a factory no binding reaches, or of a run that does not read, is passed: the
 * cursor moves on, and nothing is said or folded of it. Bindings that do not read fail the read instead (`BindingsUnread`), said once as a
 * warning: the cursor is not kept, and the feed is read again from it a beat later, so the line is said once they read.
 *
 * A verb: it reaches the runtime through the client (`EngineService`), run by the subscription controller
 * (`controller/subscription.verb.ts`, which `up` starts) once it holds the store.
 */
import type { StoreRoot } from '../config/root.store.ts';
import { Data, Effect, FiberMap, Metric, Ref, Schedule, Semaphore, Stream, type Duration } from 'effect';
import type { NonEmptyReadonlyArray } from 'effect/Array';
import { instantNow } from '../daemon/daemon.store.ts';
import { isProposalLine, isRunLine, type FeedLine } from '../feed/index.ts';
import { followFeed, type Followed } from '../feed/feed.verb.ts';
import { FeedDoor } from '../feed/feed.store.ts';
import { feedCursorRead, feedCursorText } from '../feed/index.ts';
import { EngineService } from '../runtime-client.ts';
import { bindingsNaming } from '../role/role.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { runNamespace } from '../run-list/index.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { SubscriptionDoor } from './subscription.store.ts';
import { SubscriptionName } from '../feed/feed.model.ts';
import { digestDue, digestOf, readDelivered, resumedAt, type Delivery, type Subscription } from './subscription.ts';
import { parseSelectors, type Selectors } from '../watch/selector.ts';

/** The wake lines said to subscribers. */
const SUBSCRIPTION_WAKES = Metric.counter('subscription.wakes', { description: 'the wake lines of the feed said to a subscriber' });

/** The digests said alone, with no wake to ride. */
const SUBSCRIPTION_DIGESTS = Metric.counter('subscription.digests', {
  description: "the digests of the feed's routine lines said to a subscriber with no wake to ride",
});

/** The deliverer's checks of whether a digest is due, each counted once it is done. */
export const SUBSCRIPTION_DIGEST_CHECKS = Metric.counter('subscription.digest.checks', {
  description: 'the checks of whether a digest of the feed is due, each counted once done',
});

/** Each `say` to a subscriber that failed, said again after its backoff. */
const SUBSCRIPTION_SAY_FAILURES = Metric.counter('subscription.say.failures', {
  description: 'the says to a subscriber that failed, each said again after a backoff',
});

/**
 * How the deliverer paces itself: how often it reads the subscriptions again (`every`), the beat of each feed it follows (`beat`), how
 * often it asks whether a digest is due (`digestCheck`), and a failed `say`'s backoff, from `retry` doubling up to `retryCap`.
 */
export type DeliverOptions = {
  every: Duration.Input;
  beat: Duration.Input;
  digestCheck: Duration.Input;
  retry: Duration.Input;
  retryCap: Duration.Input;
};

/** The deliverer's pace when it is given none. */
export const DELIVER_DEFAULTS: DeliverOptions = {
  every: '5 seconds',
  beat: '1 second',
  digestCheck: '30 seconds',
  retry: '1 second',
  retryCap: '5 minutes',
};

/** The pace a failed `say` is said again at: after `retry`, doubling each time, and never longer than `retryCap`. */
const sayBackoff = (o: Pick<DeliverOptions, 'retry' | 'retryCap'>) =>
  Schedule.min([Schedule.exponential(o.retry), Schedule.spaced(o.retryCap)]);

/** `text` said to the subscription `name`'s task, said again on its backoff until the engine takes it, each failure a warning. */
const told = (name: string, sub: Subscription, text: string, o: DeliverOptions) =>
  Effect.gen(function* () {
    const e = yield* EngineService;
    yield* e.say(sub.task, text).pipe(
      Effect.tapError((err) =>
        Metric.update(SUBSCRIPTION_SAY_FAILURES, 1).pipe(
          Effect.andThen(
            Effect.logWarning(`the subscription ${name} could not tell ${sub.task} (${err.message}): said again after a backoff`),
          ),
        ),
      ),
      Effect.retry(sayBackoff(o)),
      Effect.orDie,
    );
  });

/**
 * One subscription's delivery: where its deliverer is (`state`), written through after each change, its lock, one change at a time, the
 * selectors of its record parsed once (`selectors`), and the factory of each run it has read (`factories`), frozen on the run's record.
 */
type Delivering = {
  name: string;
  sub: Subscription;
  selectors: Selectors;
  o: DeliverOptions;
  state: Ref.Ref<Delivery>;
  lock: Semaphore.Semaphore;
  factories: Map<string, string>;
  say: SaidOnce;
};

/** A scoped subscription whose agent's bindings do not read: the read of the feed fails, and its lines are read again a beat later. */
class BindingsUnread extends Data.TaggedError('BindingsUnread')<{ readonly of: string; readonly message: string }> {}

/** The factory the run `runId` was started in, frozen on its record: the default factory where it names none. Refused: no such run. */
const runFactory = (runId: string) =>
  Effect.map(
    Effect.flatMap(RunDoor, (door) => door.runs.read(RunId.read(runId))),
    (run) => runNamespace(run.factory),
  );

/**
 * `next` kept: in memory, and through the door stamped with the subscription it is for. A write the door refuses is the deliverer's
 * own defect: its fiber dies, and the next read of the subscriptions starts it again from what was kept.
 */
const keep = (d: Delivering, next: Delivery) =>
  Ref.set(d.state, next).pipe(
    Effect.andThen(
      Effect.gen(function* () {
        const door = yield* SubscriptionDoor;
        yield* door.deliveries.write(SubscriptionName.read(d.name), { ...next, of: { task: d.sub.task, from: d.sub.from } });
      }),
    ),
    Effect.orDie,
  );

/** Each line said once, for as long as the deliverer runs: a file that does not read is read again every beat. */
export type SaidOnce = (line: string) => Effect.Effect<void>;

/** A `SaidOnce` over a set of its own: each line a warning the first time. */
export const saidOnce = () => {
  const said = new Set<string>();
  return ((line) =>
    Effect.suspend(() => {
      if (said.has(line)) return Effect.void;
      said.add(line);
      return Effect.logWarning(line);
    })) satisfies SaidOnce;
};

/**
 * The factory of the run `run`, read once for as long as the deliverer runs; undefined where the run does not read.
 */
const factoryOfRun = (d: Delivering, run: string) =>
  Effect.gen(function* () {
    const factory = d.factories.get(run) ?? (yield* runFactory(run).pipe(Effect.catch(() => Effect.succeed(undefined))));
    if (factory !== undefined) d.factories.set(run, factory);
    return factory;
  });

/**
 * Whether the subscription carries `line`: unscoped, always, and a daemon's, the store's and a factory's by every one; scoped, a run's and
 * a proposal's where a binding naming the scope's agent reaches its factory now. One whose factory does not read is not carried; bindings
 * that do not read fail (`BindingsUnread`), and a defect is not caught.
 */
const carries = (d: Delivering, line: FeedLine) => {
  const agent = d.sub.scope?.agent;
  if (agent === undefined || !(isRunLine(line) || isProposalLine(line))) return Effect.succeed(true);
  return Effect.gen(function* () {
    const factory = isRunLine(line) ? yield* factoryOfRun(d, line.run) : line.labels?.factory;
    if (factory === undefined) return false;
    const of = isRunLine(line) ? `the run ${line.run}` : `the proposal ${line.proposal}`;
    const bound = yield* bindingsNaming(agent).pipe(Effect.mapError((err: Refusal) => new BindingsUnread({ of, message: err.message })));
    return bound.some((one) => one.factory === null || one.factory === factory);
  });
};

/**
 * One read of the feed, its lines ending at `cursor`, delivered: a line the subscription does not carry passed (`carries`); where a carried
 * line wakes, the message said, then the cursor kept; else the routine lines folded into the digest.
 */
const onLines = (d: Delivering, lines: readonly FeedLine[], cursor: number) =>
  Effect.gen(function* () {
    const at = yield* Ref.get(d.state);
    const carried = yield* Effect.filter(lines, (line) => carries(d, line));
    const read = readDelivered(at, carried, d.selectors, cursor, instantNow());
    if (read.message !== undefined) {
      yield* told(d.name, d.sub, read.message, d.o);
      yield* Metric.update(SUBSCRIPTION_WAKES, read.wakes);
    }
    yield* keep(d, read.next);
  });

/** The digest said alone where it is due, then emptied. */
const digestPass = (d: Delivering) =>
  Effect.gen(function* () {
    const at = yield* Ref.get(d.state);
    if (!at.digest.length || !digestDue(at.since, d.sub.digestEvery, instantNow())) return;
    yield* told(d.name, d.sub, digestOf(at.digest), d.o);
    yield* Metric.update(SUBSCRIPTION_DIGESTS, 1);
    yield* keep(d, { cursor: at.cursor, digest: [] });
  });

/**
 * What the deliverer does of one read of the feed it follows: a feed that does not read, a warning; its lines, delivered as one, under the
 * lock; a read with none, nothing.
 */
const onRead = (d: Delivering) => (items: NonEmptyReadonlyArray<Followed>) =>
  Effect.gen(function* () {
    for (const item of items)
      if (item.kind === 'unreadable') yield* Effect.logWarning(`the subscription ${d.name} waits for the feed to read: ${item.error}`);
    const lines = items.flatMap((item) => (item.kind === 'line' ? [item] : []));
    const last = lines.at(-1);
    if (last)
      yield* d.lock.withPermit(
        onLines(
          d,
          lines.map((item) => item.line),
          last.cursor,
        ),
      );
  });

/** How many items of the feed a deliverer gathers while it says a message: the hub's own capacity (`feedHubLayer`). */
const GATHERED = 1024;

/**
 * Where the feed is followed from: the row the cursor kept names, or, for a cursor that expired — one of the feed of before the table,
 * older than the lines the feed keeps, or past the feed's end — the feed's end, said once in the log and kept as the cursor
 * (`feedCursorRead`).
 */
const startOf = (d: Delivering) =>
  Effect.gen(function* () {
    const at = yield* Ref.get(d.state);
    const span = yield* (yield* FeedDoor).lines.span();
    const read = feedCursorRead(at.cursor, span);
    if (read.kind === 'at') return read.id;
    yield* Effect.logWarning(
      `the subscription ${d.name} starts again from the end of the feed: its cursor ${JSON.stringify(at.cursor)} is older than the lines the feed keeps, or of a feed that is gone, and the lines written since are not told`,
    );
    yield* d.lock.withPermit(keep(d, { ...at, cursor: feedCursorText(span.end) }));
    return span.end;
  });

/**
 * The feed followed from the cursor, for ever, a read at a time; a read whose bindings do not read, said once and read again from the
 * cursor kept a beat later.
 */
const reading = (d: Delivering) =>
  Effect.suspend(() => startOf(d)).pipe(
    Effect.flatMap((from) =>
      followFeed(from, { beat: d.o.beat }).pipe(
        Stream.buffer({ capacity: GATHERED, strategy: 'suspend' }),
        Stream.runForEachArray(onRead(d)),
      ),
    ),
    Effect.catchTag('BindingsUnread', (unread) =>
      d
        .say(`the subscription ${d.name} waits for its agent's bindings to read, to judge a line of ${unread.of}: ${unread.message}`)
        .pipe(Effect.andThen(Effect.sleep(d.o.beat))),
    ),
    Effect.catch((refused) =>
      Effect.logWarning(`the subscription ${d.name} could not read the feed: ${refused.message}`).pipe(
        Effect.andThen(Effect.sleep(d.o.beat)),
      ),
    ),
    Effect.forever,
  ) satisfies Effect.Effect<never, never, EngineService | StoreRoot>;

/**
 * The subscription `name` delivered, from where its deliverer's file says it was if the file was written for it, else from its `from`,
 * until interrupted.
 */
const delivering = (name: string, sub: Subscription, o: DeliverOptions, say: SaidOnce) =>
  Effect.gen(function* () {
    const read = yield* (yield* SubscriptionDoor).deliveries.read(SubscriptionName.read(name)).pipe(Effect.orDie);
    if (read !== null && 'unread' in read) yield* say(read.unread);
    const state = yield* Ref.make<Delivery>(resumedAt(read !== null && 'kept' in read ? read.kept : undefined, sub));
    const d: Delivering = {
      name,
      sub,
      selectors: parseSelectors(sub.selectors),
      o,
      state,
      lock: yield* Semaphore.make(1),
      factories: new Map(),
      say,
    };
    const check = d.lock.withPermit(digestPass(d)).pipe(Effect.andThen(Metric.update(SUBSCRIPTION_DIGEST_CHECKS, 1)));
    yield* Effect.forkChild(Effect.forever(check.pipe(Effect.andThen(Effect.sleep(o.digestCheck)))));
    return yield* reading(d);
  }) satisfies Effect.Effect<never, never, EngineService | StoreRoot>;

/**
 * One read of the subscriptions: each gone stopped, then each deliverer's file whose subscription is gone dropped, then each new or changed
 * started, a changed one's deliverer stopped first.
 * @param fibers The fibers of the deliverers running, by subscription name.
 * @param started What each running one was started with, by name.
 * @param o The deliverer's pace.
 * @param say Where a line said once goes.
 */
export const subscriptionsOnce = (fibers: FiberMap.FiberMap<string>, started: Map<string, string>, o: DeliverOptions, say: SaidOnce) =>
  Effect.gen(function* () {
    const door = yield* SubscriptionDoor;
    const { listed: subs, left } = yield* door.subscriptions.list();
    for (const one of left) yield* say(one.words);
    const names = new Set(subs.map((s) => s.name));
    for (const name of [...started.keys()].filter((n) => !names.has(n))) {
      yield* FiberMap.remove(fibers, name);
      started.delete(name);
    }
    for (const name of (yield* door.deliveries.list()).filter((n) => !names.has(n)))
      yield* door.deliveries.drop(SubscriptionName.read(name));
    for (const { name, subscription } of subs) {
      const spec = JSON.stringify(subscription);
      if (started.get(name) === spec && (yield* FiberMap.has(fibers, name))) continue;
      yield* FiberMap.remove(fibers, name);
      started.set(name, spec);
      yield* FiberMap.run(fibers, name, delivering(name, subscription, o, say));
    }
  });
