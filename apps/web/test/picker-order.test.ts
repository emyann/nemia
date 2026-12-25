/**
 * The order a picker offers its runs in (`pickedOf`, src/lib/pickerRuns.ts, read by `usePickerRuns`): the runs not finished, waiting and
 * in flight together, newest created first, then the finished runs in the list's order, each run once, and none the list could not judge.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { pickedOf } from '../src/lib/pickerRuns.ts';
import type { FinishedPage, FinishedRun, OpenRuns } from '../src/lib/api/runs.ts';
import { detail } from './run.fixture.ts';

const AS_OF = '2026-09-30T00:00:00.000Z';

/** A run of the light answer, created at `createdAt`. */
const listed = (id: string, createdAt: string) => ({ ...detail({ id, createdAt }), wallMs: 0, finishedAt: null, clock: null });

/** A finished run, created at `createdAt`. */
const finished = (id: string, createdAt: string) =>
  ({
    ...detail({ id, createdAt, status: 'succeeded', moving: false }),
    wallMs: 0,
    finishedAt: AS_OF,
    outcome: 'succeeded',
    clock: null,
  }) satisfies FinishedRun;

/** The light answer, its waiting, in-flight and joining runs as given. */
const openOf = (waiting: OpenRuns['waiting'], inFlight: OpenRuns['inFlight'], onParts: OpenRuns['onParts'] = []) =>
  ({
    asOf: AS_OF,
    counts: { waiting: waiting.length, inFlight: inFlight.length, onParts: onParts.length, finished: 0 },
    waiting,
    inFlight,
    onParts,
  }) satisfies OpenRuns;

/** A page of the finished runs, with the token of the next. */
const page = (runs: FinishedRun[], next: string | null = null) =>
  ({ asOf: AS_OF, total: runs.length, runs, continue: next }) satisfies FinishedPage;

const ids = (runs: ReadonlyArray<{ id: string }>) => runs.map((run) => run.id) satisfies string[];

test('pickedOf: the open runs newest created first, waiting, in flight and joining together, then the finished in the order of their pages', () => {
  const open = openOf(
    [{ ...listed('r-wait', '2026-09-10T00:00:00.000Z'), stepCosts: null, waitingSince: null }],
    [listed('r-old', '2026-09-01T00:00:00.000Z'), listed('r-new', '2026-09-20T00:00:00.000Z')],
    [listed('r-join', '2026-09-15T00:00:00.000Z')],
  );
  const picked = pickedOf(open, [
    page([finished('f-1', '2026-08-01T00:00:00.000Z'), finished('f-2', '2026-09-25T00:00:00.000Z')], 'p2'),
    page([finished('f-3', '2026-07-01T00:00:00.000Z')]),
  ]);
  assert.deepEqual(ids(picked.open), ['r-new', 'r-join', 'r-wait', 'r-old'], 'by creation, whatever the part of the answer');
  assert.deepEqual(ids(picked.finished), ['f-1', 'f-2', 'f-3'], "the list's order, page after page, not re-sorted by creation");
});

test('pickedOf: a run the list could not judge is not offered, and a run read twice is offered once, as open where it is', () => {
  const open = openOf([], [listed('r-1', '2026-09-01T00:00:00.000Z'), { id: 'r-broken', factory: null, unjudged: 'unreadable' }]);
  const picked = pickedOf(open, [
    page([finished('r-1', '2026-09-01T00:00:00.000Z'), finished('f-1', '2026-08-01T00:00:00.000Z')], 'p2'),
    page([finished('f-1', '2026-08-01T00:00:00.000Z'), finished('f-2', '2026-07-01T00:00:00.000Z')]),
  ]);
  assert.deepEqual(ids(picked.open), ['r-1']);
  assert.deepEqual(ids(picked.finished), ['f-1', 'f-2'], 'no run twice: a key of the list is a run');
});

test('pickedOf: no finished page read yet offers the open runs alone', () => {
  assert.deepEqual(pickedOf(openOf([], [listed('r-1', AS_OF)]), []), { open: [listed('r-1', AS_OF)], finished: [] });
});
