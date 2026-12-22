/**
 * The queue's tick ignores what it cannot tidy, and says so: a stale try that cannot be removed is left for a later pass, and the
 * failure is logged at the unhandled level before it is ignored (`dropStaleTries`, `startQueued`). And it starts no card that waits on a
 * card of its `after:` not released, and takes it on the pass after that card is released. A card its run sent back is queued again: the
 * queue reads the Run door's claims, so it starts the card once the run has released its claim.
 */
import { configGiven } from '../../test/config-given.ts';
import { STORE } from '../../test/ambient.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Cause, Effect, Layer, Logger } from 'effect';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest } from '../../test/placed.ts';
import { CardDoor, cardDoorOver, type CardDoorShape } from '../cards/cards.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { releasedThrough } from './card-look.verb.ts';
import { inboxNow, passCards, startQueued, waitingOf } from './inbox.verb.ts';
import { engineOf } from '../runtime-client.ts';
import { testEngine } from 'agent-runtime/testing';
import type { ParentRun } from '../wait/wait.ts';
import type { MissedStart } from './index.ts';
import { CardName } from './inbox.model.ts';
import { cardReadsMemo } from './card-reads.ts';
import { Informer, informerMemo } from '../rest/informer.verb.ts';
import { cardDoorMemory } from '../cards/memory.store.ts';
import { aCard } from '../../test/card-walks.ts';
import { aRun } from '../../test/run-walks.ts';
import type { Run } from '../record/record.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

const tried: MissedStart = { at: '2026-11-05T10:00:00.000Z', text: '# Gone\n', repo: '/repo', why: 'not offered', refused: true };

/** A Card door with no card, one try of a card no longer queued, and a disk that refuses to remove it. */
const stuckTries = () => {
  const layer: CardDoorShape = {
    cards: {
      entries: () => Effect.succeed([]),
      head: () => Effect.succeed(0),
      read: () => Effect.succeed(null),
      filedAt: () => Effect.succeed(null),
      revision: () => Effect.succeed(null),
      entryAt: () => Effect.succeed(null),
      entryText: () => Effect.succeed(null),
      add: () => Effect.succeed('/registry/cards/never'),
      rewrite: () => Effect.void,
      drop: () => Effect.succeed(false),
      selected: () => Effect.succeed(new Set<string>()),
      where: (name) => Effect.succeed(`/registry/cards/${name}`),
    },
    tries: {
      list: () => Effect.succeed(new Map([['gone', tried]])),
      put: () => Effect.void,
      drop: () => Effect.die(new Error('EACCES: permission denied, unlink queue/gone.json')),
    },
  };
  return Layer.succeed(CardDoor)(cardDoorOver(layer));
};

test('a stale try that cannot be removed is ignored, and logged first', async () => {
  const logged: { level: string; message: unknown; cause: string }[] = [];
  const keeper = Logger.make(({ logLevel, message, cause }) => void logged.push({ level: logLevel, message, cause: Cause.pretty(cause) }));
  const started = await Effect.runPromise(
    Effect.flatMap(passCards(cardReadsMemo(), false), (files) => startQueued(files, '/repo')).pipe(
      Effect.provide(Layer.mergeAll(stand().layer, stuckTries(), runDoorMemory(), Logger.layer([keeper]), configGiven(STORE, process.env))),
    ),
  );
  assert.equal(started, undefined, 'no card queued, so none is started, and the failure stops nothing');
  assert.equal(logged.length, 1, 'the one failure ignored is the one line logged');
  assert.equal(logged[0]?.level, 'Error', 'the unhandled level, which defaults to Error');
  assert.match(JSON.stringify(logged[0]?.message), /gone/, 'the line names the card whose try was left');
  assert.match(logged[0]?.cause ?? '', /EACCES/, 'and the failure it ignored, as its cause');
});

test('a queued card that waits on a card whose run is not released is not started; on the pass after that run is released, it is the card taken', async () => {
  const first: Run = { ...aRun('a-run-k2q9'), from: { inbox: 'a-1x2y' } };
  const pass = (released: boolean) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const door = yield* CardDoor;
        yield* door.cards.add(CardName.read('a-1x2y'), aCard('First', { workflow: 'dev' }));
        yield* door.cards.add(
          CardName.read('b-3z4w'),
          aCard('Second', { workflow: 'dev', queued: '2026-09-16T09:00:00.000Z', after: 'a-1x2y' }),
        );
        return yield* startQueued(yield* passCards(cardReadsMemo(), false), '/repo', [first], () => Effect.succeed(released));
      }).pipe(Effect.provide(Layer.mergeAll(stand().layer, cardDoorMemory(), runDoorMemory(), configGiven(STORE, process.env)))),
    );
  assert.equal(await pass(false), undefined, 'the card waits: nothing is taken');
  assert.equal((await pass(true))?.card, 'b-3z4w', 'its card released: the queue takes it');
});

test("through the pass's landing read (`releasedThrough` over `Parents.read`), a queued card waits while its card's run is not released its waiters, and is taken once it has", async () => {
  const first: Run = { ...aRun('a-run-k2q9'), from: { inbox: 'a-1x2y' } };
  const pass = (released: boolean) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const door = yield* CardDoor;
        yield* door.cards.add(CardName.read('a-1x2y'), aCard('First', { workflow: 'dev' }));
        yield* door.cards.add(
          CardName.read('b-3z4w'),
          aCard('Second', { workflow: 'dev', queued: '2026-09-16T09:00:00.000Z', after: 'a-1x2y' }),
        );
        const read = new Map<string, ParentRun>([
          ['a-run-k2q9', { standing: released ? { kind: 'released', by: 'succeeded' } : { kind: 'waiting', on: 'running' } }],
        ]);
        return yield* startQueued(
          yield* passCards(cardReadsMemo(), false),
          '/repo',
          [first],
          releasedThrough(engineOf(engine().layer), { read }),
        );
      }).pipe(Effect.provide(Layer.mergeAll(stand().layer, cardDoorMemory(), runDoorMemory(), configGiven(STORE, process.env)))),
    );
  assert.equal(await pass(false), undefined, 'its run is not released its waiters: nothing is taken');
  assert.equal((await pass(true))?.card, 'b-3z4w', 'its run released its waiters: the queue takes it');
});

test("the pass's reads fill the informer's kept parses: a card is parsed once across `inboxNow` and `startQueued`", async () => {
  const memo = informerMemo();
  await Effect.runPromise(
    Effect.gen(function* () {
      const door = yield* CardDoor;
      yield* door.cards.add(CardName.read('a-1x2y'), aCard('First', { workflow: 'dev' }));
      yield* door.cards.add(CardName.read('b-3z4w'), aCard('Second', { workflow: 'dev' }));
      const files = yield* passCards(memo.cards, false);
      yield* inboxNow(files, []);
      assert.equal(memo.cards.parsed, 2, 'the pass reads each card once');
      yield* startQueued(files, '/repo', []);
      yield* inboxNow(yield* passCards(memo.cards, false), []);
      assert.equal(memo.cards.parsed, 2, 'no later read of the pass parses a card again');
    }).pipe(
      Effect.provideService(Informer, memo),
      Effect.provide(Layer.mergeAll(stand().layer, cardDoorMemory(), runDoorMemory(), configGiven(STORE, process.env))),
    ),
  );
});

test("`waitingOf` follows a card's work to the runs a node of its run started: each run of the work is judged, the parent's own success among them", () => {
  const at = '2026-11-01T10:00:00.000Z';
  const parent: Run = {
    ...aRun('a-run-k2q9'),
    from: { inbox: 'a-1x2y' },
    createdAt: '2026-11-01T09:00:00.000Z',
    steps: { handoff: { taskId: null, sent: { run: 'a-child-m5n6', at } } },
  };
  const child: Run = { ...aRun('a-child-m5n6'), startedBy: { run: 'a-run-k2q9', node: 'handoff' }, createdAt: at };
  const files = [
    { file: 'b-9r8s.md', text: '---\nworkflow: dev\nafter: a-1x2y\n---\nSecond.\n' },
    { file: 'a-1x2y.md', text: '---\nworkflow: dev\n---\nFirst.\n' },
  ];
  const lookWith = (childReleased: boolean) => {
    const asked: string[] = [];
    const released = (id: string) => Effect.sync(() => (asked.push(id), id === child.id && childReleased));
    const waiting = Effect.runSync(waitingOf(files, [child, parent], released, undefined, undefined, new Map()));
    assert.ok(waiting, 'a card not started names a card in its after:, so it is read');
    return { look: waiting.look('a-1x2y'), asked };
  };
  const running = lookWith(false);
  assert.deepEqual(running.look.runs, [
    { id: 'a-run-k2q9', released: false },
    { id: 'a-child-m5n6', released: false },
  ]);
  assert.deepEqual([...running.asked].sort(), ['a-child-m5n6', 'a-run-k2q9'], 'the parent and the child are each read');
  const done = lookWith(true);
  assert.deepEqual(
    done.look.runs.map((r) => r.released),
    [false, true],
    'the child released its waiters, the parent has not',
  );
});

test('`waitingOf` follows a card to the card a node of its run filed (`sent`) and to the card it was sent on as (`<run>-resent`), reading the landing of each run once', () => {
  const at = '2026-11-01T10:00:00.000Z';
  const routed: Run = {
    ...aRun('a-run-k2q9'),
    from: { inbox: 'a-1x2y' },
    steps: { route: { taskId: 'a-run-k2q9-route', sent: { card: 'a2-3z4w', at } } },
  };
  const onward: Run = { ...aRun('a2-run-m5n6'), from: { inbox: 'a2-3z4w' } };
  const resent: Run = { ...aRun('x-run-p7q8'), from: { inbox: 'x-5v6u' } };
  const files = [
    { file: 'b-9r8s.md', text: '---\nworkflow: dev\nafter: a-1x2y, x-5v6u, gone-1a2b\n---\nSecond.\n' },
    { file: 'a-1x2y.md', text: '---\nworkflow: dev\n---\nFirst.\n' },
    { file: 'x-run-p7q8-resent.md', text: '---\nworkflow: dev\n---\nSent on.\n' },
  ];
  const asked: string[] = [];
  const released = (id: string) => Effect.sync(() => (asked.push(id), id === 'a2-run-m5n6' || id === 'a-run-k2q9'));
  const waiting = Effect.runSync(waitingOf(files, [routed, onward, resent], released, undefined, undefined, new Map()));
  assert.ok(waiting, 'a card not started names cards in its after:, so they are read');
  assert.deepEqual(waiting.look('a-1x2y'), { known: true, runs: [{ id: 'a-run-k2q9', released: false }], onward: ['a2-3z4w'] });
  assert.deepEqual(waiting.look('a2-3z4w'), { known: true, runs: [{ id: 'a2-run-m5n6', released: true }], onward: [] });
  assert.deepEqual(waiting.look('x-5v6u'), { known: true, runs: [{ id: 'x-run-p7q8', released: false }], onward: ['x-run-p7q8-resent'] });
  assert.deepEqual(waiting.look('x-run-p7q8-resent'), { known: true, runs: [], onward: [] }, 'in the inbox, with no run of its own yet');
  assert.equal(waiting.look('gone-1a2b').known, false, 'neither in the inbox nor started from');
  assert.deepEqual(
    [...asked].sort(),
    ['a2-run-m5n6', 'x-run-p7q8'],
    'each run read once, but the one that filed a card, which releases no waiter though it succeeded',
  );
  assert.equal(
    Effect.runSync(waitingOf(files.slice(1), [routed], released, undefined, undefined, new Map())),
    undefined,
    'no card names one: nothing is read',
  );
});

test('`waitingOf` takes a card its run sent back as no work: it is a root only while a run holds the claim, and its own card is no onward card', () => {
  const at = '2026-11-01T10:00:00.000Z';
  const backed: Run = {
    ...aRun('a-run-k2q9'),
    from: { inbox: 'a-1x2y' },
    createdAt: '2026-11-01T09:00:00.000Z',
    steps: { back: { taskId: null, sent: { card: 'a-1x2y', at } } },
  };
  const again: Run = { ...aRun('a-run-m5n6'), from: { inbox: 'a-1x2y' }, createdAt: '2026-11-01T11:00:00.000Z' };
  const gate: Run = { ...aRun('z-run-p7q8'), from: { inbox: 'z-3k4m' } };
  const files = [
    { file: 'b-9r8s.md', text: '---\nworkflow: dev\nafter: a-1x2y\n---\nSecond.\n' },
    { file: 'a-1x2y.md', text: '---\nworkflow: dev\nafter: z-3k4m\n---\nFirst.\n' },
    { file: 'z-3k4m.md', text: '---\nworkflow: dev\n---\nGate.\n' },
  ];
  const asked: string[] = [];
  const released = (id: string) => Effect.sync(() => (asked.push(id), false));
  const sentBack = new Map([['a-1x2y', { run: 'a-run-k2q9', released: true }]]);
  const none = Effect.runSync(waitingOf(files, [backed, gate], released, undefined, undefined, sentBack));
  assert.deepEqual(
    none?.look('a-1x2y'),
    { known: true, runs: [], onward: [] },
    'sent back: no run is its work, and its own card is no onward card',
  );
  assert.deepEqual(
    none?.look('z-3k4m')?.runs,
    [{ id: 'z-run-p7q8', released: false }],
    'a card sent back is not started, so its own after: waits are computed',
  );
  asked.length = 0;
  const restarted = new Map([['a-1x2y', { run: 'a-run-m5n6', released: false }]]);
  const second = Effect.runSync(waitingOf(files, [backed, again, gate], released, undefined, undefined, restarted));
  assert.deepEqual(second?.look('a-1x2y'), { known: true, runs: [{ id: 'a-run-m5n6', released: false }], onward: [] });
  assert.deepEqual(asked, ['a-run-m5n6'], 'the run that sent the card back is not read');
  assert.equal(second?.look('z-3k4m').runs.length, 0, 'a card started again waits on nothing of its own: its after: is not read');
  const holding = new Map([['a-1x2y', { run: 'a-run-k2q9', released: false }]]);
  asked.length = 0;
  const before = Effect.runSync(waitingOf(files, [backed], released, undefined, undefined, holding));
  assert.deepEqual(
    before?.look('a-1x2y'),
    { known: true, runs: [{ id: 'a-run-k2q9', released: false }], onward: [] },
    'its own card is no onward card',
  );
  assert.deepEqual(asked, ['a-run-k2q9'], 'the run that holds the claim is judged by its own release');
});

test('a card its run sent back is taken by the queue again: queued by hand, it is started on the pass after the run released its claim, and not while the run holds it', async () => {
  const first: Run = { ...aRun('a-run-k2q9'), from: { inbox: 'a-1x2y' } };
  const pass = (sentBack: boolean) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const door = yield* CardDoor;
        yield* door.cards.add(CardName.read('a-1x2y'), aCard('First', { workflow: 'dev', queued: '2026-09-16T09:00:00.000Z' }));
        const runs = (yield* RunDoor).runs;
        yield* runs.create(first);
        if (sentBack) yield* runs.release(RunId.read(first.id));
        return yield* startQueued(yield* passCards(cardReadsMemo(), false), '/repo', [first]);
      }).pipe(Effect.provide(Layer.mergeAll(stand().layer, cardDoorMemory(), runDoorMemory(), configGiven(STORE, process.env)))),
    );
  assert.equal(await pass(false), undefined, 'its run holds the claim: the card is started, and the queue leaves it');
  assert.equal((await pass(true))?.card, 'a-1x2y', 'its run sent it back: the queue takes it, and the start takes the claim over');
});
