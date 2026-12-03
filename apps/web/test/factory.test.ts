/**
 * The run's words and clocks (src/lib/factory.ts), as tables of one function's cases each: where a run stands and who it waits on, a
 * run's title and repository, and a run's clock.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RunView } from '../src/lib/api/judged.ts';
import { listedStep, summary, type Word } from './run.fixture.ts';
import { clockCounts, inFlight, onYouOf, repoName, runClock, standingOf, titleOf, waitedMs, waitsOnYou } from '../src/lib/factory.ts';
import { ENDED } from '../src/lib/words.ts';
import { instantWhole } from '../src/lib/instant.ts';

/**
 * A run with one step per status, filed unless it is still waiting, and `status` and `moving` as the api put them; its `waitingOnYouWords`,
 * `wf get runs`'s words for who it waits on, is the steps `waitingOnYou` names unless `extra` gives it.
 */
const run = (statuses: readonly Word[], extra: Partial<RunView> = {}) =>
  summary([], {
    moving: false,
    steps: statuses.map((status, i) => listedStep(`step-${i}`, status, i, { taskId: status === 'waiting' ? null : `t-${i}` })),
    waitingOnYouWords: extra.waitingOnYou ?? [],
    ...extra,
  }) satisfies RunView;

const cancelledAt = '2026-09-13T01:00:00.000Z';

describe("titleOf and repoName: a card's title and its repo", () => {
  test("a card's title is the brief's first line with words on it, or the run id", () => {
    assert.equal(titleOf({ id: 'r-1', brief: '# Add a cache\n\nKeep it small.' }), 'Add a cache');
    assert.equal(titleOf({ id: 'r-1', brief: '\n\n  Give the board a menu  \nmore' }), 'Give the board a menu');
    assert.equal(titleOf({ id: 'r-1', brief: '' }), 'r-1');
    assert.equal(titleOf({ id: 'r-1', brief: '##\n  \n' }), 'r-1');
  });
  test('a card names the repo by its folder', () => {
    assert.equal(repoName('/home/me/projects/hkb-v2'), 'hkb-v2');
    assert.equal(repoName('/home/me/projects/hkb-v2/'), 'hkb-v2');
    assert.equal(repoName('C:\\code\\app'), 'app');
    assert.equal(repoName('/'), '/');
  });
});

/** What the api says a run waiting on `p` waits on: a run that may still land, or one that was cancelled and never will. */
const waitingOn = (onYou: boolean) =>
  ({
    runs: [{ run: 'p', missing: false, cancelledAt: onYou ? cancelledAt : null, failed: false }],
    word: onYou ? 'waiting on p (cancelled)' : 'waiting on p',
    advice: onYou
      ? `p was cancelled at ${cancelledAt}, and a cancelled run never lands — yours to resolve: wf cancel r-1, or start the work again without --after p`
      : 'nothing of r-1 is filed until wf decide says p has landed onto main; nothing to decide yet',
    waitingOnYou: onYou,
  }) satisfies RunView['waiting'];

/** What a person has to decide, as the api words it (`RunToDecide`): an ending step's gate, or a branch nobody merged. */
const approve = (id: string, step: string) =>
  ({
    kind: 'approve',
    step,
    back: [step],
    onto: 'main',
    said: `Merge it onto the base branch. — wf approve ${id} ${step}`,
    command: `wf approve ${id} ${step}`,
  }) satisfies RunView['toDecide'];
const merge = (id: string, branch: string) =>
  ({
    kind: 'result',
    branches: [branch],
    said: `${branch} is ahead of main, and nothing has merged it — wf decide ${id}`,
    command: `wf decide ${id}`,
  }) satisfies RunView['toDecide'];

describe("runClock and clockCounts: a card's and a row's clock, and what its hover says", () => {
  test("a card's clock counts from when the run started — its first filing — not from when it was created: the wait before is waiting, and said on hover", () => {
    const createdAt = '2026-09-20T08:00:00.000Z';
    const startedAt = '2026-09-20T12:29:00.000Z';
    const now = Date.parse('2026-09-20T14:14:00.000Z');
    const going = { createdAt, startedAt, cancelledAt: null, waiting: null };
    const clock = runClock(going, now, false);
    assert.deepEqual([clock.words, clock.at], ['1h 45m since it started', startedAt]);
    assert.ok(clock.title.startsWith(`Started ${instantWhole(new Date(startedAt))}.`), clock.title);
    assert.match(clock.title, /^Started \d{1,2} Sep 2026, \d{1,2}:29:00 [AP]M\. /, 'the whole instant, to the second, with its year');
    assert.ok(
      clock.title.endsWith(`Created ${instantWhole(new Date(createdAt))}, and waited 4h 29m before its first step was filed.`),
      clock.title,
    );
    assert.equal(waitedMs(going), (4 * 60 + 29) * 60_000);
    assert.equal(
      runClock(going, now, true).words,
      'started 1h 45m ago',
      'finished, it says when it started, from the start, not a clock still counting',
    );
    assert.deepEqual([clockCounts(going, false), clockCounts(going, true)], [true, false]);

    const atOnce = runClock({ ...going, startedAt: createdAt }, now, false);
    assert.deepEqual(
      [atOnce.words, atOnce.title],
      ['6h 14m since it started', `Started ${instantWhole(new Date(createdAt))}.`],
      'started at once, or with no filing on its views where the api gives createdAt: no wait to speak of',
    );
  });
  test("a card's clock is the run's time at work: a run that is over took it, one still going is at work and counts up while a task of it runs, and the wall time is on hover", () => {
    const startedAt = '2026-09-20T12:00:00.000Z';
    const base = { createdAt: startedAt, startedAt, cancelledAt: null, waiting: null, waitingOnYou: [] };
    const local = (iso: string) => instantWhole(new Date(iso));
    const done = { ...base, atWork: { ms: (2 * 60 + 10) * 60_000, since: null, endedAt: '2026-09-20T15:00:00.000Z' } };
    const later = Date.parse('2026-09-20T16:30:00.000Z');
    assert.deepEqual(runClock(done, later, true), {
      words: 'took 2h 10m',
      at: startedAt,
      title: `At work 2h 10m. Started ${local(startedAt)}, ended ${local('2026-09-20T15:00:00.000Z')}: 3h 00m from start to end.`,
    });
    assert.equal(clockCounts(done, true), false, 'over, it counts no more');

    const running = { ...base, atWork: { ms: 20 * 60_000, since: '2026-09-20T13:00:00.000Z', endedAt: null } };
    const now = Date.parse('2026-09-20T13:05:30.000Z');
    assert.equal(runClock(running, now, false).words, '25m 30s at work', 'what ran before, and the time since what runs started');
    assert.equal(runClock(running, now + 10_000, false).words, '25m 40s at work', 'it counts up with now');
    assert.equal(
      runClock(running, now, false).title,
      `At work 25m 30s. Started ${local(startedAt)}, still going: 1h 05m from start to now.`,
    );
    assert.equal(clockCounts(running, false), true);

    const called = { ...done, cancelledAt: '2026-09-20T15:10:00.000Z' };
    assert.equal(runClock(called, later, true).words, 'took 2h 10m', 'called off, it is over too');
    const nothingRan = { ...base, atWork: { ms: 0, since: null, endedAt: null } };
    assert.equal(runClock(nothingRan, later, true).title, `At work 0s. Started ${local(startedAt)}, and no session or check of it ran.`);
    assert.equal(
      runClock({ ...base, startedAt: '2026-09-20T14:45:00.000Z', atWork: null }, later, true).words,
      'started 1h 45m ago',
      'a run the api could not judge has no time at work, and says when it started',
    );
  });
  test("REFUSED: a row's clock saying what a card says — a column says the time at work alone, and `not started` for a run nothing of which is filed", () => {
    const startedAt = '2026-09-20T12:00:00.000Z';
    const base = { createdAt: startedAt, startedAt, cancelledAt: null, waiting: null, waitingOnYou: [] };
    const later = Date.parse('2026-09-20T16:30:00.000Z');
    const row = (run: Parameters<typeof runClock>[0], finished: boolean) => runClock(run, later, finished, 'row');

    const done = { ...base, atWork: { ms: (2 * 60 + 10) * 60_000, since: null, endedAt: '2026-09-20T15:00:00.000Z' } };
    assert.equal(row(done, true).words, '2h 10m', 'the figure alone: the column is headed Clock, and the preview says the rest');
    assert.equal(runClock(done, later, true).words, 'took 2h 10m', 'and a card still says its sentence');
    assert.equal(row(done, true).title, runClock(done, later, true).title, 'the times in full are the same wherever the clock is drawn');

    const running = { ...base, atWork: { ms: 20 * 60_000, since: '2026-09-20T16:00:00.000Z', endedAt: null } };
    assert.equal(row(running, false).words, '50m', 'what ran before, and the time since what runs started');

    const created = '2026-09-20T08:00:00.000Z';
    const unfiled = { createdAt: created, startedAt: null, cancelledAt: null, waiting: null };
    assert.equal(row(unfiled, false).words, 'not started', 'REFUSED: the hours since it was created, which are no time at work');
    assert.equal(runClock(unfiled, later, false).words, 'waiting for 8h 30m', 'and a card still says how long it has waited');
    assert.equal(row({ ...unfiled, cancelledAt: '2026-09-20T09:00:00.000Z' }, true).words, 'not started');
    assert.equal(row({ ...base, atWork: null }, true).words, 'not judged', 'a run the api gives no time at work of');
  });
  test('REFUSED: a run at a gate is not over — it is at work for what it ran, says no end, and its clock stands still until a person answers', () => {
    const startedAt = '2026-09-20T12:00:00.000Z';
    const atWork = { ms: 20 * 60_000, since: null, endedAt: '2026-09-20T12:20:00.000Z' };
    const gated = { createdAt: startedAt, startedAt, cancelledAt: null, waiting: null, waitingOnYou: ['plan'], atWork };
    const now = Date.parse('2026-09-20T14:00:00.000Z');
    const clock = runClock(gated, now, true);
    assert.equal(clock.words, '20m 00s at work', 'off the moving floor, finished, and not over: a person is to answer');
    assert.equal(clock.title, `At work 20m 00s. Started ${instantWhole(new Date(startedAt))}, still going: 2h 00m from start to now.`);
    assert.deepEqual([clockCounts(gated, true), clockCounts(gated, false)], [false, false], 'nothing of it runs, so nothing counts');
  });
  test('REFUSED: a run nothing of which is filed has no time at work — it is waiting, and for how long, whether it waits on runs, for a slot, or on you; called off first, it never started', () => {
    const createdAt = '2026-09-20T08:00:00.000Z';
    const now = Date.parse('2026-09-20T12:29:00.000Z');
    const waiting = {
      runs: [],
      word: 'waiting on 7a87',
      advice: 'nothing of 7fev is filed until wf decide says 7a87 has landed onto main',
      waitingOnYou: false,
    };
    const onRuns = runClock({ createdAt, startedAt: null, cancelledAt: null, waiting }, now, false);
    assert.deepEqual([onRuns.words, onRuns.at], ['waiting for 4h 29m', createdAt]);
    assert.equal(onRuns.title, `Created ${instantWhole(new Date(createdAt))}. Nothing of it is filed yet: waiting on 7a87.`);
    assert.doesNotMatch(onRuns.words, /since it started|started .* ago/);
    assert.equal(
      runClock({ createdAt, startedAt: null, cancelledAt: null, waiting: null }, now, false).words,
      'waiting for 4h 29m',
      'held for a slot, or its parents landed and the next pass yet to file it: nothing to name, and waiting all the same',
    );
    const onYou = { createdAt, startedAt: null, cancelledAt: null, waiting: { ...waiting, waitingOnYou: true } };
    assert.equal(
      runClock(onYou, now, true).words,
      'waiting for 4h 29m',
      'waiting on a run that never lands without a person: off the moving floor, finished, and still waiting',
    );
    assert.equal(clockCounts(onYou, true), true, 'and its clock still counts');
    assert.equal(waitedMs(onYou), null);
    const called = { createdAt, startedAt: null, cancelledAt: '2026-09-20T09:00:00.000Z', waiting: null };
    assert.deepEqual(
      [runClock(called, now, true).words, runClock(called, now, true).title],
      ['created 4h 29m ago', `Created ${instantWhole(new Date(createdAt))}. Called off before anything of it was filed.`],
      'called off before anything of it was filed: it never started, and waits for nothing',
    );
    assert.equal(clockCounts(called, true), false);
  });
});

/** What the api says of a run a person holds until `p` lands (`wf hold`): a hold that lifts on its own, or one only a person lifts. */
const holdingOn = (onYou: boolean) =>
  ({
    at: '2026-09-13T00:30:00.000Z',
    runs: [{ run: 'p', missing: false, cancelledAt: onYou ? cancelledAt : null, failed: false, released: false }],
    word: 'held until p succeeds',
    advice: onYou
      ? 'p was cancelled — yours to resolve: wf hold r-1 --off, or wf cancel r-1'
      : 'nothing of r-1 is filed, and nothing is asked of you, until wf decide says p has landed; to go on before then: wf hold r-1 --off',
    waitingOnYou: onYou,
  }) satisfies NonNullable<RunView['holding']>;

describe('inFlight, standingOf, waitsOnYou and onYouOf: where a run stands, and who it waits on', () => {
  test('a run is in flight, and on the Factory by default, while the api says it is running', () => {
    const shown: Array<[string, RunView]> = [
      ['started, nothing filed yet', run(['waiting', 'waiting'], { moving: true })],
      ['a session at work', run(['running (working)', 'waiting'], { moving: true })],
      ['its check still running', run(['verified ✓', 'checking'], { moving: true })],
      ['a step the engine has lost, which `assess` reads as running: the status alone keeps it on the floor', run(['unknown', 'waiting'])],
    ];
    for (const [why, r] of shown) assert.equal(inFlight(r), true, why);
  });
  test('a run the api calls failed or cancelled stays in flight while it still moves', () => {
    const shown: Array<[string, RunView]> = [
      [
        'a check refused while a sibling session still runs, in a fan-out `assess` calls failed once one step is final',
        run(['failed ✗ check (exit 1)', 'running (working)', 'waiting'], { status: 'failed', moving: true, waitingOnYou: ['step-0'] }),
      ],
      [
        'a step failed, and a step waiting only on its sibling is still to be filed',
        run(['failed', 'unverified · done', 'waiting', 'waiting'], { status: 'failed', moving: true }),
      ],
      [
        'called off, a step still running until the stop lands',
        run(['running (working)', 'waiting'], { status: 'cancelled', moving: true, cancelledAt }),
      ],
    ];
    for (const [why, r] of shown) assert.equal(inFlight(r), true, why);
  });
  test('a run is finished, and hidden by default, once it has stopped moving without running', () => {
    const hidden: Array<[string, RunView]> = [
      ['verified, and done on its own word', run(['verified ✓', 'unverified · done'], { status: 'succeeded' })],
      [
        'stopped at a refused check, its follower waiting for ever',
        run(['failed ✗ check (exit 1)', 'waiting'], { status: 'failed', waitingOnYou: ['step-0'] }),
      ],
      [
        'a step signed off blocked, waiting on you',
        run(['succeeded · BLOCKED', 'waiting'], { status: 'failed', waitingOnYou: ['step-0'] }),
      ],
      ['a session that failed', run(['failed', 'waiting'], { status: 'failed' })],
      ['called off, and the stop has landed', run(['stopped', 'waiting'], { status: 'cancelled', cancelledAt })],
    ];
    for (const [why, r] of hidden) assert.equal(inFlight(r), false, why);
  });
  test("no step's word decides it: the run's status and whether it moves do", () => {
    assert.equal(
      inFlight(run(['waiting', 'pending', 'checking', 'needs-human'], { status: 'failed', moving: false })),
      false,
      'live-looking words on a run the api says has stopped moving: not in flight',
    );
    assert.equal(
      inFlight(run(['failed', 'stopped', 'unknown'], { status: 'running', moving: false })),
      true,
      'final-looking words on a run the api says is running: in flight',
    );
  });
  test('a run waiting on runs that may still land is in flight; one waiting on a run that never lands is not, and waits on you — though `assess` calls both running', () => {
    const mayShip = run(['waiting on p'], { moving: true, after: ['p'], waiting: waitingOn(false) });
    assert.deepEqual([inFlight(mayShip), waitsOnYou(mayShip)], [true, false]);
    const never = run(['waiting on p (cancelled)'], { moving: false, after: ['p'], waiting: waitingOn(true) });
    assert.deepEqual([inFlight(never), waitsOnYou(never)], [false, true]);
    assert.equal(
      waitsOnYou(run(['succeeded · BLOCKED', 'waiting'], { status: 'failed', waitingOnYou: ['step-0'] })),
      true,
      'a run with a step waiting on you waits on you',
    );
    assert.equal(waitsOnYou(run(['running (working)'], { moving: true })), false, 'a run nobody waits on does not');
  });
  test("the ending step's own gate is not asked for twice: the to-decide line says it, and `waiting on you` leaves it out", () => {
    const ends = run(['unverified · done', 'awaiting approval'], {
      id: 'ends',
      status: 'failed',
      waitingOnYou: ['ship'],
      waitingOnYouWords: ['approve ship'],
      toDecide: approve('ends', 'ship'),
    });
    assert.equal(waitsOnYou(ends), true, 'the step still waits at its gate');
    assert.deepEqual(onYouOf(ends), [], 'and nothing is left to name: the decision is the whole of it');
    const both = { ...ends, waitingOnYou: ['tokens', 'ship'], waitingOnYouWords: ['tokens', 'approve ship'] };
    assert.deepEqual(onYouOf(both), ['tokens'], "another step waiting on you is still named, beside the ending's own line");
    const ahead = run(['unverified · done'], {
      id: 'ahead',
      status: 'succeeded',
      waitingOnYou: ['implement'],
      waitingOnYouWords: ['implement'],
      toDecide: merge('ahead', 'wf/ahead/implement'),
    });
    assert.deepEqual(onYouOf(ahead), ['implement'], 'a branch nobody merged asks for no step, so nothing is filtered');
  });
  test("where a run stands, in the start form's word: called off, waiting on you — a step, or a run it waits on that never lands — in flight, or finished", () => {
    assert.equal(standingOf(run([], { status: 'cancelled', cancelledAt })), ENDED.cancelled.word);
    assert.equal(
      standingOf(run(['waiting on p (cancelled)'], { after: ['p'], waiting: waitingOn(true) })),
      'waiting',
      'a run that never filed a step, and never will without a person, is not finished, whatever `inFlight` says',
    );
    assert.equal(standingOf(run(['succeeded · BLOCKED'], { status: 'failed', waitingOnYou: ['step-0'] })), 'waiting');
    assert.equal(standingOf(run(['waiting on p'], { moving: true, after: ['p'], waiting: waitingOn(false) })), 'running');
    assert.equal(standingOf(run(['verified ✓'], { status: 'succeeded' })), 'finished');
  });
  test("who a run waits on, on the Runs row, is `wf get runs`'s words where the api gives them — `approve plan` — and the steps by name from an api that gives none, never a throw", () => {
    const gated = run(['awaiting approval', 'waiting'], {
      status: 'failed',
      waitingOnYou: ['step-0'],
      waitingOnYouWords: ['approve step-0'],
    });
    assert.deepEqual(onYouOf(gated), ['approve step-0']);
    const { waitingOnYouWords: _words, ...before } = gated;
    assert.deepEqual(
      onYouOf(before),
      ['step-0'],
      'a list without `waitingOnYouWords` is read as the steps `waitingOnYou` names, not refused',
    );
    assert.deepEqual(onYouOf({ ...before, waitingOnYou: [] }), []);
  });
  test('a run held until runs that may still succeed is in flight; one only a person lifts is not, and waits on you — as a run waiting `--after` runs', () => {
    const gated = { status: 'running' as const, moving: false, waitingOnYou: [] as string[], waiting: null };
    const lifts = run(['awaiting approval', 'waiting'], { ...gated, holdUntil: ['p'], holding: holdingOn(false) });
    assert.deepEqual(
      [inFlight(lifts), waitsOnYou(lifts)],
      [true, false],
      'a step held at its gate, which `assess` calls running with nothing moving and nothing waiting on you, until runs that may ship: in flight',
    );
    const yours = run(['awaiting approval', 'waiting'], { ...gated, holdUntil: ['p'], holding: holdingOn(true) });
    assert.deepEqual(
      [inFlight(yours), waitsOnYou(yours)],
      [false, true],
      'held until a person lifts it: not in flight, and waiting on you',
    );
    assert.equal(
      inFlight({ ...yours, moving: true }),
      true,
      'a step still at work when the hold was written moves, and is in flight whoever lifts the hold',
    );
    const off = run(['awaiting approval', 'waiting'], {
      ...gated,
      status: 'cancelled',
      cancelledAt,
      holdUntil: ['p'],
      holding: holdingOn(true),
    });
    assert.deepEqual([inFlight(off), waitsOnYou(off)], [false, false], 'a run called off waits on nobody, held or not');
    assert.deepEqual(
      [standingOf(lifts), standingOf(yours)],
      ['running', 'waiting'],
      'the start form says where it stands in the same words',
    );
  });
  test('a run in someone’s hand waits on nobody else: in flight while it asks, and on you again once given back', () => {
    const assignee = { at: cancelledAt, forMs: 3_600_000, comesBackAt: null, word: 'ann has it in hand', name: 'ann' };
    const asks = run(['succeeded · BLOCKED', 'waiting'], { status: 'failed', waitingOnYou: ['step-0'] });
    const inHand = { ...asks, assignee };
    assert.deepEqual([inFlight(inHand), waitsOnYou(inHand), standingOf(inHand)], [true, false, 'running']);
    assert.deepEqual([inFlight(asks), waitsOnYou(asks)], [false, true], 'given back, it waits on you');
    const held = run(['awaiting approval', 'waiting'], {
      status: 'running',
      moving: false,
      waitingOnYou: [],
      waiting: null,
      holdUntil: ['p'],
      holding: holdingOn(true),
      assignee,
    });
    assert.deepEqual([inFlight(held), waitsOnYou(held)], [true, false], 'a hold only a person lifts, in hand');
    const done = run(['verified ✓'], { status: 'succeeded', assignee });
    assert.deepEqual([inFlight(done), waitsOnYou(done)], [false, false], 'an assignee keeps no finished run in flight');
  });
});
