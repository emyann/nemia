/**
 * The feed's lines as Events (`eventList`, `eventObject`, event.verb.ts; `eventOf`, event.ts), over the Feed door's memory stand-in: a v0
 * line and its v1 form are served alike, a reason this nemia does not know is served `Unknown`, a page walked by `continue` reads the
 * next lines in feed order, a namespace's list holds no daemon's line, and an Event is read by the cursor of its row — a byte offset of
 * the feed of before, a row the feed has not, or a namespace the event is not in, is `NotFound`. And that an Event read by its name reads
 * its own row and not the feed after it, and a page reads no more lines than it holds. Kinds are asserted, never sentences.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit, Layer, Schema } from 'effect';
import { Event, EventList } from 'objects';
import { FeedDoor, feedDoorOver, feedRows, parseLine } from '../feed/feed.store.ts';
import { feedDoorMemory } from '../feed/memory.store.ts';
import { memoryKeyspace } from '../keyspace/keyspace.store.ts';
import { feedCursorText } from '../feed/index.ts';
import { upgraded, type FeedLine } from '../feed/feed.ts';
import { proposalLine } from '../proposal/news.ts';
import { aProposal } from '../../test/proposal-walks.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { eventOf } from './event.ts';
import { eventList, eventObject } from './event.verb.ts';

const AT = '2026-11-01T00:00:00.000Z';

/** A run's line as an older nemia wrote it: no version, no involved, no labels. */
const v0: FeedLine = { at: AT, run: 'r-1', word: 'running' };

/** The same line as this nemia writes it. */
const v1: FeedLine = {
  at: AT,
  run: 'r-1',
  word: 'running',
  apiVersion: 'nemia/v1',
  involved: { kind: 'Run', name: 'r-1' },
  labels: { run: 'r-1' },
  reason: 'Running',
  type: 'Normal',
  source: 'tick',
  message: 'running',
};

/** A run's line in the factory `mill`. */
const inMill = (run: string) =>
  ({
    at: AT,
    run,
    word: 'running',
    apiVersion: 'nemia/v1',
    involved: { kind: 'Run', name: run },
    labels: { run, factory: 'mill' },
    reason: 'Running',
    type: 'Normal',
    source: 'tick',
    message: 'running',
  }) satisfies FeedLine;

/** A daemon's line, which names no factory. */
const daemon: FeedLine = { at: AT, daemon: 42, word: 'daemon started' };

/** Runs `program` on a fresh memory feed holding `lines`, appended in order. */
const over = <A, E>(lines: readonly FeedLine[], program: Effect.Effect<A, E>) =>
  Effect.runSyncExit(
    Effect.gen(function* () {
      const door = yield* FeedDoor;
      yield* door.lines.append(lines);
      return yield* program;
    }).pipe(Effect.provide(feedDoorMemory())),
  );

const value = <A, E>(exit: Exit.Exit<A, E>) => {
  assert.ok(Exit.isSuccess(exit), `expected a success, got ${String(exit)}`);
  return exit.value satisfies A;
};

const failure = <A, E>(exit: Exit.Exit<A, E>) => {
  assert.ok(Exit.isFailure(exit), 'expected a failure');
  const err = exit.cause.reasons.find((r) => r._tag === 'Fail');
  assert.ok(err !== undefined && err._tag === 'Fail', 'expected a refusal');
  return err.error satisfies unknown;
};

const decode = Schema.decodeUnknownSync(Event);

test('a v0 line and its v1 form are served as the same Event, which decodes', () => {
  const list = value(over([v0, v1], eventList({})));
  Schema.decodeUnknownSync(EventList)(list);
  const [a, b] = list.items;
  assert.ok(a !== undefined && b !== undefined);
  const strip = (e: Event) => ({ ...e, metadata: { ...e.metadata, name: '', resourceVersion: '' } });
  assert.deepEqual(strip(decode(a)), strip(decode(b)));
  assert.equal(a.reason, 'Running');
  assert.equal(a.metadata.namespace, 'default');
  assert.deepEqual(a.involved, { kind: 'Run', name: 'r-1' });
  assert.equal(a.metadata.name, 'f1');
  assert.equal(a.metadata.resourceVersion, 'f1');
  assert.equal(b.metadata.name, 'f2');
});

test("a person's act is served with who acted where its line says, and a line that names none with none", () => {
  const actor = { kind: 'agent', agent: 'operator', token: 'ops' } as const;
  const approved: FeedLine = {
    ...v1,
    step: 'plan',
    word: 'approved',
    reason: 'Approved',
    source: 'person',
    message: 'approved',
    note: `try 1 · at ${AT}`,
    try: 1,
    actor,
  };
  const event = decode(eventOf(approved, 10));
  assert.equal(event.reason, 'Approved');
  assert.deepEqual(event.actor, actor);
  assert.equal('actor' in decode(eventOf(v1, 10)), false);
});

test('a reason this nemia does not know is served Unknown, its type and source the table says of Unknown', () => {
  const line = { ...inMill('r-2'), reason: 'Frobbed', type: 'Severe', source: 'robot' } as unknown as FeedLine;
  const event = decode(eventOf(line, 10));
  assert.equal(event.reason, 'Unknown');
  assert.equal(event.type, 'Warning');
  assert.equal(event.source, 'tick');
  assert.equal(event.metadata.namespace, 'mill');
  assert.equal(event.metadata.resourceVersion, 'f10');
});

test('what blocks a waiting step is served whole with its counts, a reason that is no code left out, and nothing a line of before did not say', () => {
  const message = 'No release label.\n\nPick one.';
  const stopped = {
    ...v1,
    step: 'plan',
    reason: 'CheckFailed',
    blockers: [
      { reason: 'NoLabel', message, remedy: 'Label it' },
      { reason: 'no code', message: 'red' },
    ],
    questions: 0,
    toDo: 2,
  } as unknown as FeedLine;
  const event = decode(eventOf(stopped, 10));
  assert.deepEqual(event.blockers, [{ reason: 'NoLabel', message, remedy: 'Label it' }, { message: 'red' }]);
  assert.deepEqual([event.questions, event.toDo], [0, 2]);
  const before = decode(eventOf(v1, 10));
  for (const key of ['blockers', 'questions', 'toDo']) assert.equal(key in before, false, key);
});

test("a factory's conflicts line is served as an Event about the factory, in its namespace, its reason and type the table's", () => {
  const signed: FeedLine = {
    at: AT,
    factory: 'mill',
    word: 'conflicts pending',
    note: 'agents/coder.md: choose one',
    apiVersion: 'nemia/v1',
    involved: { kind: 'Factory', name: 'mill' },
    labels: { factory: 'mill' },
    reason: 'ConflictsPending',
    type: 'Normal',
    source: 'tick',
    message: 'conflicts pending · agents/coder.md: choose one',
  };
  const read = upgraded({ at: AT, factory: 'mill', word: 'conflicts pending', labels: { factory: 'mill' } });
  for (const line of [signed, read]) {
    const event = decode(eventOf(line, 10));
    assert.deepEqual(event.involved, { kind: 'Factory', name: 'mill' });
    assert.equal(event.metadata.namespace, 'mill');
    assert.equal(event.reason, 'ConflictsPending');
    assert.equal(event.type, 'Normal');
  }
});

test("a proposal's line is served as an Event about the proposal, in its factory's namespace, which its list holds", () => {
  const line = proposalLine(aProposal('set-1', 'mill'), 'file', AT);
  assert.ok(line);
  const [event] = value(over([line], eventList({ namespace: 'mill' }))).items;
  assert.deepEqual(event?.involved, { kind: 'Proposal', name: 'set-1' });
  assert.deepEqual([event?.metadata.namespace, event?.reason, event?.waits], ['mill', 'AwaitingApproval', 'person']);
});

test('a page of 2 reads on by continue in feed order, the last counting nothing left', () => {
  const lines = ['r-c', 'r-a', 'r-d', 'r-b'].map(inMill);
  const first = value(over(lines, eventList({ limit: 2 })));
  assert.deepEqual(
    first.items.map((e) => e.involved.name),
    ['r-c', 'r-a'],
  );
  assert.equal(first.metadata.remainingItemCount, undefined, 'a page that is not the last read no further than one line past it');
  const token = first.metadata.continue;
  assert.ok(token !== undefined);
  const second = value(over(lines, eventList({ limit: 2, continue: token })));
  assert.deepEqual(
    second.items.map((e) => e.involved.name),
    ['r-d', 'r-b'],
  );
  assert.equal(second.metadata.remainingItemCount, 0);
  assert.equal(second.metadata.continue, undefined);
  assert.equal(second.items[0]?.metadata.name, 'f3', 'the next page starts at the row after the last of the page before');
});

test("a page's resourceVersion is the feed's end as read, on a page with a continue too, and 0 for no feed", () => {
  const lines = ['r-c', 'r-a', 'r-d'].map(inMill);
  const end = value(
    over(
      lines,
      Effect.flatMap(FeedDoor, (door) => door.lines.end()),
    ),
  );
  assert.ok(end !== undefined && end > 0);
  const first = value(over(lines, eventList({ limit: 1 })));
  assert.ok(first.metadata.continue !== undefined);
  assert.equal(first.metadata.resourceVersion, feedCursorText(Number(end)));
  assert.equal(value(over(lines, eventList({}))).metadata.resourceVersion, feedCursorText(Number(end)));
  assert.equal(value(over([], eventList({}))).metadata.resourceVersion, 'f0');
});

test('a token that is no cursor, a byte offset of the feed of before, a cursor past the end, a bad limit and a bad selector are Invalid', () => {
  const lines = [inMill('r-1'), inMill('r-2')];
  assert.ok(failure(over(lines, eventList({ continue: 'not a token!' }))) instanceof Invalid);
  assert.ok(failure(over(lines, eventList({ continue: Buffer.from('r-1').toString('base64url') }))) instanceof Invalid);
  assert.ok(failure(over(lines, eventList({ continue: Buffer.from('3').toString('base64url') }))) instanceof Invalid);
  assert.ok(failure(over(lines, eventList({ continue: Buffer.from('f99').toString('base64url') }))) instanceof Invalid);
  assert.ok(failure(over(lines, eventList({ limit: 0 }))) instanceof Invalid);
  assert.deepEqual((failure(over(lines, eventList({ limit: 0 }))) as Invalid).details, {
    causes: [{ reason: 'FieldValueInvalid', field: 'query.limit' }],
  });
  assert.ok(failure(over(lines, eventList({ labelSelector: ['(('] }))) instanceof Invalid);
});

test("a label selector keeps the lines the feed's own selector takes", () => {
  const list = value(over([inMill('r-1'), v0, daemon], eventList({ labelSelector: ['kind=Daemon'] })));
  assert.deepEqual(
    list.items.map((e) => e.involved.kind),
    ['Daemon'],
  );
  const byFactory = value(over([inMill('r-1'), v0, daemon], eventList({ labelSelector: ['factory=mill'] })));
  assert.deepEqual(
    byFactory.items.map((e) => e.involved.name),
    ['r-1'],
  );
});

test("a namespace's list holds no daemon's line; every namespace's holds it, cluster-scoped", () => {
  const lines = [inMill('r-1'), daemon, v0];
  const mill = value(over(lines, eventList({ namespace: 'mill' })));
  assert.deepEqual(
    mill.items.map((e) => e.involved.name),
    ['r-1'],
  );
  const all = value(over(lines, eventList({})));
  const started = all.items.find((e) => e.involved.kind === 'Daemon');
  assert.ok(started !== undefined);
  assert.equal(decode(started).metadata.namespace, undefined);
  assert.equal(started.reason, 'DaemonStarted');
  assert.equal(started.source, 'daemon');
});

test('an Event is read by its name, under its namespace or none', () => {
  const lines = [inMill('r-1'), inMill('r-2')];
  const all = value(over(lines, eventList({})));
  const second = all.items[1];
  assert.ok(second !== undefined);
  assert.deepEqual(decode(value(over(lines, eventObject(second.metadata.name)))), second);
  assert.deepEqual(value(over(lines, eventObject(second.metadata.name, 'mill'))), second);
});

test('a name that is a byte offset of the feed of before, a row past the feed, row 0 or no cursor is NotFound', () => {
  const lines = [inMill('r-1'), inMill('r-2')];
  assert.ok(failure(over(lines, eventObject('3'))) instanceof NotFound);
  assert.ok(failure(over(lines, eventObject('99999'))) instanceof NotFound);
  assert.deepEqual((failure(over(lines, eventObject('99999'))) as NotFound).details, { kind: 'Event', name: '99999' });
  assert.ok(failure(over(lines, eventObject('r-1'))) instanceof NotFound);
  assert.ok(failure(over(lines, eventObject('-0'))) instanceof NotFound);
  assert.ok(failure(over(lines, eventObject('f0'))) instanceof NotFound);
  assert.ok(failure(over(lines, eventObject('f3'))) instanceof NotFound);
});

test('the Event of a line the feed dropped is NotFound, and a page that continued from before the lines kept is Invalid', () => {
  const lines = [inMill('r-1'), inMill('r-2'), inMill('r-3')];
  const dropped = <A, E>(program: Effect.Effect<A, E>) =>
    over(
      lines,
      Effect.gen(function* () {
        yield* (yield* FeedDoor).lines.drop({ lines: 1, slack: 0 });
        return yield* program;
      }),
    );
  for (const name of ['f1', 'f2']) assert.ok(failure(dropped(eventObject(name))) instanceof NotFound, name);
  assert.equal(value(dropped(eventObject('f3'))).metadata.name, 'f3');
  assert.ok(failure(dropped(eventList({ continue: Buffer.from('f1').toString('base64url') }))) instanceof Invalid);
  assert.equal(value(dropped(eventList({}))).items.length, 1);
});

test('an Event read under another namespace, or a cluster-scoped one under any, is NotFound', () => {
  const lines = [inMill('r-1'), daemon];
  assert.ok(failure(over(lines, eventObject('f1', 'default'))) instanceof NotFound);
  const started = value(over(lines, eventList({}))).items[1];
  assert.ok(started !== undefined);
  assert.ok(failure(over(lines, eventObject(started.metadata.name, 'mill'))) instanceof NotFound);
  assert.equal(value(over(lines, eventObject(started.metadata.name))).involved.kind, 'Daemon');
});

/** A Feed door over rows in memory that holds `lines`, and counts the lines each read hands back. */
const counted = (lines: readonly FeedLine[]) => {
  const rows = feedRows(memoryKeyspace());
  Effect.runSync(rows.lines.append(lines));
  const seen = { read: 0 };
  const layer = Layer.succeed(FeedDoor)(
    feedDoorOver({
      lines: {
        ...rows.lines,
        read: (after, limit) =>
          Effect.map(rows.lines.read(after, limit), (got) => {
            seen.read += got.lines.length;
            return got;
          }),
      },
    }),
  );
  return { seen, layer };
};

test("an Event read by its name on a large feed reads its own row, and not the feed's rest", () => {
  const feed = counted(Array.from({ length: 1000 }, (_, i) => inMill(`r-${i}`)));
  const event = Effect.runSync(eventObject('f500').pipe(Effect.provide(feed.layer)));
  assert.equal(event.involved.name, 'r-499');
  assert.equal(event.metadata.name, 'f500');
  assert.equal(feed.seen.read, 1, 'one row of the feed read');
});

test('a default page of a feed of 1,000 lines reads no more lines than the page and one past it, and reads on by continue', () => {
  const feed = counted(Array.from({ length: 1000 }, (_, i) => inMill(`r-${i}`)));
  const bounds = { byDefault: 10, most: 20 };
  const first = Effect.runSync(eventList({}, bounds).pipe(Effect.provide(feed.layer)));
  assert.equal(first.items.length, 10);
  assert.ok(feed.seen.read <= 11, `${feed.seen.read} lines read for a page of 10`);
  const token = first.metadata.continue;
  assert.ok(token !== undefined);
  feed.seen.read = 0;
  const second = Effect.runSync(eventList({ continue: token, limit: 500 }, bounds).pipe(Effect.provide(feed.layer)));
  assert.deepEqual(
    second.items.map((e) => e.involved.name),
    Array.from({ length: 20 }, (_, i) => `r-${i + 10}`),
    'a limit past the most answers the most',
  );
  assert.ok(feed.seen.read <= 21, `${feed.seen.read} lines read for a page of 20`);
  feed.seen.read = 0;
  const kept = Effect.runSync(eventList({ labelSelector: ['run=r-999'] }, bounds).pipe(Effect.provide(feed.layer)));
  assert.deepEqual(
    kept.items.map((e) => e.involved.name),
    ['r-999'],
  );
  assert.equal(kept.metadata.remainingItemCount, 0);
  assert.equal(kept.metadata.continue, undefined);
});

test('a line written before users is served with its actor in the words of today, and one naming an actor of no kind known without it', () => {
  const served = (actor: unknown) =>
    parseLine(JSON.stringify({ ...v1, actor })).map((line) => Schema.decodeUnknownSync(Event)(eventOf(line, 1)).actor);
  assert.deepEqual(served({ kind: 'person', token: 'laptop' }), [{ kind: 'user', user: 'owner', token: 'laptop' }]);
  assert.deepEqual(served({ kind: 'agent', agent: 'operator', run: 'r-1' }), [{ kind: 'agent', agent: 'operator', run: 'r-1' }]);
  assert.deepEqual(served({ kind: 'robot' }), [undefined]);
});
