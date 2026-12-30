/**
 * The runs the run page's stories draw (`components/run/RunPage.stories.tsx`), each as the api's run view holds it (`RunDetail`): a
 * build that merged, a run waiting on a person at its gate, an intake that ended on its closeout, and one that failed. Built from the
 * step fixtures (`steps.ts`), their reads seeded so a story asks the network for none (`clientFor`), but what the run changed, which
 * a story answers (`answersChanged`).
 */
import { http, HttpResponse } from 'msw';
import type { RunChanged, RunRecordRead } from 'objects';
import { stepToldQuery, stepTriesQuery } from '../../src/lib/api/run';
import { stepStamp } from '../../src/lib/lifecyclePath';
import type { RunDetail, StepView } from '../../src/lib/runView';
import { scales } from '../scales';
import { JOIN_GRAPH, joinCodes, joiningOf, JOINS, sentOf, type JoinState } from './join';
import { seeded } from './proposals';
import { CODES, PLAN, runOf, stepOf, tryOf, waitNode } from './steps';

/** What a step the run froze sets, each null: the stories' steps name only what they run on and what they make. */
const SPEC = {
  after: [] as string[],
  loop: null,
  rounds: null,
  harness: null,
  model: null,
  effort: null,
  context: null,
  place: null,
  resume: null,
  fence: null,
  sandbox: null,
  tools: null,
  deadlineSeconds: null,
};

/** The step `name` standing at `codes`, run by `agent` and making `produces` where it names them. */
const stepNamed = (name: string, codes: Parameters<typeof stepOf>[0], agent: string | null, produces: string | null, ended = true) => {
  const step = stepOf(codes, [tryOf(1, codes, ended, PLAN)]);
  return { ...step, name, spec: { ...SPEC, ...(agent ? { agent } : {}), produces } } satisfies StepView;
};

/** A node that runs no session and did nothing: to come, its sentence `message`. */
const idleNode = (name: string, message: string) => ({ ...stepOf(CODES.come, []), name, message, spec: { ...SPEC, produces: null } }) satisfies StepView;

/** `step` with its spend measured against a cap of `cap` dollars, `spent` of it spent. */
const capped = (step: StepView, spent: number, cap: number) => ({
  ...step,
  spent: { usd: spent, measured: 1, unmeasured: 0, said: `$${spent.toFixed(2)}` },
  budget: { usd: cap, said: `$${cap}`, of: `$${spent.toFixed(2)} of $${cap}`, over: spent > cap },
});

/** The run `r-1` of `steps`, whose graph is the steps in a line, `nodes` naming the kind of any that is no plain step. */
const runOfSteps = (steps: readonly StepView[], nodes: Record<string, { kind: 'workflow'; workflow: string } | { kind: 'card' }>, over: Partial<RunDetail>) => {
  const base = runOf(steps[0]);
  return {
    ...base,
    brief: '# Add a flag\n\nParse the flag at the door and store it beside the run.',
    steps,
    graph: {
      roots: [steps[0].name],
      edges: steps.slice(1).map((s, i) => ({ from: steps[i].name, to: s.name, kind: 'after' as const })),
      nodes: steps.map((s) => ({ name: s.name, ...(nodes[s.name] ?? { kind: 'step' as const }) })),
    },
    ...over,
  } satisfies RunDetail;
};

/** A build that merged: two steps that did work, a land wait whose four conditions are met, and two nodes that did nothing. */
export const MERGED = runOfSteps(
  [
    stepNamed('design', CODES.done, 'Seldon', 'spec'),
    capped(stepNamed('implement', CODES.done, 'Grace', 'change'), 21.4, 25),
    waitNode(stepNamed('land', CODES.done, null, null), { turn: 'True', ci: 'True', merged: 'True', 'base-ci': 'True' }, {
      turn: { reason: null, message: 'the landing slot is yours' },
      ci: { reason: null, message: 'ci passed at abc123' },
      merged: { reason: null, message: 'merged as https://github.com/nemia/nemia/pull/12' },
      'base-ci': { reason: null, message: 'main passed' },
    }),
    idleNode('approve-candidates', 'waiting'),
    idleNode('start-parts', 'waiting'),
  ],
  { 'approve-candidates': { kind: 'workflow', workflow: 'x' }, 'start-parts': { kind: 'workflow', workflow: 'build' } },
  {
    status: 'succeeded',
    cost: { usd: 23.1, measured: 2, unmeasured: 0, said: '$23.10' },
    wallMs: 1_620_000,
    atWork: { ms: 1500000, since: null, endedAt: '2026-10-12T17:30:00.000Z' },
    clock: { wallMs: 1_620_000, sessionsMs: 1_200_000, checksMs: 300_000, personMs: 0, slotMs: 0, runsMs: 0, cardsMs: 0, restMs: 120_000 },
  },
);

/** A run that went on without a step its check refused: two of three steps done, the third omitted, the one after them done. */
export const WITHOUT_ONE = runOfSteps(
  [
    stepNamed('north', CODES.done, 'Reader', 'notes'),
    {
      ...stepNamed('east', CODES.failed, 'Reader', 'letters'),
      phase: 'stopped',
      reason: 'Omitted',
      message: 'omitted · failed ✗ check (exit 1)',
    },
    stepNamed('south', CODES.done, 'Reader', 'maps'),
    { ...stepNamed('gather', CODES.done, 'Writer', 'report'), without: ['east'], note: 'without east' },
  ],
  {},
  { status: 'succeeded', atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } },
);

/** An intake that ended on its closeout: one step that made a thing, and nothing sent. */
export const ENDS_ON_ITS_CLOSEOUT = runOfSteps([stepNamed('intake', CODES.done, 'Iris', 'intent')], {}, { status: 'succeeded', atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } });

/** An intake that hands on: it made an intent and sent a run and two cards, so the result line says what it sent. */
export const HANDS_ON = runOfSteps(
  [
    stepNamed('intake', CODES.done, 'Iris', 'intent'),
    { ...idleNode('to-build', 'sent'), ...CODES.succeeded, sent: { run: 'r-2-build', at: '2026-10-12T17:30:00.000Z' } },
    {
      ...idleNode('file-cards', 'sent'),
      ...CODES.succeeded,
      sent: { cards: [{ card: 'c-1', act: 'create' as const }, { card: 'c-2', act: 'create' as const }], at: '2026-10-12T17:30:00.000Z' },
    },
  ],
  { 'to-build': { kind: 'workflow', workflow: 'build' }, 'file-cards': { kind: 'card' } },
  { status: 'succeeded', atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } },
);

/** The same intake with no card to file and no run to start: the line says what it made, not a node that sent nothing. */
export const FILED_NOTHING = runOfSteps(
  [
    stepNamed('intake', CODES.done, 'Iris', 'intent'),
    { ...idleNode('file-cards', 'sent'), ...CODES.succeeded, sent: { cards: [], at: '2026-10-12T17:30:00.000Z' } },
  ],
  { 'file-cards': { kind: 'card' } },
  { status: 'succeeded', atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } },
);

/** What a step that ended with no session stands at: sent, or passed by where its route took another way. */
const ENDED_BY = (reason: 'Sent' | 'Skipped', message: string) => ({ ...CODES.succeeded, reason, message });

/** A run that split in five: its outline handed an empty list of cards on, and its condition took the route that starts a run a chapter. */
export const SPLIT = runOfSteps(
  [
    stepNamed('outline', CODES.done, 'Writer', 'plan'),
    {
      ...idleNode('shelve', 'sent'),
      ...ENDED_BY('Sent', 'sent'),
      sent: { cards: [], at: '2026-10-12T17:30:00.000Z' },
    },
    { ...idleNode('sort', 'cut'), ...CODES.succeeded, message: 'cut' },
    { ...idleNode('draft', 'skipped'), ...ENDED_BY('Skipped', 'skipped') },
    {
      ...idleNode('split', 'sent'),
      ...ENDED_BY('Sent', 'sent'),
      sent: { runs: [1, 2, 3, 4, 5].map((n) => ({ part: `chapter-${n}`, run: `r-1-${n}`, at: '2026-10-12T17:30:00.000Z' })) },
    },
  ],
  {},
  {
    status: 'succeeded',
    graph: {
      roots: ['outline'],
      nodes: [
        { name: 'outline', kind: 'step' },
        { name: 'shelve', kind: 'card', forEach: 'plan.cards' },
        { name: 'sort', kind: 'condition' },
        { name: 'draft', kind: 'step' },
        { name: 'split', kind: 'workflow', workflow: 'chapter', forEach: 'plan.chapters' },
      ],
      edges: [
        { from: 'outline', to: 'shelve', kind: 'after', field: 'cards', count: 0 },
        { from: 'outline', to: 'sort', kind: 'after', field: 'handsOver' },
        { from: 'sort', to: 'draft', kind: 'route', route: 'whole' },
        { from: 'sort', to: 'split', kind: 'route', route: 'cut', field: 'chapters', count: 5 },
      ],
    },
    atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' },
  },
);

/** A run in flight: its first step done, its second at work with its spend under the cap line, and a land still to come. */
export const IN_FLIGHT = runOfSteps(
  [stepNamed('design', CODES.done, 'Seldon', 'spec'), capped(stepNamed('implement', CODES.work, 'Grace', 'change', false), 4.2, 25), idleNode('land', 'waiting')],
  {},
  {
    status: 'running',
    phase: 'running',
    reason: 'Running',
    cost: { usd: 4.2, measured: 1, unmeasured: 0, said: '$4.20' },
    atWork: { ms: 600000, since: '2026-10-12T17:20:00.000Z', endedAt: null },
  },
);

/** A run at its gate, waiting on you: its one step asks to be approved. */
export const WAITS_ON_YOU = { ...runOf(stepOf(CODES.gate, [tryOf(1, CODES.gate, true, PLAN)], true)), atWork: { ms: 240000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } } satisfies RunDetail;

/** A run whose one step failed. */
export const FAILED = runOfSteps([stepNamed('implement', CODES.failed, 'Grace', null)], {}, { status: 'failed', phase: 'failed', reason: 'Failed', atWork: { ms: 420000, since: null, endedAt: '2026-10-12T17:30:00.000Z' } });

/** A run whose implement signed off and whose check waits for memory, its review still to come. */
export const CHECK_QUEUED = runOfSteps(
  [
    {
      ...stepNamed('implement', CODES.checking, 'Grace', 'change'),
      checking: 'start',
      queuedFor: { task: 'check', wait: { for: 'memory', needBytes: 4 * 2 ** 30, roomBytes: 248 * 2 ** 20, keptBytes: 2 * 2 ** 30 } },
    },
    stepNamed('review', CODES.come, 'Agora', null, false),
  ],
  {},
  { status: 'running', phase: 'running', reason: 'Running' },
);

/**
 * A run of the book split in chapters, at its join: its plan done, its runs started, its join as `state` says it, its edit to come.
 * @param state The state the join stands in.
 */
export const atJoin = (state: JoinState) => {
  const join = JOINS[state];
  const asks = joinCodes(join).reason === 'AwaitingPart';
  return runOfSteps(
    [
      stepNamed('plan', CODES.done, 'Editor', 'chapters'),
      { ...idleNode('split', 'sent'), ...ENDED_BY('Sent', 'sent'), sent: sentOf(join) },
      { ...idleNode('join', join.words), ...joinCodes(join), join },
      idleNode('edit', 'waiting'),
    ],
    {},
    {
      brief: '# The harbour, in five chapters',
      status: 'waiting',
      phase: asks ? 'waiting' : 'pending',
      reason: asks ? 'AwaitingPart' : 'Waiting',
      on: asks ? null : 'parts',
      graph: JOIN_GRAPH,
      joining: joiningOf(join),
      moving: !asks,
      waitingOnYou: asks ? ['join'] : [],
      waitingOnYouWords: asks ? [join.words] : [],
      atWork: { ms: 300000, since: null, endedAt: '2026-10-12T17:30:00.000Z' },
    },
  );
};

/**
 * The record read of any run, answering its `changed` part.
 * @param branches What each branch of its result changed, none where the run changed nothing.
 */
export const answersChanged = (branches: RunChanged['branches'] = []) =>
  http.get('/api/runs/:name/record', () => HttpResponse.json({ changed: { branches } } satisfies RunRecordRead));

/** A query client seeded with what `run`'s steps and the agents read, so the story asks the network for none. */
export const clientFor = (run: RunDetail) =>
  seeded([
    [['agents'], []],
    ...scales,
    ...run.steps.flatMap((step) => [
      [stepTriesQuery(run.id, step.name, stepStamp(step)).queryKey, step.tries] as const,
      [stepToldQuery(run.id, step.name, stepStamp(step)).queryKey, null] as const,
    ]),
  ]);
