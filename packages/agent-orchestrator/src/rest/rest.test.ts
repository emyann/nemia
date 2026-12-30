/**
 * What makes a run at rest (`atRest`), and which runs the engine's feed takes out of the tick's memo (`evictedBy`): pure, so each guard is
 * made to refuse on data. That every input moves a run's stamp is
 * proven on a store in working-set.test.ts. And the one list of a run's inputs (`RUN_INPUTS`): every marker a run has
 * is a stamped input of it (`STAMPED_PARTS`), and every stamped input a part whose write moves the stamp.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { RUN_MARKERS } from '../runs/run-keys.ts';
import type { RunPart } from '../../contracts/run-write.contract.ts';
import { runWriteMoves } from '../run-status/run-row.ts';
import { atRest, evictedBy, restBlockers, RUN_INPUTS, STAMPED_PARTS, type RestFacts } from './rest.ts';

/** A run at rest: succeeded, frozen, every task settled, nothing due, nothing done, nothing said, nothing of another run read. */
const RESTING: RestFacts = {
  run: { stepsFiles: 'ab' },
  status: 'succeeded',
  due: { ready: [], omit: [], check: [], retry: [], round: [] },
  settled: true,
  acted: false,
  notes: [],
  handOffDue: [],
  waiting: [],
  inFlight: false,
  held: false,
  openWait: false,
  openJoin: false,
};

const PRUNED = { at: '2026-09-25T10:00:00.000Z', worktrees: [] };
const HOLD = { at: '2026-09-25T10:00:00.000Z', until: ['other'] };
const ASSIGNEE = { at: '2026-09-25T10:00:00.000Z', forMs: 3_600_000 };

/**
 * Each row a run's facts and the clauses that hold it out of the memo (`restBlockers`), none for a run at rest; `atRest` agrees with
 * each. Why each clause holds a run out is its row's name.
 */
const CLAUSES: Array<[string, Partial<RestFacts>, string[]]> = [
  ['a finished run, frozen, settled, nothing due, done, said or read of another run, is at rest', {}, []],
  ['failed rests', { status: 'failed' }, []],
  ['a gate waiting on a person is a run that stopped', { status: 'awaiting approval' }, []],
  ['and so is a step waiting on an answer', { status: 'waiting' }, []],
  ['cancelled rests', { status: 'cancelled' }, []],
  [
    'a pruned run rests, whatever its steps say: nothing more is filed for it',
    { status: 'running', run: { stepsFiles: 'ab', pruned: PRUNED } },
    [],
  ],
  ['REFUSED: a run still running', { status: 'running' }, ['status']],
  ['REFUSED: a record whose workflow is not frozen on it reads its folder, which the memo does not watch', { run: {} }, ['workflow']],
  ['REFUSED: held: whether the runs it names landed is theirs', { run: { stepsFiles: 'ab', hold: HOLD } }, ['hold']],
  [
    "a cancelled run's hold reads no run: it rests",
    { status: 'cancelled', run: { stepsFiles: 'ab', hold: HOLD, cancelledAt: '2026-09-25T11:00:00.000Z' } },
    [],
  ],
  [
    'REFUSED: assigned: its assignee lapses with time, which no file of the run says',
    { run: { stepsFiles: 'ab', assignee: ASSIGNEE } },
    ['assignee'],
  ],
  [
    "a cancelled run's assignee ends with it: it rests",
    { status: 'cancelled', run: { stepsFiles: 'ab', assignee: ASSIGNEE, cancelledAt: '2026-09-25T11:00:00.000Z' } },
    [],
  ],
  ['REFUSED: a task not settled — at work, waiting for a word, unknown to the engine — moves on its own', { settled: false }, ['settled']],
  ['REFUSED: anything the pass did is a pass the next must repeat', { acted: true }, ['acted']],
  ['REFUSED: a step ready', { due: { ...RESTING.due, ready: ['work'] } }, ['due.ready']],
  ['REFUSED: a check due', { due: { ...RESTING.due, check: ['work'] } }, ['due.check']],
  ['REFUSED: a retry due', { due: { ...RESTING.due, retry: [{ step: 'work', try: 2, by: 'ask', mode: 'continue' }] } }, ['due.retry']],
  ['REFUSED: a round due', { due: { ...RESTING.due, round: [{ step: 'review', target: 'work', round: 2, by: 'again' }] } }, ['due.round']],
  ['REFUSED: notes are said on every pass', { notes: ['work: an ask that cannot be read'] }, ['notes']],
  ['REFUSED: a hand-off git refused is tried on every pass', { handOffDue: ['work'] }, ['handOffDue']],
  ['REFUSED: a join moves with its parts, which are other runs', { openJoin: true }, ['join']],
  ['REFUSED: a run waited on moves with that run', { waiting: [{ run: 'other' }] }, ['waiting']],
  ['REFUSED: in flight', { inFlight: true }, ['inFlight']],
  ['REFUSED: held by the cap: a slot moves with another run', { held: true }, ['held']],
  ['REFUSED: every clause, in order', { settled: false, notes: ['said'], inFlight: true }, ['settled', 'notes', 'inFlight']],
];

describe('the rest clauses: restBlockers names each clause that holds a run out, and none of a run at rest, and atRest agrees', () => {
  for (const [name, change, clauses] of CLAUSES)
    test(name, () => {
      const facts = { ...RESTING, ...change };
      assert.deepEqual(restBlockers(facts), clauses);
      assert.equal(atRest(facts), clauses.length === 0);
    });
});

test('a task on the feed takes out the run whose id and a dash begin it — a step, a try, a check — and nothing else', () => {
  const ids = new Set(['fix-a', 'fix-a-b', 'other']);
  assert.deepEqual([...evictedBy(['fix-a-work'], ids)].sort(), ['fix-a'], 'a step');
  assert.deepEqual([...evictedBy(['fix-a-work-try2-check'], ids)].sort(), ['fix-a'], "a try's check");
  assert.deepEqual(
    [...evictedBy(['fix-a-b-work'], ids)].sort(),
    ['fix-a', 'fix-a-b'],
    "a run whose id begins another's goes with it: more work, never less",
  );
  assert.deepEqual(
    [...evictedBy(['fix-ab-work', 'otherwise-work', 'fix', 'other'], ids)],
    [],
    "an id that only begins with the run's letters, or is the run's own, is none of its tasks",
  );
  assert.deepEqual([...evictedBy([], ids)], []);
});

/**
 * What breaks the list against `markers`, the markers the keyspace names for a run: one that is no stamped input, and a stamped input none
 * names.
 */
const listBreaks = (markers: readonly string[]) => {
  const named = [...markers, 'said'].sort();
  const declared = Object.keys(STAMPED_PARTS)
    .filter((input) => !['record', 'asks', 'duties'].includes(input))
    .sort();
  return [
    ...named.filter((s) => !declared.includes(s)).map((s) => `${s} is a marker of a run and is not in RUN_INPUTS: name it there`),
    ...declared.filter((s) => !named.includes(s)).map((s) => `${s} is stamped by RUN_INPUTS, and no marker is named so: take it out`),
  ];
};

test("every marker a run has is a stamped input of RUN_INPUTS, and every stamped input is written as a part of the run's row", () => {
  assert.deepEqual(listBreaks(RUN_MARKERS), []);
  for (const input of Object.keys(STAMPED_PARTS)) assert.equal(RUN_INPUTS[input as keyof typeof RUN_INPUTS], 'stamp', input);
});

/** The stamped inputs whose part, written, does not move the stamp. */
const unmoved = (parts: Readonly<Record<string, RunPart>>) =>
  Object.entries(parts)
    .filter(([, part]) => !runWriteMoves(part).stamp)
    .map(([input]) => input);

test('every stamped input is written as a part whose write moves the stamp', () => {
  assert.deepEqual(unmoved(STAMPED_PARTS), []);
});

test('REFUSED: a stamped input written as a part that does not move the stamp', () => {
  assert.deepEqual(unmoved({ ...STAMPED_PARTS, said: 'status' }), ['said']);
});

test('REFUSED: a marker the keyspace names that the list does not, and a stamped input no marker is named so', () => {
  assert.deepEqual(
    listBreaks([...RUN_MARKERS, 'later']).map((b) => b.split(' ')[0]),
    ['later'],
  );
  assert.deepEqual(
    listBreaks(RUN_MARKERS.filter((m) => m !== 'hold')).map((b) => b.split(' ')[0]),
    ['hold'],
  );
});
