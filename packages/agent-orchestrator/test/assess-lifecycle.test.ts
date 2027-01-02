/**
 * What `assess`, `cancelPlan`, `inFlight`, `composeBrief`, `workspacePlan`, `cutName` and `handOffDue` make of a run's steps: the DAG
 * (what a pass files, what waits, what is blocked), what `nemia cancel` stops and whether a run is finished, what a run called off says,
 * what each step is told of the request and the work before it, where each step works and under what name, and which finished steps are
 * handed off. Pure: each row hands them the engine's view of each task and reads what they decide. The same walked on disk, a chain, a
 * diamond and a cancelled run, is told in `lifecycle.test.ts`; the order of a record's steps and a run's id are in
 * `src/record/record.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  assess,
  cancelPlan,
  composeBrief,
  cutName,
  decision,
  feedWords,
  handOffDue,
  inFlight,
  LINE_NAME,
  ranShape,
  retryable,
  retryRefusal as retryRefused,
  stepStatus,
  workspacePlan,
  type RepositoryRun,
  type Run,
  type SpendOf,
  type StepStatus,
  type ListedPhase,
} from '../src/run.ts';
import { PRECEDENCE } from '../src/brief/index.ts';
import { FOLDER_CONTRACT } from '../src/record/places.store.ts';
import { declared } from '../place/memory/place.ts';
import type { Closeout } from '../src/closeout/closeout.ts';
import { admissionOf } from '../src/admission/index.ts';
import { TABLE } from '../src/command/commands.verb.ts';
import { waitsOnPerson } from '../src/retry/index.ts';
import type { StepSpec } from '../src/workflow.ts';
import { aRead, listing, namesFor, phases, run, signedOffOnce, step, STEPS } from './assessed.ts';

/** What `retryRefusal` refuses with, as its words: null where it refuses nothing. */
const retryRefusal = (...args: Parameters<typeof retryRefused>) => retryRefused(...args)?.message ?? null;

const CANCELLED = { cancelledAt: '2026-01-02T00:00:00Z' };
/** The engine's own phase words — `working`, `needs-human` — or the feed's `running`. */
const shown = (m: Record<string, ListedPhase>) => (id: string) => (m[id] ?? ('unknown' as const)) satisfies ListedPhase;
/** How each step signed off, by name. A step not named left no closeout. */
const signedOff = (m: Record<string, Closeout | { error: string }>) => (name: string) => m[name];
const said = (outcome: Closeout['outcome']) =>
  ({
    outcome,
    summary: 'rewrote the parser\nand the three tests that pinned it',
    artifacts: [],
    needs: outcome === 'blocked' ? 'which flag name ships' : undefined,
  }) satisfies Closeout;
const nothingShipped = () => false;
/** `implement` declares a check; `review` waits on it. */
const CHECKED: StepSpec[] = [{ ...step('implement'), check: 'npm test' }, step('review', ['implement'])];
const signedDone = () => ({ outcome: 'done' as const, summary: 's', artifacts: [], needs: undefined });
/** Every task here was filed asking for a closeout — which is what the runner does. */
const asked = () => true;
/** `implement` filed and settled as the phases say; its check filed under `checkId`, if given. */
const withCheck = (checkId: string | null, extra: Partial<RepositoryRun> = {}) =>
  run(
    {},
    {
      steps: { implement: { taskId: 't1', ...(checkId ? { check: { taskId: checkId } } : {}) }, review: { taskId: null } },
      ...extra,
    },
  );
/**
 * What the engine measured of each task's sessions, by id — dollars on its ended attempts — and the tasks its harness ended at their
 * budget.
 */
const spends = (usd: Record<string, number>, budgetEnded: string[] = []) =>
  ((id) =>
    id in usd || budgetEnded.includes(id)
      ? { usd: usd[id] ?? 0, measured: id in usd ? 1 : 0, unmeasured: id in usd ? 0 : 1, budgetEnded: budgetEnded.includes(id) }
      : undefined) satisfies SpendOf;
const deniedSpend = (denied: Record<string, string[]>) =>
  ((id) => (id in denied ? { usd: 0, measured: 0, unmeasured: 0, budgetEnded: false, denied: denied[id] } : undefined)) satisfies SpendOf;
/** implement signed off blocked, and review never filed: a failed run with nothing in flight that waits on a person. */
const blockedRun = (rest: Partial<RepositoryRun> = {}) => run({ implement: 't1', review: null }, rest);
const BLOCKED_SAID = signedOff({ implement: said('blocked') });
/** `step`'s brief in `r`, told the test place's words for reading the work (`say`). */
const placed = (s: StepSpec, r: Run, steps: readonly StepSpec[]) =>
  composeBrief(
    s,
    r,
    steps,
    ...([undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const),
    {
      say: declared.say,
    },
  );

describe('assess of the DAG: what a pass files, what it blocks, and how the run stands', () => {
  test('a fresh run files only the step with nothing in front of it', () => {
    const a = assess(aRead(STEPS, run({ implement: null, review: null }), { phaseOf: phases({}) }));
    assert.deepEqual(a.ready, ['implement']);
    assert.equal(a.status, 'running');
  });
  test('the next step waits while the first one runs', () => {
    const a = assess(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'running' }) }));
    assert.deepEqual(a.ready, []);
    assert.equal(a.status, 'running');
  });
  test('the next step is filed when the first SUCCEEDS — not merely when it ends', () => {
    const a = assess(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'succeeded' }) }));
    assert.deepEqual(a.ready, ['review']);
  });
  test('a failed step blocks what waits on it, and says so rather than hanging', () => {
    const a = assess(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'failed' }) }));
    assert.deepEqual(a.ready, []);
    assert.deepEqual(a.unreachable, ['review']);
    assert.equal(a.status, 'failed');
  });
  test('a stopped step blocks too — an operator stop is final, not a pause', () => {
    const a = assess(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'stopped' }) }));
    assert.deepEqual(a.unreachable, ['review']);
    assert.equal(a.status, 'failed');
  });
  test('a step whose task the engine has no record of is lost: it stops what follows, the run reads failed, and only a fresh try is the way on', () => {
    const r = run({ implement: 't1', review: null });
    const a = assess(aRead(STEPS, r, { phaseOf: phases({}) }));
    assert.equal(
      stepStatus(STEPS[0], r, phases({}), () => undefined, asked, STEPS),
      'lost',
    );
    assert.deepEqual(a.unreachable, ['review']);
    assert.equal(a.status, 'failed');
    assert.deepEqual(retryable(STEPS[0], r, phases({}), () => undefined, asked, STEPS).modes, ['fresh']);
    const row = listing({ steps: STEPS, run: r, phaseOf: shown({}), closeoutOf: () => undefined, askedCloseout: asked }).steps[0];
    assert.equal(row.message, 'lost');
    assert.equal(row.reason, 'Failed');
    assert.equal(row.phase, 'failed');
    namesFor('the lost step', row.note, 't1');
    const refused = retryRefusal(STEPS, r, 'implement', { mode: 'continue' }, phases({}), () => undefined, asked);
    namesFor('a try of a lost step that continues its session', refused, '--fresh');
    assert.equal(
      retryRefusal(STEPS, r, 'implement', { mode: 'fresh' }, phases({}), () => undefined, asked),
      null,
    );
  });
  test('a lost step over its cap carries a raise, and a fresh try without --budget is refused', () => {
    const capped = [{ ...step('implement'), budget: 1 }, step('review', ['implement'])];
    const r = run({ implement: 't1', review: null });
    const over: SpendOf = (id) => (id === 't1' ? { usd: 2, measured: 1, unmeasured: 0, budgetEnded: false } : undefined);
    const tried = retryable(
      capped[0],
      r,
      phases({}),
      () => undefined,
      asked,
      capped,
      () => false,
      over,
    );
    assert.deepEqual([tried.status, tried.modes], ['over budget', ['fresh']]);
    assert.ok(tried.raise, 'a lost step over its cap is offered a raise');
    const refused = retryRefusal(
      capped,
      r,
      'implement',
      { mode: 'fresh' },
      phases({}),
      () => undefined,
      asked,
      () => undefined,
      [],
      () => false,
      over,
    );
    namesFor('a fresh try of a lost step over its cap', refused, '--budget');
  });
  test('a run is finished when every step has succeeded', () => {
    const a = assess(aRead(STEPS, run({ implement: 't1', review: 't2' }), { phaseOf: phases({ t1: 'succeeded', t2: 'succeeded' }) }));
    assert.deepEqual(a.ready, []);
    assert.equal(a.status, 'succeeded');
  });
  test('independent steps are filed together — this is a DAG, not a queue', () => {
    const fan = [step('a'), step('b'), step('merge', ['a', 'b'])];
    const first = assess(aRead(fan, run({ a: null, b: null, merge: null }), { phaseOf: phases({}) }));
    assert.deepEqual(first.ready.sort(), ['a', 'b']);

    const half = assess(aRead(fan, run({ a: 't1', b: 't2', merge: null }), { phaseOf: phases({ t1: 'succeeded', t2: 'running' }) }));
    assert.deepEqual(half.ready, [], 'merge waits for BOTH');

    const done = assess(aRead(fan, run({ a: 't1', b: 't2', merge: null }), { phaseOf: phases({ t1: 'succeeded', t2: 'succeeded' }) }));
    assert.deepEqual(done.ready, ['merge']);
  });
  test('assessing twice in a row says the same thing — it is level-triggered', () => {
    const r = run({ implement: 't1', review: null });
    const p = phases({ t1: 'succeeded' });
    assert.deepEqual(assess(aRead(STEPS, r, { phaseOf: p })), assess(aRead(STEPS, r, { phaseOf: p })));
  });
  test('a cancelled run files nothing, however ready the next step looked', () => {
    const live = run({ implement: 't1', review: null });
    assert.deepEqual(
      assess(aRead(STEPS, live, { phaseOf: phases({ t1: 'succeeded' }) })).ready,
      ['review'],
      'without the cancel mark this assessment files review, and the next tick would start a step of a run somebody just stopped',
    );

    const a = assess(aRead(STEPS, run({ implement: 't1', review: null }, CANCELLED), { phaseOf: phases({ t1: 'succeeded' }) }));
    assert.deepEqual(a.ready, []);
    assert.equal(a.status, 'cancelled');
  });
  test('cancelled is a fact about the run, not a verdict on its steps', () => {
    const a = assess(
      aRead(STEPS, run({ implement: 't1', review: 't2' }, CANCELLED), { phaseOf: phases({ t1: 'succeeded', t2: 'succeeded' }) }),
    );
    assert.deepEqual(a.unreachable, [], 'nothing is blocked: no step failed, the run was called off');
    assert.equal(a.status, 'cancelled', 'a run whose steps all succeeded before the cancel is still cancelled, not succeeded');
  });
});

describe('cancelPlan and inFlight: what `nemia cancel` stops, and whether a run is finished', () => {
  test('cancelling stops what is in flight — both a running step and one still queued', () => {
    const queued = cancelPlan(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'pending' }) }));
    assert.deepEqual(
      queued,
      { kind: 'cancel', stop: [{ name: 'implement', taskId: 't1' }] },
      'a filed task would be STARTED by the next tick, so it counts as in flight',
    );

    const working = cancelPlan(
      aRead(STEPS, run({ implement: 't1', review: 't2' }), { phaseOf: phases({ t1: 'succeeded', t2: 'running' }) }),
    );
    assert.deepEqual(working, { kind: 'cancel', stop: [{ name: 'review', taskId: 't2' }] }, 'the step that has ended is not asked to stop');
  });
  test('a fan-out with two live siblings stops both', () => {
    const fan = [step('a'), step('b'), step('merge', ['a', 'b'])];
    const plan = cancelPlan(aRead(fan, run({ a: 't1', b: 't2', merge: null }), { phaseOf: phases({ t1: 'running', t2: 'pending' }) }));
    assert.deepEqual(plan, {
      kind: 'cancel',
      stop: [
        { name: 'a', taskId: 't1' },
        { name: 'b', taskId: 't2' },
      ],
    });
  });
  test('a run idle at its join is called off though another branch of it failed, naming the parts still going', () => {
    const part = (name: string, state: 'inFlight' | 'finished') =>
      ({ part: name, run: `r-${name}`, standing: { kind: 'waiting', on: 'running' }, state }) as const;
    const split = { ...step('ship'), kind: 'workflow', workflow: 'deliver', forEach: 'plan.parts' } as const;
    const joining = [step('side'), split, { ...step('gather', ['ship']), kind: 'join' } as const];
    const over = { part: 'two', run: 'r-two', standing: { kind: 'released', by: 'succeeded' }, state: 'finished' } as const;
    const r = run(
      {},
      {
        steps: {
          side: { taskId: 't1' },
          ship: {
            taskId: null,
            sent: { runs: ['one', 'two'].map((name) => ({ part: name, run: `r-${name}`, at: '2026-09-13T10:00:00.000Z' })) },
          },
          gather: { taskId: null, join: { split: 'ship', since: '2026-09-13T10:00:00.000Z', parts: [part('one', 'inFlight'), over] } },
        },
      },
    );
    assert.deepEqual(cancelPlan(aRead(joining, r, { phaseOf: phases({ t1: 'failed' }) })), { kind: 'cancel', stop: [], parts: ['r-one'] });
  });
  test('a sibling still working is stopped even though the run has already failed', () => {
    const fan = [step('a'), step('b'), step('merge', ['a', 'b'])];
    const r = run({ a: 't1', b: 't2', merge: null });
    const p = phases({ t1: 'failed', t2: 'running' });
    assert.equal(assess(aRead(fan, r, { phaseOf: p })).status, 'failed');
    assert.deepEqual(
      cancelPlan(aRead(fan, r, { phaseOf: p })),
      { kind: 'cancel', stop: [{ name: 'b', taskId: 't2' }] },
      'the run failed the moment a failed, but b is a session still burning, and stopping it is what the person cancelling came for',
    );
  });
  test('cancelling a run with nothing in flight is normal, and still cancels it', () => {
    const plan = cancelPlan(aRead(STEPS, run({ implement: null, review: null }), { phaseOf: phases({}) }));
    assert.deepEqual(
      plan,
      { kind: 'cancel', stop: [] },
      'filed but never ticked: no task to stop, and marking it is the whole point, or the next tick starts the first step',
    );
  });
  test('cancelling a finished run is not an error, and does not relabel it', () => {
    const done = cancelPlan(
      aRead(STEPS, run({ implement: 't1', review: 't2' }), { phaseOf: phases({ t1: 'succeeded', t2: 'succeeded' }) }),
    );
    assert.deepEqual(
      done,
      { kind: 'finished', status: 'succeeded' },
      'stamping a succeeded run cancelled would make nemia get runs lie about work that landed: it is already succeeded, and nothing is written',
    );

    const gone = cancelPlan(aRead(STEPS, run({ implement: 't1', review: null }), { phaseOf: phases({ t1: 'failed' }) }));
    assert.deepEqual(gone, { kind: 'finished', status: 'failed' });
  });
  test('a failed run with a step still READY is cancelled, not called finished', () => {
    const fan = [step('a'), step('b'), step('c', ['b'])];
    const r = run({ a: 't1', b: 't2', c: null });
    const p = phases({ t1: 'failed', t2: 'succeeded' });

    const a = assess(aRead(fan, r, { phaseOf: p }));
    assert.equal(a.status, 'failed');
    assert.deepEqual(a.ready, ['c'], 'the run is failed AND has work it would file');

    assert.deepEqual(
      cancelPlan(aRead(fan, r, { phaseOf: p })),
      { kind: 'cancel', stop: [] },
      'failed is not stopped moving: c waits only on b, which succeeded; called finished, no mark is written and the next tick files c',
    );
    assert.deepEqual(
      assess(aRead(fan, { ...r, cancelledAt: '2026-01-02T00:00:00Z' }, { phaseOf: p })).ready,
      [],
      'and once marked, that step is never filed',
    );
  });
  test('cancelling a cancelled run says who got there first, rather than re-stamping it', () => {
    const plan = cancelPlan(aRead(STEPS, run({ implement: 't1', review: null }, CANCELLED), { phaseOf: phases({ t1: 'stopped' }) }));
    assert.deepEqual(plan, { kind: 'already-cancelled', at: CANCELLED.cancelledAt, stop: [] });
  });
  test('cancelling twice still stops what is still in flight — it is level-triggered', () => {
    const plan = cancelPlan(aRead(STEPS, run({ implement: 't1', review: null }, CANCELLED), { phaseOf: phases({ t1: 'running' }) }));
    assert.deepEqual(
      plan,
      { kind: 'already-cancelled', at: CANCELLED.cancelledAt, stop: [{ name: 'implement', taskId: 't1' }] },
      'the engine stops a task on its next tick, so a second nemia cancel finds it running: asking again is how a person fixes one that slipped',
    );
  });
  test('a step the engine cannot find is not reported as stopped', () => {
    assert.deepEqual(
      inFlight(run({ implement: 't1' }), phases({})),
      [],
      'an unknown task was filed and cannot be looked up: claiming to have stopped it would be a line nobody can check',
    );
  });
  test('REFUSED to be finished: a run whose step signed off blocked waits on a person, so `nemia cancel` calls it off', () => {
    const p = phases({ t1: 'succeeded' });
    const blocked = (name: string) => (name === 'implement' ? said('blocked') : undefined);
    assert.equal(assess(aRead(STEPS, blockedRun(), { phaseOf: p, signedOff: blocked, asked })).status, 'waiting');
    assert.deepEqual(
      listing({ steps: STEPS, run: blockedRun(), phaseOf: shown({ t1: 'succeeded' }), closeoutOf: BLOCKED_SAID, askedCloseout: asked })
        .waitingOnYou,
      ['implement'],
    );
    assert.deepEqual(
      cancelPlan(aRead(STEPS, blockedRun(), { phaseOf: p, signedOff: blocked, asked })),
      { kind: 'cancel', stop: [] },
      'nothing is in flight, but the blocked step is asked of a person: calling the run off is how they set it aside and keep its record',
    );
  });
  test('REFUSED to be finished: a run waiting on a person in any status `nemia get runs` says so of — unsigned, budget exhausted, denied, an unreadable closeout — is called off by `nemia cancel`', () => {
    const DENYING: StepSpec[] = [{ ...step('implement'), denials: 'fail' }, step('review', ['implement'])];
    const cases: Array<[string, StepSpec[], RepositoryRun, ReturnType<typeof signedOff>, SpendOf, StepStatus]> = [
      ['unsigned, its nudge spent', STEPS, signedOffOnce(blockedRun()) as RepositoryRun, signedOff({}), () => undefined, 'unsigned'],
      ['cut off at its budget', STEPS, blockedRun(), signedOff({ implement: said('done') }), spends({}, ['t1']), 'budget exhausted'],
      ['denied a call', DENYING, blockedRun(), signedOff({ implement: said('done') }), deniedSpend({ t1: ['Bash(x)'] }), 'denied'],
      [
        'a closeout that does not read, nudge spent',
        STEPS,
        signedOffOnce(blockedRun()) as RepositoryRun,
        signedOff({ implement: { error: 'outcome: not done or blocked' } }),
        () => undefined,
        'unsigned',
      ],
    ];
    for (const [why, steps, r, closeouts, spendOf, status] of cases) {
      const readable = (name: string) => {
        const c = closeouts(name);
        return c && !('error' in c) ? c : undefined;
      };
      const p = phases({ t1: 'succeeded' });
      assert.equal(stepStatus(steps[0], r, p, readable, asked, steps, spendOf), status, why);
      assert.deepEqual(
        listing({ steps, run: r, phaseOf: shown({ t1: 'succeeded' }), closeoutOf: closeouts, askedCloseout: asked, spendOf }).waitingOnYou,
        ['implement'],
        why,
      );
      assert.deepEqual(
        cancelPlan(
          aRead(steps, r, { phaseOf: p, signedOff: readable, asked, verdictOf: () => undefined, asks: [], roundAsks: [], spendOf }),
        ),
        { kind: 'cancel', stop: [] },
        `${why}: cancelPlan reads the closeout as the run's reader hands it, only a well-formed one`,
      );
    }
  });
  test('a stopped step holds its run but waits on no one for admission: Nemia retries an unsigned step and a failed check unasked, and `nemia cancel` calls the run off', () => {
    const cases: Array<[StepStatus, StepSpec[], RepositoryRun, Parameters<typeof phases>[0], (name: string) => Closeout | undefined]> = [
      ['unsigned', STEPS, signedOffOnce(blockedRun()) as RepositoryRun, { t1: 'succeeded' }, () => undefined],
      ['failed (check)', CHECKED, withCheck('c1'), { t1: 'succeeded', c1: 'failed' }, signedDone],
    ];
    for (const [status, steps, r, ended, closeoutOf] of cases) {
      const p = phases(ended);
      assert.equal(stepStatus(steps[0], r, p, closeoutOf, asked, steps), status);
      const waitOf = (_: string, name: string) =>
        waitsOnPerson(
          retryable(
            steps.find((s) => s.name === name)!,
            r,
            p,
            closeoutOf,
            asked,
            steps,
          ),
        );
      const admitted = (command: string) => admissionOf({ tool: 'Bash', input: { command }, cwd: '/' }, TABLE, waitOf);
      assert.equal(admitted('nemia retry r implement'), undefined, `${status}: a try of a stopped step is Nemia's to give`);
      assert.ok(admitted('nemia retry r implement --budget 5'), `${status}: a budget is the person's`);
      assert.deepEqual(
        cancelPlan(aRead(steps, r, { phaseOf: p, signedOff: closeoutOf, asked })),
        { kind: 'cancel', stop: [] },
        `${status}: the run is not finished`,
      );
      const closeouts = (name: string) => (name === 'implement' ? closeoutOf(name) : undefined);
      assert.deepEqual(
        listing({ steps, run: r, phaseOf: shown(ended), closeoutOf: closeouts, askedCloseout: asked }).waitingOnYou,
        ['implement'],
        `${status}: nemia get runs says it waits on you`,
      );
    }
  });
});

describe('what a run called off says: `nemia get runs`, `nemia decide` and the feed', () => {
  test('a blocked run called off waits on no one in `nemia get runs`, `nemia decide` or the feed, and its steps say what they said', () => {
    const p = phases({ t1: 'succeeded' });
    const listed = (r: RepositoryRun) =>
      listing({ steps: STEPS, run: r, phaseOf: shown({ t1: 'succeeded' }), closeoutOf: BLOCKED_SAID, askedCloseout: asked });
    const called = blockedRun(CANCELLED);
    const l = listed(called);
    assert.deepEqual(l.waitingOnYou, []);
    assert.deepEqual(l.steps, listed(blockedRun()).steps, "the steps' words stand as they were");
    assert.deepEqual(decision(aRead(STEPS, called, { phaseOf: p, signedOff: () => said('blocked'), asked }), nothingShipped), {
      kind: 'cancelled',
      at: CANCELLED.cancelledAt,
    });
    const words = feedWords(l, called, assess(aRead(STEPS, called, { phaseOf: p, signedOff: () => said('blocked'), asked })));
    assert.deepEqual([words.run.word, words.run.note], ['cancelled', undefined], 'no `waiting on you:` note');
    assert.ok(
      feedWords(
        listed(blockedRun()),
        blockedRun(),
        assess(aRead(STEPS, blockedRun(), { phaseOf: p, signedOff: () => said('blocked'), asked })),
      ).run.note,
    );
  });
});

describe('composeBrief: what a step is told of the request, the work before it and its workspace', () => {
  test('a step is told its own prose and the original request', () => {
    const brief = composeBrief(step('implement'), run({ implement: null }), STEPS);
    assert.match(brief, /do implement/);
    assert.match(brief, /add a flag/, 'the spec travels to every step');
  });
  test('a later step is pointed at the workspace and the base ref, not at a transcript', () => {
    const brief = placed(step('review', ['implement']), run({ implement: 't1', review: null }), STEPS);
    assert.match(brief, /against the commit abc123 of the test place/, "it is told how to see what changed, in its place's words");
    assert.match(brief, /implement/, 'and who was here before it');
    assert.match(brief, /not an account of it/, 'and that it is judging the change, not a claim');
  });
  test('the first step is told nothing about a workspace nobody has touched', () => {
    const brief = composeBrief(step('implement'), run({ implement: null, review: null }), STEPS);
    assert.doesNotMatch(brief, /Where to look/);
  });
  test('a resumed step is told only its own prose — it already has the context', () => {
    const respond: StepSpec = {
      name: 'respond',
      kind: 'step' as const,
      after: ['implement'],
      body: 'answer the review',
      resume: 'implement',
    };
    const brief = composeBrief(respond, run({ implement: 't1', respond: null }), [step('implement'), respond]);
    assert.ok(brief.startsWith(`${PRECEDENCE}\n\nanswer the review`), brief);
    assert.doesNotMatch(brief, /What was asked for/, 'it was there when the request came in');
    assert.doesNotMatch(brief, /Where to look/, 'it has been looking at this workspace all along');
    assert.match(
      brief,
      /When you are finished/,
      'every brief carries the closeout contract, resumed or not: it is how the run learns the step is finished',
    );
  });
  test("a fan-in step is told it is holding merged work, and the conflicts its place's merge left, with the place's words for seeing them", () => {
    const merge: StepSpec = { name: 'integrate', kind: 'step' as const, after: ['a', 'b'], body: 'combine them' };
    const steps = [step('a'), step('b'), merge];
    const r = run({ a: 't1', b: 't2', integrate: null });
    const told = (conflicts: string[]) =>
      composeBrief(
        merge,
        r,
        steps,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        {
          conflicts,
          say: 'SAY-CONFLICTS shows them.',
        },
      );
    const brief = told(['src/a.ts', 'src/b.ts']);
    assert.match(brief, /work of a and b has been merged/);
    assert.match(
      brief,
      /The merge left conflicts, and they are yours to resolve — that is what a step waiting on several others is for:\n\n- src\/a\.ts\n- src\/b\.ts\n\nSAY-CONFLICTS shows them\./,
    );
    for (const clean of [told([]), composeBrief(merge, r, steps)]) {
      assert.match(clean, /work of a and b has been merged/);
      assert.doesNotMatch(clean, /conflict/i, 'a merge that left none is told of none');
    }
  });
  test("a folder run is briefed on folders, never on git: a chain continues its parent's folder, a fork and a fan-in are told where the steps before them worked, and a new session is told what it left is still here", () => {
    const f = (name: string, after: string[] = [], rest: Partial<StepSpec> = {}) =>
      ({
        ...step(name, after),
        place: 'folder',
        ...rest,
      }) satisfies StepSpec;
    const write = f('write');
    const review = f('review', ['write']);
    const a = f('a', ['write']);
    const b = f('b', ['write']);
    const join = f('join', ['a', 'b']);
    const loopTarget = f('draft');
    const looper = f('critic', ['draft'], { loop: 'draft' });
    const folder = (steps: Record<string, string | null>) =>
      ({
        id: 'n-1',
        place: { kind: 'folder' },
        workspace: '/store/runs/n-1/work',
        brief: 'a note on tides',
        workflowDir: '/wf',
        createdAt: '2026-01-01T00:00:00Z',
        steps: Object.fromEntries(
          Object.entries(steps).map(([k, v]) => [k, { taskId: v, ...(v ? { workspace: `/store/runs/n-1/work/${k}` } : {}) }]),
        ),
      }) satisfies Run;
    const briefs = [
      composeBrief(write, folder({ write: null, review: null }), [write, review], undefined, '/store/runs/n-1/artifacts/write'),
      composeBrief(review, folder({ write: 't1', review: null }), [write, review], undefined, '/store/runs/n-1/artifacts/review'),
      composeBrief(a, folder({ write: 't1', a: null, b: null, join: null }), [write, a, b, join], undefined, '/store/runs/n-1/artifacts/a'),
      composeBrief(
        join,
        folder({ write: 't1', a: 't2', b: 't3', join: null }),
        [write, a, b, join],
        undefined,
        '/store/runs/n-1/artifacts/join',
      ),
      composeBrief(write, folder({ write: 't1', review: null }), [write, review], undefined, '/store/runs/n-1/artifacts/write', undefined, {
        try: 2,
        by: 'ask',
        mode: 'fresh',
        resumed: false,
        status: 'blocked',
      }),
      composeBrief(
        loopTarget,
        folder({ draft: 't1', critic: 't2' }),
        [loopTarget, looper],
        undefined,
        '/store/runs/n-1/artifacts/draft',
        undefined,
        undefined,
        { loop: 'critic', round: 2, rounds: 3, by: 'again', resumed: false },
      ),
    ];
    for (const brief of briefs) assert.doesNotMatch(brief, /\bgit\b|branch|commit|worktree|repositor/i, brief);
    const told = composeBrief(
      write,
      folder({ write: null, review: null }),
      [write, review],
      undefined,
      '/store/runs/n-1/artifacts/write',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { contract: FOLDER_CONTRACT },
    );
    assert.match(told, /\n## Your workspace\n\nThis step works in a folder the run made for it/);
    assert.doesNotMatch(told, /\bgit\b|branch|commit|worktree|repositor/i, told);
    assert.doesNotMatch(briefs[0], /Your workspace/, 'a brief composed with no place says none');
    assert.match(briefs[1], /This folder has already been worked in by: write\. Their work is on disk here\./);
    assert.match(
      briefs[2],
      /The steps before you worked in folders of their own, which this one is not\. What each left has been copied into this folder:\n\n- write: `given\/from\/write`/,
    );
    assert.match(briefs[3], /- a: `given\/from\/a`\n- b: `given\/from\/b`/);
    assert.doesNotMatch(briefs[3], /merged/);
    assert.match(briefs[4], /An earlier one worked on this step in this folder, and what it left is still here\./);
    assert.match(briefs[5], /your last one could not be continued\. What it left is in this folder\./);
    for (const brief of briefs) {
      assert.match(
        brief,
        /leave it in this\nfolder, and name it in `artifacts` by its path from the folder/,
        'one way to hand a file over, and it is inside the fence',
      );
      assert.match(brief, /the run\ncopies each such file out and keeps it, before it checks your work\./);
      assert.match(brief, /Write nowhere else\./);
      assert.doesNotMatch(
        brief,
        /\/store\/runs\/n-1\/artifacts\//,
        'the directory the run keeps is outside the fence, and a folder step is a job fenced to its folder: it is not named',
      );
      assert.doesNotMatch(brief, /by absolute path/);
      assert.doesNotMatch(
        brief,
        /\/store\//,
        "no path under the store is named to a fenced session, parents' folders and inputs included: it would be denied each with no prompt",
      );
    }

    const continued = (r: Run, from: string, to: string) =>
      ({
        ...r,
        steps: { ...r.steps, [to]: { ...r.steps[to], workspace: r.steps[from].workspace } },
      }) satisfies Run;
    const again = [
      composeBrief(
        write,
        continued(folder({ write: 't1', review: 't2' }), 'write', 'review'),
        [write, review],
        undefined,
        '/store/runs/n-1/artifacts/write',
        undefined,
        { try: 2, by: 'ask', mode: 'fresh', resumed: false, status: 'blocked' },
      ),
      composeBrief(
        loopTarget,
        continued(folder({ draft: 't1', critic: 't2' }), 'draft', 'critic'),
        [loopTarget, looper],
        undefined,
        '/store/runs/n-1/artifacts/draft',
        undefined,
        undefined,
        { loop: 'critic', round: 2, rounds: 3, by: 'again', resumed: false },
      ),
    ];
    assert.match(
      again[0],
      /This folder has already been worked in by: review\. Their work is on disk here\./,
      "a root tried again after review ran works in its folder, review's being write's, and is told the later step worked here",
    );
    assert.match(
      again[1],
      /This folder has already been worked in by: critic\. Their work is on disk here\./,
      "a loop's target in its next round, critic's folder being draft's, is told the same",
    );
    for (const brief of again)
      assert.doesNotMatch(
        brief,
        /which this one is not|copied into this folder/,
        `never that its folder is not theirs, which would tell the writer to leave its own note alone:\n${brief}`,
      );
    const side = composeBrief(
      a,
      folder({ write: 't1', a: 't2', b: 't3', join: null }),
      [write, a, b, join],
      undefined,
      '/store/runs/n-1/artifacts/a',
      undefined,
      { try: 2, by: 'ask', mode: 'fresh', resumed: false, status: 'blocked' },
    );
    assert.match(
      side,
      /The steps before you worked in folders of their own, which this one is not\. What each left has been copied into this folder:\n\n- write: `given\/from\/write`\n\n/,
      "a fork's side tried again, beside a sibling in a folder of its own and the parent it did not continue, is told of the parent's copy",
    );
    assert.doesNotMatch(side, /already been worked in/, 'here is its own folder, and the rest are not');

    const cards = { ...step('cards', ['write']), kind: 'card' as const, forEach: 'write.cards' };
    const beside = composeBrief(
      review,
      folder({ write: 't1', review: null, cards: null }),
      [write, review, cards],
      undefined,
      '/store/runs/n-1/artifacts/review',
    );
    assert.match(beside, /This folder has already been worked in by: write\./, 'beside a card node, a step continues the folder before it');
    assert.doesNotMatch(beside, /given\/from/, 'and is told of no copy, since none was made');

    const solo = f('solo');
    const alone = composeBrief(solo, folder({ write: 't1', solo: null }), [write, solo], undefined, '/store/runs/n-1/artifacts/solo');
    assert.doesNotMatch(
      alone,
      /worked in|given\/from|Judge what is there/,
      `a folder step that declares no after is given nothing, whatever else has run: no folder no make copied, no work to judge:\n${alone}`,
    );

    const withInputs = composeBrief(
      review,
      { ...folder({ write: 't1', review: null }), inputs: ['mock.png'] },
      [write, review],
      undefined,
      '/store/runs/n-1/artifacts/review',
      undefined,
      undefined,
      undefined,
      undefined,
      '/store/runs/n-1/inputs',
    );
    assert.match(
      withInputs,
      /\n## Files given with it\n\n[^\n]*: `mock\.png`, a picture\. They are copied into `given\/inputs` in this folder\./,
      'the inputs a person gave the run sit outside the fence too: the line names the copy in this folder',
    );
    assert.doesNotMatch(withInputs, /\/store\//, "the run's own inputs directory is outside the fence: it is not named");

    assert.match(
      composeBrief(
        join,
        run({ write: 't1', a: 't2', b: 't3', join: null }),
        [write, a, b, join].map((s) => ({ ...s, workspace: undefined })),
      ),
      /has been merged into this branch/,
      "the same shapes on a repository run still say git's words: the folder's are said only on a folder run",
    );
  });
});

describe('workspacePlan: where each step works', () => {
  test('a sequential chain stays in one workspace — the line of work continues', () => {
    const chain = [step('implement'), step('review', ['implement']), step('respond', ['review'])];
    assert.deepEqual(workspacePlan(chain, chain[0]), { kind: 'fork', from: null });
    assert.deepEqual(workspacePlan(chain, chain[1]), { kind: 'inherit', from: 'implement' });
    assert.deepEqual(workspacePlan(chain, chain[2]), { kind: 'inherit', from: 'review' });
  });
  test('SIBLINGS FORK — two concurrent steps never share a directory', () => {
    const fan = [step('split'), step('a', ['split']), step('b', ['split']), step('c', ['split'])];
    for (const name of ['a', 'b', 'c']) {
      assert.deepEqual(
        workspacePlan(
          fan,
          fan.find((s) => s.name === name)!,
        ),
        { kind: 'fork', from: 'split' },
        'N agents never edit one worktree at the same time',
      );
    }
  });
  test('a fan-in MERGES its predecessors — `after: a, b` means "and give me both"', () => {
    const fan = [step('a'), step('b'), step('c'), step('merge', ['a', 'b', 'c'])];
    assert.deepEqual(workspacePlan(fan, fan[3]), { kind: 'merge', from: 'a', also: ['b', 'c'] });
  });
  test('the merge base is deterministic, whatever order `after` was written in', () => {
    const one = workspacePlan([step('x', ['b', 'a'])], step('x', ['b', 'a']));
    const two = workspacePlan([step('x', ['a', 'b'])], step('x', ['a', 'b']));
    assert.deepEqual(one, two);
  });
  test('several roots each fork from the base — a run may start wide', () => {
    const wide = [step('a'), step('b')];
    assert.deepEqual(workspacePlan(wide, wide[0]), { kind: 'fork', from: null });
    assert.deepEqual(workspacePlan(wide, wide[1]), { kind: 'fork', from: null });
  });
});

describe('a step after a command: where it works once the command ran', () => {
  const command = (name: string, after: string[]) => ({ ...step(name, after), kind: 'command' as const, run: 'true' });
  const planned = (steps: StepSpec[], name: string) => {
    const s = steps.find((x) => x.name === name);
    assert.ok(s);
    const at = { taskId: 't', workspace: '/wt/run', branch: 'wf/r-1/run' };
    const ran = steps.filter((x) => x.name !== name && x.kind !== 'card');
    const shaped = ranShape({ steps: Object.fromEntries(ran.map((x) => [x.name, at])) }, steps, s);
    return workspacePlan(shaped.steps, shaped.step, shaped.shared);
  };
  const one = step('one');
  const left = command('left', ['one']);
  const right = command('right', ['one']);
  test('the only step after a lone command continues where the command ran', () => {
    assert.deepEqual(planned([one, left, step('a', ['left'])], 'a'), { kind: 'inherit', from: 'left' });
  });
  test('the step after each of two commands that follow one step forks from its own command', () => {
    const steps = [one, left, right, step('a', ['left']), step('b', ['right'])];
    assert.deepEqual(planned(steps, 'a'), { kind: 'fork', from: 'left' });
    assert.deepEqual(planned(steps, 'b'), { kind: 'fork', from: 'right' });
  });
  test('so it does where the other command follows the step through a wait node or a card', () => {
    for (const kind of ['wait', 'card'] as const) {
      const between: StepSpec = { ...step('between', ['one']), kind };
      const steps = [one, left, between, command('right', ['between']), step('a', ['left']), step('b', ['right'])];
      assert.deepEqual([planned(steps, 'a').kind, planned(steps, 'b').kind], ['fork', 'fork'], kind);
    }
  });
  test('so it does where a wait node stands between each command and its step', () => {
    const waits = (name: string, after: string) => ({ ...step(name, [after]), kind: 'wait' as const });
    const steps = [one, left, right, waits('w1', 'left'), waits('w2', 'right'), step('a', ['w1']), step('b', ['w2'])];
    assert.deepEqual(planned(steps, 'a'), { kind: 'fork', from: 'w1' });
    assert.deepEqual(planned(steps, 'b'), { kind: 'fork', from: 'w2' });
    const alone = [one, left, waits('w1', 'left'), step('a', ['w1'])];
    assert.deepEqual(planned(alone, 'a'), { kind: 'inherit', from: 'w1' });
  });
  test('of a session that continues the first step and one after a command behind a card, the second forks', () => {
    for (const kind of ['step', 'wait'] as const) {
      const before: StepSpec[] = kind === 'step' ? [] : [{ ...step('ready', ['one']), kind }];
      const work = step('work', [kind === 'step' ? 'one' : 'ready']);
      const card: StepSpec = { ...step('c', ['one']), kind: 'card' };
      const steps = [one, ...before, work, card, command('cmd', ['c']), step('next', ['cmd'])];
      assert.deepEqual([planned(steps, 'work').kind, planned(steps, 'next')], ['inherit', { kind: 'fork', from: 'cmd' }], kind);
    }
  });
  test('a session beside the command that is cut a worktree of its own leaves the line to the step after the command', () => {
    assert.deepEqual(planned([one, left, step('other', ['one']), step('a', ['left'])], 'a'), { kind: 'inherit', from: 'left' });
  });
  test('a command before the step, after it, or on another route of one condition never runs beside it', () => {
    const chain = [one, left, command('right', ['left']), step('a', ['right']), command('last', ['one', 'a'])];
    assert.deepEqual(planned(chain, 'a'), { kind: 'inherit', from: 'right' });
    const pick: StepSpec = { ...step('pick', ['one']), kind: 'condition', routes: { l: ['left'], r: ['right'] } };
    const routed = [one, pick, command('left', ['pick']), command('right', ['pick']), step('a', ['left'])];
    assert.deepEqual(planned(routed, 'a'), { kind: 'inherit', from: 'left' });
  });
});

describe('cutName: the name a cut is made under', () => {
  test("a run's line of work is cut under the run's own name, not the step's that cut it", () => {
    const chain = [step('implement'), step('review', ['implement']), step('respond', ['review'])];
    assert.equal(cutName(chain, chain[0]), LINE_NAME, 'one worktree and one branch per card: `wf/<run>/run`, the card and no step');
    assert.equal(LINE_NAME, 'run');
  });
  test('a fork beside the line, a fan-in and a second root each keep their own step name — each is a line of its own', () => {
    const fan = [step('split'), step('a', ['split']), step('b', ['split']), step('merge', ['a', 'b'])];
    assert.equal(cutName(fan, fan[0]), LINE_NAME, "split forks off the base: it is the run's own line");
    assert.equal(cutName(fan, fan[1]), 'a', 'a fork with a parent is cut beside the line and named for its step');
    assert.equal(cutName(fan, fan[2]), 'b');
    assert.equal(cutName(fan, fan[3]), 'merge', 'a fan-in merges into a cut of its own');

    const wide = [step('a'), step('b')];
    assert.equal(cutName(wide, wide[0]), LINE_NAME, "the first root is the run's line");
    assert.equal(cutName(wide, wide[1]), 'b', 'the second root is another line, and keeps its step name');
  });
  test('the name of a cut is a function of the step set alone, whatever order the set is read in', () => {
    const chain = [step('implement'), step('review', ['implement'])];
    const other = [chain[1], chain[0]];
    assert.equal(cutName(other, chain[0]), LINE_NAME, "the workflow's order says which root is the line, and `review` is no root");
    assert.equal(cutName(other, chain[1]), 'review');
  });
});

describe('handOffDue: which finished steps are handed off', () => {
  test('every finished step is handed off — failed and stopped too — and none after its check is filed', () => {
    const r = run(
      {},
      {
        steps: {
          ok: { taskId: 't1', workspace: '/w1' },
          broke: { taskId: 't2', workspace: '/w2' },
          halted: { taskId: 't3', workspace: '/w3' },
          live: { taskId: 't4', workspace: '/w4' },
          judged: { taskId: 't5', workspace: '/w5', check: { taskId: 'c5' } },
          unfiled: { taskId: null },
        },
      },
    );
    const p = phases({ t1: 'succeeded', t2: 'failed', t3: 'stopped', t4: 'running', t5: 'succeeded', c5: 'running' });
    const independent = ['ok', 'broke', 'halted', 'live', 'judged', 'unfiled'].map((name) => step(name));
    assert.deepEqual(handOffDue(independent, r, p), ['ok', 'broke', 'halted']);
  });
  test("a step is no longer handed off once a later step works in its workspace — what is there is that step's", () => {
    const chain: StepSpec[] = [step('implement'), { ...step('review', ['implement']), check: 'npm test' }];
    const withReview = (review: Run['steps'][string]) => run({}, { steps: { implement: { taskId: 't1', workspace: '/w' }, review } });

    assert.deepEqual(handOffDue(chain, withReview({ taskId: null }), phases({ t1: 'succeeded' })), ['implement'], 'nothing after it yet');
    assert.deepEqual(
      handOffDue(chain, withReview({ taskId: 't2', workspace: '/w' }), phases({ t1: 'succeeded', t2: 'running' })),
      [],
      "review is working there: its work in progress is not implement's to commit",
    );
    assert.deepEqual(
      handOffDue(
        chain,
        withReview({ taskId: 't2', workspace: '/w', check: { taskId: 'c2' } }),
        phases({ t1: 'succeeded', t2: 'succeeded', c2: 'running' }),
      ),
      [],
      "review's check is running there: what the suite leaves is nobody's to commit",
    );
    assert.deepEqual(
      handOffDue(chain, withReview({ taskId: 't2', workspace: '/wt/review' }), phases({ t1: 'succeeded', t2: 'running' })),
      ['implement'],
      'a follower in a worktree of its own takes nothing from this one',
    );
  });
  test('REFUSED at shipped defaults: a step is handed off once for each try — what a person leaves in its workspace afterwards is not committed under its name', () => {
    const chain: StepSpec[] = [step('review')];
    const p = phases({ t1: 'succeeded', t2: 'succeeded' });
    const at = (review: Run['steps'][string]) => run({}, { steps: { review } });
    assert.deepEqual(handOffDue(chain, at({ taskId: 't1', workspace: '/w' }), p), ['review'], 'not yet handed off: due');
    assert.deepEqual(
      handOffDue(chain, at({ taskId: 't1', workspace: '/w', handedOff: 't1' }), p),
      [],
      "handed off for this try: never again, or every pass commits a person's edits as review's",
    );
    assert.deepEqual(
      handOffDue(chain, at({ taskId: 't2', workspace: '/w', handedOff: 't1' }), p),
      ['review'],
      'a new try is handed off anew',
    );
  });
});
