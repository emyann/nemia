/**
 * Which turn of a session a try is, that turn's span, its wait on an answer and what each try of a session ran and consumed: read off the
 * record's tries and the task's attempts. One table, each case a row. Pure: no disk, no engine.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Run } from '../record/record.ts';
import { taskUsage, timeline, type AttemptClock, type TaskClock } from './timeline.ts';
import { answerWaitOf, turnOf, turnSpanOf, type TurnTry } from './turns.ts';
import type { TryCause } from '../retry/index.ts';

const MIN = 60_000;

/** An instant of the fixtures' day, at `hm`. */
const at = (hm: string) => `2026-10-06T${hm}:00.000Z`;

const BLOCKED = { outcome: 'blocked', summary: 'two flags could be meant', artifacts: [], needs: 'which flag?' };
const DONE = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** An attempt of `turn` spawned and ended at those times, having signed `closeout`; `ended` null for one still running. */
const attempt = (turn: number, spawned: string, ended: string | null, closeout?: object) =>
  ({
    startedAt: at(spawned),
    spawnedAt: at(spawned),
    endedAt: ended ? at(ended) : null,
    reason: null,
    usage: null,
    ended: ended ? 'succeeded' : null,
    turn,
    ...(closeout ? { closeout } : {}),
  }) satisfies AttemptClock;

/** Tries on task `T`, each replaced as `causes` says, then the current try on `current`. */
const tries = (causes: TryCause[], current = 'T') =>
  [...causes.map((cause) => ({ taskId: 'T', cause })), { taskId: current }] satisfies TurnTry[];

describe("`turnOf`, `turnSpanOf` and `answerWaitOf`: which turn of a session a try is, that turn's span, and what it waited on an answer", () => {
  test('a try that answers an earlier try on its task is that many turns in', () => {
    assert.equal(turnOf(tries(['continue']), 1), 1);
    assert.equal(turnOf(tries(['continue', 'continue']), 2), 2);
    assert.equal(turnOf(tries(['continue']), 0), null, 'the try that filed the session is no turn of another');
  });
  test('REFUSED: a try a recheck reached, and one on a task of its own, are no turn; a recheck behind a turn is not counted in it', () => {
    assert.equal(turnOf(tries(['recheck']), 1), null, 'a recheck ran the check again, and no turn');
    const mixed = tries(['continue', 'recheck']);
    assert.equal(turnOf(mixed, 1), 1);
    assert.equal(turnOf(mixed, 2), null, 'the latest try behind it was replaced by a recheck');
    assert.equal(turnOf(tries(['recheck', 'continue']), 2), 1, 'the recheck behind it is no turn');
    assert.equal(turnOf(tries(['continue'], 'U'), 1), null, 'a task of its own');
  });
  test("a turn's span is the end of the turn before it, its own first spawn and its last end; a turn the runtime skipped has none", () => {
    const attempts = [
      attempt(0, '10:00', '10:05', BLOCKED),
      attempt(1, '10:10', '10:12'),
      attempt(1, '10:13', '10:20', DONE),
      attempt(3, '10:30', '10:40'),
    ];
    assert.deepEqual(turnSpanOf(attempts, 1, true), {
      asked: true,
      heldFrom: at('10:05'),
      spawnedAt: at('10:10'),
      endedAt: at('10:20'),
    });
    assert.deepEqual(turnSpanOf(attempts, 3, true), {
      asked: false,
      heldFrom: at('10:20'),
      spawnedAt: at('10:30'),
      endedAt: at('10:40'),
    });
    const none = { asked: false, heldFrom: null, spawnedAt: null, endedAt: null };
    assert.deepEqual(turnSpanOf(attempts, 2, true), none, 'two answers raced, and one turn heard both');
    assert.deepEqual(turnSpanOf([], 1, true), none);
  });
  test("REFUSED: the last turn of a task not over has no end, though an attempt of it ended; an earlier turn's end stands", () => {
    const attempts = [attempt(0, '10:00', '10:05'), attempt(1, '10:10', '10:12')];
    assert.equal(turnSpanOf(attempts, 1, false).endedAt, null);
    assert.equal(turnSpanOf(attempts, 1, true).endedAt, at('10:12'));
    assert.equal(turnSpanOf([...attempts, attempt(2, '10:20', null)], 1, false).endedAt, at('10:12'));
  });
  test('a session that signed off blocked twice and was answered twice: what it ran and what it waited on answers add up to its first spawn to its last end', () => {
    const run = {
      id: 'r-1',
      createdAt: at('09:59'),
      steps: {
        ask: {
          taskId: 'T',
          tries: [
            { taskId: 'T', cause: 'continue' },
            { taskId: 'T', cause: 'continue' },
          ],
        },
      },
    } as unknown as Run;
    const view: TaskClock = {
      phase: 'input-required',
      state: {
        brief: 'Do it.',
        settled: null,
        attempts: [attempt(0, '10:00', '10:05', BLOCKED), attempt(1, '10:11', '10:20', BLOCKED), attempt(2, '10:24', '10:30', DONE)],
      },
    };
    const [one, two, three] = timeline(run, new Map([['T', view]]), []).steps.ask;
    assert.equal(one.turn, undefined, 'the try that filed the session carries no turn');
    assert.deepEqual([one.sessionOf, two.sessionOf, three.sessionOf], [null, 1, 1]);
    assert.deepEqual([answerWaitOf(one), answerWaitOf(two), answerWaitOf(three)], [null, 6 * MIN, 4 * MIN]);
    assert.equal(one.session!.ranMs! + answerWaitOf(two)! + answerWaitOf(three)!, 30 * MIN);
    assert.equal(three.turn!.endedAt, at('10:30'));
    assert.deepEqual(
      [one.said, two.said, three.said],
      [null, "answered try 1's session: waited 6m00s for the answer", "answered try 1's session: waited 4m00s for the answer"],
    );
  });
  test('a turn sent back from a gate says it ran and waited on no answer; and a turn still running when an attempt of it ended says so, as `over` holds', () => {
    const filed = (attempts: AttemptClock[], phase: TaskClock['phase']) =>
      timeline(
        {
          id: 'r-1',
          createdAt: at('09:59'),
          steps: { ask: { taskId: 'T', tries: [{ taskId: 'T', cause: 'continue' }] } },
        } as unknown as Run,
        new Map<string, TaskClock>([['T', { phase, state: { brief: 'Do it.', settled: null, attempts } }]]),
        [],
      ).steps.ask;
    const [, back] = filed([attempt(0, '10:00', '10:05', DONE), attempt(1, '10:11', '10:20', DONE)], 'input-required');
    assert.deepEqual([back.said, back.ran?.said], ["answered try 1's session", '9m00s']);
    const [, running] = filed([attempt(0, '10:00', '10:05', BLOCKED), attempt(1, '10:10', '10:12')], 'running');
    assert.equal(running.turn!.endedAt, null, 'the task is neither settled nor signed and held: its last turn has not ended');
    assert.equal(running.said, "answered try 1's session: waited 5m00s for the answer");
    assert.deepEqual(running.ran, { spawnedAt: at('10:10'), endedAt: null, ms: null, said: 'still running, no end yet' });
  });
  test('REFUSED: a turn that answers no blocked sign-off waited on no answer: work sent back from a gate, and a turn with a time missing', () => {
    const sentBack = [attempt(0, '10:00', '10:05', DONE), attempt(1, '10:11', '10:20', DONE)];
    const back = turnSpanOf(sentBack, 1, true);
    assert.deepEqual(back, { asked: false, heldFrom: at('10:05'), spawnedAt: at('10:11'), endedAt: at('10:20') });
    assert.equal(answerWaitOf({ turn: back }), null, 'the turn before signed off done: the wait was at its gate');
    const answered = turnSpanOf([attempt(0, '10:00', '10:05', BLOCKED), sentBack[1]], 1, true);
    assert.equal(answerWaitOf({ turn: answered }), 6 * MIN, 'the same clock, after a blocked sign-off');
    assert.equal(turnSpanOf([attempt(0, '10:00', '10:05'), sentBack[1]], 1, true).asked, false, 'a turn that signed nothing asked nothing');
    assert.equal(
      turnSpanOf([attempt(0, '10:00', '10:05', ['blocked']), sentBack[1]], 1, true).asked,
      false,
      'a closeout that does not read',
    );
    assert.equal(answerWaitOf({ turn: { ...answered, heldFrom: null } }), null);
    assert.equal(answerWaitOf({ turn: { ...answered, spawnedAt: null } }), null);
    assert.equal(answerWaitOf({}), null);
  });
});

/** An attempt of `turn` that ended having cost `costUsd`, or that nobody priced. */
const paid = (turn: number, spawned: string, ended: string, costUsd: number | null) => ({
  ...attempt(turn, spawned, ended, DONE),
  usage: costUsd === null ? null : { costUsd },
});
/** The timeline of a step whose tries behind the current one were replaced as `causes` says, all on one task, and that task's view. */
const heldOf = (causes: TryCause[], attempts: AttemptClock[], phase = 'input-required') => {
  const view: TaskClock = { phase, state: { brief: 'Do it.', settled: null, attempts } };
  const run = {
    id: 'r-1',
    createdAt: at('09:59'),
    steps: { ask: { taskId: 'T', tries: causes.map((cause) => ({ taskId: 'T', cause })) } },
  } as unknown as Run;
  return { tl: timeline(run, new Map([['T', view]]), []), view };
};
/** What each of those tries cost, and what the task did. */
const costsOf = (causes: TryCause[], attempts: AttemptClock[]) => {
  const { tl, view } = heldOf(causes, attempts);
  return { tries: tl.steps.ask.map((t) => t.used?.costUsd), session: taskUsage(view)?.costUsd };
};

describe("a try's `used`: what it consumed itself, of a session several tries ran, the tries' adding up to the session's", () => {
  for (const [name, causes, attempts, tries, session] of [
    [
      'a session answered twice: each try its own turn, an attempt more of a turn included',
      ['continue', 'continue'],
      [paid(0, '10:00', '10:05', 2), paid(1, '10:10', '10:12', 0.25), paid(1, '10:13', '10:20', 0.25), paid(2, '10:24', '10:30', 1)],
      [2, 0.5, 1],
      3.5,
    ],
    [
      'two answers heard as one turn: on the try that heard both, and none on the try whose turn never ran',
      ['continue', 'continue'],
      [paid(0, '10:00', '10:05', 2), paid(2, '10:10', '10:20', 1)],
      [2, undefined, 1],
      3,
    ],
    [
      'a recheck between two turns consumed nothing, and the try after it has its own',
      ['recheck', 'continue'],
      [paid(0, '10:00', '10:05', 2), paid(1, '10:10', '10:20', 1)],
      [2, undefined, 1],
      3,
    ],
    [
      'a turn nobody priced leaves its own try without a cost, and the other with its own',
      ['continue'],
      [paid(0, '10:00', '10:05', null), paid(1, '10:10', '10:20', 1)],
      [undefined, 1],
      undefined,
    ],
  ] as Array<[string, TryCause[], AttemptClock[], Array<number | undefined>, number | undefined]>) {
    test(name, () => assert.deepEqual(costsOf(causes, attempts), { tries, session }));
  }
});

describe("a try's `ran`: how long it ran itself, of a session several tries ran, the tries' adding up to the session's, which the run counts once", () => {
  for (const [name, causes, attempts, tries, session] of [
    [
      'a session answered twice: each try its own turn, the gap between two attempts of a turn included and the waits for an answer not',
      ['continue', 'continue'],
      [attempt(0, '10:00', '10:05'), attempt(1, '10:10', '10:12'), attempt(1, '10:13', '10:20'), attempt(2, '10:24', '10:30')],
      [5, 10, 6],
      21,
    ],
    [
      'two answers heard as one turn: on the try that heard both, and none on the try whose turn never ran',
      ['continue', 'continue'],
      [attempt(0, '10:00', '10:05'), attempt(2, '10:10', '10:20')],
      [5, null, 10],
      15,
    ],
    [
      'a recheck between two turns ran none, and the try after it has its own',
      ['recheck', 'continue'],
      [attempt(0, '10:00', '10:05'), attempt(1, '10:10', '10:20')],
      [5, null, 10],
      15,
    ],
    [
      'words said to the session past the run: a turn no try is of is on the latest try before it',
      ['continue'],
      [attempt(0, '10:00', '10:05'), attempt(1, '10:10', '10:20'), attempt(2, '10:30', '10:32')],
      [5, 12],
      17,
    ],
  ] as Array<[string, TryCause[], AttemptClock[], Array<number | null>, number]>) {
    test(name, () => {
      const { tl } = heldOf(causes, attempts);
      assert.deepEqual(
        tl.steps.ask.map((t) => t.ran && t.ran.ms! / MIN),
        tries,
      );
      assert.deepEqual([tl.steps.ask[0].session!.ranMs, tl.run.ranMs, tl.run.tasks], [session * MIN, session * MIN, 1]);
    });
  }
  test('a try answered has ended, and says how long it ran, while the turn that answered it runs or waits for a slot', () => {
    const first = { spawnedAt: at('10:00'), endedAt: at('10:05'), ms: 5 * MIN, said: '5m00s' };
    const answer = attempt(1, '10:10', null);
    const running = heldOf(['continue'], [attempt(0, '10:00', '10:05', BLOCKED), answer], 'running').tl;
    assert.deepEqual(running.steps.ask[0].ran, first);
    assert.equal(running.steps.ask[0].session!.ranMs, null, "the session's own time is not known until it ends");
    const waiting = heldOf(['continue'], [attempt(0, '10:00', '10:05', BLOCKED), { ...answer, spawnedAt: null }], 'running').tl;
    assert.deepEqual(
      waiting.steps.ask.map((t) => t.ran),
      [first, null],
    );
    assert.match(waiting.steps.ask[1].said!, /not spawned$/);
  });
});
