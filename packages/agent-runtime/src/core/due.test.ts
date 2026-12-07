/**
 * `clocksOf`: each duration `observe` judges, read off a task's fold as a clock, and `dueIn`, the soonest that counts. One row for each
 * clock, and for each case where it does not count. `dueIn`'s laws are proved by `contracts/due.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { clocksOf, dueIn, type DueWorld } from './due.ts';
import { fold, nameFor, RESPAWN_GAP_MS, type Event, type Sighting } from './domain.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const at = (ms: number) => new Date(T0 + ms).toISOString();
const TASK = 't-1';
const NAME = nameFor(TASK, 1);
const world = (drained = false, unread: string[] = []) => ({ unread: new Set(unread), drained: () => drained }) satisfies DueWorld;
const GRACE = 30_000;
const none = new Map<string, Sighting>();

const filed = (extra: object = {}) => ({ kind: 'filed', at: at(0), brief: 'b', cwd: '/r', ...extra }) as Event;
const running = (extra: object = {}) =>
  [filed(extra), { kind: 'starting', at: at(0), attempt: 1 }, { kind: 'spawned', at: at(0), attempt: 1 }] satisfies Event[];
const ended = (ms: number) =>
  ({
    kind: 'ended',
    at: at(ms),
    attempt: 1,
    sessionId: 's0',
    observed: 'failed',
    reason: 'harness',
    nativeId: 'n1',
  }) satisfies Event;

describe('clocksOf: what each duration of observe reads, as a clock', () => {
  test('an attempt in flight with a deadline counts it, the moment past it being the one observe acts at', () => {
    const clocks = clocksOf(fold(TASK, running({ deadlineSeconds: 60 })), none, world(), { at: T0 + 10_000 }, GRACE);
    const deadline = clocks.find((c) => c.spanMs === 60_001);
    assert.deepEqual(deadline, { elapsedMs: 10_000, spanMs: 60_001, counts: true });
    assert.equal(dueIn(clocks), 20_000, 'the grace window, 30 s from the spawn, falls before the deadline');
  });

  test('a drain, a hold at the hook, or a stop asked stops the deadline from counting', () => {
    const state = fold(TASK, running({ deadlineSeconds: 60 }));
    const counts = (w: DueWorld, s = state) => clocksOf(s, none, w, { at: T0 + 10_000 }, GRACE).find((c) => c.spanMs === 60_001)?.counts;
    assert.equal(counts(world(true)), false, 'drained');
    const held = fold(TASK, [...running({ deadlineSeconds: 60 }), { kind: 'held', at: at(1), attempt: 1 } as Event]);
    assert.equal(counts(world(), held), false, 'held at its hook');
    const stopping = fold(TASK, [...running({ deadlineSeconds: 60 }), { kind: 'stop-requested', at: at(1) } as Event]);
    assert.equal(counts(world(), stopping), false, 'a stop asked');
  });

  test('a spawned attempt no harness has listed has a grace clock; one the look could not read, or one seen, has none', () => {
    const state = fold(TASK, running());
    assert.deepEqual(clocksOf(state, none, world(), { at: T0 + 5_000 }, GRACE), [{ elapsedMs: 5_000, spanMs: GRACE, counts: true }]);
    assert.deepEqual(clocksOf(state, none, world(false, [NAME]), { at: T0 + 5_000 }, GRACE), [], 'unread');
    const seen = new Map<string, Sighting>([[NAME, { sessionId: 's0', state: 'working' }]]);
    assert.deepEqual(clocksOf(state, seen, world(), { at: T0 + 5_000 }, GRACE), [], 'seen');
  });

  test('a session its harness is respawning has the respawn gap as a clock', () => {
    const state = fold(TASK, [...running({ restartPolicy: 'Always' }), { kind: 'gap', at: at(1_000), attempt: 1 } as Event]);
    const seen = new Map<string, Sighting>([[NAME, { sessionId: 's0', state: 'working', held: false }]]);
    assert.deepEqual(clocksOf(state, seen, world(), { at: T0 + 11_000 }, GRACE), [
      { elapsedMs: 10_000, spanMs: RESPAWN_GAP_MS, counts: true },
    ]);
  });

  test('a long-lived task whose attempt ended has its restart backoff as a clock, and a job or a settled task has none', () => {
    const long = fold(TASK, [...running({ restartPolicy: 'Always' }), ended(1_000)]);
    assert.deepEqual(clocksOf(long, none, world(), { at: T0 + 4_000 }, GRACE), [{ elapsedMs: 3_000, spanMs: 10_000, counts: true }]);
    const job = fold(TASK, [...running(), ended(1_000)]);
    assert.deepEqual(clocksOf(job, none, world(), { at: T0 + 4_000 }, GRACE), [], 'a job restarts nothing');
    const settled = fold(TASK, [
      ...running({ restartPolicy: 'Always' }),
      ended(1_000),
      { kind: 'settled', at: at(2_000), outcome: 'failed' } as Event,
    ]);
    assert.deepEqual(clocksOf(settled, none, world(), { at: T0 + 4_000 }, GRACE), [], 'settled');
  });
});

describe('dueIn: the soonest clock that counts', () => {
  test('names the least time left among clocks that count, and none where none counts or all have run out', () => {
    assert.equal(
      dueIn([
        { elapsedMs: 1, spanMs: 10, counts: true },
        { elapsedMs: 0, spanMs: 5, counts: true },
        { elapsedMs: 0, spanMs: 2, counts: false },
      ]),
      5,
    );
    assert.equal(dueIn([{ elapsedMs: 10, spanMs: 10, counts: true }]), null);
    assert.equal(dueIn([]), null);
  });
});
