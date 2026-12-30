/**
 * The runs the step's page is drawn from (`components/step/StepPage`): a step in each place it stands, beside the steps it takes from and
 * hands on to.
 */
import { defaultViewOf } from 'objects';
import type { StepCloseout } from '../../src/lib/api/tries';
import type { RunDetail, StepView } from '../../src/lib/runView';
import { FACTORY } from './proposals';
import { ACCEPTED, ANSWERED, asking, budgets, gateRun, handing } from './gate';
import { OWED, owed } from 'ui/stories/asked';
import { KEEP } from 'ui/stories/questions';
import { INTENT } from './closeout';
import { clock, ranAt, specOf } from './side';
import { CHOICE, CHOICE_GRAPH, choiceAt } from './nodes';
import { CODES, conditionCheck, measured, NOW, PLAN, runOf, stepOf, tryOf, waitingTry, waitNode } from './steps';
import { PAGE_PICTURE, PHONE_PICTURE } from 'ui/stories/grounds';

/** A closeout of `output`, each field of the schema `schema`. */
const closeoutOf = (summary: string, output: Record<string, unknown>, schema: Record<string, unknown>, more: Partial<StepCloseout> = {}) =>
  ({ ...PLAN, summary, body: null, artifacts: [], output, schema, ...more }) satisfies StepCloseout;

/** A list of objects with the fields `fields`, each a string. */
const listOf = (...fields: string[]) => ({
  type: 'array',
  items: { type: 'object', properties: Object.fromEntries(fields.map((field) => [field, { type: 'string' }])) },
});

/** What the design step signed off with: its prose on the first chip, two lists of objects on their own, one empty and one not given. */
const DESIGNED = closeoutOf(
  'A finished run keeps its closeouts for good, and its transcripts for a week.',
  {
    spec: 'A finished run keeps what a person reads months later: each closeout, its pictures and what it cost. Its transcripts go a week after it ends.\n\n- One pass a night reads the store as it is.\n- A run a person pinned keeps everything.\n- The page of a run says what went, and when.',
    constraints: ['Nothing a person pinned goes.', 'The pass survives a restart.'],
    changes: [
      { path: 'src/store/prune.ts', change: 'Removes what is past its time, a hundred runs a pass.' },
      { path: 'src/page/kept.tsx', change: 'Says what went and when.' },
      { path: 'docs/runs.md', change: 'One paragraph on what a run keeps.' },
    ],
    decisions: [
      { decision: 'A week, for every run alike.', why: 'One number is one thing to remember.' },
      { decision: 'The pictures stay.', why: 'They are 2% of the store and the first thing read again.' },
    ],
    risks: [],
  },
  {
    spec: { type: 'string' },
    constraints: { type: 'array', items: { type: 'string' } },
    changes: listOf('path', 'change'),
    decisions: listOf('decision', 'why'),
    risks: { type: 'array', items: { type: 'string' } },
    open: { type: 'array', items: { type: 'string' } },
  },
  { body: 'The store was read first: 80% of it is transcripts nobody opened after the third day.' },
);

/** What the implement step's round `round` signed off with: what it built, the replies to the round before, two pictures and a link. */
const builtIn = (round: number) =>
  closeoutOf(
    round === 1 ? 'The nightly pass removes what is past its week.' : 'A pinned run keeps everything, and the page says what went.',
    { built: 'The pass, its page and its docs.', checks: ['A pinned run', 'A restart', 'A week and a day'] },
    { built: { type: 'string' }, checks: { type: 'array', items: { type: 'string' } } },
    {
      replies:
        round === 1
          ? null
          : [
              { finding: 'src/store/prune.ts:41: a pinned run is removed with the rest.', answer: 'fixed', why: 'The pin is read before the date.' },
              { finding: 'src/page/kept.tsx:12: the date has no year.', answer: "won't fix", why: 'Every date of the board leaves it out within the year.' },
            ],
      values: [{ name: 'branch', value: 'keep-closeouts', kind: 'text' }] as unknown as StepCloseout['values'],
      artifacts: [
        { path: '/w/page.png', relativePath: 'page.png', name: 'page.png', url: PAGE_PICTURE, kind: 'image', size: 48_213 },
        { path: '/w/phone.png', relativePath: 'phone.png', name: 'phone.png', url: PHONE_PICTURE, kind: 'image', size: 31_004 },
      ],
      body: 'Each finding is answered below; the pass was run twice on a copy of the store.',
    },
  );

/** The session of `step`, its memory measured: a peak against its limit. */
const remembered = <S extends StepView>(step: S) =>
  ({
    ...step,
    filed: step.filed && {
      ...step.filed,
      memory: { limit: '4Gi', askedBytes: 2 ** 31, inUsePeakBytes: 1.4 * 2 ** 30, peakLimitBytes: 2 ** 32 },
    },
  }) as unknown as S;

const intake = {
  ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, closeoutOf('Say what a finished run keeps.', INTENT.output, INTENT.schema, { shapes: { handsOver: 'words', open: 'questions' } as unknown as NonNullable<StepCloseout['shapes']>, questions: INTENT.questions }))])),
  name: 'intake',
  spec: specOf('listener', [], 'intent', null, null),
} satisfies StepView;

const design = {
  ...remembered(measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, DESIGNED)]))),
  spec: specOf('planner', ['intent'], 'spec', 'opus', 'high'),
} satisfies StepView;

/** The try `one`, its session's model reported as `model`. */
const ranOnModel = (one: ReturnType<typeof tryOf>, model: string) => ({
  ...one,
  attempts: { ...one.attempts, latest: one.attempts.latest && { ...one.attempts.latest, model } },
});

/** The implement step on its try `at` of three rounds, each of one try. */
const implementAt = (at: number) => {
  const tries = [1, 2, 3].map((round) => ({ ...ranOnModel(tryOf(round, CODES.done, true, builtIn(round), round === 3), round < 3 ? 'sonnet' : 'opus'), round, cause: round < 3 ? ('round' as const) : null }));
  return {
    ...remembered(measured(stepOf(CODES.done, tries))),
    name: 'implement',
    spec: specOf('builder', ['spec'], 'change', 'opus', 'high'),
    closeout: tries[at - 1]?.closeout ?? null,
    shown: at,
  } satisfies StepView;
};

/** The implement step at work: its session under way, no closeout yet. */
const working = {
  ...measured(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)])),
  name: 'implement',
  spec: specOf('builder', ['spec'], 'change', 'opus', 'high'),
  lastLine: 'Writing the test of a pinned run.',
} satisfies StepView;

/** A step not started: `name`, which takes `takes` and makes `makes`. */
const toCome = (name: string, agent: string, takes: string[], makes: string | null) =>
  ({ ...stepOf(CODES.come, []), name, spec: specOf(agent, takes, makes, null, null) }) satisfies StepView;

/** A run of the steps `steps` in a line, each handing its thing to those that take it, every step a session but those `kinds` names. */
const lineOf = (steps: readonly StepView[], kinds: Record<string, string> = {}) =>
  ({
    ...runOf(steps[0]),
    brief: 'Say what a finished run keeps',
    factory: FACTORY,
    steps,
    graph: {
      roots: [steps[0].name],
      edges: steps.slice(1).map((step, i) => ({ from: steps[i].name, to: step.name, kind: 'after' })),
      handoffs: steps.flatMap((from) =>
        steps.filter((to) => from.spec?.produces != null && to.spec?.consumes?.includes(from.spec.produces)).map((to) => ({ from: from.name, to: to.name, thing: from.spec!.produces! })),
      ),
      nodes: steps.map((step) => ({ name: step.name, kind: kinds[step.name] ?? 'step' })),
    },
  }) as unknown as RunDetail;

/** Who asked for a field: the step's agent `planner`, or the step `design` itself. */
const [ASKED_BY_AGENT, ASKED_BY_STEP] = [
  { by: 'agent', name: 'planner', file: 'planner.schema.json' },
  { by: 'step', name: 'design', file: 'design.schema.json' },
] as const;

/** The design step, its closeout saying who asked for each field: its agent's, one of them empty and one not given, then its own two. */
const owned = {
  ...design,
  ...remembered(
    measured(
      stepOf(CODES.done, [
        tryOf(1, CODES.done, true, {
          ...DESIGNED,
          output: { ...DESIGNED.output, handsOver: 'spec', reversible: true },
          schema: { ...DESIGNED.schema, handsOver: { type: 'string' }, reversible: { type: 'boolean' } },
          missing: ['open'],
          owners: {
            ...Object.fromEntries(Object.keys(DESIGNED.schema).map((field) => [field, ASKED_BY_AGENT])),
            handsOver: ASKED_BY_STEP,
            reversible: ASKED_BY_STEP,
          },
        }),
      ]),
    ),
  ),
  spec: design.spec,
} satisfies StepView;

/** The command node that lands the change, which failed. */
const landing = {
  ...stepOf(CODES.failed, [{ ...tryOf(1, CODES.failed, true, null), message: 'exit 1: the branch does not hold its base' }]),
  name: 'land',
  message: 'exit 1: the branch does not hold its base',
  filed: null,
  lastLine: 'exit 1: the branch does not hold its base',
} satisfies StepView;

/** The command node that lands the change, done on its second try, showing the first, which failed. */
const doneAgain = {
  ...stepOf(CODES.done, [
    { ...tryOf(1, CODES.failed, true, null, false), message: 'exit 1: the branch does not hold its base' },
    { ...tryOf(2, CODES.done, true, null), message: 'exit 0: merged' },
  ]),
  name: 'land',
  message: 'exit 0: merged',
  filed: null,
  shown: 1,
} satisfies StepView;

/** What a reviewing step signed off with: its findings, a list, beside what it read and whether it asks for another round. */
const REVIEWED = closeoutOf(
  'Two findings, both small.',
  {
    findings: [
      { file: 'src/store/prune.ts', what: 'A pinned run is removed with the rest.' },
      { file: 'src/page/kept.tsx', what: 'The date has no year.' },
    ],
    read: 'The whole diff, and the page it changes.',
    again: 'yes',
  },
  { findings: listOf('file', 'what'), read: { type: 'string' }, again: { type: 'string', enum: ['yes', 'no'] } },
);

/** A step called `name` that hands on findings, done. */
const reviewing = (name: string) =>
  ({
    ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, REVIEWED)])),
    name,
    spec: specOf('reviewer', ['spec'], 'findings', 'opus', 'high'),
  }) satisfies StepView;

/** The reviewing step with nothing found: the field of the thing it makes is empty, and its closeout says who asked for each. */
const foundNone = {
  ...measured(
    stepOf(CODES.done, [
      tryOf(1, CODES.done, true, {
        ...REVIEWED,
        summary: 'Nothing found.',
        output: { ...REVIEWED.output, findings: [], again: 'no' },
        owners: {
          findings: { by: 'agent', name: 'reviewer', file: 'reviewer.schema.json' },
          read: { by: 'agent', name: 'reviewer', file: 'reviewer.schema.json' },
          again: { by: 'step', name: 'review', file: 'review.schema.json' },
        },
      }),
    ]),
  ),
  name: 'review',
  spec: specOf('reviewer', ['spec'], 'findings', 'opus', 'high'),
} satisfies StepView;

/** Two reviews of one spec, and the step that takes the findings of both. */
const REVIEWS = lineOf([design, reviewing('review'), reviewing('security'), toCome('respond', 'builder', ['findings'], 'change')]);

/** A closeout that did not read, as it came. */
const garbled = {
  ...stepOf(CODES.failed, [{ ...tryOf(1, CODES.failed, true, null), unreadable: { error: 'outcome is not one of done, blocked', raw: '{ "outcome": "finished" }' } }]),
  unreadable: { error: 'outcome is not one of done, blocked', raw: '{ "outcome": "finished" }' },
  spec: specOf('planner', ['intent'], 'spec', 'opus', 'high'),
} as StepView;

/** The implement step at work, holding nearly all the memory it may. */
const heavy = {
  ...remembered(working),
  inUse: { at: NOW.toISOString(), memoryBytes: 3.8 * 2 ** 30, cpuSeconds: null, tasks: [working.taskId] },
} as unknown as StepView;

/** The design step, its gate passed with a note. */
const approved = {
  ...design,
  gate: {
    awaiting: false,
    approval: { try: 1, at: '2026-10-12T17:09:00.000Z', message: 'Go.', actor: { kind: 'user', user: 'operator' } },
  },
} as StepView;

/** A session on the clock whose latest turn has not ended. */
const AT_WORK = {
  taskId: 't-design-1',
  at: 'running',
  filedAt: null,
  spawnedAt: null,
  endedAt: null,
  attempts: 2,
  queuedMs: null,
  ranMs: null,
  queued: '1s',
  ran: 'still running, no end yet',
} as const;

/** The design step on its second try, in its first try's session: it answered it at a cost of its own, or a recheck reached it. */
const sharing = (cost: number | null) =>
  ({
    ...design,
    ...remembered(measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, DESIGNED, false), tryOf(2, CODES.done, true, DESIGNED)]))),
    spec: design.spec,
    timeline: [
      clock(1, 1.1),
      cost === null
        ? clock(2, null, 1, "its session is try 1's, checked again")
        : { ...clock(2, cost, 1, "answered try 1's session"), ran: ranAt('2026-10-12T17:08:00.000Z', '2026-10-12T17:10:00.000Z', '2m00s') },
    ],
  }) satisfies StepView;

/** The design step whose first try, shown, was answered in its session and paid for, while the second still works there. */
const answeredAtWork = {
  ...design,
  ...remembered(measured(stepOf(CODES.work, [tryOf(1, CODES.done, true, DESIGNED, false), tryOf(2, CODES.work, false, null)]))),
  spec: design.spec,
  shown: 1,
  timeline: [
    { ...clock(1, 1.1), session: AT_WORK },
    {
      ...clock(2, null, 1, "answered try 1's session: the wait for the answer not known"),
      turn: { asked: true, heldFrom: null, spawnedAt: NOW.toISOString(), endedAt: null },
      ran: ranAt(NOW.toISOString(), null, 'still running, no end yet'),
    },
  ],
} satisfies StepView;

/** The same, the files its gate listed accepted with it. */
const filesAccepted = { ...approved, tries: approved.tries.map((t) => ({ ...t, filesAnswered: ACCEPTED })) } satisfies StepView;

/** A command node past its gate of files, which hands out nothing. */
const published = {
  ...stepOf(CODES.succeeded, [{ ...tryOf(1, CODES.succeeded, true, null), message: 'exit 0', filesAnswered: ACCEPTED }]),
  name: 'publish',
  message: 'exit 0',
  filed: null,
  gate: { awaiting: false, approval: { try: 1, at: ACCEPTED[0].at, message: null, actor: ACCEPTED[0].actor } },
} as StepView;

/** The design step at its gate again, showing the try its files were declined at, which went back. */
const declinedBefore = (() => {
  const run = gateRun({ files: owed(OWED.runs), answered: ANSWERED[0].message });
  const [step, ...others] = run.steps;
  const [first, ...later] = step.tries;
  return { ...run, steps: [{ ...step, tries: [{ ...first, filesAnswered: ANSWERED }, ...later], closeout: first.closeout, shown: 1 }, ...others] } as RunDetail;
})();

/** The design step stopped on a word of a person's, with no gate. */
const stopped = {
  ...measured(stepOf(CODES.gate, [tryOf(1, CODES.gate, true, { ...DESIGNED, outcome: 'blocked', needs: 'Say how long a pinned run is kept.' })])),
  reason: 'AwaitingAnswer',
  needs: 'Say how long a pinned run is kept.',
  message: 'awaiting an answer',
  spec: specOf('planner', ['intent'], 'spec', 'opus', 'high'),
} satisfies StepView;

/** The run of `stopped`, waiting on a person there. */
const STOPPED = { ...lineOf([intake, stopped, toCome('implement', 'builder', ['spec'], 'change')]), waitingOnYou: ['design'] } as unknown as RunDetail;

/** The gated run, its approval sent and not picked up. */
const sentGate = gateRun({});

/** A step `name` its condition passed by, as it took `route`. */
const passedBy = (name: string, route: string) =>
  ({
    ...toCome(name, 'builder', [], null),
    phase: 'stopped',
    reason: 'Skipped',
    message: `skipped (${CHOICE}: ${route})`,
    route: { kind: 'skipped', condition: CHOICE, route },
  }) satisfies StepView;

/** A run whose condition took `route`: what each of its routes may start, those it did not take passed by. */
const chosen = (route: 'small' | 'nothing' | 'large', by: 'table' | 'person' = 'table') => {
  const takes: Record<string, readonly string[]> = { build: ['small'], notes: ['small', 'large'], split: ['large'] };
  const after = Object.entries(takes).map(([name, routes]) =>
    routes.includes(route) ? toCome(name, 'builder', ['spec'], null) : passedBy(name, route),
  );
  const run = lineOf([design, choiceAt({ kind: 'took', route, by }), ...after]);
  return { ...run, graph: { ...run.graph, ...CHOICE_GRAPH } } satisfies RunDetail;
};

/** A run whose condition stands as `choice`, after `before`, with what its routes may start as `after` has each. */
const choosing = (before: StepView, choice: StepView, after: (name: string) => StepView) => {
  const run = lineOf([before, choice, ...['build', 'notes', 'split'].map(after)]);
  return { ...run, waitingOnYou: choice.approve ? [CHOICE] : [], graph: { ...run.graph, ...CHOICE_GRAPH } } satisfies RunDetail;
};

/** A condition whose judge signed off with the route it proposes, at its gate. */
const proposing = {
  ...stepOf(CODES.gate, [tryOf(1, CODES.gate, true, closeoutOf('The change is in three parts.', {}, {}))], true),
  name: CHOICE,
  gate: { awaiting: true, approval: null },
  route: { kind: 'proposes', route: 'large', by: 'judge' },
} satisfies StepView;

/** `step` passed by as everything before it was, so with no route to name. */
const passedOver = (step: StepView) => ({ ...step, phase: 'stopped', reason: 'Skipped', message: 'skipped', tries: [] }) satisfies StepView;

/** What each condition of a wait that passed says, and when. */
const SAID = {
  turn: { reason: 'Parallel', message: 'No slot: the runs go side by side.', at: '2026-10-12T17:06:40.000Z' },
  ci: { reason: 'Passed', message: 'Every test of #1900 passed.', subject: '#1900', link: 'https://git.example.com/acme/shop/pull/1900', at: '2026-10-12T17:06:50.000Z' },
  merged: { reason: 'Merged', message: '#1900 is merged with a merge commit.', at: '2026-10-12T17:07:10.000Z' },
  'base-ci': { reason: 'Passed', message: 'Every test passed after the merge.', at: '2026-10-12T17:10:30.000Z' },
};

/** A wait that passed on its try `at`. */
const passedOn = (at: 1 | 2) => {
  const message = 'every condition is met';
  const tries = [1, 2].slice(0, at).map((n) => ({ ...waitingTry(), ...CODES.succeeded, try: n, current: n === at, message }));
  const node = waitNode(stepOf(CODES.succeeded, tries), { turn: 'True', ci: 'True', merged: 'True', 'base-ci': 'True' }, SAID);
  return { ...node, message } satisfies StepView;
};

/** The design step signed off, whose check waits on a condition. */
const judged = (() => {
  const check = conditionCheck('ci', 'Unknown', { reason: 'Running', message: 'The tests are still at work.' });
  return { ...stepOf(CODES.checking, [tryOf(1, CODES.checking, true, null)]), checking: 'condition', checks: [check], check } satisfies StepView;
})();

/** A gate that waits on the viewer, over a closeout whose own field holds the budgets it proposes. */
const PROPOSED = budgets(true);
const PROPOSES = { budgets: PROPOSED.steps.map(({ step, usd, why }) => ({ step, usd, why })) };
const ANSWERED_IN_CLOSEOUT = gateRun({
  budgets: PROPOSED,
  closeout: {
    ...handing([]),
    output: PROPOSES,
    schema: { budgets: { type: 'array' } },
    shapes: { budgets: 'budgets' },
    view: { ...defaultViewOf([{ name: 'budgets', schema: { type: 'array' }, shape: 'budgets', value: PROPOSES.budgets }], []), source: 'default' },
  } satisfies NonNullable<Parameters<typeof gateRun>[0]['closeout']>,
});

/** The step's page in each place a step stands: the run, and the step whose page it is. */
export const PAGES = {
  closeoutAnswers: { run: ANSWERED_IN_CLOSEOUT, step: 'design' },
  closeout: { run: lineOf([intake, design, toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  fields: {
    run: {
      ...lineOf([intake, owned, toCome('implement', 'builder', ['spec'], 'change')]),
      workflowPage: { from: 'factory', workflow: 'build', factory: FACTORY, repo: null },
    } as RunDetail,
    step: 'design',
  },
  fieldsNoPage: { run: lineOf([design, foundNone, toCome('respond', 'builder', ['findings'], 'change')]), step: 'review' },
  rounds: { run: lineOf([design, implementAt(3), toCome('review', 'reviewer', ['change'], 'verdict')]), step: 'implement' },
  older: { run: lineOf([design, implementAt(2), toCome('review', 'reviewer', ['change'], 'verdict')]), step: 'implement' },
  running: { run: lineOf([design, working, toCome('review', 'reviewer', ['change'], 'verdict')]), step: 'implement' },
  toCome: { run: lineOf([design, toCome('implement', 'builder', ['spec'], 'change'), toCome('review', 'reviewer', ['change'], 'verdict')]), step: 'implement' },
  command: { run: lineOf([design, landing], { land: 'command' }), step: 'land' },
  doneAgain: { run: lineOf([design, doneAgain], { land: 'command' }), step: 'land' },
  findings: { run: REVIEWS, step: 'review' },
  twoMakers: { run: REVIEWS, step: 'respond' },
  waiting: {
    run: lineOf([design, waitNode(stepOf(CODES.checking, [waitingTry()]), { turn: 'True', ci: 'False', merged: 'Unknown' })], { land: 'wait' }),
    step: 'land',
  },
  waited: { run: lineOf([design, passedOn(1)], { land: 'wait' }), step: 'land' },
  waitedAgain: { run: lineOf([design, passedOn(2)], { land: 'wait' }), step: 'land' },
  routed: { run: chosen('small'), step: CHOICE },
  routedToEnd: { run: chosen('nothing'), step: CHOICE },
  routedByHand: { run: chosen('large', 'person'), step: CHOICE },
  proposed: { run: choosing(design, proposing, (name) => toCome(name, 'builder', ['spec'], null)), step: CHOICE },
  passedBy: {
    run: choosing(passedOver(toCome('design', 'architect', [], 'spec')), passedOver(choiceAt(null)), (name) => passedOver(toCome(name, 'builder', [], null))),
    step: CHOICE,
  },
  checking: { run: lineOf([judged, toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  unreadable: { run: lineOf([intake, garbled]), step: 'design' },
  heavy: { run: lineOf([design, heavy, toCome('review', 'reviewer', ['change'], 'verdict')]), step: 'implement' },
  approved: { run: lineOf([intake, approved, toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  tryAnswered: { run: lineOf([intake, sharing(0.4), toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  tryRechecked: { run: lineOf([intake, sharing(null), toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  tryAnsweredAtWork: { run: lineOf([intake, answeredAtWork, toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  filesAccepted: { run: lineOf([intake, filesAccepted, toCome('implement', 'builder', ['spec'], 'change')]), step: 'design' },
  published: { run: lineOf([design, published], { publish: 'command' }), step: 'publish' },
  declinedBefore: { run: declinedBefore, step: 'design' },
  gate: { run: gateRun({ closeout: asking([KEEP]), questions: [KEEP], budgets: budgets(true) }), step: 'design' },
  stopped: { run: STOPPED, step: 'design' },
  sent: {
    run: { ...sentGate, steps: sentGate.steps.map((step) => ({ ...step, pendingAsk: { act: 'approve' } })) } as unknown as RunDetail,
    step: 'design',
  },
  held: {
    run: gateRun({
      closeout: asking([KEEP]),
      questions: [KEEP],
      role: { name: 'signer', holders: [{ kind: 'User', name: 'owner' }] },
    }),
    step: 'design',
  },
} as const;
