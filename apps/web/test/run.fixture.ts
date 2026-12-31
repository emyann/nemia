/**
 * A run's page's reads as the api answers them, every key the board reads and each union in its shapes: a run's detail (`detail`, its
 * steps from `step`), the reads it is composed from (`readsOf`), a run as a list has it (`summary`, its steps from `listedStep`), its
 * decision (`decidable`), a step's conversation (`transcript`) and its try's path (`stepPath`). Each takes keys to put over its own.
 */
import type * as RunObject from 'objects';
import type { Decidable } from '../src/lib/api/decision.ts';
import type { ListedRun, WaitingRun } from '../src/lib/api/runs.ts';
import type { RunStep, RunView } from '../src/lib/api/judged.ts';
import type { MachineGraph, StepPath, StepTranscript } from '../src/lib/api/steps.ts';
import type { StepTry } from '../src/lib/api/tries.ts';
import type { StepUsed } from '../src/lib/api/usage.ts';

import { runTimelineQuery, type RunLines } from '../src/lib/api/run.ts';
import type { RunDetail, StepView } from '../src/lib/runView.ts';
import { stepsStamp, stepStamp } from '../src/lib/lifecyclePath.ts';
import { joinCodes, JOINS, type JoinState } from '../.storybook/fixtures/join.ts';

type Step = StepView;
type TimelineTotal = RunDetail['timeline']['run'];

/** A step's codes as the api carries them beside its word. */
type Codes = Pick<Step, 'phase' | 'reason' | 'on' | 'via' | 'verdict' | 'checking'>;

/** The codes of a check that passed, runs, refused with exit 1, or did not finish. */
export const PASSED = { result: 'passed', exit: 0 } as const;
const RUNNING = { result: 'running', exit: null } as const;
export const EXIT_1 = { result: 'failed', exit: 1 } as const;
export const UNFINISHED = { result: 'unfinished', exit: null } as const;

/**
 * The codes the api carries beside each word a test names a step by, as the listing sets them where it builds that word
 * (`agent-orchestrator`'s list.ts): a row is built from its word and these, never the board's reading of the word.
 */
const CODES = {
  pending: { phase: 'pending', reason: 'Pending', on: null, via: null, verdict: null },
  waiting: { phase: 'pending', reason: 'Pending', on: null, via: null, verdict: null },
  'waiting on r-0': { phase: 'pending', reason: 'Waiting', on: 'run', via: null, verdict: null },
  'waiting on r-0 (cancelled)': { phase: 'pending', reason: 'Waiting', on: 'run', via: null, verdict: null },
  'waiting on p': { phase: 'pending', reason: 'Waiting', on: 'run', via: null, verdict: null },
  'waiting on p (cancelled)': { phase: 'pending', reason: 'Waiting', on: 'run', via: null, verdict: null },
  'waiting for a run slot (2 of 2 in flight)': { phase: 'pending', reason: 'Waiting', on: 'limit', via: null, verdict: null },
  'waiting for a run slot': { phase: 'pending', reason: 'Waiting', on: 'limit', via: null, verdict: null },
  'waiting on the pause': { phase: 'pending', reason: 'Waiting', on: 'pause', via: null, verdict: RUNNING },
  running: { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  working: { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  'running (working)': { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  'working (quiescent)': { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  starting: { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  'between attempts': { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  'running (blocked)': { phase: 'running', reason: 'Running', on: null, via: null, verdict: null },
  checking: { phase: 'running', reason: 'Checking', on: null, via: null, verdict: RUNNING, checking: 'command' },
  'checking, on a condition': { phase: 'running', reason: 'Checking', on: null, via: null, verdict: RUNNING, checking: 'condition' },
  'needs-human': { phase: 'waiting', reason: 'AwaitingAnswer', on: null, via: 'session', verdict: null },
  'awaiting approval': { phase: 'waiting', reason: 'AwaitingApproval', on: null, via: null, verdict: null },
  'succeeded · BLOCKED': { phase: 'waiting', reason: 'AwaitingAnswer', on: null, via: 'closeout', verdict: null },
  'rounds exhausted': { phase: 'waiting', reason: 'AwaitingRound', on: null, via: null, verdict: null },
  'over budget $4.25 of $3': { phase: 'waiting', reason: 'OverBudget', on: null, via: null, verdict: null },
  'over budget $2.10 of $2': { phase: 'waiting', reason: 'OverBudget', on: null, via: null, verdict: null },
  'over budget $1.50 of $1': { phase: 'waiting', reason: 'OverBudget', on: null, via: null, verdict: null },
  'over budget — implement $2.10 of $2': { phase: 'waiting', reason: 'OverBudget', on: null, via: null, verdict: null },
  'budget exhausted': { phase: 'waiting', reason: 'BudgetExhausted', on: null, via: null, verdict: null },
  'budget exhausted $3.02 of $3': { phase: 'waiting', reason: 'BudgetExhausted', on: null, via: null, verdict: null },
  unsigned: { phase: 'waiting', reason: 'Unsigned', on: null, via: null, verdict: null },
  denied: { phase: 'waiting', reason: 'Denied', on: null, via: null, verdict: null },
  'verified ✓': { phase: 'succeeded', reason: 'CheckPassed', on: null, via: null, verdict: PASSED },
  unverified: { phase: 'succeeded', reason: 'Succeeded', on: null, via: null, verdict: null },
  'unverified · done': { phase: 'succeeded', reason: 'Succeeded', on: null, via: null, verdict: null },
  succeeded: { phase: 'succeeded', reason: 'Succeeded', on: null, via: null, verdict: null },
  failed: { phase: 'failed', reason: 'Failed', on: null, via: null, verdict: null },
  'failed ✗ check (exit 1)': { phase: 'failed', reason: 'CheckFailed', on: null, via: null, verdict: EXIT_1 },
  'failed ✗ check (exit 137)': { phase: 'failed', reason: 'CheckFailed', on: null, via: null, verdict: { result: 'failed', exit: 137 } },
  'failed ✗ check (unfinished)': { phase: 'failed', reason: 'CheckFailed', on: null, via: null, verdict: UNFINISHED },
  'unverified · closeout unreadable': { phase: 'failed', reason: 'UnreadableCloseout', on: null, via: null, verdict: null },
  stopped: { phase: 'stopped', reason: 'Stopped', on: null, via: null, verdict: null },
  unreadable: { phase: 'failed', reason: 'Unknown', on: null, via: null, verdict: null },
  unknown: { phase: 'pending', reason: 'Unknown', on: null, via: null, verdict: null },
} as const satisfies Record<string, Codes>;

/** A word a test names a step by, whose codes `CODES` holds. */
export type Word = keyof typeof CODES;

/** A step's codes and its word, as a row of the api carries them: `message`. */
export const coded = (word: Word) => {
  const made: Codes & { message: string } = { ...CODES[word], message: word };
  return made;
};

/** A try's codes and its word: as `coded`, with no verdict, which a try carries on its check. */
export const triedAs = (word: Word) =>
  ({
    phase: CODES[word].phase,
    reason: CODES[word].reason,
    on: CODES[word].on,
    via: CODES[word].via,
    message: word,
  }) satisfies Pick<StepTry, 'phase' | 'reason' | 'on' | 'via' | 'message'>;

/** What a try's session consumed, measured in part: a count nobody measured is absent. */
const used = (extra: Partial<StepUsed> = {}) =>
  ({
    usage: { responses: 12, costUsd: 1.25, inputTokens: 9_000 },
    used: '12 responses',
    cost: '$1.25',
    costUsd: 1.25,
    apiMs: 42_000,
    toolMs: null,
    read: 'read 21.4M · wrote 412k · peak 167k',
    peak: 'large',
    rebuilt: 0,
    ...extra,
  }) satisfies StepUsed;

/** The run's time on the clock, or a round's with `loop`. */
const total = (extra: Partial<TimelineTotal> = {}) =>
  ({
    loop: null,
    round: null,
    tasks: 2,
    inFlight: 0,
    queuedMs: 1_000,
    ranMs: 60_000,
    wallMs: 61_000,
    queued: '1s',
    ran: '1m',
    wall: '1m 1s',
    cost: { usd: 1.25, measured: 1, unmeasured: 0, said: '$1.25' },
    ...extra,
  }) satisfies TimelineTotal;

/** A step of a run's detail signed off after a try replaced by a nudge: a closeout naming each kind of file, a check that refused. */
const stepOf = (extra: Partial<Step> = {}) =>
  ({
    name: 'implement',
    spec: {
      harness: 'claude',
      model: 'opus',
      effort: 'high',
      context: null,
      after: ['design'],
      place: null,
      resume: null,
      fence: 'dontAsk',
      sandbox: null,
      tools: ['Read', 'Edit'],
      deadlineSeconds: 3600,
      loop: null,
      rounds: null,
    },
    filed: {
      model: 'opus',
      askedModel: null,
      memory: null,
      effort: 'high',
      contextTokens: null,
      fence: 'dontAsk',
      runsIn: { mode: 'dontAsk', by: 'filed' },
      tools: null,
      deadlineSeconds: 3600,
      remote: { name: 'far', address: 'https://far.example/a2a' },
      bridge: null,
    },
    body: 'Build it.',
    told: null,
    layers: null,
    taskParts: null,
    taskId: 't-2',
    workspace: '/work/tree',
    files: [{ path: 'out/report.md', name: 'report.md', url: '/api/runs/r-1/steps/implement/files/report.md', kind: 'text', size: 12 }],
    filesError: null,
    branch: 'wf/r-1/implement',
    phase: 'failed',
    reason: 'CheckFailed',
    on: null,
    via: null,
    message: 'failed (check)',
    verdict: EXIT_1,
    note: 'try 2',
    roundDue: false,
    commands: { approve: 'nemia approve r-1 implement', retry: 'nemia retry r-1 implement', say: 'nemia say r-1 implement' },
    needs: null,
    waitingFor: null,
    approve: 'approve implement',
    denied: { words: 'denied: Skill(look)', calls: ['Skill(look)'], unchecked: [] },
    sessionUnread: null,
    queuedFor: null,
    gate: { awaiting: false, approval: { try: 2, at: '2026-09-30T05:10:00.000Z', message: 'Go.' } },
    lastLine: null,
    said: [{ at: '2026-09-30T05:05:00.000Z', attempt: 1, text: 'Widen it.', after: null }],
    asked: { try: 3, mode: 'recheck', model: null, message: null, stopFirst: false },
    closeout: {
      outcome: 'done',
      summary: 'Built.',
      needs: null,
      apiVersion: null,
      body: null,
      values: [],
      refused: [],
      artifacts: [
        {
          path: 'shot.png',
          state: 'kept',
          name: 'shot.png',
          url: '/api/runs/r-1/steps/implement/files/shot.png',
          kind: 'image',
          size: 2048,
        },
        { path: 'old.log', state: 'removed', name: 'old.log', kind: 'text', size: 12 },
        { path: 'RESPONSE.md' },
      ],
      output: { notes: [], noNotes: 'none' },
      missing: ['replies'],
      replies: [{ finding: 'a.ts:1', answer: 'fixed', why: 'Cut.' }],
      schema: { notes: { type: 'array' } },
      tallies: [],
      questions: [
        {
          field: 'open',
          questions: [
            { title: 'Which?', body: 'Pick.', options: [{ label: 'A', meaning: 'the first' }], recommended: 'A', multiple: false },
          ],
        },
      ],
      raw: { outcome: 'done' },
    },
    unreadable: null,
    check: {
      name: 'check',
      command: 'npm test',
      started: null,
      ended: null,
      taskId: 't-3',
      verdict: EXIT_1,
      unblock: null,
      oomKilled: null,
      refused: { exit: 'exit 1', stdout: null, stderr: { lines: ['boom'], truncated: false }, unreadable: null },
    },
    attempts: {
      count: 1,
      latest: {
        startedAt: '2026-09-30T05:02:00.000Z',
        ended: 'failed',
        endedAt: '2026-09-30T05:09:00.000Z',
        reason: null,
        release: null,
        harness: null,
        model: null,
      },
    },
    used: used(),
    spent: { usd: 1.25, measured: 1, unmeasured: 0, said: '$1.25' },
    budget: { usd: 3, said: '$3', of: '$1.25 of $3', over: false },
    raise: { by: 'retry', above: 1.25, said: 'raise it', modes: ['continue', 'fresh', 'recheck'], own: 'failed (check)' },
    read: true,
    current: { try: 2, round: 1, phase: 'failed', reason: 'CheckFailed', outcome: 'done', summary: 'Built.', verdict: EXIT_1 },
    tries: [
      {
        try: 1,
        round: 1,
        cause: 'continue',
        current: false,
        taskId: 't-1',
        note: null,
        phase: 'failed',
        reason: 'Failed',
        on: null,
        via: null,
        message: 'failed',
        attempts: { count: 1, latest: null },
        check: null,
        closeout: null,
        asked: null,
        unreadable: { error: 'no closeout', raw: 'what it said' },
        answer: 'try harder',
      },
      {
        try: 2,
        round: 1,
        cause: null,
        current: true,
        taskId: 't-2',
        note: 'nudged',
        phase: 'failed',
        reason: 'CheckFailed',
        on: null,
        via: null,
        message: 'failed (check)',
        attempts: { count: 1, latest: null },
        check: {
          name: 'check',
          command: 'npm test',
          started: null,
          ended: null,
          taskId: 't-3',
          verdict: EXIT_1,
          unblock: null,
          oomKilled: null,
          refused: null,
        },
        closeout: null,
        asked: null,
        unreadable: null,
        answer: null,
      },
    ],
    shown: 2,
    timeline: [
      {
        try: 1,
        round: 1,
        session: {
          taskId: 't-1',
          at: 'ended',
          filedAt: '2026-09-30T05:01:00.000Z',
          spawnedAt: '2026-09-30T05:02:00.000Z',
          endedAt: '2026-09-30T05:03:00.000Z',
          attempts: 1,
          queuedMs: 60_000,
          ranMs: 60_000,
          queued: '1m',
          ran: '1m',
        },
        sessionOf: null,
        said: null,
        ran: { spawnedAt: '2026-09-30T05:02:00.000Z', endedAt: '2026-09-30T05:03:00.000Z', ms: 60_000, said: '1m' },
        skills: null,
        check: null,
        used: null,
      },
      {
        try: 2,
        round: 1,
        session: null,
        sessionOf: 1,
        said: "its session is try 1's, checked again",
        ran: null,
        skills: null,
        check: null,
        used: used({ usage: null, peak: null }),
      },
    ],
    ...extra,
  }) satisfies Step;

/**
 * A step of a run's detail (`stepOf`); where `extra` gives its tries and not its `current`, its current is the short of the try that is,
 * as the api serves it, so the tries and the run's own answer say the same.
 */
export const step = (extra: Partial<Step> = {}) => {
  const base = stepOf(extra);
  if (Object.hasOwn(extra, 'current') || !Object.hasOwn(extra, 'tries')) return base;
  const now = [...base.tries].reverse().find((t) => t.current);
  return {
    ...base,
    current: now
      ? {
          try: now.try,
          round: now.round,
          phase: now.phase,
          reason: now.reason,
          outcome: now.closeout?.outcome ?? null,
          summary: now.closeout?.summary ?? null,
          verdict: now.check?.verdict ?? null,
        }
      : null,
  } satisfies Step;
};

/** A run's detail, as `GET /api/runs/r-1` answers it: from an inbox card, pruned, waiting and held, its steps `step`'s. */
export const detail = (extra: Partial<RunDetail> = {}) =>
  ({
    labels: {},
    id: 'r-1',
    factory: null,
    brief: 'Decode the reads',
    decide: 'nemia decide r-1',
    repo: '/work/repo',
    place: 'git',
    work: null,
    workflowDir: '/work/workflows/build',
    workflowPage: null,
    try: null,
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    createdAt: '2026-09-30T05:00:00.000Z',
    startedAt: '2026-09-30T05:01:00.000Z',
    cancelledAt: null,
    pruned: {
      at: '2026-09-30T06:00:00.000Z',
      worktrees: [{ path: '/work/tree', bytes: 1024 }],
      artifacts: { at: '2026-09-30T06:00:00.000Z', bytes: 2048 },
    },
    onDisk: { worktrees: false, files: true },
    setup: [],
    teardown: null,
    owes: [],
    after: ['r-0'],
    from: { inbox: 'decode-reads' },
    fromNote: 'from the inbox card decode-reads',
    waiting: {
      runs: [{ run: 'r-0', missing: false, cancelledAt: null, failed: false }],
      word: 'waiting on r-0',
      blockers: [],
      message: 'wait',
      waitingOnYou: false,
    },
    context: [],
    holdUntil: ['r-0'],
    assignee: null,
    holding: {
      at: '2026-09-30T05:00:00.000Z',
      runs: [{ run: 'r-0', missing: false, cancelledAt: null, failed: false, released: false }],
      word: 'held until r-0 succeeds',
      blockers: [],
      message: 'wf hold r-1 --off',
      waitingOnYou: true,
    },
    status: 'running',
    phase: 'pending',
    reason: 'Waiting',
    on: 'run',
    via: null,
    moving: true,
    cost: { usd: 1.25, measured: 1, unmeasured: 0, said: '$1.25' },
    atWork: null,
    tokens: null,
    read: { said: 'read 21.4M', peak: 'cap', rebuilt: 1 },
    waitingOnYou: ['implement'],
    waitingOnYouWords: ['approve implement'],
    toDecide: { kind: 'result', branches: ['wf/r-1/implement'], said: 'merge', command: 'git merge' },
    gates: [{ step: 'implement' }],
    warning: null,
    kinds: [],
    refresh: 'nemia refresh r-1',
    graph: {
      roots: ['implement'],
      edges: [
        { from: 'implement', to: 'review', kind: 'after' },
        { from: 'review', to: 'implement', kind: 'loop', rounds: 3 },
      ],
      nodes: [
        { name: 'implement', kind: 'step' },
        { name: 'review', kind: 'step' },
      ],
    },
    steps: [step()],
    timeline: { rounds: [total({ loop: 'review', round: 1 })], run: total() },
    ...extra,
  }) satisfies RunDetail;

/** A run's decision with every fact of it: a branch in each standing, a radius and a git error, a sensitive diff. */
export const decidable = (extra: Partial<Decidable> = {}) =>
  ({
    standings: [
      { branch: 'wf/r-1/a', where: 'on', said: 'on main', stat: null, merge: null },
      {
        branch: 'wf/r-1/b',
        where: 'ahead',
        commits: 2,
        said: 'ahead by 2',
        stat: '2 files: +3 −1',
        merge: { clean: false, conflicts: ['a.ts'], said: 'conflicts in a.ts' },
      },
      { branch: 'wf/r-1/c', where: 'ahead', commits: 1, said: 'ahead by 1', stat: null, merge: { clean: true, said: 'merges clean' } },
      { branch: 'wf/r-1/d', where: 'ahead', commits: 1, said: 'ahead by 1', stat: null, merge: { error: 'no git', said: 'cannot tell' } },
      { branch: 'wf/r-1/e', where: 'gone', said: 'gone', stat: null, merge: null },
      {
        branch: 'wf/r-1/f',
        where: 'unread',
        why: 'the place was not heard: timed out',
        said: 'wf/r-1/f: where it stands is not read (the place was not heard: timed out)',
        stat: null,
        merge: null,
      },
    ],
    touched: [
      {
        branch: 'wf/r-1/b',
        radius: {
          changes: [
            { path: 'a.ts', added: 2, removed: 1 },
            { path: 'b.png', from: 'old.png', added: null, removed: null },
          ],
          groups: [{ name: '(root)', files: 2, added: 2, removed: 1, binary: 1 }],
          agentFacing: ['CLAUDE.md'],
          checkAffecting: ['package.json'],
          lessons: [{ path: 'CLAUDE.md', added: 2, removed: 0 }],
        },
      },
      { branch: 'wf/r-1/e', radius: { error: 'no such branch' } },
    ],
    lesson: { said: 'CLAUDE.md +2 −0', state: 'written' },
    sensitive: [{ branch: 'wf/r-1/b', files: [{ path: 'package.json', lines: ['+x'], cut: 0 }], error: null }],
    used: { implement: used() },
    total: used(),
    cost: '$1.25',
    overBudget: null,
    skills: [],
    unloaded: null,
    commands: [{ label: 'merge it', command: 'git merge wf/r-1/b', said: null, step: null, act: null }],
    awaiting: { branches: ['wf/r-1/b'], direct: false },
    collisions: {
      onto: 'main',
      base: [
        { branch: 'wf/r-1/b', clean: false, conflicts: ['a.ts'], said: 'conflicts in a.ts' },
        { branch: 'wf/r-1/c', clean: true, said: 'merges clean' },
        { branch: 'wf/r-1/d', error: 'no git', said: 'cannot tell' },
      ],
      inFlight: ['r-2', 'r-3', 'r-4'],
      colliding: [
        { run: 'r-2', branch: 'wf/r-2/x', ours: 'wf/r-1/b', merge: { clean: false, conflicts: ['a.ts'] }, said: "conflicts with r-2's x" },
        {
          run: 'r-4',
          branch: 'wf/r-4/x',
          ours: 'wf/r-1/c',
          merge: { error: 'no git' },
          said: "whether it merges onto r-4's x is not known",
        },
      ],
      said: 'collides with 1 of the 3 runs in flight on main: r-2; whether it collides with r-4 is not known',
    },
    ...extra,
  }) satisfies Decidable;

/** A step's conversation: a line said, a tool called and its result. */
export const transcript = (extra: Partial<StepTranscript> = {}) =>
  ({
    events: [
      { id: 'e-1', at: '2026-09-30T05:02:00.000Z', role: 'assistant', kind: 'text', text: 'Reading.' },
      { id: 'e-2', at: '2026-09-30T05:02:01.000Z', role: 'assistant', kind: 'tool_use', tool: { name: 'Read', input: { path: 'a.ts' } } },
      { id: 'e-2', at: '2026-09-30T05:02:02.000Z', role: 'user', kind: 'tool_result', result: { text: 'x', isError: false } },
    ],
    cursor: 'c-3',
    live: true,
    open: true,
    ...extra,
  }) satisfies StepTranscript;

/** The lifecycle a path walks, one edge under a guard and one without, and a verb a person writes from outside it. */
export const machine = (extra: Partial<MachineGraph> = {}) =>
  ({
    initial: 'queued',
    states: ['queued', 'running', 'done'],
    final: ['done'],
    edges: [
      { from: 'queued', event: 'start', guard: 'hasSlot', to: 'running', action: 'spawn' },
      { from: 'running', event: 'exit', to: 'done', action: 'record' },
    ],
    verbs: [{ verb: 'close', entry: 'closed', by: 'person', from: ['running'], to: 'done', guard: 'awaitsWord' }],
    ...extra,
  }) satisfies MachineGraph;

/** A try's task, its path through the runtime's lifecycle, and the lifecycle it walks. */
export const stepPath = (extra: Partial<StepPath> = {}) =>
  ({
    taskId: 't-2',
    try: 2,
    path: [
      { state: 'queued', event: 'filed', at: '2026-09-30T05:01:00.000Z' },
      { state: 'running', event: 'spawned', at: '2026-09-30T05:02:00.000Z' },
    ],
    lifecycle: machine(),
    ...extra,
  }) satisfies StepPath;

/** A step as a list's run carries it, with `word`'s codes, its task `t-<i>`, nothing frozen of it and nothing asked of a person. */
export const listedStep = (name: string, word: Word, i: number, extra: Partial<RunStep> = {}) =>
  ({
    name,
    ...coded(word),
    raise: null,
    filed: null,
    spec: null,
    taskId: `t-${i}`,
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
  }) satisfies RunStep;

/**
 * `step` stopped by a check that did not pass.
 * @param step The step.
 * @param message What the check says went wrong.
 * @param fix Its recommended fix's name, null for none.
 * @param pressable Whether it can still be acted on.
 */
export const blocked = (step: RunStep, message: string, fix: string | null, pressable = true) => {
  const check = {
    name: 'check',
    command: 'npm test',
    started: null,
    ended: null,
    taskId: null,
    verdict: null,
    refused: null,
    unblock: null,
    oomKilled: null,
    blocker: { reason: 'CheckFailed', message, remedies: fix === null ? [] : [{ name: fix, hint: 'Do it.' }], pressable },
  } satisfies RunStep['check'];
  return { ...step, check };
};

/** A step as the run froze it, given the agent `agent`: what `agentOf` reads. */
export const givenAgent = (agent: string) => ({ ...step().spec!, agent }) satisfies NonNullable<RunStep['spec']>;

/** The attempts of a step whose session started at `at` and still runs: what `sinceOf` reads. */
export const atWorkSince = (at: string) =>
  ({
    count: 1,
    latest: { startedAt: at, ended: null, endedAt: null, reason: null, release: null, harness: null, model: null },
  }) satisfies RunStep['attempts'];

/**
 * A run as a list answers it, in flight, with one step per `[name, word]` carrying that word's codes (`listedStep`), and `extra` over
 * it.
 */
export const summary = (steps: ReadonlyArray<readonly [string, Word]>, extra: Partial<RunView> = {}) =>
  ({
    labels: {},
    id: 'r-1',
    repo: '/code/app',
    factory: null,
    place: 'git',
    work: null,
    brief: 'Do the thing',
    workflowDir: '/code/app/workflows/dev',
    try: null,
    baseRef: null,
    branch: null,
    isolate: null,
    createdAt: '2026-09-13T00:00:00.000Z',
    startedAt: null,
    cancelledAt: null,
    pruned: null,
    onDisk: { worktrees: true, files: true },
    setup: [],
    teardown: null,
    owes: [],
    status: 'running',
    phase: 'running',
    reason: 'Running',
    on: null,
    via: null,
    moving: true,
    cost: null,
    atWork: null,
    tokens: null,
    read: null,
    steps: steps.map(([name, word], i) => listedStep(name, word, i)),
    graph: { roots: [], edges: [], nodes: [] },
    waitingOnYou: [],
    waitingOnYouWords: [],
    gates: [],
    warning: null,
    kinds: [],
    after: [],
    waiting: null,
    context: [],
    holdUntil: [],
    holding: null,
    assignee: null,
    toDecide: null,
    ...extra,
  }) satisfies RunView;

/**
 * The join of the run the stories split in chapters, as the list says a step, in the state `state` (`JOINS`).
 * @param state The state the join stands in.
 */
export const joinStep = (state: JoinState) => {
  const join = JOINS[state];
  return { ...listedStep('join', 'waiting', 1), ...joinCodes(join), message: join.words, join } satisfies RunView['steps'][number];
};

/** `run` as the light answer lists one in flight: its wall time, no end, and no clock but the one `clock` gives. */
export const listed = (run: RunView, wallMs = 0, clock: ListedRun['clock'] = null) =>
  ({
    ...run,
    wallMs,
    finishedAt: null,
    clock,
  }) satisfies ListedRun;

/**
 * `run` as the light answer lists one that waits on a person: listed, with the breakdowns and the start of its present wait `extra`
 * gives, none by default.
 */
export const waitingRun = (run: RunView, extra: Partial<Pick<WaitingRun, 'wallMs' | 'clock' | 'stepCosts' | 'waitingSince'>> = {}) =>
  ({
    ...listed(run),
    stepCosts: null,
    waitingSince: null,
    ...extra,
  }) satisfies WaitingRun;

/** A run behind on an agent, and on a skill a step already ran on the older one of: what the run page draws the drift from. */
export const behind = () =>
  detail({
    kinds: [
      { kind: 'agent', name: 'coder', pinned: 5, now: 6 },
      { kind: 'skill', name: 'look', pinned: 1, now: 2, step: 'implement' },
    ],
  }) satisfies RunDetail;

/** A run behind no revision: no `kinds`, and nothing drawn. */
export const unpinned = () => ({ ...detail(), kinds: [] }) satisfies RunDetail;

/**
 * The reads a run's detail is composed from (`runDetailOf`), each under the key its query reads it by: the object, the lines, and each
 * tries and told at its stamp of each step `opened` names (every step by default) — what a reader with no loader (`useRunRead`) finds in
 * the cache for `view`. A step's closeout is
 * its current try's, so a view whose closeout no try carries reads back without one.
 */
export function readsOf(view: RunDetail, opened: readonly string[] = view.steps.map((s) => s.name)) {
  const { id, factory, createdAt, decide, refresh, workflowPage, from, fromNote, graph, steps, timeline, ...rest } = view;
  const { brief, repo, place, work, workflowDir, try: tried, baseRef, branch, isolate, after, context, ...judged } = rest;
  const statusOf = (s: StepView) => {
    const {
      spec: _spec,
      commands: _c,
      body: _b,
      told: _t,
      layers: _l,
      taskParts: _p,
      closeout: _co,
      unreadable: _u,
      tries: _tr,
      timeline: _tl,
      read: _r,
      ...own
    } = s;
    const filed = s.filed;
    return { ...own, status: 'pending', filed, current: s.current ?? null } satisfies RunObject.RunStepStatus;
  };
  const object = {
    apiVersion: 'nemia/v1',
    kind: 'Run',
    metadata: { name: id, ...(factory === null ? {} : { namespace: factory }), creationTimestamp: createdAt, labels: { workflow: '' } },
    spec: {
      steps: steps.flatMap((s) => (s.spec ? [{ ...s.spec, name: s.name, consumes: [], produces: null }] : [])),
      brief,
      place,
      repo,
      baseRef,
      branch,
      isolate,
      work,
      workflowDir,
      try: tried,
      after,
      context,
      from: from ?? null,
    },
    status: { ...judged, graph, steps: steps.map(statusOf) },
  } as unknown as RunObject.Run;
  const lines: RunLines = {
    decide,
    refresh,
    fromNote: fromNote ?? null,
    steps: Object.fromEntries(steps.map((s) => [s.name, s.commands])),
    workflowPage,
  };
  const clock = { rounds: timeline.rounds, run: timeline.run, slot: null, steps: steps.map((s) => ({ name: s.name, tries: s.timeline })) };
  return [
    [['runs', id], object],
    [['runs', id, 'lines'], lines],
    [runTimelineQuery(id, stepsStamp(steps.map(statusOf))).queryKey, clock],
    ...steps
      .filter((s) => opened.includes(s.name))
      .flatMap((s) => {
        const stamp = stepStamp(statusOf(s));
        return [
          [['runs', id, 'steps', s.name, 'tries', stamp], s.tries],
          [['runs', id, 'steps', s.name, 'told', stamp], { body: s.body, told: s.told, layers: s.layers, taskParts: s.taskParts }],
        ] satisfies Array<[readonly unknown[], unknown]>;
      }),
  ] satisfies Array<[readonly unknown[], unknown]>;
}

/**
 * A run's object as a list answers it, off `view`'s reads (`readsOf`), in `namespace` where one is given, with `status` over its own:
 * the frame's parts a list asked by state carries.
 */
export function runObject(view: RunDetail = detail(), status: Partial<RunObject.Run['status']> = {}, namespace?: string) {
  const object = readsOf(view)[0][1] as RunObject.Run;
  return {
    ...object,
    metadata: { ...object.metadata, ...(namespace === undefined ? {} : { namespace }) },
    status: { ...object.status, ...status },
  } satisfies RunObject.Run;
}

/** A RunList as the api answers one: its runs, its metadata, and the runs it could not judge where there are any. */
export const runList = (items: RunObject.Run[], metadata: RunObject.RunList['metadata'] = {}, unjudged?: RunObject.RunUnjudged[]) =>
  ({ apiVersion: 'nemia/v1', kind: 'RunList', metadata, items, ...(unjudged ? { unjudged } : {}) }) satisfies RunObject.RunList;
