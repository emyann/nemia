/**
 * A run's detail (`src/lib/runView.ts`), the run's one view (`runViewOf`, `src/lib/api/judged.ts`) with each step's tries and what it was
 * told, and the run's lines: a step's closeout is its current try's, its spec the frozen step of its name, its lines the api's, and the
 * graph has no `consumes` edge. And the stamp a step's tries and told are keyed by (`stepStamp`, `src/lib/lifecyclePath.ts`), which moves
 * when the step moves and with nothing else.
 */
import type * as RunObject from 'objects';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';

import type { RunLines } from '../src/lib/api/run.ts';
import { runDetailOf, stepViewOf, runsNoSession } from '../src/lib/runView.ts';
import { stepStamp } from '../src/lib/lifecyclePath.ts';

/** The time of no task yet, as a run's timeline totals it. */
const total = {
  loop: null,
  round: null,
  tasks: 0,
  inFlight: 0,
  queuedMs: 0,
  ranMs: 0,
  wallMs: null,
  queued: '0s',
  ran: '0s',
  wall: '0s',
  cost: null,
};

/** A step as the run froze it, waiting on `after`, with its fence set. */
const frozen = (name: string, after: string[]) =>
  ({
    name,
    after,
    consumes: after,
    produces: null,
    loop: null,
    rounds: null,
    harness: 'claude',
    model: `${name}-model`,
    effort: null,
    context: null,
    place: null,
    resume: null,
    fence: 'acceptEdits',
    sandbox: null,
    tools: null,
    deadlineSeconds: null,
  }) satisfies RunObject.RunSpecStep;

/** A step as the object's status says one: not filed yet, unless `extra` says otherwise. */
const stepStatus = (name: string, extra: Partial<RunObject.RunStepStatus> = {}) =>
  ({
    name,
    phase: 'pending',
    reason: 'Pending',
    status: 'pending',
    on: null,
    via: null,
    message: 'pending',
    verdict: null,
    raise: null,
    current: null,
    filed: null,
    taskId: null,
    workspace: null,
    branch: null,
    files: [],
    filesError: null,
    note: null,
    roundDue: false,
    needs: null,
    waitingFor: null,
    approve: null,
    denied: null,
    sessionUnread: null,
    queuedFor: null,
    lastLine: null,
    gate: null,
    said: [],
    asked: null,
    check: null,
    attempts: { count: 0, latest: null },
    used: null,
    spent: null,
    budget: null,
    ...extra,
  }) satisfies RunObject.RunStepStatus;

/** A run of two steps, the second waiting on the first and handed its output; the first filed and on its second try. */
const object = () =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Run',
    metadata: { name: 'r-1', creationTimestamp: '2026-11-02T10:00:00.000Z', labels: { workflow: 'quick' } },
    spec: {
      steps: [frozen('implement', []), frozen('review', ['implement'])],
      brief: 'a brief',
      place: 'git',
      repo: '/repo',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      work: null,
      workflowDir: '/team/quick',
      try: null,
      after: [],
      context: [],
      from: null,
      startedBy: null,
    },
    status: {
      status: 'running',
      phase: 'running',
      reason: 'Running',
      on: null,
      via: null,
      moving: true,
      cost: null,
      atWork: null,
      tokens: null,
      waiting: null,
      holding: null,
      assignee: null,
      toDecide: null,
      graph: {
        roots: ['implement'],
        edges: [
          { from: 'implement', to: 'review', kind: 'after' },
          { from: 'implement', to: 'review', kind: 'consumes', thing: 'change' },
        ],
        nodes: [
          { name: 'implement', kind: 'step' },
          { name: 'review', kind: 'step' },
        ],
      },
      steps: [
        stepStatus('implement', {
          phase: 'running',
          reason: 'Running',
          status: 'running',
          message: 'running',
          taskId: 'r-1-implement-2',
          attempts: { count: 1, latest: null },
          current: { try: 2, round: 1, phase: 'running', reason: 'Running', outcome: null, summary: null, verdict: null },
          filed: {
            model: 'm',
            askedModel: null,
            memory: null,
            effort: null,
            contextTokens: null,
            fence: 'bypassPermissions',
            runsIn: null,
            remote: null,
            bridge: null,
            tools: null,
            deadlineSeconds: null,
          },
        }),
        stepStatus('review'),
      ],
      startedAt: '2026-11-02T10:00:01.000Z',
      cancelledAt: null,
      pruned: null,
      onDisk: { worktrees: true, files: false },
      setup: [],
      teardown: null,
      owes: [],
      holdUntil: [],
      read: null,
      waitingOnYou: [],
      waitingOnYouWords: [],
      gates: [],
      warning: null,
      kinds: [],
    },
  }) satisfies RunObject.Run;

/** A closeout that says `summary`. */
const closeout = (summary: string) =>
  ({
    apiVersion: null,
    outcome: 'done',
    summary,
    body: null,
    needs: null,
    artifacts: [],
    values: [],
    refused: [],
    output: {},
    missing: [],
    replies: null,
    schema: {},
    tallies: [],
    questions: [],
    raw: null,
  }) satisfies RunObject.StepCloseout;

/** Try `n` of a step, current or not, signed off with `summary`. */
const tried = (n: number, current: boolean, summary: string) =>
  ({
    try: n,
    round: 1,
    cause: n === 1 ? null : 'retries',
    current,
    taskId: `r-1-implement-${n}`,
    note: null,
    phase: current ? 'running' : 'failed',
    reason: current ? 'Running' : 'Failed',
    on: null,
    via: null,
    message: current ? 'running' : 'failed',
    attempts: { count: 1, latest: null },
    check: null,
    closeout: closeout(summary),
    asked: { questions: 0, toDo: 0 },
    unreadable: null,
    answer: null,
  }) satisfies RunObject.StepTry;

const lines = () =>
  ({
    decide: 'nemia decide r-1',
    refresh: 'nemia refresh r-1',
    fromNote: null,
    steps: {
      implement: { approve: 'nemia approve r-1 implement', retry: 'nemia retry r-1 implement', say: 'nemia say r-1 implement' },
      review: { approve: 'nemia approve r-1 review', retry: 'nemia retry r-1 review', say: 'nemia say r-1 review' },
    },
    workflowPage: { from: 'repo', workflow: 'quick', factory: null, repo: null },
  }) satisfies RunLines;

/** The timeline of the sample run: the first step's try on the clock, the second's none. */
const clock = () => ({
  rounds: [{ ...total, loop: 'review', round: 1 }],
  run: total,
  slot: null,
  steps: [
    {
      name: 'implement',
      tries: [{ try: 2, round: 1, session: null, sessionOf: null, said: null, check: null, used: null, ran: null, skills: null }],
    },
  ],
});

const told: RunObject.StepTold = { body: 'Implement it.', told: 'the whole brief', layers: null, taskParts: null };

/** The detail of the sample run as the run says it alone: no step's tries or what it was told read. */
const view = () => runDetailOf(object(), lines(), clock());

/** The sample run's first step opened: its two tries, the current one last, and what it was told; `asked` the try the address names. */
const opened = (asked: number | null = null) =>
  stepViewOf(view().steps[0], [tried(1, false, 'the first try'), tried(2, true, 'the current try')], told, asked);

describe('runDetailOf: the run object, its lines and its timeline, as the run page reads them', () => {
  test('a step the run says alone has read nothing: no tries, no closeout, no brief, and shows its current try', () => {
    const [implement] = view().steps;
    assert.equal(implement?.read, false);
    assert.deepEqual(implement?.tries, []);
    assert.equal(implement?.closeout, null);
    assert.equal(implement?.body, null);
    assert.equal(implement?.shown, implement?.current?.try ?? null);
  });
  test("an opened step's closeout is the closeout of its current try, not of the first", () => {
    const implement = opened();
    assert.equal(implement?.closeout?.summary, 'the current try');
    assert.equal(implement?.tries.length, 2, 'every try is kept, the current one last');
  });
  test('an opened step shows the try the address names where it has that try, else its current one', () => {
    assert.equal(opened(1).closeout?.summary, 'the first try');
    assert.equal(opened(1).shown, 1);
    assert.equal(opened(9).shown, 2, 'a try the step has not shows the current one');
    assert.equal(opened(null).shown, 2);
  });
  test("a step's spec is the frozen step of its name, with its fence; null for a name not frozen", () => {
    const [implement, review] = view().steps;
    assert.equal(implement?.spec?.model, 'implement-model');
    assert.equal(review?.spec?.model, 'review-model');
    assert.equal(implement?.spec?.fence, 'acceptEdits');
    assert.equal(implement?.filed?.fence, 'bypassPermissions', 'and so is the fence it was filed with');
    const unfrozen = object();
    const ran = runDetailOf({ ...unfrozen, spec: { ...unfrozen.spec, steps: [frozen('implement', [])] } }, lines(), clock());
    assert.equal(ran.steps[1]?.spec, null, 'a step the run froze none of has no spec');
  });
  test("a step's lines and the run's are the api's lines, never composed on the board", () => {
    const v = view();
    assert.deepEqual(v.steps[0]?.commands, lines().steps.implement);
    assert.deepEqual(v.steps[1]?.commands, lines().steps.review);
    assert.equal(v.decide, 'nemia decide r-1');
    assert.equal(v.refresh, 'nemia refresh r-1');
    assert.deepEqual(v.workflowPage, lines().workflowPage);
  });
  test("the run's timeline is laid into the detail: its rounds and total, and each step's tries by its name, none for one it does not name", () => {
    const v = view();
    assert.deepEqual(v.timeline, { rounds: clock().rounds, run: total });
    assert.deepEqual(v.steps[0]?.timeline, clock().steps[0]?.tries);
    assert.deepEqual(v.steps[1]?.timeline, []);
  });
  test('the graph holds no `consumes` edge in its edges: the served ones are kept apart as handoffs', () => {
    assert.deepEqual(view().graph.edges, [{ from: 'implement', to: 'review', kind: 'after' }]);
    assert.deepEqual(view().graph.handoffs, [{ from: 'implement', to: 'review', kind: 'consumes', thing: 'change' }]);
  });
  test('what a step was told is read off its told once it is opened, and a step not opened is told nothing, without a throw', () => {
    const implement = opened();
    const review = view().steps[1];
    assert.equal(implement?.body, 'Implement it.');
    assert.equal(implement?.told, 'the whole brief');
    assert.equal(review?.told, null);
    assert.equal(review?.closeout, null);
  });
  test('the run reads as its object says it: its id, brief, and where it came from only when it came from a card', () => {
    const v = view();
    assert.equal(v.id, 'r-1');
    assert.equal(v.createdAt, '2026-11-02T10:00:00.000Z');
    assert.equal('fromNote' in v, false);
    const card = object();
    const from = runDetailOf(
      { ...card, spec: { ...card.spec, from: { inbox: 'c-1' } } },
      { ...lines(), fromNote: 'from inbox card c-1' },
      clock(),
    );
    assert.equal(from.fromNote, 'from inbox card c-1');
    assert.deepEqual(from.from, { inbox: 'c-1' });
  });
});

describe("stepStamp: a step's tries and told are read again when it moves, and with nothing else", () => {
  let step!: RunObject.Run['status']['steps'][number];
  let stamp!: string;
  beforeAll(() => {
    step = object().status.steps[0];
    stamp = stepStamp(step);
  });
  test('its current try ending, and a try more, each move the stamp', () => {
    assert.notEqual(stepStamp({ ...step, current: { ...step.current!, outcome: 'done' } }), stamp, 'the current try signed off');
    assert.notEqual(stepStamp({ ...step, attempts: { ...step.attempts, count: 2 } }), stamp, 'an attempt more');
    assert.notEqual(stepStamp({ ...step, taskId: 'r-1-implement-3' }), stamp, 'another task');
    assert.notEqual(stepStamp({ ...step, current: null }), stamp, 'no try');
  });
  test('REFUSED: what it cost, and what a person said to it, move no stamp', () => {
    assert.equal(stepStamp({ ...step, spent: { usd: 1, measured: 1, unmeasured: 0, said: '$1.00' } }), stamp);
    assert.equal(stepStamp({ ...step, said: [{ at: '2026-11-02T10:01:00.000Z', attempt: 1, text: 'hello' }] }), stamp);
  });
});

describe('runsNoSession: a step with no task that runs no session, so the board does not say it is not filed yet', () => {
  test('a wait node runs no session, before its conditions are laid and after', () => {
    const wait = { spec: { waitsFor: ['turn', 'ci', 'merged', 'base-ci'] } };
    assert.equal(runsNoSession({ taskId: null, check: null, ...wait }), true);
    assert.equal(runsNoSession({ taskId: null, check: { name: 'turn' }, ...wait }), true);
  });

  test('a step whose checks are laid with no task runs no session', () => {
    assert.equal(runsNoSession({ taskId: null, check: { name: 'check' }, spec: null }), true);
  });

  test('REFUSED: a session step not filed yet, and any step with a task', () => {
    assert.equal(runsNoSession({ taskId: null, check: null, spec: { waitsFor: [] } }), false);
    assert.equal(runsNoSession({ taskId: null, check: null, spec: null }), false);
    assert.equal(runsNoSession({ taskId: 't-1', check: null, spec: { waitsFor: ['ci'] } }), false);
  });
});
