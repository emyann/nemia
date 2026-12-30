/**
 * A subscription waking a long-lived task, told as a person's stories on the stage (`story.ts`): the deliverer
 * (`subscriptionController`) runs on the stage's clock, which no real time moves, at its shipped pace — the subscriptions read again
 * every five seconds, each feed followed on a beat of one second, a digest asked after every thirty, a failed `say` said again after a
 * backoff from one second doubling to five minutes — each written below as a literal, and moved a millisecond short, then the
 * millisecond. Its task is one the engine's stand-in holds, long-lived and at work, and what it is told is what the stand-in's `say`
 * was asked.
 *
 * One say per read, the digest riding a wake, a gate's lines and several gates in one message, routine lines that wait for their
 * digest, a restart that neither drops nor repeats a line, one between a say and its cursor that says it again, an unsubscribe and a name
 * subscribed again; a cursor of before the table, expired; a failed say said again on its backoff, its cursor held; the hub's
 * lines, and those
 * published while a say is in flight gathered; a digest alone once due; and an agent's scope, a daemon's line and the store's carried by
 * every one.
 * What a line means for a subscriber and the words it is told are `src/subscription/subscription.test.ts`'s, pure; the verbs' refusals
 * `subscription.verb.test.ts`'s.
 *
 * Each story is told on a store of its own (`World`): the Subscription door's and the Feed door's memory layers, made new for it
 * (`inMemory`), given to the deliverer, to `nemia apply -f subscription.yaml` and `nemia delete subscriptions/<name>` and to
 * the hub's writer, and read
 * and written by the story through the same doors. The cursor of before the table alone is told on the files (`onFiles`): it is a record
 * planted at the store's root, as a store of before wrote it. That story subscribes and unsubscribes through the entries' handlers
 * (`stage.main`, `typed.ts`), whose store is the files, and reads the deliverer's file there (`deliveryAtRoot`, handed the root). Its
 * files are at `ROOT`, which is the root `nemia` is given (`ENV`) and the `StoreRoot` every deliverer is given, so the command and the
 * program never name two stores; the factories and the bindings a scope reads are on those files too. Every subscription a story puts
 * goes through `kept`, and the one `nemia apply -f subscription.yaml` writes is dropped as its test ends, whatever their
 * verdict, so a story on the files
 * leaves no subscription for the next one's deliverer to follow.
 */
import { beforeAll, describe, test } from 'vitest';
import type { Finishes } from 'test-kit/checkpoints';
import { teardowns, outlived } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect, Fiber, Layer, Logger, ManagedRuntime, Metric, PubSub, Schema } from 'effect';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { bell, until, WAITED, type Waiter } from 'agent-runtime/testing';
import type { FeedLine, FeedWords } from '../src/feed/feed.ts';
import type { FeedDoorShape } from '../src/feed/feed.store.ts';
import type { SubscriptionDoorShape } from '../src/subscription/subscription.store.ts';
import type { KeptDelivery, Subscription } from '../src/subscription/subscription.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { names } from './assessed.ts';
import { SUBSCRIPTION_DIGEST_CHECKS } from '../src/subscription/deliver.verb.ts';
import { subscriptionController } from '../src/controller/subscription.verb.ts';
import { SubscriptionDoor, subscriptionDoorAt, readDelivery as deliveryAtRoot } from '../src/subscription/subscription.store.ts';
import { subscriptionDoorMemory } from '../src/subscription/memory.store.ts';
import { SUBSCRIBE, UNSUBSCRIBE } from '../src/subscription/subscription.verb.ts';
import { SubscriptionName } from '../src/feed/feed.model.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { DEFAULT_SELECTORS } from '../src/subscription/subscription.ts';
import { DAEMON_STARTED, upgraded } from '../src/feed/feed.ts';
import { feedCursorText } from '../src/feed/index.ts';
import { FeedDoor, feedDoorAt } from '../src/feed/feed.store.ts';
import { feedDoorMemory } from '../src/feed/memory.store.ts';
import { emitFeed, FEED_FOLLOW_LINES, FEED_FOLLOWERS, feedHubLayer } from '../src/feed/feed.verb.ts';
import { addFactoryAt, bindNemia, dropFeed, keepSteps, plantRow } from '../testing.ts';
import { over, engineOf } from '../src/runtime-client.ts';
import { RunDoor, runDoorKeyspace } from '../src/runs/runs.store.ts';
import { runWith } from '../src/runner.ts';
import { proposalLine } from '../src/proposal/news.ts';
import { aProposal } from './proposal-walks.ts';
import { typed as onHandler } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-subscription-wakes-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith, main: onHandler, engineOf, env: ENV });

/**
 * A story's store: the layer of its Subscription and Feed doors, given to every program of the story, and the two doors themselves, which
 * the story reads and writes through.
 */
type World = { layer: Layer.Layer<never>; subs: SubscriptionDoorShape; feed: FeedDoorShape };

/** The world over `layer`: its doors yielded once, so the story's reads and writes are on the very doors its programs are given. */
const worldOf = (layer: Layer.Layer<never>) => {
  const [subs, feed] = Effect.runSync(
    Effect.provide(
      Effect.gen(function* () {
        return [yield* SubscriptionDoor, yield* FeedDoor] as const;
      }),
      layer,
    ),
  );
  return { layer, subs, feed } satisfies World;
};

/** A store of a story's own, in memory: the doors' memory layers, made new, holding no subscription and no feed. */
const inMemory = () => worldOf(Layer.mergeAll(subscriptionDoorMemory(), feedDoorMemory())) satisfies World;

/**
 * The store on the files at `ROOT`, the root the file's synchronous spellings are handed and every deliverer's `StoreRoot`: for what only
 * a file can hold.
 */
const onFiles = () => worldOf(Layer.mergeAll(subscriptionDoorAt(ROOT), feedDoorAt(ROOT))) satisfies World;

/** An act of a door, run at once: a refusal thrown as it is. */
const done = <A>(act: Effect.Effect<A, unknown>) => Effect.runSync(act) satisfies A;

/** Where `w`'s feed ends: the id of its last row, 0 for a feed not written. */
const feedEnd = (w: World) => done(w.feed.lines.end());

/** `lines` written at the end of `w`'s feed, as the tick writes them. */
const appended = (w: World, ...lines: object[]) => void done(w.feed.lines.append(lines as FeedLine[]));

/** Where the deliverer is with the subscription `name` of `w`, or undefined. */
const readDelivery = (w: World, name: string) => {
  const read = done(w.subs.deliveries.read(SubscriptionName.read(name)));
  return (read !== null && 'kept' in read ? read.kept : undefined) satisfies KeptDelivery | undefined;
};

/** Where the deliverer is with the subscription `name` of `w`, written by the story as a deliverer gone would have left it. */
const writeDelivery = (w: World, name: string, delivery: KeptDelivery) =>
  done(w.subs.deliveries.write(SubscriptionName.read(name), delivery));

/** The names of `w`'s subscriptions. */
const listedIn = (w: World) => done(w.subs.subscriptions.list()).listed.map((s) => s.name) satisfies string[];

/** The subscription `name` taken away from `w`, as a story does between deliverers. */
const dropSubscription = (w: World, name: string) => done(w.subs.subscriptions.drop(SubscriptionName.read(name)));

/** The input a subscribe's words stand for: `<name> <task>`, each `-l <selector>`, `--digest-every <minutes>` and `--agent <agent>`. */
const inputOf = (argv: readonly string[]) => {
  const [name = '', task = '', ...rest] = argv;
  const selectors: string[] = [];
  let digestEvery: number | undefined;
  let agent: string | undefined;
  for (let at = 0; at < rest.length; at++) {
    if (rest[at] === '-l') selectors.push(rest[++at] ?? '');
    else if (rest[at] === '--digest-every') digestEvery = Number(rest[++at]);
    else if (rest[at] === '--agent') agent = rest[++at];
  }
  return {
    name,
    task,
    ...(selectors.length ? { selectors } : {}),
    ...(digestEvery === undefined ? {} : { digestEvery }),
    ...(agent === undefined ? {} : { agent }),
  };
};

/** The words `argv` stand for, decoded through the entry's `input` and handed to its handler over the stage's engine on `w`. */
const typed = async (w: World, command: typeof SUBSCRIBE | typeof UNSUBSCRIBE, argv: string[]) => {
  if (command === UNSUBSCRIBE)
    return runWith(stage.board().e, Effect.provide(UNSUBSCRIBE.handler({ name: argv[0] ?? '' }), w.layer) as never);
  const handled = SUBSCRIBE.handler(Schema.decodeUnknownSync(SUBSCRIBE.input)(inputOf(argv)));
  return runWith(stage.board().e, Effect.provide(handled, w.layer) as never);
};

/** A wait on what the deliverer did, asked as the clock moves and as a task is asked to hear. */
const heard = bell();

/**
 * The deliverer's engine for this test: the stage's, whose `say` is counted — each message asked, by task, with the steered instant it
 * was asked at — and, for a task in `hanging`, told once and never answered, as a deliverer stopped between a say and its cursor.
 */
const engineFor = () => {
  const b = stage.board();
  const asked: { taskId: string; text: string; at: number }[] = [];
  const hanging = new Set<string>();
  const e = {
    ...b.e,
    say: (taskId: string, text: string) =>
      Effect.gen(function* () {
        asked.push({ taskId, text, at: yield* Clock.currentTimeMillis });
        heard.ring();
        const said = yield* b.e.say(taskId, text);
        if (hanging.delete(taskId)) return yield* Effect.never;
        return said;
      }),
  };
  return { e, asked, hanging };
};

/** A long-lived task at work on the stand-in, as a subscription is put for: filed `restartPolicy: Always`, its attempt started. */
const longLived = async (id: string) => {
  await Effect.runPromise(stage.board().e.file({ id, brief: `the task ${id}`, cwd: ROOT, restartPolicy: 'Always' }));
  stage.board().settle(id, 'working');
  return id;
};

/** What the task `id` was told, in order: each message the stand-in's `say` took. */
const toldTo = (id: string) =>
  stage
    .board()
    .said.filter((s) => s.taskId === id)
    .map((s) => s.text) satisfies string[];

/** The lines of a message told, each a line of the feed, between its heading and the digest riding it. */
const wakesIn = (message: string) => message.split('\n\n')[0].split('\n').slice(1) satisfies string[];

/** The fields of each line of a message after its time, joined by a space. */
const fieldsOf = (message: string, from = 2, to?: number) =>
  wakesIn(message).map((l) => l.split('  ').slice(from, to).join(' ')) satisfies string[];

/** A line of the feed about `run`, at its `build` step. */
const line = (run: string, word: string) => ({ at: new Date().toISOString(), run, step: 'build', word });

/** A gate's two lines at one instant, as the tick writes them: the run's, waiting on a person, then its step's at `land`. */
const gate = (run: string) => {
  const at = new Date().toISOString();
  return [
    { at, run, word: 'awaiting approval', note: 'waiting on you: approve land' },
    { at, run, step: 'land', word: 'awaiting approval', note: `approve it: nemia approve ${run} land` },
  ] satisfies object[];
};

/**
 * `subscription` put under `name` on `w` for test `t`, and dropped once it ends, whatever its verdict, unless the test dropped it: a test
 * on the files that fails leaves no subscription for the next one's deliverer to follow.
 */
const kept = (t: Finishes, w: World, name: string, subscription: Subscription) => {
  done(w.subs.subscriptions.put(SubscriptionName.read(name), subscription));
  t.onTestFinished(() => {
    if (listedIn(w).includes(name)) done(w.subs.subscriptions.drop(SubscriptionName.read(name)));
  });
};

/** A subscription of `task`'s on `w` for test `t`, by the default selector, from the feed's end, which it answers (`kept`). */
const subscribed = (t: Finishes, w: World, name: string, task: string) => {
  const from = feedCursorText(feedEnd(w));
  kept(t, w, name, { task, selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from });
  return from;
};

/** The digest checks the deliverers have done. */
const digestChecks = () => Effect.runSync(Metric.value(SUBSCRIPTION_DIGEST_CHECKS)).count;

/**
 * The deliverer over `e` on `w`'s doors and the stage's clock, in a runtime of `rt`'s where one is given: started, and stopped once test
 * `t` ends. `rests()` is how many of the clock's rests are asked and not yet woken; `quiet(n)` waits until `n` are, each of its fibers at
 * rest — the subscriptions' read, and each subscription's digest check and beat; `cut(n)` takes away the `n` rests of a subscription's
 * deliverer the deliverer stopped itself, as one gone is stopped, never woken. Given `runs`, a Run door's layer, the deliverer reads a
 * run's factory there rather than off the files.
 */
const delivering = (
  t: Finishes & Partial<Waiter>,
  e: Parameters<typeof over>[0],
  w: World,
  rt?: ManagedRuntime.ManagedRuntime<never, never>,
  runs: Layer.Layer<never> = Layer.empty,
  hub?: PubSub.PubSub<string>,
) => {
  const clock = stage.clock();
  let fiber: Fiber.Fiber<never> | undefined;
  let stopped = 0;
  const start = () => {
    const program = over(e)(subscriptionController()).pipe(
      Effect.provide(clock.layer),
      Effect.provide(Logger.layer([])),
      Effect.provide(runs),
      Effect.provide(w.layer),
      Effect.provideService(StoreRoot, ROOT),
      Effect.provideService(StoreWrites, hub),
    );
    fiber = rt ? rt.runFork(program) : Effect.runFork(program);
  };
  const stop = async () => {
    const f = fiber;
    fiber = undefined;
    if (f) await Effect.runPromise(Fiber.interrupt(f));
    stopped = clock.asked.length - clock.woken.length;
  };
  t.onTestFinished(stop);
  const rests = () => clock.asked.length - clock.woken.length - stopped;
  const quiet = (n: number, what = `${n} rests asked`) =>
    until(
      { signal: t.signal ?? new AbortController().signal },
      () => rests() === n,
      () => `${what}; ${rests()} are`,
      { bell: clock.bell, everyMs: 10 },
    );
  const cut = (n: number) => {
    stopped += n;
  };
  start();
  return { clock, start, stop, rests, quiet, cut };
};

/** Waits in test `t` until `holds` does, asked as the clock moves, as a task is asked to hear, and every 10ms for what is written. */
const held = (t: Waiter, holds: () => boolean, what: string) => until(t, holds, what, { bell: heard, everyMs: 10 });

describe(
  'a subscribed task is told each read of the feed in one say, its digest riding a wake, across restarts that drop no line',
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let hanging!: Set<string>;
    let task!: string;
    let d!: ReturnType<typeof delivering>;
    beforeAll(async () => {
      const t = teardowns();
      w = inMemory();
      ({ e, hanging } = engineFor());
      task = await longLived('t-once');
      return t.end;
    });
    const s = story(test);
    const beat = async (rests = 3) => {
      await d.quiet(rests);
      await d.clock.adjust('1 second');
    };
    s.test('nemia apply -f subscription.yaml the long-lived task’s subscription from the feed’s end, by the default selector', async () => {
      appended(w, line('r-0', 'running'));
      await typed(w, SUBSCRIBE, ['once', task]);
      assert.deepEqual(done(w.subs.subscriptions.list()).listed.find((x) => x.name === 'once')?.subscription, {
        task,
        selectors: [...DEFAULT_SELECTORS],
        digestEvery: 60,
        from: feedCursorText(feedEnd(w)),
      });
      d = delivering(outer, e, w);
      await d.quiet(3, 'the deliverer at rest: its subscriptions, its digest and its beat');
    });
    s.test(
      'a wake line is said once, the routine lines before it riding it as one digest, and the cursor kept once it is said',
      async () => {
        appended(w, line('r-1', 'running'), line('r-1', 'verified ✓'), line('r-1', 'awaiting approval'));
        await d.quiet(3, 'the deliverer at rest: its subscriptions, its digest and its beat');
        await d.clock.adjust('999 millis');
        assert.deepEqual(toldTo(task), [], 'a millisecond before its beat, the feed is not read');
        await d.clock.adjust('1 millis');
        await held(outer, () => toldTo(task).length === 1, 'the wake said on the beat');
        const [first] = toldTo(task);
        assert.deepEqual(fieldsOf(first), ['r-1 build awaiting approval']);
        names(first, 'Since your last news:', '2 routine lines', 'r-1  build  running', 'r-1  build  verified ✓');
        assert.ok(first.startsWith('The feed needs your judgement:\n'), first);
        assert.ok(first.indexOf('r-1  build  running') < first.indexOf('r-1  build  verified ✓'), 'the digest in feed order');
        appended(w, line('r-2', 'rounds exhausted'));
        await beat();
        await held(outer, () => toldTo(task).length === 2, 'the next wake said');
        assert.doesNotMatch(toldTo(task)[1], /r-1|Since your last news/, 'neither the first wake nor its digest again');
        await held(outer, () => readDelivery(w, 'once')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
        assert.deepEqual(readDelivery(w, 'once')?.digest, []);
      },
    );
    s.test("REFUSED: one gate's two lines are one say, holding both in feed order", async () => {
      appended(w, ...gate('r-20'));
      await beat();
      await held(outer, () => readDelivery(w, 'once')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
      assert.equal(toldTo(task).length, 3, 'one say for one gate');
      assert.deepEqual(fieldsOf(toldTo(task)[2]), [
        'r-20 — awaiting approval · waiting on you: approve land',
        'r-20 land awaiting approval · approve it: nemia approve r-20 land',
      ]);
    });
    s.test('three gates in one read: one say, their lines in feed order, with the digest once', async () => {
      appended(w, line('r-21', 'running'), ...gate('r-22'), ...gate('r-23'), ...gate('r-24'));
      await beat();
      await held(outer, () => readDelivery(w, 'once')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
      assert.equal(toldTo(task).length, 4, 'one say for one read');
      const said = toldTo(task)[3];
      assert.deepEqual(fieldsOf(said, 2, 4), ['r-22 —', 'r-22 land', 'r-23 —', 'r-23 land', 'r-24 —', 'r-24 land']);
      assert.equal(said.split('Since your last news:').length, 2, 'the digest said once');
      names(said.split('Since your last news:')[1], '1 routine line of the feed:', 'r-21  build  running');
      assert.deepEqual(readDelivery(w, 'once')?.digest, []);
    });
    s.test(
      'a digest not yet due is not said: its routine lines wait for their minutes over its checks, or ride the next wake',
      async () => {
        appended(w, line('r-11', 'running'), line('r-11', 'verified ✓'));
        await beat();
        await held(outer, () => readDelivery(w, 'once')?.digest.length === 2, 'both routine lines folded');
        const checks = digestChecks();
        for (let i = 0; i < 2; i++) {
          await d.quiet(3);
          await d.clock.adjust('30 seconds');
        }
        await held(outer, () => digestChecks() >= checks + 2, 'two digest checks done after they were folded');
        assert.equal(toldTo(task).length, 4, 'nothing said before the digest is due');
        appended(w, line('r-11', 'awaiting approval'));
        await beat();
        await held(outer, () => toldTo(task).length === 5, 'the wake said');
        names(toldTo(task)[4], 'Since your last news:', '2 routine lines');
      },
    );
    s.test('a restart reads where the deliverer was off its door: no line said again, none dropped', async () => {
      appended(w, line('r-4', 'failed ✗ check (exit 1)'));
      await beat();
      await held(outer, () => toldTo(task).length === 6, 'the first wake said');
      appended(w, line('r-4', 'running'));
      await beat();
      await held(outer, () => readDelivery(w, 'once')?.digest.length === 1, 'the routine line folded');
      await d.stop();
      appended(w, line('r-5', 'awaiting approval'));
      d.start();
      await held(outer, () => toldTo(task).length === 7, 'the wake written while it was down said, read off its door as it starts');
      const second = toldTo(task)[6];
      assert.deepEqual(fieldsOf(second), ['r-5 build awaiting approval']);
      names(second.split('Since your last news:')[1], '1 routine line of the feed:', 'r-4  build  running');
      assert.doesNotMatch(second, /failed/, 'the first wake not said again');
    });
    s.test('a restart between a say and its cursor write says the message again: at least once, never dropped', async () => {
      await held(outer, () => readDelivery(w, 'once')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
      const from = feedCursorText(feedEnd(w));
      hanging.add(task);
      appended(w, line('r-26', 'awaiting approval'), line('r-27', 'blocked'));
      await beat();
      await held(outer, () => toldTo(task).length === 8, 'told once, its say never resolving');
      await d.stop();
      assert.equal(readDelivery(w, 'once')?.cursor, from, 'the cursor never moved: the say did not resolve');
      d.start();
      await held(outer, () => readDelivery(w, 'once')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
      const [first, again] = toldTo(task).slice(7);
      assert.equal(toldTo(task).length, 9, 'said again once the restarted deliverer read from its cursor');
      assert.equal(again, first, 'the same message, whole');
      assert.deepEqual(fieldsOf(first), ['r-26 build awaiting approval', 'r-27 build blocked']);
    });
    s.test('an unsubscribe stops delivery, and the deliverer drops its delivery once it reads the subscriptions again', async () => {
      const staying = await longLived('t-staying');
      subscribed(outer, w, 'staying', staying);
      await d.stop();
      d.start();
      await d.quiet(5, 'the deliverer started again at rest with both subscriptions, its subscriptions read as it starts');
      await typed(w, UNSUBSCRIBE, ['once']);
      const delivered = () => done(w.subs.deliveries.list());
      await d.clock.adjust('4999 millis');
      assert.equal(delivered().includes('once'), true, 'a millisecond before the subscriptions are read again, its delivery stands');
      await d.clock.adjust('1 millis');
      await held(
        outer,
        () => !delivered().includes('once'),
        'the deliverer drops a delivery whose subscription is gone, once it has stopped it',
      );
      d.cut(2);
      appended(w, line('r-8', 'awaiting approval'));
      await beat();
      await held(outer, () => toldTo(staying).length === 1, 'the one staying told');
      assert.equal(toldTo(task).length, 9, 'the one gone told nothing more');
    });
    s.test(
      "a name subscribed again starts from its own from: a deliverer's delivery written for the last one under it is not its",
      async () => {
        await d.stop();
        appended(w, line('r-12', 'awaiting approval'));
        const from = subscribed(outer, w, 'once', task);
        writeDelivery(w, 'once', { of: { task, from: 'f0' }, cursor: 'f0', digest: [line('r-12', 'running')] });
        d.start();
        await d.quiet(5);
        appended(w, line('r-13', 'blocked'));
        await d.clock.adjust('1 second');
        await held(outer, () => toldTo(task).length === 10, 'the wake after its from said');
        const said = toldTo(task)[9];
        assert.deepEqual(fieldsOf(said), ['r-13 build blocked']);
        assert.doesNotMatch(said, /r-12|Since your last news/, "neither a line before its from nor the last one's digest");
        await held(outer, () => readDelivery(w, 'once')?.of.from === from, 'its own delivery written');
      },
    );
  },
);

describe(
  'a feed cut under the cursor is read again from its start: on the files, since a cut is a file written shorter under its reader',
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let task!: string;
    let d!: ReturnType<typeof delivering>;
    beforeAll(async () => {
      const t = teardowns();
      w = onFiles();
      ({ e } = engineFor());
      task = await longLived('t-cut');
      return t.end;
    });
    const s = story(test);
    s.test('a wake said, and the cursor kept at the end of the file', async () => {
      assert.equal(deliveryAtRoot(ROOT, 'cut'), undefined, 'no file of the deliverer before the subscription');
      await stage.main(['subscribe', 'cut', task]);
      outer.onTestFinished(() => {
        if (listedIn(w).includes('cut')) dropSubscription(w, 'cut');
      });
      assert.deepEqual(listedIn(w), ['cut'], 'nemia apply -f subscription.yaml its file at the store root the deliverer reads');
      d = delivering(outer, e, w);
      await d.quiet(3, 'the deliverer at rest: its subscriptions, its digest and its beat');
      appended(w, line('r-9', 'running'), line('r-9', 'verified ✓'), line('r-9', 'awaiting approval'));
      await d.clock.adjust('1 second');
      await held(outer, () => toldTo(task).length === 1, 'the wake said on the beat');
      await held(outer, () => readDelivery(w, 'cut')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
    });
    s.test('a delivery of before the table, its cursor a byte offset, is expired: the feed is followed on from its end', async () => {
      await d.stop();
      const sub = done(w.subs.subscriptions.list()).listed.find((s) => s.name === 'cut');
      assert.ok(sub !== undefined);
      plantRow(ROOT, 'deliveries', 'cut', JSON.stringify({ of: { task, from: sub.subscription.from }, cursor: 4096, digest: [] }));
      appended(w, line('r-10', 'blocked'));
      d.start();
      await d.quiet(3);
      assert.equal(toldTo(task).length, 1, 'the line before the restart is not told again, nor told late: the cursor expired to the end');
      appended(w, line('r-11', 'blocked'));
      await d.clock.adjust('1 second');
      await held(outer, () => toldTo(task).length === 2, 'the line after the end is told');
      assert.deepEqual(fieldsOf(toldTo(task)[1]), ['r-11 build blocked']);
      await held(outer, () => deliveryAtRoot(ROOT, 'cut')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
    });
    s.test(
      'a delivery whose cursor is older than the lines the feed keeps is expired the same way, and keeps the cursor of the end',
      async () => {
        await d.stop();
        const kept = deliveryAtRoot(ROOT, 'cut');
        assert.ok(kept !== undefined);
        plantRow(ROOT, 'deliveries', 'cut', JSON.stringify({ ...kept, cursor: 'f1' }));
        appended(w, line('r-12', 'blocked'));
        assert.ok(dropFeed(ROOT, 1) > 1);
        d.start();
        await d.quiet(3);
        assert.equal(toldTo(task).length, 2, 'the line written while it was stopped is not told');
        assert.equal(deliveryAtRoot(ROOT, 'cut')?.cursor, feedCursorText(feedEnd(w)));
        appended(w, line('r-13', 'blocked'));
        await d.clock.adjust('1 second');
        await held(outer, () => toldTo(task).length === 3, 'the line after the end is told');
        assert.deepEqual(fieldsOf(toldTo(task)[2]), ['r-13 build blocked']);
      },
    );
    s.test("unsubscribed through nemia, its file and the deliverer's gone from the files", async () => {
      await typed(w, UNSUBSCRIBE, ['cut']);
      assert.deepEqual(listedIn(w), [], 'its file removed');
      await d.clock.adjust('5 seconds');
      await held(outer, () => deliveryAtRoot(ROOT, 'cut') === undefined, 'the deliverer drops its file once it has stopped it');
    });
  },
);

/** The shipped backoff of a failed say, a try at a time: from one second doubling, and never longer than five minutes. */
const BACKOFF = [1000, 2000, 4000, 8000, 16_000, 32_000, 64_000, 128_000, 256_000, 300_000, 300_000, 300_000];

describe(
  'a say that fails is said again whole after a backoff doubling from one second to five minutes, the cursor held until it is taken',
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let asked!: { taskId: string; text: string; at: number }[];
    let task!: string;
    let d!: ReturnType<typeof delivering>;
    let before!: KeptDelivery | undefined;
    beforeAll(async () => {
      const t = teardowns();
      w = inMemory();
      ({ e, asked } = engineFor());
      task = await longLived('t-held');
      subscribed(t, w, 'held', task);
      d = delivering(t, e, w);
      return t.end;
    });
    const s = story(test);
    const tries = () => asked.filter((a) => a.taskId === task);
    s.test('a routine line is folded into the digest, and nothing said', async () => {
      await d.quiet(3);
      appended(w, line('r-6', 'running'));
      await d.clock.adjust('1 second');
      await held(outer, () => readDelivery(w, 'held')?.digest.length === 1, 'the routine line folded');
      before = readDelivery(w, 'held');
      assert.deepEqual(tries(), []);
    });
    s.test('each failed say is said again a backoff later, from one second doubling, never longer than five minutes', async () => {
      await d.stop();
      stage.board().refuseSay(12);
      appended(w, line('r-6', 'blocked'), line('r-6', 'running'), line('r-6b', 'failed ✗ check (exit 1)'));
      let mark = d.clock.asked.length;
      d.start();
      await held(outer, () => tries().length === 1, 'the read as it starts said, and refused');
      await until(outer, () => d.clock.asked.slice(mark).filter((ms) => ms === 1000).length >= 2, 'its beat and the backoff asked', {
        bell: d.clock.bell,
      });
      for (const [k, ms] of BACKOFF.entries()) {
        if (k > 0) await until(outer, () => d.clock.asked.slice(mark).includes(ms), `the backoff of ${ms}ms asked`, { bell: d.clock.bell });
        if (k === BACKOFF.length - 1)
          assert.deepEqual(readDelivery(w, 'held'), before, 'neither the cursor nor the digest moved while say fails');
        await d.clock.adjust(ms - 1);
        assert.equal(tries().length, k + 1, `a millisecond before the backoff of ${ms}ms, no try`);
        mark = d.clock.asked.length;
        await d.clock.adjust(1);
        await held(outer, () => tries().length === k + 2, `said again after ${ms}ms`);
      }
      const at = tries().map((a) => a.at);
      assert.deepEqual(
        at.slice(1).map((ms, i) => ms - at[i]),
        BACKOFF,
      );
    });
    s.test('said once say takes it, the cursor kept after it, every try the message whole and the same', async () => {
      await held(outer, () => toldTo(task).length === 1, 'said once say takes it');
      await held(outer, () => readDelivery(w, 'held')?.cursor === feedCursorText(feedEnd(w)), 'the cursor kept after it');
      const [said] = toldTo(task);
      assert.deepEqual(new Set(tries().map((a) => a.text)), new Set([said]), 'every try said the message whole, and the same');
      assert.deepEqual(fieldsOf(said), ['r-6 build blocked', 'r-6b build failed ✗ check (exit 1)']);
      const digest = said.split('Since your last news:')[1];
      names(digest, '2 routine lines of the feed:');
      assert.equal(digest.split('r-6  build  running').length, 3, 'the folded line and the one of the read');
    });
  },
);

describe(
  "the process's hub: a gate published is one say as the daemon delivers it, and lines published while a say is in flight are gathered",
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let asked!: { taskId: string; text: string; at: number }[];
    let rt!: ManagedRuntime.ManagedRuntime<StoreRoot, never>;
    let d!: ReturnType<typeof delivering>;
    beforeAll(() => {
      const t = teardowns();
      w = inMemory();
      ({ e, asked } = engineFor());
      rt = ManagedRuntime.make(Layer.mergeAll(feedHubLayer(), Logger.layer([]), StoreRoot.layer(ROOT), w.layer));
      t.onTestFinished(() => rt.dispose());
      return t.end;
    });
    const s = story(test);
    const following = () => Effect.runSync(Metric.value(FEED_FOLLOWERS)).value;
    const handed = () => Effect.runSync(Metric.value(FEED_FOLLOW_LINES)).count;
    const published = (run: string, judged: FeedWords) => rt.runPromise(emitFeed(new Map([[run, judged]]), {}));
    const awaiting = { run: { word: 'awaiting approval', note: 'waiting on you: approve land' }, steps: [] };
    s.test("a gate published to the process's hub is one say, with no beat to wait for", async () => {
      const task = await longLived('t-hub');
      subscribed(outer, w, 'hub', task);
      const was = following();
      d = delivering(outer, e, w, rt);
      await held(outer, () => following() > was, 'the deliverer following the hub');
      await d.quiet(3);
      await published('r-25', { run: awaiting.run, steps: [{ name: 'land', word: 'awaiting approval' }] });
      await held(outer, () => readDelivery(w, 'hub')?.cursor === feedCursorText(feedEnd(w)), 'the cursor at the end of the feed');
      assert.equal(toldTo(task).length, 1, 'one say for the pass');
      assert.deepEqual(fieldsOf(toldTo(task)[0], 2, 4), ['r-25 —', 'r-25 land']);
    });
    s.test('REFUSED: the lines published while a say is in flight are gathered: one more say holds them all, in feed order', async () => {
      await d.stop();
      dropSubscription(w, 'hub');
      const task = await longLived('t-busy');
      subscribed(outer, w, 'busy', task);
      const was = following();
      d.start();
      await held(outer, () => following() > was, 'the deliverer following the hub');
      await d.quiet(3);
      stage.board().refuseSay(1);
      await published('r-40', awaiting);
      await held(outer, () => asked.filter((a) => a.taskId === task).length >= 1, 'the first message asked, its say refused');
      const mark = handed();
      await published('r-41', awaiting);
      await held(outer, () => handed() >= mark + 1, 'r-41 handed on by the reader');
      await published('r-42', awaiting);
      await held(outer, () => handed() >= mark + 2, 'r-42 handed on by the reader');
      await until(outer, () => d.clock.asked.at(-1) === 1000, 'the backoff asked', { bell: d.clock.bell });
      await d.clock.adjust('1 second');
      await held(
        outer,
        () => readDelivery(w, 'busy')?.cursor === feedCursorText(feedEnd(w)) && toldTo(task).length === 2,
        'the cursor at the end of the feed',
      );
      assert.deepEqual(
        toldTo(task).map((said) => wakesIn(said).map((l) => l.split('  ')[2])),
        [['r-40'], ['r-41', 'r-42']],
        'the first message alone, then one say for both lines that came while it was in flight',
      );
    });
  },
);

describe(
  'a digest falls due after its minutes with no wake, said alone; the deliverer’s own pace, at its shipped durations',
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let d!: ReturnType<typeof delivering>;
    beforeAll(() => {
      const t = teardowns();
      w = inMemory();
      ({ e } = engineFor());
      return t.end;
    });
    const s = story(test);
    s.test('a digest due is said alone, as the deliverer starts, then emptied', async () => {
      const task = await longLived('t-quiet');
      const from = subscribed(outer, w, 'quiet', task);
      const folded = line('r-3', 'verified ✓');
      writeDelivery(w, 'quiet', { of: { task, from }, cursor: from, digest: [folded], since: { at: Date.now() - 61 * 60_000 } });
      d = delivering(outer, e, w);
      await held(outer, () => toldTo(task).length === 1, 'the digest said');
      const [said] = toldTo(task);
      names(said, 'News from the feed, nothing waiting on you:', '1 routine line of the feed:', 'r-3  build  verified ✓');
      await held(outer, () => readDelivery(w, 'quiet')?.digest.length === 0, 'the digest emptied');
    });
    s.test(
      'REFUSED: a subscription written after a read is not delivered before five seconds, nor its digest asked again before thirty',
      async () => {
        await d.stop();
        dropSubscription(w, 'quiet');
        const mark = d.clock.asked.length;
        const since = () => d.clock.asked.slice(mark);
        const rests = (ms: number) => since().filter((asked) => asked === ms).length;
        d.start();
        await until(outer, () => since().length === 1, 'the first read of the subscriptions done', { bell: d.clock.bell });
        assert.deepEqual(since(), [5000], 'the subscriptions are read again after the shipped five seconds');
        const woke = d.clock.woken.length;
        const checks = digestChecks();
        subscribed(outer, w, 'steered', await longLived('t-steered'));
        await d.clock.adjust('4999 millis');
        assert.deepEqual([d.clock.woken.slice(woke), digestChecks()], [[], checks], 'a millisecond early, no read and no deliverer');
        await d.clock.adjust('1 millis');
        await until(outer, () => rests(30_000) === 1, 'its deliverer at rest after its first digest check', { bell: d.clock.bell });
        assert.equal(digestChecks(), checks + 1);
        await d.clock.adjust('29999 millis');
        assert.deepEqual([digestChecks(), rests(30_000)], [checks + 1, 1], 'a millisecond early, no second check');
        await d.clock.adjust('1 millis');
        await until(outer, () => rests(30_000) === 2, 'its second digest check done', { bell: d.clock.bell });
        assert.equal(digestChecks(), checks + 2);
      },
    );
  },
);

/** The line of a proposal of `factory`, filed and waiting for a yes. */
const waitingProposal = (factory: string) => {
  const line = proposalLine(aProposal(`set-${factory}`, factory), 'file', new Date().toISOString());
  assert.ok(line);
  return line;
};

/** Plants the run `id`'s record through the Run door `door`, started in the factory `factory`: the deliverer reads it for its factory. */
const plantRun = (door: Layer.Layer<never>, id: string, factory: string) =>
  Effect.runPromise(
    Effect.provide(
      Effect.flatMap(RunDoor, (d) =>
        d.runs.create({
          id,
          workspace: ROOT,
          brief: `The brief of ${id}`,
          createdAt: '2026-10-06T08:00:00.000Z',
          workflowDir: path.join(ROOT, 'no-such-workflow'),
          place: { kind: 'folder' },
          stepsFiles: keepSteps(ROOT, [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.', harness: 'codex' }]),
          steps: {},
          factory,
        }),
      ),
      door,
    ),
  );

describe(
  "a subscription scoped to an agent is told only of the runs of factories where a binding names her, and every one carries a daemon's line and the store's",
  WAITED,
  () => {
    const outer = outlived();
    let w!: World;
    let e!: ReturnType<typeof engineFor>['e'];
    let door!: Layer.Layer<never>;
    let d!: ReturnType<typeof delivering>;
    beforeAll(() => {
      const t = teardowns();
      w = inMemory();
      ({ e } = engineFor());
      door = runDoorKeyspace(ROOT);
      return t.end;
    });
    const s = story(test);
    s.test(
      'REFUSED: a subscription scoped to an agent is told nothing of a run or a proposal whose factory no binding names her in; one unscoped is told of both',
      async () => {
        const factories = ['pipao', 'hkb'];
        for (const name of factories)
          addFactoryAt(ROOT, { name, volumes: [fs.mkdtempSync(path.join(ROOT, `${name}-`))].map((r) => `${r}:rw`) });
        bindNemia(ROOT, 'hkb');
        await plantRun(door, 'r-pipao', 'pipao');
        await plantRun(door, 'r-hkb', 'hkb');
        const from = feedCursorText(feedEnd(w));
        const floored = await longLived('t-floored');
        const everything = await longLived('t-everything');
        kept(outer, w, 'floored', {
          task: floored,
          selectors: [...DEFAULT_SELECTORS],
          digestEvery: 60,
          from,
          scope: { agent: 'nemia' },
        });
        kept(outer, w, 'everything', { task: everything, selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from });
        d = delivering(outer, e, w, undefined, door);
        await d.quiet(5);
        appended(w, line('r-pipao', 'running'), line('r-pipao', 'awaiting approval'), line('r-gone', 'awaiting approval'));
        appended(w, line('r-hkb', 'awaiting approval'), ...factories.map(waitingProposal));
        await d.clock.adjust('1 second');
        const wakesTold = () =>
          toldTo(everything)
            .flatMap(wakesIn)
            .filter((l) => l.includes('awaiting approval')).length;
        await held(outer, () => wakesTold() === 5, 'every wake said to the one unscoped');
        await held(
          outer,
          () => readDelivery(w, 'floored')?.cursor === feedCursorText(feedEnd(w)),
          "the floored one's cursor past every line",
        );
        assert.equal(toldTo(floored).length, 1);
        assert.equal(wakesIn(toldTo(floored)[0]).length, 2, 'the run and the proposal of the factory she is bound in');
        assert.deepEqual([...new Set(toldTo(floored)[0].match(/set-\w+/g))], ['set-hkb']);
        assert.equal(toldTo(floored)[0].includes('Since your last news'), false);
        assert.ok(toldTo(floored)[0].startsWith('The feed needs your judgement:\n'));
        assert.deepEqual(readDelivery(w, 'floored')?.digest, [], 'a line of a factory she is not bound in is not folded either');
      },
    );
    s.test(
      'a daemon’s line is carried by every subscription, scoped or not: routine in a digest kept, a wake where it names daemon',
      async () => {
        await d.stop();
        dropSubscription(w, 'floored');
        dropSubscription(w, 'everything');
        const from = feedCursorText(feedEnd(w));
        const scoped = await longLived('t-scoped-d');
        const woken = await longLived('t-woken-d');
        kept(outer, w, 'scoped-d', {
          task: scoped,
          selectors: [...DEFAULT_SELECTORS],
          digestEvery: 60,
          from,
          scope: { agent: 'nemia' },
        });
        kept(outer, w, 'woken-d', { task: woken, selectors: ['kind=Daemon'], digestEvery: 60, from });
        d.start();
        await d.quiet(5);
        const started: FeedLine = { at: new Date().toISOString(), daemon: 5151, word: DAEMON_STARTED, note: 'first daemon on this store' };
        appended(w, started);
        await d.clock.adjust('1 second');
        await held(outer, () => toldTo(woken).length === 1, 'the subscriber that names daemon woken');
        assert.deepEqual(
          wakesIn(toldTo(woken)[0]).map((l) => l.split('  ').slice(2).join(' ')),
          ['pid 5151 daemon started · first daemon on this store'],
        );
        await held(
          outer,
          () => readDelivery(w, 'scoped-d')?.cursor === feedCursorText(feedEnd(w)),
          "the scoped one's cursor past the line",
        );
        assert.deepEqual(readDelivery(w, 'scoped-d')?.digest, [upgraded(started)], 'folded into its digest, and read back upgraded');
        assert.equal(toldTo(scoped).length, 0, 'routine by the default words');
      },
    );
    s.test(
      'the store’s line is carried by every subscription as a daemon’s is: routine in a scoped digest, a wake where it names kind=Store',
      async () => {
        await d.stop();
        dropSubscription(w, 'scoped-d');
        dropSubscription(w, 'woken-d');
        const from = feedCursorText(feedEnd(w));
        const scoped = await longLived('t-scoped-s');
        const woken = await longLived('t-woken-s');
        kept(outer, w, 'scoped-s', {
          task: scoped,
          selectors: [...DEFAULT_SELECTORS],
          digestEvery: 60,
          from,
          scope: { agent: 'nemia' },
        });
        kept(outer, w, 'woken-s', { task: woken, selectors: ['kind=Store'], digestEvery: 60, from });
        d.start();
        await d.quiet(5);
        const at = new Date().toISOString();
        const paused: FeedLine = { at, store: 'store', word: 'store paused', note: `since ${at}` };
        appended(w, paused);
        await d.clock.adjust('1 second');
        await held(outer, () => toldTo(woken).length === 1, 'the subscriber that names the store woken');
        assert.equal(wakesIn(toldTo(woken)[0]).length, 1);
        assert.ok(wakesIn(toldTo(woken)[0])[0].includes(`store paused  · since ${at}`), toldTo(woken)[0]);
        await held(
          outer,
          () => readDelivery(w, 'scoped-s')?.cursor === feedCursorText(feedEnd(w)),
          "the scoped one's cursor past the line",
        );
        assert.deepEqual(readDelivery(w, 'scoped-s')?.digest, [upgraded(paused)], 'a line of no factory is carried');
        assert.equal(toldTo(scoped).length, 0, 'routine by the default words');
      },
    );
    s.test('a binding written later lets the lines after it through, and the lines before it stay passed over', async () => {
      await d.stop();
      dropSubscription(w, 'scoped-s');
      dropSubscription(w, 'woken-s');
      const from = feedCursorText(feedEnd(w));
      const unbound = await longLived('t-unbound');
      kept(outer, w, 'unbound', {
        task: unbound,
        selectors: [...DEFAULT_SELECTORS],
        digestEvery: 60,
        from,
        scope: { agent: 'someone-else' },
      });
      d.start();
      await d.quiet(3);
      appended(w, line('r-hkb', 'awaiting approval'));
      await d.clock.adjust('1 second');
      await held(outer, () => readDelivery(w, 'unbound')?.cursor === feedCursorText(feedEnd(w)), 'the cursor past the line');
      assert.equal(toldTo(unbound).length, 0, 'nothing said while no binding names her');
      bindNemia(ROOT, 'hkb', 'view', 'someone-else');
      appended(w, line('r-hkb', 'awaiting approval'));
      await d.clock.adjust('1 second');
      await held(outer, () => toldTo(unbound).length === 1, 'the line said once a binding names her in its factory');
      assert.deepEqual(fieldsOf(toldTo(unbound)[0]), ['r-hkb build awaiting approval']);
    });
  },
);

/**
 * Of a test file's `source`: how many subscriptions it puts through a door outside its helper `kept`, and whether `kept` drops what it
 * put in a `t.onTestFinished`. Refuses a source with no `kept` before its `subscribed`.
 */
const unkept = (source: string) => {
  const begin = source.indexOf('const kept = ');
  const end = source.indexOf('const subscribed = ', begin);
  assert.ok(begin >= 0 && end > begin, 'the helper kept, then subscribed, in the file');
  const body = source.slice(begin, end);
  const outside = source.slice(0, begin) + source.slice(end);
  return {
    puts: outside.match(/subscriptions\s*\.\s*put\s*\(/g)?.length ?? 0,
    drops: /t\.onTestFinished\(\s*\(\)\s*=>\s*\{[^}]*subscriptions\s*\.\s*drop\(\s*SubscriptionName\.read\(\s*name\s*\)\s*\)/.test(body),
  } satisfies { puts: number; drops: boolean };
};

test(
  'a write of a subscription wakes the deliverer at the backstop: a subscription put is read and delivered before five seconds',
  WAITED,
  async (t) => {
    const w = inMemory();
    const { e } = engineFor();
    const task = await longLived('t-woken');
    const hub = Effect.runSync(PubSub.sliding<string>(16));
    const d = delivering(t, e, w, undefined, Layer.empty, hub);
    await d.quiet(1, 'the deliverer at rest with no subscription');
    assert.equal(d.clock.asked.includes(30_000), false, 'no subscription, no digest check');
    await typed(w, SUBSCRIBE, ['woken', task]);
    Effect.runSync(PubSub.publish(hub, '/registry/subscriptions/woken'));
    await until(t, () => d.clock.asked.includes(1_000), 'the floor asked', { bell: d.clock.bell });
    await d.clock.adjust('1 second');
    await until(t, () => d.clock.asked.includes(30_000), 'its deliverer started: its digest check asked', { bell: d.clock.bell });
  },
);

test('REFUSED: every subscription a story here puts is put through kept, which drops it once the test ends, whatever its verdict', () => {
  const source = fs.readFileSync(import.meta.filename, 'utf8');
  assert.deepEqual(unkept(source), { puts: 0, drops: true });
  const put = ['w.subs.subscriptions', ".put(SubscriptionName.read('loose'), {});"].join('');
  assert.deepEqual(unkept(`${source}\n${put}\n`), { puts: 1, drops: true }, 'a subscription put by hand is refused');
  const undropped = source.replace(/t\.onTestFinished\(\s*\(\)\s*=>\s*\{[^}]*subscriptions\s*\.\s*drop\([^;]*;\s*\}\);/, '');
  assert.notEqual(undropped, source, 'the fixture took the drop out');
  assert.deepEqual(unkept(undropped), { puts: 0, drops: false }, 'a kept that drops nothing is refused');
});
