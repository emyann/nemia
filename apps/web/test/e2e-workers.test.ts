/**
 * How the e2e splits its pages between workers (e2e/workers.ts): every page handed out once, in the pages' order, to whichever worker
 * asks, and none once the run stopped; when a failed worker's seat starts another; how many workers a machine takes, each bound proven
 * by a machine where it alone binds; and the refusal of two workers that share a store, an api port or an app, made to refuse; and the
 * failure a run fails on, the earliest page's. No browser, so `npm test` runs it.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  apart,
  FAILURES_NAMED,
  failedInOrder,
  fewerThanAsked,
  PER_WORKER_BYTES,
  queueOf,
  SeatsShared,
  startsAgain,
  workersFor,
  type PageQueue,
  type Seat,
  type SharedSeat,
} from './e2e/workers.ts';

const SEVEN = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

/** What the workers `asks` names draw from `queue`, each ask in its turn: the worker, and the page it was handed or null. */
function drawn<P>(queue: PageQueue<P>, asks: readonly number[]) {
  return asks.map((worker) => [worker, queue.next()]);
}

test('the pages are handed out once each, in their order, to whichever worker asks next, and then none', () => {
  assert.deepEqual(drawn(queueOf(SEVEN), [0, 1, 2, 2, 2, 0, 1, 2, 0, 1]), [
    [0, 'a'],
    [1, 'b'],
    [2, 'c'],
    [2, 'd'],
    [2, 'e'],
    [0, 'f'],
    [1, 'g'],
    [2, null],
    [0, null],
    [1, null],
  ]);
});

test("the pages are handed in the order given, which is the pages' order, not their names'", () => {
  const queue = queueOf(['z', 'y', 'x']);
  assert.deepEqual([queue.next(), queue.next(), queue.next()], ['z', 'y', 'x']);
});

test('REFUSED: a page asked for after the run stopped its queue, while pages remain, and none is left to hand out', () => {
  const queue = queueOf(SEVEN);
  assert.equal(queue.next(), 'a');
  assert.equal(queue.left(), 6);
  queue.stop();
  assert.equal(queue.next(), null, 'no worker starts another page once the run names no more failures');
  assert.equal(queue.left(), 0);
});

test('a seat whose worker failed on a page starts another for the pages left; not one handed no page, past the failures a run names, or with none left', () => {
  assert.equal(startsAgain({ handed: 3, failed: 1, left: 4 }), true);
  assert.equal(startsAgain({ handed: 0, failed: 1, left: 4 }), false, 'it failed before any page: its seat would fail the same way');
  assert.equal(startsAgain({ handed: 1, failed: FAILURES_NAMED, left: 4 }), false);
  assert.equal(startsAgain({ handed: 1, failed: 1, left: 0 }), false);
});

/** A machine where no bound but the one a test names binds. */
const ROOMY = { cores: 64, freeBytes: 64 * PER_WORKER_BYTES, pages: 100 };

test('half the cores bind the workers on a machine with memory and pages to spare', () => {
  assert.equal(workersFor({ ...ROOMY, cores: 12 }), 6);
  assert.equal(workersFor({ ...ROOMY, cores: 5 }), 2);
});

test('free memory binds them on a machine with cores to spare', () => {
  assert.equal(workersFor({ ...ROOMY, freeBytes: 3 * PER_WORKER_BYTES + 1 }), 3);
  assert.equal(workersFor({ ...ROOMY, freeBytes: 3 * PER_WORKER_BYTES - 1 }), 2);
});

test('the pages bind them when there are fewer pages than either', () => {
  assert.equal(workersFor({ ...ROOMY, pages: 4 }), 4);
});

test('at least one worker, on a machine with one core or no free memory', () => {
  assert.equal(workersFor({ ...ROOMY, cores: 1 }), 1);
  assert.equal(workersFor({ ...ROOMY, freeBytes: 0 }), 1);
});

test('a number asked for wins over the cores, cut to the pages', () => {
  assert.equal(workersFor({ ...ROOMY, cores: 2, asked: 5 }), 5);
  assert.equal(workersFor({ ...ROOMY, pages: 3, asked: 5 }), 3);
});

test('a number asked for is capped by free memory: lowered by it, never raised past it, and at least one', () => {
  const rows: Array<[string, { asked: number; freeBytes: number }, number]> = [
    ['asked above the memory bound gives the bound', { asked: 4, freeBytes: 2 * PER_WORKER_BYTES + 1 }, 2],
    ['asked below the memory bound gives what was asked', { asked: 2, freeBytes: 6 * PER_WORKER_BYTES }, 2],
    ['no room at all still gives one worker', { asked: 4, freeBytes: 0 }, 1],
  ];
  for (const [row, given, workers] of rows) assert.equal(workersFor({ ...ROOMY, ...given }), workers, row);
});

test('a run given fewer workers than it asked says so, and one cut by its pages alone or asking nothing says nothing', () => {
  const said = (given: { asked?: number; freeBytes: number; pages: number }) =>
    fewerThanAsked({ ...given, workers: workersFor({ ...ROOMY, ...given }) });
  const cut = said({ asked: 4, freeBytes: 2 * PER_WORKER_BYTES, pages: 10 });
  assert.notEqual(cut, null, 'free memory gave two of the four asked');
  assert.match(cut!, /\b4\b[^]*\b2\b/, 'the line names the four asked before the two started');
  assert.equal(said({ asked: 2, freeBytes: 6 * PER_WORKER_BYTES, pages: 10 }), null, 'given what it asked');
  assert.equal(said({ asked: 4, freeBytes: 6 * PER_WORKER_BYTES, pages: 3 }), null, 'the pages alone cut it');
  assert.equal(said({ freeBytes: 0, pages: 10 }), null, 'nothing asked');
});

/** Two workers apart in everything. */
const TWO: Seat[] = [
  { worker: 0, store: '/tmp/nemia-e2e-a', apiPort: '41001', base: 'http://127.0.0.1:42001' },
  { worker: 1, store: '/tmp/nemia-e2e-b', apiPort: '41002', base: 'http://127.0.0.1:42002' },
];

const refusal = (shared: SharedSeat, value: string) => (err: unknown) => {
  assert.ok(err instanceof SeatsShared, String(err));
  assert.deepEqual([err.shared, err.value, err.workers], [shared, value, [0, 1]]);
  return true;
};

test('workers apart in store, api and app pass', () => {
  apart(TWO);
  apart(TWO.map(({ worker, store }) => ({ worker, store })));
});

test('REFUSED: two workers that point at one store, naming both and the store', () => {
  assert.throws(() => apart([TWO[0], { ...TWO[1], store: '/tmp/nemia-e2e-a' }]), refusal('store', '/tmp/nemia-e2e-a'));
  assert.throws(
    () =>
      apart([
        { worker: 0, store: '/tmp/nemia-e2e-a' },
        { worker: 1, store: '/tmp/x/../nemia-e2e-a/' },
      ]),
    refusal('store', '/tmp/nemia-e2e-a'),
    'the same store spelled two ways',
  );
});

test('REFUSED: two workers that point at one api', () => {
  assert.throws(() => apart([TWO[0], { ...TWO[1], apiPort: '41001' }]), refusal('apiPort', '41001'));
});

test('REFUSED: two workers that point at one app', () => {
  assert.throws(() => apart([TWO[0], { ...TWO[1], base: 'http://127.0.0.1:42001' }]), refusal('app', 'http://127.0.0.1:42001'));
});

test("a run fails on the earliest page's failure, kept whole with its picture, whichever worker said it first, and one naming no page last", () => {
  const order = ['a', 'b', 'c', 'd'];
  const failed = (worker: number, failure: string | null) => ({ worker, failure });
  const later =
    'the c page (/c) in the dark theme: no console error and no failed request — 1 seen:\n  what it looked like: /out/c-dark-failed.png';
  const left =
    'worker 1: a page left a write in the store it did not take back, changed runs/r1.json, and the next page in its place would read it';
  const gone =
    "before the b page (/b) in the dark theme: the e2e's store /tmp/s/store is gone, removed from outside while the pages were visited";
  const earliest =
    'the a page (/runs) in the light theme: could not be checked: locator.click: Timeout 2000ms exceeded.\n  what it looked like: /out/a-light-failed.png';
  const results = [failed(0, later), failed(1, left), failed(2, null), failed(3, gone), failed(4, earliest)];
  const ordered = failedInOrder(results, order);
  assert.deepEqual(
    ordered.map((r) => r.worker),
    [4, 3, 0, 1],
    "the earliest page first, a store gone before a page in that page's place, the worker that names no page last, and no passing worker",
  );
  assert.equal(ordered[0].failure, earliest, 'the failure the run says last keeps its page, its theme and its picture');
  assert.match(ordered[0].failure, /^the a page \(\/runs\) in the light theme: /);
  assert.match(ordered[0].failure, /\n  what it looked like: \/out\/a-light-failed\.png$/);
  assert.deepEqual(
    results.map((r) => r.worker),
    [0, 1, 2, 3, 4],
    'the results given are left as they were',
  );
});
