/**
 * The runs page's reads as the api answers them, for its stories (`Pages/Runs`): runs typed by `objects`' own `Run` and `RunList`, so a
 * key the api adds or renames fails the typecheck here before a story draws a shape the api no longer serves, and the MSW handlers a
 * story names in `parameters.msw` to answer the page's two reads (`GET /api/runs`, the runs not finished and a page of the finished,
 * told apart by their `fieldSelector`) — with none, refusing, or with the runs of the person's three target pictures.
 */
import { http, HttpResponse } from 'msw';
import type { Run, RunList, RunStepStatus } from 'objects';
import { JOIN_GRAPH, joinCodes, joiningOf, JOINS, sentOf, type JoinState } from './join';
import { refusal } from './refusal';
import { severalOf } from './remedies';

/** The instant every list is measured to, so a story draws the same words whatever day it is drawn on. */
const AS_OF = '2026-11-15T18:00:00.000Z';

/** A step of a run as the list carries it: `name` in `phase`, for `reason`, said by `status` and `message`; nothing asked or spent. */
export const step = (
  name: string,
  phase: RunStepStatus['phase'],
  reason: RunStepStatus['reason'],
  status: RunStepStatus['status'],
  message: string,
) => ({
  name,
  phase,
  reason,
  status,
  on: null,
  via: null,
  message,
  verdict: null,
  raise: null,
  current: { try: 1, round: 1, phase, reason, outcome: null, summary: null, verdict: null } as RunStepStatus['current'],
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
});

/** What every run of the stories shares, `status` over its own where a run differs. */
type Shape = {
  name: string;
  brief: string;
  createdAt: string;
  steps: RunStepStatus[];
  status: Partial<Run['status']> & Pick<Run['status'], 'status' | 'phase' | 'reason' | 'moving'>;
};

/** The graph build's workflow freezes on a run of `names`: a chain in their order, review looping back to implement for three rounds. */
const chainOf = (names: readonly string[]) => ({
  roots: names.slice(0, 1),
  nodes: names.map((name) => ({ name, kind: name === 'file-cards' ? ('card' as const) : ('step' as const) })),
  edges: [
    ...names.slice(1).map((to, i) => ({ from: names[i], to, kind: 'after' as const })),
    ...(names.includes('review') && names.includes('implement') ? [{ from: 'review', to: 'implement', kind: 'loop' as const, rounds: 3 }] : []),
  ],
});

/** Where the time of a run with nothing on the clock went, as its timeline reads. */
export const NO_TIME = {
  rounds: [],
  run: {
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
  },
  slot: null,
  steps: [],
};

/** A run of the `factory` factory as a list asked by state answers it. */
export const run = ({ name, brief, createdAt, steps, status }: Shape) => ({
  apiVersion: 'nemia/v1',
  kind: 'Run',
  metadata: { name, namespace: 'factory', creationTimestamp: createdAt, labels: { workflow: 'build' } },
  spec: {
    steps: [],
    brief,
    place: 'git',
    repo: '/code/app',
    baseRef: 'main',
    branch: `wf/${name}/run`,
    isolate: null,
    work: null,
    workflowDir: '/code/app/workflows/build',
    try: null,
    after: [],
    context: [],
    from: null,
    startedBy: null,
  },
  status: {
    on: null,
    via: null,
    cost: null,
    atWork: null,
    tokens: null,
    waiting: null,
    holding: null,
    assignee: null,
    toDecide: null,
    graph: chainOf(steps.map((step) => step.name)),
    steps,
    startedAt: createdAt,
    cancelledAt: null,
    pruned: null,
    onDisk: { worktrees: true, files: true },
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
    clock: null,
    ...status,
  },
}) satisfies Run;

/** A RunList as the api answers a list asked by state: `items`, counted and measured to `AS_OF`. */
export const listOf = (items: Run[], counts: { waiting: number; inFlight: number; onParts?: number; finished: number }) => ({
  apiVersion: 'nemia/v1',
  kind: 'RunList',
  metadata: { asOf: AS_OF, counts: { onParts: 0, ...counts } },
  items,
}) satisfies RunList;

/** Whether `request` asks for the finished runs rather than those not finished. */
export const asksFinished = (request: Request) => new URL(request.url).searchParams.get('fieldSelector') === 'status.state=finished';

/** The page's two reads answered with no run at all. */
export const noRuns = [http.get('/api/runs', () => HttpResponse.json(listOf([], { waiting: 0, inFlight: 0, onParts: 0, finished: 0 })))];

/** The words the api refuses the page's reads with, which the page says as they came. */
export const REFUSED_WORDS = 'the store could not be read: run nemia doctor';

/** The page's reads refused by the api, a 500 with its words. */
export const refused = [http.get('/api/runs', () => HttpResponse.json(refusal(500, REFUSED_WORDS), { status: 500 }))];

/** A step as a run freezes it: its name, the agent it is given and, on a loop, how many rounds it may run. */
const frozen = (name: string, agent: string, rounds: number | null = null) => ({
  name,
  after: [],
  triggerRule: null,
  consumes: [],
  produces: null,
  loop: null,
  rounds,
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
  agent,
});

/** The agent each step of the targets' workflows is given, as the factory's team gives it. */
const AGENTS: Record<string, string> = { design: 'Designer', implement: 'Implementer', review: 'Reviewer', land: 'Shipper' };

/** How many rounds each looping step may run. */
const ROUNDS: Record<string, number> = { implement: 3, review: 2 };

/** An amount spent, as the api words it: `$17.00`, or `≥$5.54` where a session was not measured. */
export const spent = (usd: number, unmeasured = 0) => ({
  usd,
  measured: 1,
  unmeasured,
  said: `${unmeasured > 0 ? '≥' : ''}$${usd.toFixed(2)}`,
});

/** `minutes` before `AS_OF`, as the api writes an instant. */
export const before = (minutes: number) => new Date(Date.parse(AS_OF) - minutes * 60_000).toISOString();

/** The steps of each workflow of the targets, in its order. */
const STEPS_OF = { quick: ['implement', 'review', 'land'], build: ['design', 'implement', 'review', 'land'], cards: ['design', 'file-cards', 'implement', 'review', 'land'] } as const;

/** Each workflow's graph, as the api answers it: a chain in its order, review looping back to implement for three rounds. */
const GRAPH_OF = Object.fromEntries(
  (Object.keys(STEPS_OF) as Array<keyof typeof STEPS_OF>).map((workflow) => [workflow, chainOf(STEPS_OF[workflow])]),
) as Record<keyof typeof STEPS_OF, Run['status']['graph']>;

/** Each workflow's gates: build's design, approved after it; quick's none. */
const GATES_OF: Record<keyof typeof STEPS_OF, Run['status']['gates']> = {
  build: [{ step: 'design' }],
  quick: [],
  cards: [],
};

/** A run of the targets: its id, title, workflow, labels, its steps (each step not named in `now` done), and its status over them. */
type Staged = {
  name: string;
  brief: string;
  workflow: keyof typeof STEPS_OF;
  labels: Record<string, string>;
  now: Record<string, RunStepStatus>;
  minutes: number | null;
  usd: number | null;
  status: Partial<Run['status']> & Pick<Run['status'], 'status' | 'phase' | 'reason' | 'moving' | 'state'>;
};

/**
 * A run of the targets, of the `nemia` factory: each of its workflow's steps verified but those `now` gives, its time at work
 * `minutes`.
 */
const staged = ({ name, brief, workflow, labels, now, minutes, usd, status }: Staged) => {
  const base = run({
    name,
    brief,
    createdAt: before(240),
    steps: STEPS_OF[workflow].map((step) => now[step] ?? stepOf(step, 'succeeded', 'CheckPassed', 'verified', 'verified')),
    status: {
      graph: GRAPH_OF[workflow],
      gates: GATES_OF[workflow],
      ...status,
      startedAt: minutes === null ? null : before(200),
      atWork: minutes === null ? null : { ms: minutes * 60_000, since: null, endedAt: before(1) },
      cost: usd === null ? null : spent(usd, name.endsWith('72wy') && status.state === 'finished' ? 1 : 0),
    },
  });
  return {
    ...base,
    metadata: { ...base.metadata, namespace: 'nemia', labels: { factory: 'nemia', workflow, ...labels } },
    spec: {
      ...base.spec,
      workflowDir: `/code/nemia/workflows/${workflow}`,
      steps: STEPS_OF[workflow].map((step) => frozen(step, AGENTS[step] ?? 'Implementer', ROUNDS[step] ?? null)),
    },
  } satisfies Run;
};

const stepOf = step;

/** `step`'s current try: its first, in round `round`, its note saying a round past the first as the api writes it. */
const tried = (status: RunStepStatus, round: number) => ({
  ...status,
  note: round > 1 ? `round ${round} of 3` : status.note,
  current: { try: 1, round, phase: status.phase, reason: status.reason, outcome: null, summary: null, verdict: status.verdict },
});

/** A step at work, its session running. */
const working = (name: string) => step(name, 'running', 'Running', 'running', 'running');

/** A step still to come. */
const toCome = (name: string) => ({ ...step(name, 'pending', 'Pending', 'pending', 'pending'), current: null });

/** A step waiting on `on`, said by `message`. */
const waitingOn = (name: string, on: RunStepStatus['on'], message: string) => ({
  ...step(name, 'pending', 'Waiting', 'pending', message),
  on,
});

const IN_FLIGHT_STATE = { status: 'running', phase: 'running', reason: 'Running', moving: true, state: 'inFlight' } as const;
const WAITING_STATE = { status: 'running', phase: 'running', reason: 'Running', moving: false, state: 'waiting' } as const;

/** The run being checked that holds the checkout. */
const LGLL = staged({
  name: 'api-a-factorys-pages-stop-paying-lgll',
  brief: 'api: a factory’s pages stop paying for the whole proposals list, and the list answers in under a second',
  workflow: 'quick',
  labels: { area: 'api', work: 'fix' },
  now: {
    land: {
      ...step('land', 'running', 'Checking', 'running', 'checking'),
      checking: 'command',
      verdict: { result: 'running', exit: null },
      inUse: { memoryBytes: 894 * 2 ** 20, cpuSeconds: 42, at: '2026-11-15T18:00:00.000Z', tasks: ['lgll-land-check'] },
    },
  },
  minutes: 131,
  usd: 17,
  status: IN_FLIGHT_STATE,
});

/** A land waiting on lgll, which its run is told to wait on first. */
const onLgll = () => waitingOn('land', 'run', `waiting on ${LGLL.metadata.name}`);

/** What a run that waits on lgll says of its wait. */
const WAITS_ON_LGLL = {
  runs: [{ run: LGLL.metadata.name, missing: false, cancelledAt: null, failed: false }],
  word: `waiting on ${LGLL.metadata.name}`,
  message: null,
      blockers: [],
  waitingOnYou: false,
};

/** The two runs whose land waits on lgll. */
const WAITING_ON_LGLL = [
  staged({
    name: 'api-the-daemons-event-loop-answers-649a',
    brief: 'api: the daemon’s event loop answers a read within a few hundred milliseconds while its pass runs',
    workflow: 'quick',
    labels: { area: 'api', work: 'fix' },
    now: { land: onLgll() },
    minutes: 94,
    usd: 12.46,
    status: { ...IN_FLIGHT_STATE, waiting: WAITS_ON_LGLL },
  }),
  staged({
    name: 'board-the-parts-page-goes-5zt1',
    brief: 'board: the parts page goes; its tests run on Storybook’s stories, and a step looks through `storybook dev`',
    workflow: 'quick',
    labels: { area: 'board', initiative: 'visual', work: 'feature' },
    now: { land: onLgll() },
    minutes: 93,
    usd: 18.51,
    status: { ...IN_FLIGHT_STATE, waiting: WAITS_ON_LGLL },
  }),
];

/** A finished run of the targets, finished `ago` minutes before `AS_OF`. */
const finished = (name: string, brief: string, workflow: keyof typeof STEPS_OF, labels: Record<string, string>, ago: number, minutes: number, usd: number) =>
  staged({
    name,
    brief,
    workflow,
    labels,
    now: {},
    minutes,
    usd,
    status: {
      status: 'succeeded',
      phase: 'succeeded',
      reason: 'Succeeded',
      moving: false,
      state: 'finished',
      finishedAt: before(ago),
      outcome: 'succeeded',
      workflowPage: { from: 'user', workflow, factory: null, repo: null },
    },
  });

/** The targets' five finished runs, newest finished first. */
const FINISHED = [
  finished('board-the-design-system-kit-moves-yaic', 'board: the design system kit moves from 0.5.1 to its newest published release', 'quick', { area: 'board', initiative: 'visual', work: 'feature' }, 17, 53, 3.54),
  finished('factory-a-workflow-proposal-that-4i8f', 'factory: a Workflow proposal that changes no fence says same, not widens', 'quick', { area: 'factory', work: 'fix' }, 60, 41, 4.92),
  finished('board-stories-in-storybook-72wy', 'board: agents build and check the look in Storybook, not by serving the whole board', 'build', { area: 'board', initiative: 'visual', work: 'feature' }, 120, 118, 5.54),
  finished('runtime-the-spawn-again-test-40gt', 'runtime: the spawn-again test waits for the second run, and passes on every runner', 'quick', { area: 'runtime', work: 'fix' }, 180, 38, 4.04),
  finished('board-the-floor-holds-the-floor-x57v', 'board: the Floor holds the floor alone; the template moves to Settings, the proposals to a page of their own', 'quick', { area: 'board', work: 'feature' }, 240, 46, 4.76),
];

/** The run that waits on you because its land failed its check. */
const VQVD: Run = {
  ...staged({
    name: 'factory-a-workflow-proposal-keeps-vqvd',
    brief: 'factory: a Workflow proposal keeps the workflow’s needs when it is applied',
    workflow: 'quick',
    labels: { area: 'factory', work: 'fix' },
    now: { land: { ...step('land', 'failed', 'CheckFailed', 'failed', 'failed ✗ check (exit 1)'), verdict: { result: 'failed', exit: 1 } } },
    minutes: 46,
    usd: 5.58,
    status: { ...WAITING_STATE, waitingOnYou: ['land'], waitingOnYouWords: ['retry land'], waitingSince: before(6), stepCosts: null },
  }),
};

/** The run that waits on you because its design asks four questions. */
const ASKS: Run = staged({
  name: 'board-stories-in-storybook-72wy',
  brief: 'board: agents build and check the look in Storybook, not by serving the whole board',
  workflow: 'build',
  labels: { area: 'board', initiative: 'visual', work: 'feature' },
  now: {
    design: { ...step('design', 'waiting', 'AwaitingAnswer', 'blocked', 'succeeded · BLOCKED'), via: 'closeout' },
    implement: toCome('implement'),
    review: toCome('review'),
    land: toCome('land'),
  },
  minutes: 5,
  usd: 2.16,
  status: { ...WAITING_STATE, waitingOnYou: ['design'], waitingOnYouWords: ['answer design'], waitingSince: before(5), stepCosts: null },
});

/** A run at work on implement, its second round of three, $2.40 spent of its $12. */
const AT_WORK = staged({
  name: 'cli-apps-cli-is-the-apis-only-1sw7',
  brief: 'cli: apps/cli is the api’s only consumer — every verb moves to the client',
  workflow: 'build',
  labels: { area: 'cli', initiative: 'one-api-client', work: 'feature' },
  now: {
    implement: {
      ...tried(working('implement'), 2),
      budget: { usd: 12, said: '$12', of: '$2.40 of $12', over: false },
      spent: spent(2.4),
    },
    review: toCome('review'),
    land: toCome('land'),
  },
  minutes: 62,
  usd: 4.12,
  status: IN_FLIGHT_STATE,
});

/** A run at work on review, its last round, past its step's $6 cap. */
const OVER_ITS_CAP = staged({
  name: 'board-a-held-runs-steps-wov8',
  brief: 'board: a held run’s steps that have not started are drawn as not started',
  workflow: 'quick',
  labels: { area: 'board', work: 'fix' },
  now: {
    review: { ...tried(working('review'), 2), budget: { usd: 6, said: '$6', of: '$6.30 of $6', over: true }, spent: spent(6.3) },
    land: toCome('land'),
  },
  minutes: 52,
  usd: 11.8,
  status: IN_FLIGHT_STATE,
});

/** A run whose implement waits for a run slot. */
const FOR_A_SLOT = staged({
  name: 'factory-a-factorys-schedule-k2rq',
  brief: 'factory: a factory’s schedule starts its card on the hour it names',
  workflow: 'quick',
  labels: { area: 'factory', work: 'feature' },
  now: {
    implement: waitingOn('implement', 'limit', 'waiting for a run slot (2 of 2 in flight)'),
    review: toCome('review'),
    land: toCome('land'),
  },
  minutes: null,
  usd: null,
  status: { ...IN_FLIGHT_STATE, moving: false },
});

/**
 * A run whose implement signed off and whose check waits for memory: 4Gi asked, 248Mi free, 2Gi kept for a person's turn, as the api
 * serves it (`queuedFor`). Not among the targets: its own stories read it.
 */
export const CHECK_QUEUED = staged({
  name: 'factory-take-a-template-from-8ov1',
  brief: 'factory: take a template from a folder',
  workflow: 'quick',
  labels: { area: 'factory', work: 'feature' },
  now: {
    implement: {
      ...step('implement', 'running', 'Checking', 'running', 'checking'),
      checking: 'start',
      verdict: { result: 'running', exit: null },
      queuedFor: { task: 'check', wait: { for: 'memory', needBytes: 4 * 2 ** 30, roomBytes: 248 * 2 ** 20, keptBytes: 2 * 2 ** 30 } },
    },
    review: toCome('review'),
    land: toCome('land'),
  },
  minutes: 48,
  usd: 6.2,
  status: { ...IN_FLIGHT_STATE, moving: false },
});

/** A run a person holds until 1sw7 lands, saying why and who they are. */
const HELD = staged({
  name: 'cli-the-rest-of-the-move-c7un',
  brief: 'cli: the rest of the move — every store verb left goes to the client',
  workflow: 'build',
  labels: { area: 'cli', initiative: 'one-api-client', work: 'feature' },
  now: { design: toCome('design'), implement: toCome('implement'), review: toCome('review'), land: toCome('land') },
  minutes: null,
  usd: null,
  status: {
    ...IN_FLIGHT_STATE,
    moving: false,
    holding: {
      at: before(30),
      runs: [{ run: AT_WORK.metadata.name, missing: false, cancelledAt: null, failed: false, released: false }],
      word: `held until ${AT_WORK.metadata.name} succeeds (why: merge conflicts with 1sw7’s schema change; by ann)`,
      message: null,
      blockers: [],
      waitingOnYou: false,
      why: 'merge conflicts with 1sw7’s schema change',
      by: 'ann',
      actor: { kind: 'user', user: 'owner', token: 'laptop' },
    },
  },
});

/** The finished runs' count of the targets, of which a page shows the five. */
const FINISHED_COUNT = 123;

/** A RunList of the finished runs, its next page's token given, as the api answers the first page of many. */
const finishedOf = (counts: { waiting: number; inFlight: number; onParts?: number; finished: number }) => ({
  ...listOf(FINISHED, counts),
  metadata: { asOf: AS_OF, counts: { onParts: 0, ...counts }, continue: 'f.older' },
}) satisfies RunList;

/** The page's reads answered with `open`, the runs not finished, the targets' finished runs, and each run's lines (`linesOf`). */
const answering = (open: Run[], counts: { waiting: number; inFlight: number; onParts?: number; finished: number }) => [
  http.get('/api/runs', ({ request }) =>
    HttpResponse.json(asksFinished(request) ? finishedOf(counts) : listOf(open, counts)),
  ),
  http.get('/api/runs/:name/record', ({ params, request }) => {
    const parts = (new URL(request.url).searchParams.get('include') ?? 'record').split(',');
    return HttpResponse.json({
      ...(parts.includes('lines') ? { lines: linesOf(String(params.name)) } : {}),
      ...(parts.includes('timeline') ? { timeline: NO_TIME } : {}),
    });
  }),
];

/** A run whose implement failed, waiting on nobody: the targets have none, and a part's story draws it. */
const FAILED_RUN = staged({
  name: 'runtime-a-session-says-its-peak-f41l',
  brief: 'runtime: a session says its peak memory',
  workflow: 'quick',
  labels: { area: 'runtime', work: 'fix' },
  now: { implement: step('implement', 'failed', 'Failed', 'failed', 'failed'), review: toCome('review'), land: toCome('land') },
  minutes: 12,
  usd: 1.2,
  status: IN_FLIGHT_STATE,
});

/** The runs of the targets, each by its id's last four characters, as the api answers them: what a part's story and a page's assert on. */
export const TARGET_RUNS = {
  lgll: LGLL,
  '649a': WAITING_ON_LGLL[0],
  '5zt1': WAITING_ON_LGLL[1],
  vqvd: VQVD,
  '72wy': ASKS,
  '1sw7': AT_WORK,
  wov8: OVER_ITS_CAP,
  k2rq: FOR_A_SLOT,
  c7un: HELD,
  f41l: FAILED_RUN,
  x57v: FINISHED[4],
} as const;

/** The node that files cards, once it has: `cards` how many it filed. */
const filedCards = (cards: number) => ({
  ...step('file-cards', 'succeeded', 'Sent', 'sent', 'sent'),
  sent: { cards: Array.from({ length: cards }, (_, i) => ({ card: `follow-up-${i + 1}`, act: 'create' as const })), at: before(30) },
});

/**
 * Runs whose design is done and whose next node files cards: none filed and implement at work, one filed and implement to come, and
 * merged.
 */
export const CARD_RUNS = {
  noneFiled: staged({
    name: 'board-the-kit-and-the-theme-es8s',
    brief: 'board: the kit and the theme move to a package of their own',
    workflow: 'cards',
    labels: { area: 'board', work: 'feature' },
    now: { 'file-cards': filedCards(0), implement: working('implement'), review: toCome('review'), land: toCome('land') },
    minutes: 24,
    usd: 2.1,
    status: IN_FLIGHT_STATE,
  }),
  oneFiled: staged({
    name: 'board-a-runs-time-is-one-number-ekg9',
    brief: 'board: a run’s time is one number',
    workflow: 'cards',
    labels: { area: 'board', work: 'feature' },
    now: { 'file-cards': filedCards(1), implement: toCome('implement'), review: toCome('review'), land: toCome('land') },
    minutes: 12,
    usd: 1.4,
    status: IN_FLIGHT_STATE,
  }),
  merged: staged({
    name: 'ci-mains-ci-passes-at-once-u644',
    brief: 'ci: main’s ci passes at once on a tree it already judged',
    workflow: 'cards',
    labels: { area: 'team', work: 'fix' },
    now: { 'file-cards': filedCards(0) },
    minutes: 58,
    usd: 6.2,
    status: { status: 'succeeded', phase: 'succeeded', reason: 'Succeeded', moving: false, state: 'finished', finishedAt: before(5), outcome: 'succeeded' },
  }),
} as const;

/** A step as the run read alone answers it, for the panel: its attempts, filing, cost and its session's last line. */
type StepRead = Pick<RunStepStatus, 'name' | 'attempts' | 'taskId' | 'spent' | 'budget' | 'lastLine'>;

/**
 * A step read alone: its one attempt from `from` minutes before `AS_OF` to `to` (null while it runs; `from` null for a step not filed
 * yet), what it spent, and its last line.
 */
const readStep = (name: string, from: number | null, to: number | null, usd: number | null, lastLine: string | null = null) => ({
  name,
  attempts:
    from === null
      ? { count: 0, latest: null }
      : {
          count: 1,
          latest: {
            startedAt: before(from),
            ended: to === null ? null : 'succeeded',
            endedAt: to === null ? null : before(to),
            reason: null,
            release: null,
            harness: null,
            model: null,
          },
        },
  taskId: from === null ? null : `${name}-task`,
  spent: usd === null ? null : spent(usd),
  budget: null,
  lastLine,
}) satisfies StepRead;

/** Each panel's run read alone, as staged on the targets: each step's time and cost, and the last line of the step it is on. */
export const READS: Record<'1sw7' | '72wy' | 'vqvd', { steps: StepRead[] }> = {
  '1sw7': {
    steps: [
      readStep('design', 100, 78, 1.72),
      readStep('implement', 40, null, 2.4, 'npx tsrs --noEmit -p apps/cli'),
      readStep('review', null, null, null),
      readStep('land', null, null, null),
    ],
  },
  '72wy': {
    steps: [
      readStep('design', 5, 0, 2.16, 'signed off: 4 questions for you'),
      readStep('implement', null, null, null),
      readStep('review', null, null, null),
      readStep('land', null, null, null),
    ],
  },
  vqvd: {
    steps: [
      readStep('implement', 70, 46, 2.31),
      readStep('review', 40, 28, 1.4),
      readStep('land', 20, 10, 1.87, 'check: landing.ts receipt — exit 1'),
    ],
  },
};

/** Runs at work: 1sw7 at work, one waiting on lgll, one for a run slot, one held, and vqvd waiting on you, its land failed. */
export const onTheFloor: RunList = listOf([VQVD, AT_WORK, WAITING_ON_LGLL[0], FOR_A_SLOT, HELD], { waiting: 1, inFlight: 4, onParts: 0, finished: 0 });

/** The runs in flight when nothing waits on you, as the list answers them: lgll being checked and two waiting on the checkout it holds. */
export const inFlightList: RunList = listOf([LGLL, ...WAITING_ON_LGLL], { waiting: 0, inFlight: 3, onParts: 0, finished: FINISHED_COUNT });

/** The first page of the finished runs, five of 123, as the list answers it, its next page's token given. */
export const finishedList: RunList = finishedOf({ waiting: 0, inFlight: 3, onParts: 0, finished: FINISHED_COUNT });

/** Nothing waits on you: three runs in flight, lgll being checked and two waiting on the checkout it holds; five finished of 123. */
export const nothingWaits = answering([LGLL, ...WAITING_ON_LGLL], { waiting: 0, inFlight: 3, onParts: 0, finished: FINISHED_COUNT });

/** The same, with one run waiting on you, its land failed its check. */
export const oneWaits = answering([VQVD, LGLL, ...WAITING_ON_LGLL], { waiting: 1, inFlight: 3, onParts: 0, finished: FINISHED_COUNT });

/**
 * A row in each state in flight, one waiting on lgll and one on the checkout lgll holds among them, and a card of each kind of wait on
 * you: one that asks questions, one whose check failed.
 */
export const everyState = answering(
  [ASKS, VQVD, AT_WORK, OVER_ITS_CAP, LGLL, WAITING_ON_LGLL[0], WAITING_ON_LGLL[1], FOR_A_SLOT, HELD],
  { waiting: 2, inFlight: 7, onParts: 0, finished: FINISHED_COUNT },
);

/** A run whose join stands at `state`, as the list says it: the book split in chapters, under the name `name`. */
const joiningRun = (name: string, brief: string, state: JoinState) => {
  const join = JOINS[state];
  const { phase, reason, on } = joinCodes(join);
  return run({
    name,
    brief,
    createdAt: before(240),
    steps: [
      stepOf('plan', 'succeeded', 'CheckPassed', 'verified', 'verified'),
      { ...step('split', 'succeeded', 'Sent', 'sent', 'sent'), sent: sentOf(join) },
      { ...step('join', phase, reason, 'joining', join.words), on, join, current: null },
      toCome('edit'),
    ],
    status: { ...IN_FLIGHT_STATE, state: 'onParts', phase: 'pending',
      atWork: { ms: 1_320_000, since: null, endedAt: before(60) }, reason: 'Waiting', on: 'parts', graph: JOIN_GRAPH, joining: joiningOf(join) },
  });
};

/** The part of a book that waits on the person at its gate, a run of its own. */
const ASKING_PART = run({
  name: 'chapter-4-r4',
  brief: 'book: chapter four, the harbour',
  createdAt: before(200),
  steps: [
    { ...step('draft', 'waiting', 'AwaitingApproval', 'awaiting approval', 'awaiting approval'), current: null },
    toCome('polish'),
  ],
  status: {
    status: 'awaiting approval',
    phase: 'waiting',
    reason: 'AwaitingApproval',
    state: 'waiting',
    moving: false,
    waitingOnYou: ['draft'],
    waitingOnYouWords: ['approve draft'],
    atWork: { ms: 840_000, since: null, endedAt: before(20) },
    gates: [{ step: 'draft' }],
  },
});

/** The steps every run of the waiting row has, in their order. */
const ROW_STEPS = ['outline', 'draft', 'polish'];

/**
 * A run that waits on the person, for the waiting row: `waits` its step that waits, those before it done and those after to come.
 * @param end Its id's last four characters.
 * @param brief Its title.
 * @param waits The step that waits, as the api serves it.
 * @param minutes How long it has waited.
 */
const waitingRun = (end: string, brief: string, waits: RunStepStatus, minutes: number) => {
  const at = ROW_STEPS.indexOf(waits.name);
  const base = run({
    name: `book-a-run-${end}`,
    brief,
    createdAt: before(240),
    steps: ROW_STEPS.map((name, i) =>
      i === at ? waits : i < at ? stepOf(name, 'succeeded', 'CheckPassed', 'verified', 'verified') : toCome(name),
    ),
    status: {
      ...WAITING_STATE,
      graph: chainOf(ROW_STEPS),
      gates: waits.approve === null ? [] : [{ step: waits.name }],
      waitingOnYou: [waits.name],
      waitingSince: before(minutes),
      atWork: { ms: 1_320_000, since: null, endedAt: before(minutes) },
      cost: spent(2.4),
    },
  });
  return { ...base, spec: { ...base.spec, steps: ROW_STEPS.map((name) => frozen(name, 'Writer')) } } satisfies Run;
};

/** The step `name` stopped by its check, with `more` of the check where the api offers fixes of it. */
const stoppedAt = (name: string, more: Partial<RunStepStatus> = {}) => ({
  ...step(name, 'failed', 'CheckFailed', 'failed', 'failed ✗ check (exit 1)'),
  verdict: { result: 'failed' as const, exit: 1 },
  ...more,
});

/** The five runs of the waiting row, one a kind of wait: at a gate, asking, stopped with a fix, stopped with none, and its answer sent. */
export const ROW_RUNS = {
  gate: waitingRun(
    'g8te',
    'book: the harbour chapter keeps the storm, and the lighthouse is told from the sea',
    { ...step('draft', 'waiting', 'AwaitingApproval', 'awaiting approval', 'awaiting approval'), approve: 'approve draft' },
    73,
  ),
  asks: waitingRun(
    'a5ks',
    'book: who tells the last chapter, the keeper or the girl',
    { ...step('outline', 'waiting', 'AwaitingAnswer', 'blocked', 'succeeded · BLOCKED'), via: 'closeout' },
    12,
  ),
  fix: waitingRun(
    'f1xs',
    'book: every name is spelled one way, from the first page to the last',
    stoppedAt('polish', {
      check: {
        name: 'spelling',
        command: 'npm run spelling',
        started: null,
        ended: null,
        taskId: null,
        verdict: { result: 'failed', exit: 1 },
        unblock: null,
        oomKilled: null,
        refused: null,
        blocker: severalOf({ run: 'book-a-run-f1xs', step: 'polish' }),
      },
    }),
    3,
  ),
  stop: waitingRun('s7op', 'book: the map of the coast', stoppedAt('draft'), 41),
  sent: waitingRun(
    's3nt',
    'book: a preface, or none',
    {
      ...step('outline', 'waiting', 'AwaitingAnswer', 'blocked', 'succeeded · BLOCKED'),
      via: 'closeout',
      pendingAsk: { act: 'retry', at: before(1) },
    },
    2,
  ),
} as const;

/** `runs` as the list of the runs not finished answers them, each waiting on the person. */
export const waitingList = (runs: Run[]) => listOf(runs, { waiting: runs.length, inFlight: 0, finished: 0 });

/** Two runs open on their parts, one of which waits on the person at its own gate, listed among what waits on them. */
export const joining = answering(
  [
    ASKING_PART,
    LGLL,
    joiningRun('book-the-harbour-b7k2', 'book: the harbour, in five chapters', 'asks'),
    joiningRun('book-the-river-q4m9', 'book: the river, in five chapters', 'waiting'),
  ],
  { waiting: 1, inFlight: 1, onParts: 2, finished: FINISHED_COUNT },
);

/**
 * The lines of the run `name` as the api builds them, its steps given none: what a part that reads a run's detail is seeded with.
 * @param name The run's name.
 */
export const linesOf = (name: string) => ({
  decide: `nemia decide ${name}`,
  refresh: `nemia refresh ${name}`,
  fromNote: null,
  steps: {},
  workflowPage: null,
});
