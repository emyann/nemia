import type { Blocker } from 'objects';
import type { WaitingRun } from '@/lib/api/runs';

/** The instant the stories' answer was read at. */
export const AS_OF = new Date('2026-10-12T17:11:00.000Z');

/** The codes and the words of a step verified by its check, of one at its gate, and of one that signed off blocked on a person's answer. */
const VERIFIED = {
  phase: 'succeeded',
  reason: 'CheckPassed',
  on: null,
  via: null,
  message: 'verified ✓',
  verdict: { result: 'passed', exit: 0 },
} as const;
const APPROVAL = {
  phase: 'waiting',
  reason: 'AwaitingApproval',
  on: null,
  via: null,
  message: 'awaiting approval',
  verdict: null,
} as const;
const BLOCKED = {
  phase: 'waiting',
  reason: 'AwaitingAnswer',
  on: null,
  via: 'closeout',
  message: 'succeeded · BLOCKED',
  verdict: null,
} as const;

const WAITED = { phase: 'pending', reason: 'Waiting', on: 'run', via: null, message: 'waiting on runs', verdict: null } as const;
const PENDING = { phase: 'pending', reason: 'Pending', on: null, via: null, message: 'pending', verdict: null } as const;

/** A step of `RUN`, by its name and its codes, with nothing a person is asked. */
const step = (
  name: string,
  codes: typeof VERIFIED | typeof APPROVAL | typeof BLOCKED | typeof WAITED | typeof PENDING | typeof FAILED_CODES | typeof ROUND_CODES,
  i: number | null,
) => ({
  name,
  ...codes,
  raise: null,
  timeline: [],
  filed: null,
  spec: null,
  taskId: i === null ? null : `t-${i}`,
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

/** A run at its last gate, its title long enough to run over the copy control under it on one line of the wide card. */
export const RUN: WaitingRun = {
  labels: {},
  id: 'lay-the-diamond-top-e2e4',
  repo: '/code/app',
  factory: 'nemia',
  place: 'git',
  work: null,
  brief: 'A title that runs over the copy control of its card',
  workflowDir: '/code/app/workflows/dev',
  try: null,
  baseRef: null,
  branch: null,
  isolate: null,
  createdAt: '2026-10-12T15:02:00.000Z',
  startedAt: '2026-10-12T15:02:00.000Z',
  cancelledAt: null,
  pruned: null,
  onDisk: { worktrees: true, files: true },
  setup: [],
  teardown: null,
  owes: [],
  read: null,
  gates: [{ step: 'land' }],
  warning: null,
  kinds: [],
  after: [],
  context: [],
  waiting: null,
  holdUntil: [],
  holding: null,
  assignee: null,
  status: 'awaiting approval',
  phase: 'waiting',
  reason: 'AwaitingApproval',
  on: null,
  via: null,
  moving: false,
  cost: null,
  atWork: null,
  tokens: null,
  steps: [step('design', VERIFIED, 0), step('implement', VERIFIED, 1), step('review', VERIFIED, 2), step('land', APPROVAL, 3)],
  graph: {
    roots: ['design'],
    edges: [
      { from: 'design', to: 'implement', kind: 'after' },
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'review', to: 'land', kind: 'after' },
      { from: 'review', to: 'implement', kind: 'loop', rounds: 3 },
    ],
    nodes: [
      { name: 'design', kind: 'step' },
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'land', kind: 'step' },
    ],
  },
  waitingOnYou: ['land'],
  waitingOnYouWords: ['approve land'],
  toDecide: null,
  wallMs: 7_740_000,
  finishedAt: null,
  clock: null,
  stepCosts: null,
  waitingSince: '2026-10-12T16:40:00.000Z',
};

/** The step whose name runs long: longer than a narrow card's foot holds beside Open the run. */
export const LONG_STEP = 'review-the-security-of-the-change';

/** `RUN` with its last step, at its gate, named `LONG_STEP`: the button says Approve all the same. */
export const LONG_APPROVAL: WaitingRun = {
  ...RUN,
  gates: [{ step: LONG_STEP }],
  steps: [...RUN.steps.slice(0, 3), step(LONG_STEP, APPROVAL, 3)],
  graph: {
    roots: ['design'],
    edges: [...RUN.graph.edges.filter((e) => e.to !== 'land'), { from: 'review', to: LONG_STEP, kind: 'after' }],
    nodes: [...RUN.graph.nodes.filter((n) => n.name !== 'land'), { name: LONG_STEP, kind: 'step' }],
  },
  waitingOnYou: [LONG_STEP],
  waitingOnYouWords: [`approve ${LONG_STEP}`],
};

/** `RUN` with its last step signed off blocked on a person's answer, at no gate: the button says Answer. */
export const ANSWER: WaitingRun = {
  ...RUN,
  gates: [],
  status: 'waiting',
  reason: 'AwaitingAnswer',
  via: 'closeout',
  steps: [...RUN.steps.slice(0, 3), step('land', BLOCKED, 3)],
  waitingOnYouWords: ['answer land'],
};

/** The run whose landing failed, which the run of `WAITS_ON_RUNS` names. */
export const FAILED_LANDING = 'factory-proposals-get-a-titl-f0k9';

/**
 * `RUN` before its first step, waiting on three runs, the second of which failed its landing, so it will not finish without a person:
 * its card names that run and how many more it waits on.
 */
export const WAITS_ON_RUNS: WaitingRun = {
  ...RUN,
  gates: [],
  status: 'waiting',
  phase: 'pending',
  reason: 'Waiting',
  on: 'run',
  steps: [step('design', WAITED, null), step('implement', PENDING, null), step('review', PENDING, null), step('land', PENDING, null)],
  after: ['board-proposals-list-bpa6', FAILED_LANDING, 'board-proposals-page-7euy'],
  waiting: {
    runs: [
      { run: 'board-proposals-list-bpa6', missing: false, cancelledAt: null, failed: false },
      { run: FAILED_LANDING, missing: false, cancelledAt: null, failed: true },
      { run: 'board-proposals-page-7euy', missing: false, cancelledAt: null, failed: false },
    ],
    word: 'waiting on runs',
    message: null,
    blockers: [],
    waitingOnYou: true,
  },
  waitingOnYou: [],
  waitingOnYouWords: [],
};

/** A step of `RUN` whose check failed, with the check as the store serves it. */
const FAILED_CODES = {
  phase: 'failed',
  reason: 'CheckFailed',
  on: null,
  via: null,
  message: 'failed ✗ check',
  verdict: { result: 'failed', exit: 1 },
} as const;

/** A loop of `RUN` that asks for a round past its last. */
const ROUND_CODES = { phase: 'waiting', reason: 'AwaitingRound', on: null, via: null, message: 'out of rounds', verdict: null } as const;

/** What a failed check answers: why, and a fix to press. */
const stoppedBy = (message: string) =>
  ({ reason: 'CheckFailed', message, remedies: [{ name: 'Check again', acts: [] }], pressable: true }) satisfies Blocker;

/** A check as the store serves it, the fields a failed one differs by given. */
const checkOf = (name: string, over: Partial<NonNullable<WaitingRun['steps'][number]['check']>>) => ({
  name,
  command: 'npm test',
  started: null,
  ended: null,
  taskId: null,
  verdict: null,
  unblock: null,
  oomKilled: null,
  refused: null,
  ...over,
});

/** `RUN` with its `implement` step's check failed: `check` is what the store serves of it. */
const failedCheck = (check: NonNullable<WaitingRun['steps'][number]['check']>) =>
  ({
    ...RUN,
    gates: [],
    status: 'waiting',
    reason: 'AwaitingAnswer',
    steps: [
      step('design', VERIFIED, 0),
      { ...step('implement', FAILED_CODES, 1), check },
      step('review', PENDING, null),
      step('land', PENDING, null),
    ],
    waitingOnYou: ['implement'],
    waitingOnYouWords: ['retry implement'],
  }) satisfies WaitingRun;

/** A check that ran a command, the machine's OOM killer ended a process of. */
export const LOCAL_OOM = failedCheck(
  checkOf('local', {
    taskId: 't-1-local',
    verdict: { result: 'failed', exit: 137 },
    blocker: stoppedBy('The machine ran out of memory while the check local ran, so it judged nothing.'),
    oomKilled: 'machine',
    refused: { exit: 'exit 137', stdout: null, stderr: { lines: ['Killed'], truncated: false }, unreadable: null },
  }),
);

/** A check that waits on a condition its writer wrote False. */
export const CI_RED = failedCheck(
  checkOf('ci', {
    command: 'condition: ci',
    blocker: stoppedBy('e2e shard 4 failed. Read the Actions run for its lines.'),
    condition: {
      name: 'ci',
      try: 1,
      status: 'False',
      message: 'e2e shard 4 failed. Read the Actions run for its lines.',
      writtenAt: '2026-10-12T16:40:00.000Z',
      lastTransitionTime: '2026-10-12T16:40:00.000Z',
      reason: null,
      subject: null,
      link: null,
      unblock: null,
    },
  }),
);

/** A condition whose writer's sentence runs past the card's line. */
export const TURN_UNFINISHED = failedCheck(
  checkOf('turn', {
    command: 'condition: turn',
    blocker: stoppedBy('A merge is left unfinished in the worktree.'),
    condition: {
      name: 'turn',
      try: 1,
      status: 'False',
      message: 'A merge is left unfinished in the worktree. Run git merge --abort there, then recheck.',
      writtenAt: '2026-10-12T16:40:00.000Z',
      lastTransitionTime: '2026-10-12T16:40:00.000Z',
      reason: null,
      subject: null,
      link: null,
      unblock: null,
    },
  }),
);

/** `RUN` whose `review` loop is out of rounds, with the fix the store serves of it. */
export const OUT_OF_ROUNDS = {
  ...RUN,
  gates: [],
  status: 'waiting',
  reason: 'AwaitingRound',
  steps: [
    step('design', VERIFIED, 0),
    step('implement', VERIFIED, 1),
    {
      ...step('review', ROUND_CODES, 2),
      blocker: { ...stoppedBy('It asked for round 4, and its 3 rounds are spent.'), reason: 'AwaitingRound' },
    },
    step('land', PENDING, null),
  ],
  waitingOnYou: ['review'],
  waitingOnYouWords: ['out of rounds'],
} satisfies WaitingRun;
