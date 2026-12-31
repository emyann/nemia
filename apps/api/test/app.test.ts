import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { scratch } from 'test-kit/scratch';
import {
  closeoutOf,
  framedOf,
  linesOf,
  listedOf,
  listedRuns,
  objectOf,
  runListOf,
  specOf,
  stepOf,
  timelineOf,
  toldOf,
  triesOf,
  unjudgedOf,
} from './run-reads.ts';
import { app } from '../src/app.ts';
import {
  atWork,
  COMMANDS,
  commandLine,
  engine,
  list,
  prunedKept,
  prunedWords,
  runTokens,
  timeline,
  VERSION,
  type RunSummary,
} from 'agent-orchestrator';
import { runWith } from './builtin-place.ts';
import { Effect } from 'effect';
import { DEFAULT_ROUNDS } from 'agent-orchestrator/workflow';
import { PRECEDENCE } from 'agent-orchestrator/run';
import type { Blocker, Status, RunList } from 'objects';
import {
  dropMarker,
  freezeFolder,
  keepSteps,
  plantAsk,
  plantMarker,
  plantRun,
  runsNow,
  runText,
  taskJournalWritten,
} from 'agent-orchestrator/testing';
/** A folder nothing is made in: a path under it names a workflow folder that is not there. */
const NOWHERE = scratch('nemia-api-nowhere-');

/** A run planted as the store keeps it: its steps frozen where it names none, from the folder it started in while that reads. */
const writeRun = (run: { id: string } & Record<string, unknown>) => {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  const frozen = run.stepsFiles === undefined && typeof run.workflowDir === 'string' ? freezeFolder(root, run.workflowDir) : undefined;
  plantRun(root, run.id, JSON.stringify(frozen === undefined ? run : { ...run, stepsFiles: frozen }));
};

const at = '2026-09-12T00:10:00.000Z';

/** What a step was told, its composed layers held as the way they were composed: the layers are `told`'s own test's. */
const toldViaOf = async (app: Parameters<typeof toldOf>[0], id: string, step: string) => {
  const told = await toldOf(app, id, step);
  return { ...told, layers: told.layers === null ? null : told.layers.via };
};
/**
 * A served check with its name, start and end held on their own, and the rest of it to compare whole: a step of one check serves it as
 * `check`, its start and end instants or null. What blocks is held as its reason, whether it can be acted on, and each command's line.
 */
function timed(check: unknown) {
  if (check === null || check === undefined) return check;
  const { name, started, ended, blocker, ...rest } = check as Record<string, unknown> & { blocker?: Blocker };
  assert.equal(name, 'check', 'a step of one check serves it under the name check');
  for (const instant of [started, ended])
    assert.ok(
      instant === null || (typeof instant === 'string' && !Number.isNaN(Date.parse(instant))),
      'its start and end are instants, or null',
    );
  if (blocker === undefined) return rest;
  const { reason, pressable, remedies } = blocker;
  return { ...rest, blocker: { reason, pressable, lines: remedies.flatMap((r) => ('acts' in r ? r.acts.map((a) => a.line) : [])) } };
}

/** A step's tries with each try's check held as `timed` holds it. */
const timedTries = (tries: readonly { check?: unknown }[]) => tries.map((t) => ({ ...t, check: timed(t.check) }));

const filedBrief = (taskId: string) => `The brief ${taskId} was filed with.`;

/** A task's journal, as the engine writes it, and written again whole by a rename over it: the engine reads one only past what it kept. */
const journal = (taskId: string, events: object[]) => {
  taskJournalWritten(root, taskId, events.map((e) => JSON.stringify(e) + '\n').join(''));
};
const filed = (taskId: string) => ({ kind: 'filed', at, brief: filedBrief(taskId), cwd: '/code/app', maxAttempts: 1, harness: 'codex' });

/** A task filed and waiting for a slot: the engine has its brief and nothing else. */
const queuedTask = (taskId: string) => journal(taskId, [filed(taskId)]);

/** A task the engine ran once and settled, which signed off with `closeout`. */
const settledTask = (taskId: string, closeout: object) =>
  journal(taskId, [
    filed(taskId),
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
    { kind: 'settled', at, outcome: 'succeeded' },
  ]);

const later = '2026-09-12T00:40:00.000Z';

/** A task on its second attempt, still running: the engine lost sight of the first. */
const retryingTask = (taskId: string) =>
  journal(taskId, [
    { ...filed(taskId), maxAttempts: 2 },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'failed', reason: 'lost' },
    { kind: 'starting', at: later, attempt: 2 },
    { kind: 'spawned', at: later, attempt: 2 },
  ]);

/**
 * A session of a detached harness — `codex`, or the run's `check` — as its worker leaves it on disk: a
 * run file, and the output. `unreadable` puts a directory where the output should be, so reading it fails.
 */
const detachedSession = (harness: string, taskId: string, attempt: number, output: string | { unreadable: true }, exitCode = 0) => {
  const name = `ae/${taskId}/${attempt}`;
  const dir = path.join(root, 'engine', 'runs', harness);
  const base = path.join(dir, name.replace(/[^a-zA-Z0-9]+/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${base}.json`, JSON.stringify({ name, state: 'done', pid: 0, heartbeatAt: at, logFile: `${base}.log`, exitCode }));
  if (typeof output === 'string') fs.writeFileSync(`${base}.log`, output);
  else fs.mkdirSync(`${base}.log`);
};
/**
 * The streams the runtime keeps of attempt 1 of a check, each whole in its own file beside its run's (`streams`): a stream given as
 * `{ unreadable: true }` is a folder, which no read of the file gets through.
 */
const checkStreams = (taskId: string, streams: Partial<Record<'stdout' | 'stderr', string | { unreadable: true }>>) => {
  const dir = path.join(root, 'engine', 'runs', 'check');
  const base = path.join(dir, `ae/${taskId}/1`.replace(/[^a-zA-Z0-9]+/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  for (const [stream, text] of Object.entries(streams))
    if (typeof text === 'string') fs.writeFileSync(`${base}.${stream}`, text);
    else fs.mkdirSync(`${base}.${stream}`);
};
const codexSession = (taskId: string, attempt: number, output: string | { unreadable: true }) =>
  detachedSession('codex', taskId, attempt, output);

const workflowFolder = (files: Record<string, string>) => {
  const dir = scratch('nemia-api-workflow-');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** Two steps, the second reviewing the first. */
const workflowDir = workflowFolder({
  'implement.md': '---\nkind: step\nplace: git\nharness: codex\nmodel: gpt-5\ndeadlineSeconds: 600\n---\nImplement the thing.\n',
  'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nReview what implement did.\n',
});

const blocked = { outcome: 'blocked', summary: 'Half of it is done.', needs: 'Which database?', artifacts: ['NOTES.md'] };

/**
 * `blocked` as the api gives it: a path on the branch is the path alone, and it declared no output and gave no replies. `raw` is never
 * answered (`objects`' `closeoutNarrowed`, as every read of a closeout is), and no output field is left out.
 */
const blockedCloseout = {
  apiVersion: null,
  outcome: 'blocked',
  summary: 'Half of it is done.',
  body: null,
  needs: 'Which database?',
  artifacts: [{ path: 'NOTES.md', relativePath: 'NOTES.md' }],
  values: [],
  refused: [],
  output: {},
  missing: [],
  replies: null,
  schema: {},
  tallies: [],
  questions: [],
  raw: null,
  outputLeftOut: [],
};

/** What a try whose closeout reads and asks a person nothing serves as its `asked`. */
const ASKS_NONE = { questions: 0, toDo: 0 };

/** What a step on its first try says of it, as its one entry in `tries`: the current try, reached by nothing. */
const firstTry = (step: {
  taskId: string | null;
  phase: string;
  reason: string;
  on: string | null;
  via: string | null;
  message: string;
  attempts: object;
  check: object | null;
  closeout: object | null;
  unreadable?: null;
}) => [
  {
    try: 1,
    round: 1,
    cause: null,
    current: true,
    note: null,
    taskId: step.taskId,
    phase: step.phase,
    reason: step.reason,
    on: step.on,
    via: step.via,
    message: step.message,
    attempts: step.attempts,
    check: step.check,
    closeout: step.closeout,
    unreadable: null,
    answer: null,
    asked: step.closeout === null ? null : ASKS_NONE,
  },
];

/** The engine's record of a task `filed` journals: a codex task with nothing else said, and no mode, which no attempt recorded. */
const filedBare = {
  model: null,
  askedModel: null,
  memory: null,
  effort: null,
  contextTokens: null,
  fence: null,
  runsIn: null,
  remote: null,
  bridge: null,
  tools: null,
  deadlineSeconds: null,
};

/** A run as the RunList (`GET /api/runs`) judges it: its `status`. */
const listed = async (id: string) => (await listedOf(app, id)).status;

/** That run `id`'s page and its decision are refused as the list leaves it unjudged, in the list's words. */
const saysAsListed = async (id: string) => {
  const unreadable = await unjudgedOf(app, id);
  assert.ok(unreadable, `${id} is unjudged on the list`);
  for (const route of [`/api/runs/${id}`, `/api/runs/${id}/decision`]) {
    const res = await app.request(route);
    assert.deepEqual(
      [res.status, ((await res.json()) as { message?: string }).message],
      [502, unreadable],
      `${route} says what the list says`,
    );
  }
};

describe("the api's own answers: its health and its version", () => {
  test('health answers', async () => {
    const res = await app.request('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });
  test("the version answers: the release's version, a non-empty string, and the code the api runs, this checkout", async () => {
    const res = await app.request('/api/server?include=version');
    assert.equal(res.status, 200);
    const { version: body } = (await res.json()) as { version: { version: string; release: unknown } };
    assert.deepEqual(body, {
      version: VERSION,
      release: { kind: 'checkout', root: path.resolve(import.meta.dirname, '..', '..', '..') },
    });
    assert.ok(body.version.length > 0, 'the version is a word, not empty');
  });
});

const r2 = {
  id: 'r-2',
  repo: '/code/app',
  workspace: '/code/app/.wt/r-2',
  baseRef: 'def456',
  branch: 'main',
  isolate: true,
  brief: 'Add a cache\n\nKeep it small.',
  workflowDir,
  createdAt: '2026-09-12T02:00:00.000Z',
  steps: {
    implement: { taskId: 't-2', workspace: '/code/app/.wt/r-2/implement', branch: 'wf/r-2/implement' },
    review: { taskId: null },
  },
};

/**
 * The timeline of a step whose one task settled as `settledTask` journals it — filed, spawned and ended all at `at` — its filing read off
 * its view (`State.filedAt`), so it queued 0s, as it did. What its session used is nobody's count.
 */
const settledTimeline = (taskId: string) => [
  {
    try: 1,
    round: 1,
    sessionOf: null,
    said: null,
    check: null,
    skills: null,
    ran: { spawnedAt: at, endedAt: at, ms: 0, said: '0s' },
    session: {
      taskId,
      at: 'ended',
      filedAt: at,
      spawnedAt: at,
      endedAt: at,
      attempts: 1,
      queuedMs: 0,
      ranMs: 0,
      queued: '0s',
      ran: '0s',
    },
    used: {
      usage: null,
      used: 'not measured',
      cost: 'not measured',
      costUsd: null,
      apiMs: null,
      toolMs: null,
      read: null,
      peak: null,
      rebuilt: 0,
    },
  },
];

/**
 * The run's time over that one task, in a workflow with no loop: no round is totalled, and the run is, its queue and its wall 0s, the
 * task filed, spawned and ended at one instant.
 */
const oneTaskTotals = () => ({
  rounds: [],
  run: {
    loop: null,
    round: null,
    tasks: 1,
    inFlight: 0,
    queuedMs: 0,
    ranMs: 0,
    wallMs: 0,
    queued: '0s',
    ran: '0s',
    wall: '0s',
    cost: null,
  },
  slot: null,
});

describe("a store's runs read on the list and on a run's page: each summarized with what its steps do, one in full, a blocked step waiting on you, a task the engine has no record of", () => {
  const s = story(test);
  s.test('an empty store lists no runs', async () => {
    const res = await app.request('/api/runs');
    const list = (await res.json()) as RunList;
    assert.deepEqual([list.kind, list.items], ['RunList', []], 'the RunList holds no run');
    const byState = await Promise.all(
      ['status.state!%3Dfinished', 'status.state%3Dfinished'].map(async (selector) => {
        const res = await app.request(`/api/runs?fieldSelector=${selector}`);
        return ((await res.json()) as RunList).items;
      }),
    );
    assert.deepEqual(byState, [[], []], "and the board's lists by state none");
  });
  s.test('runs are read from the workflow store and summarized, with what each step is doing', async () => {
    writeRun({
      id: 'r-1',
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Do the thing',
      workflowDir: '/code/app/workflows',
      stepsFiles: keepSteps(root, [
        { name: 'implement', after: [], body: 'Implement it.' },
        { name: 'review', after: [], body: 'Review it.' },
      ]),
      createdAt: '2026-09-12T00:00:00.000Z',
      steps: { implement: { taskId: 't-1', branch: 'wf/r-1/implement' }, review: { taskId: null } },
    });
    plantMarker(root, 'r-1', 'cancelled', '2026-09-12T01:00:00.000Z');

    const [run, ...others] = await listedRuns(app);
    assert.deepEqual(others, [], 'the one run');
    assert.ok(run);
    const { status, spec } = run;
    const stepAsListed = (step: (typeof status.steps)[number]) => ({
      name: step.name,
      taskId: step.taskId,
      branch: step.branch,
      phase: step.phase,
      reason: step.reason,
      on: step.on,
      via: step.via,
      message: step.message,
      verdict: step.verdict,
      note: step.note,
      roundDue: step.roundDue,
      needs: step.needs,
      waitingFor: step.waitingFor,
      approve: step.approve,
      denied: step.denied,
      sessionUnread: step.sessionUnread,
      queuedFor: step.queuedFor,
    });
    const { resourceVersion, ...metadata } = run.metadata;
    assert.equal(typeof resourceVersion, 'string', 'the listed run carries a resourceVersion');
    assert.deepEqual(
      {
        metadata,
        spec: {
          repo: spec.repo,
          place: spec.place,
          work: spec.work,
          brief: spec.brief,
          workflowDir: spec.workflowDir,
          try: spec.try,
          after: spec.after,
          context: spec.context,
          agents: spec.steps.map((step) => step.agent),
        },
        status: {
          startedAt: status.startedAt,
          cancelledAt: status.cancelledAt,
          pruned: status.pruned,
          waiting: status.waiting,
          holdUntil: status.holdUntil,
          holding: status.holding,
          status: status.status,
          phase: status.phase,
          reason: status.reason,
          on: status.on,
          via: status.via,
          moving: status.moving,
          cost: status.cost,
          atWork: status.atWork,
          tokens: status.tokens,
          steps: status.steps.map(stepAsListed),
          graph: status.graph,
          waitingOnYou: status.waitingOnYou,
          waitingOnYouWords: status.waitingOnYouWords,
          toDecide: status.toDecide,
        },
      },
      {
        /** In no factory: the default namespace, and its labels its workflow's and the default factory's. */
        metadata: {
          name: 'r-1',
          namespace: 'default',
          creationTimestamp: '2026-09-12T00:00:00.000Z',
          labels: { workflow: 'workflows', factory: 'default' },
        },
        spec: {
          repo: '/code/app',
          place: 'git',
          work: null,
          brief: 'Do the thing',
          workflowDir: '/code/app/workflows',
          try: null,
          /** Started without `--after`: it waits on no run. */
          after: [],
          context: [],
          /** Neither step is given an agent. */
          agents: [undefined, undefined],
        },
        status: {
          /** Started, and no view of its tasks says a filing (the engine holds none of them): when it was created. */
          startedAt: '2026-09-12T00:00:00.000Z',
          cancelledAt: '2026-09-12T01:00:00.000Z',
          /** Nobody pruned it: no mark beside its status. */
          pruned: null,
          waiting: null,
          holdUntil: [],
          holding: null,
          status: 'cancelled',
          phase: 'cancelled',
          reason: 'Cancelled',
          on: null,
          via: null,
          moving: false,
          /** Nothing of it was measured: no cost, which is not $0. */
          cost: null,
          /** Its one task is on no engine here: nothing of it ran, so nothing at work, and no end. */
          atWork: { ms: 0, since: null, endedAt: null },
          /** No session measured tokens: no figure, which is not 0. */
          tokens: null,
          steps: [
            {
              name: 'implement',
              taskId: 't-1',
              branch: 'wf/r-1/implement',
              /** `t-1` is on the record and not in this engine's store: a fresh `WF_ROOT` has no tasks at all. */
              phase: 'failed',
              reason: 'Failed',
              on: null,
              via: null,
              message: 'lost',
              verdict: null,
              note: 'the engine has no record of task t-1',
              roundDue: false,
              needs: null,
              waitingFor: null,
              approve: null,
              denied: null,
              sessionUnread: null,
              queuedFor: null,
            },
            {
              name: 'review',
              taskId: null,
              branch: null,
              phase: 'pending',
              reason: 'Pending',
              on: null,
              via: null,
              message: 'pending',
              verdict: null,
              note: null,
              roundDue: false,
              needs: null,
              waitingFor: null,
              approve: null,
              denied: null,
              sessionUnread: null,
              queuedFor: null,
            },
          ],
          /** Neither step it froze waits on the other: every step is a root, as on the run's page. */
          graph: {
            roots: ['implement', 'review'],
            edges: [],
            nodes: [
              { name: 'implement', kind: 'step' },
              { name: 'review', kind: 'step' },
            ],
          },
          waitingOnYou: [],
          waitingOnYouWords: [],
          /** Called off: nothing to decide about a result nobody is waiting for. */
          toDecide: null,
        },
      },
    );
    assert.equal(await unjudgedOf(app, 'r-1'), null, 'every task of it reads, or has no journal at all: judged, left out of unjudged');
    assert.equal(
      (await linesOf(app, 'r-1')).workflowPage,
      null,
      "another repository's folder, in no factory: the board pages it on no address (the lines read beside the object)",
    );
    const framed = (await framedOf(app, 'r-1')).status;
    assert.deepEqual(
      [framed.state, framed.finishedAt, framed.outcome, framed.wallMs, framed.clock],
      [
        'finished',
        '2026-09-12T01:00:00.000Z',
        'cancelled',
        3600000,
        { checksMs: 0, personMs: 0, restMs: 3600000, runsMs: 0, cardsMs: 0, sessionsMs: 0, slotMs: 0, wallMs: 3600000 },
      ],
      'finished, as the list asked by state has it: when its work stopped, how, and its wall time in seven parts',
    );
  });
  s.test("a run in full: the brief, each step's spec and prose, what it was told, and how it went", async () => {
    settledTask('t-2', blocked);
    writeRun(r2);

    const run = await objectOf(app, 'r-2');
    assert.deepEqual([run.metadata.name, run.metadata.creationTimestamp], ['r-2', '2026-09-12T02:00:00.000Z']);
    assert.deepEqual(
      { ...run.spec, steps: undefined },
      {
        brief: 'Add a cache\n\nKeep it small.',
        repo: '/code/app',
        place: 'git',
        work: null,
        workflowDir,
        try: null,
        baseRef: 'def456',
        branch: 'main',
        isolate: true,
        after: [],
        context: [],
        from: null,
        startedBy: null,
        steps: undefined,
      },
    );
    assert.deepEqual(
      run.status.setup.map(({ name, state, reason }) => [name, state, reason]),
      [
        ['worktree', 'pending', 'Removed'],
        ['dependencies', 'pending', 'Removed'],
      ],
      'its worktree is on no disk here',
    );
    assert.deepEqual(
      { ...run.status, steps: undefined },
      {
        /** Its first filing, as its one task's view says it: the fixture's one instant, `at`, whatever the record's `createdAt`. */
        startedAt: at,
        cancelledAt: null,
        pruned: null,
        onDisk: { worktrees: false, files: false },
        setup: run.status.setup,
        teardown: null,
        owes: [],
        waiting: null,
        holdUntil: [],
        holding: null,
        /** No node of it is a join. */
        joining: null,
        assignee: null,
        /** implement signed off blocked, so review is not filed: the run waits on an answer, and nothing in it failed. */
        status: 'waiting',
        phase: 'waiting',
        reason: 'AwaitingAnswer',
        on: null,
        via: 'closeout',
        moving: false,
        cost: null,
        /** implement spawned and ended at the same instant, and nothing else ran: at work for no time, and over. */
        atWork: { ms: 0, since: null, endedAt: at },
        tokens: null,
        read: null,
        waitingOnYou: ['implement'],
        waitingOnYouWords: ['implement'],
        /** Failed at implement: not a run at its result, so there is nothing about the result to decide. */
        toDecide: null,
        /** Gated at no step: no gate to wait at. */
        gates: [],
        warning: null,
        kinds: [],
        graph: {
          roots: ['implement'],
          edges: [{ from: 'implement', to: 'review', kind: 'after' }],
          nodes: [
            { name: 'implement', kind: 'step' },
            { name: 'review', kind: 'step' },
          ],
        },
        /** Nothing of it is on the disk here. */
        storage: {
          products: { count: 0, size: 0 },
          byproducts: { count: 0, size: 0, unmeasured: 0 },
          uploads: { count: 0, size: 0, unmeasured: 0 },
        },
        steps: undefined,
      },
    );
    const lines = await linesOf(app, 'r-2');
    assert.deepEqual(
      [lines.decide, lines.refresh, lines.workflowPage, lines.steps],
      [
        'nemia decide r-2',
        'nemia refresh r-2',
        null,
        {
          implement: { approve: 'nemia approve r-2 implement', retry: 'nemia retry r-2 implement', say: 'nemia say r-2 implement' },
          review: { approve: 'nemia approve r-2 review', retry: 'nemia retry r-2 review', say: 'nemia say r-2 review' },
        },
      ],
      "the lines a person types are the lines read's, not the object's; and a folder given by path the board pages on no address",
    );

    const implementTry = {
      taskId: 't-2',
      phase: 'waiting',
      reason: 'AwaitingAnswer',
      on: null,
      via: 'closeout',
      message: 'succeeded · BLOCKED',
      check: null,
      attempts: {
        count: 1,
        latest: { startedAt: at, ended: 'succeeded', endedAt: at, reason: 'harness', release: null, harness: null, model: null },
      },
    };
    assert.deepEqual(specOf(run, 'implement'), {
      name: 'implement',
      harness: 'codex',
      model: 'gpt-5',
      effort: null,
      context: null,
      after: [],
      consumes: [],
      produces: null,
      place: 'git',
      resume: null,
      fence: null,
      sandbox: null,
      tools: null,
      deadlineSeconds: 600,
      loop: null,
      rounds: null,
    });
    assert.deepEqual(await toldViaOf(app, 'r-2', 'implement'), {
      body: 'Implement the thing.',
      /** What the engine was filed with, not the brief recomposed from today's folder and record. */
      told: filedBrief('t-2'),
      layers: 'brief',
      taskParts: [{ kind: 'text', text: filedBrief('t-2'), source: 'run' }],
    });
    assert.deepEqual(await triesOf(app, 'r-2', 'implement'), firstTry({ ...implementTry, closeout: blockedCloseout }));
    assert.deepEqual(stepOf(run, 'implement'), {
      name: 'implement',
      status: 'blocked',
      current: {
        try: 1,
        round: 1,
        phase: 'waiting',
        reason: 'AwaitingAnswer',
        outcome: 'blocked',
        summary: blockedCloseout.summary,
        verdict: null,
      },
      /** The engine's record, not the folder's words: this journal was written with none of them. */
      filed: filedBare,
      workspace: '/code/app/.wt/r-2/implement',
      branch: 'wf/r-2/implement',
      /** A repository run's step works on a branch: it lists no files, whatever its worktree holds. */
      note: null,
      roundDue: false,
      /** Its question, off its closeout; no session the harness blocked, so no last line; nothing asked of it yet. */
      needs: 'Which database?',
      waitingFor: null,
      approve: null,
      denied: null,
      sessionUnread: null,
      queuedFor: null,
      gate: null,
      lastLine: null,
      said: [],
      asked: null,
      ...implementTry,
      verdict: null,
      /** Its journal carries no usage: nobody measured it, which is not 0. */
      used: {
        usage: null,
        used: 'not measured',
        cost: 'not measured',
        costUsd: null,
        apiMs: null,
        toolMs: null,
        read: null,
        peak: null,
        rebuilt: 0,
      },
      spent: null,
      budget: null,
      raise: null,
    });
    assert.deepEqual(
      await timelineOf(app, 'r-2'),
      {
        ...oneTaskTotals(),
        steps: [
          { name: 'implement', tries: settledTimeline('t-2') },
          { name: 'review', tries: [] },
        ],
      },
      "the run's time as its timeline reads it: the one task, and no try of a step not filed",
    );
    assert.deepEqual(await closeoutOf(app, 'r-2', 'implement'), { try: 1, closeout: blockedCloseout, unreadable: null });

    const reviewTry = {
      taskId: null,
      phase: 'pending',
      reason: 'Pending',
      on: null,
      via: null,
      message: 'pending',
      check: null,
      attempts: { count: 0, latest: null },
    };
    const review = await toldOf(app, 'r-2', 'review');
    assert.ok(
      review.taskParts?.length && review.taskParts.every((part) => part.kind === 'text'),
      'composed: its task by part, none handed',
    );
    assert.deepEqual(
      { ...review, told: undefined, layers: review.layers?.via, taskParts: undefined },
      { body: 'Review what implement did.', told: undefined, layers: 'brief', taskParts: undefined },
    );
    assert.deepEqual(specOf(run, 'review'), {
      name: 'review',
      harness: null,
      model: null,
      effort: null,
      context: null,
      after: ['implement'],
      consumes: [],
      produces: null,
      place: 'git',
      resume: null,
      fence: null,
      sandbox: null,
      tools: null,
      deadlineSeconds: null,
      loop: null,
      rounds: null,
    });
    assert.deepEqual(await triesOf(app, 'r-2', 'review'), firstTry({ ...reviewTry, closeout: null }));
    assert.deepEqual(await closeoutOf(app, 'r-2', 'review'), { try: 1, closeout: null, unreadable: null });
    assert.deepEqual(stepOf(run, 'review'), {
      name: 'review',
      status: 'pending',
      current: { try: 1, round: 1, phase: 'pending', reason: 'Pending', outcome: null, summary: null, verdict: null },
      /** Not filed: the engine has filed it with nothing yet. */
      filed: null,
      workspace: null,
      branch: null,
      note: null,
      roundDue: false,
      needs: null,
      waitingFor: null,
      approve: null,
      denied: null,
      sessionUnread: null,
      queuedFor: null,
      gate: null,
      lastLine: null,
      said: [],
      asked: null,
      ...reviewTry,
      verdict: null,
      /** Not filed: it consumed nothing, and has no try on the clock. */
      used: null,
      spent: null,
      budget: null,
      raise: null,
    });
    assert.ok(review.told, 'not filed, so told what it would be given now: implement has run in this workspace, so look there');
    assert.ok(
      review.told.startsWith(`${PRECEDENCE}\n\nReview what implement did.\n\n## What was asked for\n\nAdd a cache\n\nKeep it small.`),
      review.told,
    );
    assert.match(review.told, /already been worked in by: implement/);
    assert.match(review.told, /git diff def456/);
  });
  s.test('a step that signed off blocked is waiting on you in the list too', async () => {
    const run = await listed('r-2');
    assert.deepEqual(
      run.steps.map((s: { message: string }) => s.message),
      ['succeeded · BLOCKED', 'pending'],
    );
    assert.deepEqual(run.waitingOnYou, ['implement']);
  });
  s.test('a task the engine has no record of is lost on both endpoints, not queued', async () => {
    writeRun({ ...r2, id: 'r-4', steps: { implement: { taskId: 't-4-lost', branch: 'wf/r-4/implement' }, review: { taskId: null } } });
    queuedTask('t-5');
    writeRun({ ...r2, id: 'r-5', steps: { implement: { taskId: 't-5', branch: 'wf/r-5/implement' }, review: { taskId: null } } });

    const lost = await objectOf(app, 'r-4');
    assert.equal(stepOf(lost, 'implement').message, 'lost');
    assert.equal((await toldOf(app, 'r-4', 'implement')).told, null);
    assert.equal((await listed('r-4')).steps[0].message, 'lost');

    const queued = await objectOf(app, 'r-5');
    assert.equal(stepOf(queued, 'implement').message, 'pending', 'a task filed and waiting for a slot is still pending');
    assert.equal((await toldOf(app, 'r-5', 'implement')).told, filedBrief('t-5'));
    assert.equal((await listed('r-5')).steps[0].message, 'pending');
  });
  s.test('the api words a step as list does — `lost` for a task the engine has no record of, `pending` for one queued', async () => {
    const e = engine(process.env);
    for (const id of ['r-2', 'r-4', 'r-5']) {
      const words = await runWith(e, list(e, runsNow(root).runs.read(id)));
      const run = await listed(id);
      assert.deepEqual(
        run.steps.map(({ name, message, branch, phase, reason, on, via, verdict, note }) => ({
          name,
          message,
          reason,
          ...(note ? { note } : {}),
          ...(on ? { on } : {}),
          ...(via ? { via } : {}),
          phase,
          ...(verdict ? { verdict } : {}),
          branch,
        })),
        words.steps,
        id,
      );
      assert.deepEqual(run.waitingOnYou, words.waitingOnYou, id);
    }
  });
});

/** A loop as `nemia start` freezes it: review loops back to implement, for at most two rounds. */
const frozenLoop = [
  { name: 'implement', after: [], body: 'Implement it, as frozen.', harness: 'claude', model: 'opus' },
  {
    name: 'review',
    after: ['implement'],
    body: 'Review it, as frozen.',
    harness: 'codex',
    loop: 'implement',
    rounds: 2,
    output: {
      file: 'review.json',
      schema: { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false },
    },
  },
];

const frozenSpecs = {
  implement: {
    name: 'implement',
    harness: 'claude',
    model: 'opus',
    effort: null,
    context: null,
    after: [],
    consumes: [],
    produces: null,
    place: null,
    resume: null,
    fence: null,
    sandbox: null,
    tools: null,
    deadlineSeconds: null,
    loop: null,
    rounds: null,
  },
  review: {
    name: 'review',
    harness: 'codex',
    model: null,
    effort: null,
    context: null,
    after: ['implement'],
    consumes: [],
    produces: null,
    place: null,
    resume: null,
    fence: null,
    sandbox: null,
    tools: null,
    deadlineSeconds: null,
    loop: 'implement',
    rounds: 2,
    fields: [{ name: 'again', shape: null }],
  },
};

const frozenGraph = {
  roots: ['implement'],
  edges: [
    { from: 'implement', to: 'review', kind: 'after' },
    { from: 'review', to: 'implement', kind: 'loop', rounds: 2 },
  ],
  nodes: [
    { name: 'implement', kind: 'step' },
    { name: 'review', kind: 'step' },
  ],
};

describe('a run whose workflow folder changes or vanishes after it starts is read off what it froze: the steps that ran kept, what moved named, and unjudged where it froze nothing', () => {
  const s = story(test);
  s.test(
    'a run whose workflow folder is gone, and froze none, is answered unjudged: its list off its record, its page and decision in its words',
    async () => {
      const gone = path.join(NOWHERE, 'no-such-workflow');
      writeRun({ ...r2, id: 'r-3', workflowDir: gone, steps: { implement: { taskId: null }, review: { taskId: null } } });

      await saysAsListed('r-3');

      const unjudged = async (why: string) => {
        const said = (await unjudgedOf(app, 'r-3')) ?? '';
        assert.ok(said.startsWith("r-3's steps do not read"), why);
        assert.ok(said.includes(`does not load: no workflow folder at ${gone}`), said);
        const byState = await runListOf(app, 'fieldSelector=status.state!%3Dfinished');
        assert.equal(byState.unjudged?.find((entry) => entry.name === 'r-3')?.state, 'inFlight', why);
      };
      let withFolder = await listed('r-2');
      assert.deepEqual(withFolder.waitingOnYou, ['implement']);
      await unjudged('the list says it as the tick leaves it, unjudged and in flight');

      plantMarker(root, 'r-2', 'cancelled', '2026-09-12T03:00:00.000Z');
      plantMarker(root, 'r-3', 'cancelled', '2026-09-12T03:00:00.000Z');
      withFolder = await listed('r-2');
      assert.deepEqual(withFolder.waitingOnYou, [], 'a run somebody called off waits on nobody');
      assert.equal(withFolder.steps[0].message, 'succeeded · BLOCKED', 'a called-off step still says how it signed off');
      await unjudged('called off, it is still unjudged: the tick reads its steps to stop it');
    },
  );
  s.test(
    'a run that froze its workflow draws from it when its folder does not read: spec, prose, what a step would be told, and the graph',
    async () => {
      const newer = workflowFolder({
        'implement.md': '---\nkind: step\nplace: git\nharness: claude\nsomeNewerKey: yes\n---\nImplement it.\n',
        'review.md': '---\nkind: step\nafter: implement\nplace: git\nloop: implement\n---\nReview it.\n',
      });
      writeRun({
        ...r2,
        id: 'r-40',
        workflowDir: newer,
        stepsFiles: keepSteps(root, frozenLoop),
        steps: { implement: { taskId: null }, review: { taskId: null } },
      });

      const object = await objectOf(app, 'r-40');
      const run = object.status;
      assert.ok(run.warning);
      assert.match(run.warning, /no longer reads as a workflow/);
      assert.match(run.warning, /someNewerKey/);
      assert.match(run.warning, /the workflow the run froze/);
      assert.ok(!run.warning.includes('..'), run.warning);
      assert.deepEqual(
        await Promise.all(run.steps.map(async (s) => [s.name, specOf(object, s.name), (await toldOf(app, 'r-40', s.name)).body])),
        [
          ['implement', frozenSpecs.implement, 'Implement it, as frozen.'],
          ['review', frozenSpecs.review, 'Review it, as frozen.'],
        ],
      );
      assert.deepEqual(
        run.graph,
        frozenGraph,
        "a folder holding a key this parser does not know does not read: the graph is the record's, not every step a root",
      );
      assert.deepEqual(
        (await listed('r-40')).graph,
        frozenGraph,
        "the list draws the card's flow off the same graph, with no read of the run",
      );
      const { told } = await toldOf(app, 'r-40', 'implement');
      assert.ok(
        told?.startsWith(`${PRECEDENCE}\n\nImplement it, as frozen.\n\n## What was asked for`),
        `not filed: told what the tick would file it with, composed from the frozen workflow, not ${String(told)}`,
      );

      writeRun({
        ...r2,
        id: 'r-41',
        workflowDir: path.join(NOWHERE, 'no-such-workflow'),
        stepsFiles: keepSteps(root, frozenLoop),
        steps: { implement: { taskId: null }, review: { taskId: null } },
      });
      const goneObject = await objectOf(app, 'r-41');
      const gone = goneObject.status;
      assert.ok(gone.warning);
      assert.match(gone.warning, /is gone\. Nothing here is read from it/);
      assert.ok(!gone.warning.includes('..'), gone.warning);
      assert.deepEqual(
        gone.steps.map((s) => specOf(goneObject, s.name)),
        [frozenSpecs.implement, frozenSpecs.review],
        'with no folder at all: the same page',
      );
      assert.deepEqual(gone.graph, frozenGraph);
      assert.deepEqual((await listed('r-41')).graph, frozenGraph);
    },
  );
  s.test('a run frozen with a step of the former key `maxAttempts: 2` still reads, and its spec does not carry the key', async () => {
    const frozen = frozenLoop.map((s) => (s.name === 'review' ? { ...s, maxAttempts: 2 } : s));
    writeRun({
      ...r2,
      id: 'r-44',
      workflowDir: path.join(NOWHERE, 'no-such-workflow'),
      stepsFiles: keepSteps(root, frozen),
      steps: { implement: { taskId: null }, review: { taskId: null } },
    });
    const run = await objectOf(app, 'r-44');
    assert.deepEqual(
      run.status.steps.map((s) => specOf(run, s.name)),
      [frozenSpecs.implement, frozenSpecs.review],
    );
    const review = specOf(run, 'review');
    assert.ok(review);
    assert.equal('maxAttempts' in review, false);
    assert.ok(await listed('r-44'), 'and it lists');
  });
  s.test('a run that froze its workflow is drawn from it, not from a folder that reads and says something else', async () => {
    const edited = workflowFolder({
      'implement.md': '---\nkind: step\nplace: git\nharness: codex\n---\nImplement it, edited.\n',
      'review.md': '---\nkind: step\nplace: git\nharness: claude\n---\nReview it, edited.\n',
    });
    writeRun({
      ...r2,
      id: 'r-42',
      workflowDir: edited,
      stepsFiles: keepSteps(root, frozenLoop),
      steps: { implement: { taskId: null }, review: { taskId: null } },
    });

    const object = await objectOf(app, 'r-42');
    const run = object.status;
    assert.equal(run.warning, null);
    assert.deepEqual(
      run.steps.map((s) => specOf(object, s.name)),
      [frozenSpecs.implement, frozenSpecs.review],
    );
    const told = await Promise.all(run.steps.map((s) => toldOf(app, 'r-42', s.name)));
    assert.deepEqual(
      told.map((s) => s.body),
      ['Implement it, as frozen.', 'Review it, as frozen.'],
    );
    assert.deepEqual(
      run.graph,
      frozenGraph,
      'the frozen graph, not the one of a folder edited after `nemia start` with the loop taken out and review waiting on nothing',
    );
    assert.deepEqual(
      (await listed('r-42')).graph,
      frozenGraph,
      "and so is its card: not the edited folder's graph, which has no edge at all",
    );
    assert.ok(told[1].told?.startsWith(`${PRECEDENCE}\n\nReview it, as frozen.`), String(told[1].told));
  });
  s.test(
    'a run that froze its workflow shows only its steps: one its folder gained since is named in the warning, and neither listed nor drawn',
    async () => {
      const grown = workflowFolder({
        'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
        'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n',
        'docs.md': '---\nkind: step\nplace: git\n---\nWrite it down.\n',
      });
      writeRun({
        ...r2,
        id: 'r-43',
        workflowDir: grown,
        stepsFiles: keepSteps(root, frozenLoop),
        steps: { implement: { taskId: null }, review: { taskId: null } },
      });

      const run = (await objectOf(app, 'r-43')).status;
      assert.ok(run.warning, 'docs was added to the folder after `nemia start`: the tick reads the frozen workflow, so it never files it');
      assert.match(
        run.warning,
        /has changed since this run started: it has docs, which the run did not start with and will never file, so it is not shown\./,
      );
      assert.deepEqual(
        run.steps.map((s) => s.name),
        ['implement', 'review'],
      );
      assert.deepEqual(run.graph, frozenGraph, 'docs is not a root beside implement: the graph is the one the run froze');
      assert.deepEqual((await listed('r-43')).graph, frozenGraph);
      assert.deepEqual(
        (await listed('r-43')).steps.map((s) => s.name),
        ['implement', 'review'],
      );
      assert.deepEqual(
        (await runWith(engine(process.env), list(engine(process.env), runsNow(root).runs.read('r-43')))).steps.map(
          (s: { name: string }) => s.name,
        ),
        ['implement', 'review'],
        'the steps `nemia get runs` lists, and no other',
      );
      assert.equal((await app.request('/api/runs/r-43/steps/docs/log')).status, 404);
    },
  );
});

const numbered = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`);

const logOf = async (url: string) => {
  const res = await app.request(url);
  return { status: res.status, body: await res.json() };
};

describe("a step's attempts and its log: how many, when the latest began and ended, the last 200 lines of its session, and the engine's word before it starts", () => {
  const s = story(test);
  s.test('each step says how many attempts it has had, when the latest began, and how and when it ended', async () => {
    retryingTask('t-7');
    writeRun({ ...r2, id: 'r-7', steps: { implement: { taskId: 't-7', branch: 'wf/r-7/implement' }, review: { taskId: null } } });

    const run = (await objectOf(app, 'r-7')).status;
    assert.deepEqual(
      run.steps.map((s: { attempts: unknown }) => s.attempts),
      [
        { count: 2, latest: { startedAt: later, ended: null, endedAt: null, reason: null, release: null, harness: null, model: null } },
        { count: 0, latest: null },
      ],
      'the second attempt is still going, so it has not ended; the one the engine lost is counted',
    );

    journal('t-8', [
      filed('t-8'),
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
      { kind: 'ended', at: later, attempt: 1, sessionId: 'ae/t-8/1', observed: 'done', reason: 'harness' },
      { kind: 'settled', at: later, outcome: 'succeeded' },
    ]);
    writeRun({ ...r2, id: 'r-8', steps: { implement: { taskId: 't-8', branch: 'wf/r-8/implement' }, review: { taskId: null } } });
    assert.deepEqual(
      (await objectOf(app, 'r-8')).status.steps[0].attempts,
      {
        count: 1,
        latest: { startedAt: at, ended: 'succeeded', endedAt: later, reason: 'harness', release: null, harness: null, model: null },
      },
      'an attempt that ran half an hour ends at its ended event, not at its start, so the board can say how long it took',
    );

    const quiet = (taskId: string, end: object, settled: string) =>
      journal(taskId, [
        { ...filed(taskId), closeoutSchema: { type: 'object' } },
        { kind: 'starting', at, attempt: 1 },
        { kind: 'spawned', at, attempt: 1 },
        { kind: 'ended', at: later, attempt: 1, sessionId: `ae/${taskId}/1`, ...end },
        { kind: 'settled', at: later, outcome: settled },
      ]);
    const unsignedWords = {
      count: 1,
      latest: { startedAt: at, ended: 'failed', endedAt: later, reason: 'unsigned', release: null, harness: null, model: null },
    };
    quiet('t-8u', { observed: 'done', reason: 'harness', closedOut: false }, 'succeeded');
    writeRun({ ...r2, id: 'r-8u', steps: { implement: { taskId: 't-8u', branch: 'wf/r-8u/implement' }, review: { taskId: null } } });
    const unsigned = (await objectOf(app, 'r-8u')).status;
    assert.deepEqual(
      unsigned.steps[0].attempts,
      unsignedWords,
      'a session that ended with no statement its task asked for, closedOut: false on an end its harness settled, reads unsigned',
    );
    assert.equal(unsigned.steps[0].message, 'unsigned');
    quiet('t-8o', { observed: 'failed', reason: 'unsigned' }, 'failed');
    writeRun({ ...r2, id: 'r-8o', steps: { implement: { taskId: 't-8o', branch: 'wf/r-8o/implement' }, review: { taskId: null } } });
    const judgedUnsigned = (await objectOf(app, 'r-8o')).status;
    assert.deepEqual(
      judgedUnsigned.steps[0].attempts,
      unsignedWords,
      'an old journal, whose end the runtime judged unsigned itself, reads the same',
    );
    assert.equal(judgedUnsigned.steps[0].message, 'unsigned');

    const cappedWords = {
      count: 1,
      latest: { startedAt: at, ended: 'failed', endedAt: later, reason: 'budget', release: null, harness: null, model: null },
    };
    quiet('t-8b', { observed: 'failed', reason: 'harness', limit: 'budget', exitCode: 1 }, 'failed');
    writeRun({ ...r2, id: 'r-8b', steps: { implement: { taskId: 't-8b', branch: 'wf/r-8b/implement' }, review: { taskId: null } } });
    const capped = (await objectOf(app, 'r-8b')).status;
    assert.deepEqual(
      capped.steps[0].attempts,
      cappedWords,
      "a session its harness cut at its spend cap, limit: 'budget' on the harness's own end, reads budget exhausted",
    );
    assert.equal(capped.steps[0].message, 'budget exhausted');
    quiet('t-8c', { observed: 'failed', reason: 'budget', exitCode: 1 }, 'failed');
    writeRun({ ...r2, id: 'r-8c', steps: { implement: { taskId: 't-8c', branch: 'wf/r-8c/implement' }, review: { taskId: null } } });
    const judgedCapped = (await objectOf(app, 'r-8c')).status;
    assert.deepEqual(judgedCapped.steps[0].attempts, cappedWords, 'an end the runtime judged budget itself reads the same');
    assert.equal(judgedCapped.steps[0].message, 'budget exhausted');

    assert.deepEqual(
      (await objectOf(app, 'r-4')).status.steps[0].attempts,
      { count: 0, latest: null },
      'a task the engine has no record of has had no attempts it can speak for',
    );

    const [listedStep] = (await listed('r-7')).steps;
    assert.ok(listedStep);
    assert.deepEqual(
      Object.keys(listedStep),
      Object.keys(stepOf(await objectOf(app, 'r-7'), listedStep.name)),
      'the list says a step with every key the run object says it with',
    );
    assert.deepEqual(
      ['note', 'roundDue', 'needs', 'waitingFor', 'approve', 'denied', 'sessionUnread'].filter((key) => !(key in listedStep)),
      [],
      'the list carries the note `nemia get runs` prints beside a step, and what a person has to know to act on it',
    );
    assert.equal((await listed('r-7')).steps[0].note, null, 'no note for a step on its first try');
  });
  s.test("a step's log is the end of its session's output: the last 200 lines, and whether there were more", async () => {
    settledTask('t-8', blocked);
    codexSession('t-8', 1, numbered(250).join('\n') + '\n');
    writeRun({ ...r2, id: 'r-8', steps: { implement: { taskId: 't-8', branch: 'wf/r-8/implement' }, review: { taskId: null } } });
    assert.deepEqual(await logOf('/api/runs/r-8/steps/implement/log'), {
      status: 200,
      body: { lines: numbered(250).slice(-200), truncated: true },
    });

    settledTask('t-9', blocked);
    codexSession('t-9', 1, numbered(200).join('\n'));
    writeRun({ ...r2, id: 'r-9', steps: { implement: { taskId: 't-9', branch: 'wf/r-9/implement' }, review: { taskId: null } } });
    assert.deepEqual(
      await logOf('/api/runs/r-9/steps/implement/log'),
      {
        status: 200,
        body: { lines: numbered(200), truncated: false },
      },
      'as many lines as it shows is all of them, and output with no final newline loses no line',
    );
  });
  s.test("a step with no task has no log yet, and one filed but not started has the engine's word for it", async () => {
    assert.deepEqual(await logOf('/api/runs/r-8/steps/review/log'), { status: 200, body: { lines: [], truncated: false } });
    assert.deepEqual(
      await logOf('/api/runs/r-5/steps/implement/log'),
      {
        status: 200,
        body: { lines: ['(no session yet)'], truncated: false },
      },
      'filed and waiting for a slot: there is no session to read, and the engine says so',
    );
  });
});

describe("GET /api/runs/:id and a step's log refuse: an unknown run or step is a 404, an id is no path out of the store, and output the engine cannot read a 502", () => {
  test('an unknown run is refused with a 404 that says where to look', async () => {
    const res = await app.request('/api/runs/no-such-run');
    assert.equal(res.status, 404);
    assert.deepEqual(((await res.json()) as Status).details, { kind: 'Run', name: 'no-such-run' });
  });
  test('a run id cannot name a key outside its own: one holding a `/` names no run, though a record is held at the key it spells', async () => {
    writeRun({ ...r2, id: '../escape' });
    assert.equal(
      (JSON.parse(runText(root, '../escape') ?? '{}') as { id?: string }).id,
      '../escape',
      'a record is held at the key the id spells: reading the id as a key serves it',
    );

    const res = await app.request('/api/runs/..%2Fescape');
    assert.equal(res.status, 404);
  });
  test('a log for a run or a step that does not exist is refused with a 404 that says where to look', async () => {
    const noRun = await logOf('/api/runs/no-such-run/steps/implement/log');
    assert.equal(noRun.status, 404);
    assert.deepEqual((noRun.body as Status).details, { kind: 'Run', name: 'no-such-run' });

    const noStep = await logOf('/api/runs/r-8/steps/deploy/log');
    assert.equal(noStep.status, 404);
    assert.deepEqual((noStep.body as Status).details, {
      kind: 'Run',
      name: 'r-8',
      causes: [{ reason: 'FieldValueNotFound', field: 'params.step' }],
    });

    for (const url of [
      '/api/runs/r-8/steps/constructor/log',
      '/api/runs/r-8/steps/__proto__/log',
      '/api/runs/..%2Fescape/steps/implement/log',
    ]) {
      assert.equal(
        (await app.request(url)).status,
        404,
        `${url}: a name every object answers to is not a step, and a run id is not a path out of the store`,
      );
    }
  });
  test('output the engine cannot read is a 502 that says how to read it from the command line', async () => {
    settledTask('t-10', blocked);
    codexSession('t-10', 1, { unreadable: true });
    writeRun({ ...r2, id: 'r-10', steps: { implement: { taskId: 't-10', branch: 'wf/r-10/implement' }, review: { taskId: null } } });

    const { status, body } = await logOf('/api/runs/r-10/steps/implement/log');
    assert.equal(status, 502);
    assert.equal((body as Status).reason, 'ReadFailed');
  });
});

const done = { outcome: 'done', summary: 'It is done.', needs: null, artifacts: [] };

/**
 * A task on the run's `check` harness, as the engine journals one: running, or settled with the exit code its process gave, if it gave one,
 * its attempt ended by its harness unless `reason` says its deadline or an operator ended it.
 */
const checkTask = (
  taskId: string,
  how: { running: true } | { settled: 'succeeded' | 'failed' | 'stopped'; exitCode?: number; reason?: 'deadline' | 'operator' },
) =>
  journal(taskId, [
    { ...filed(taskId), harness: 'check' },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    ...('settled' in how
      ? [
          {
            kind: 'ended',
            at,
            attempt: 1,
            sessionId: `ae/${taskId}/1`,
            observed: how.settled === 'succeeded' ? 'done' : how.settled,
            reason: how.reason ?? 'harness',
            ...(how.exitCode === undefined ? {} : { exitCode: how.exitCode }),
          },
          { kind: 'settled', at, outcome: how.settled },
        ]
      : []),
  ]);

/** A task asked for a closeout, whose session ended without giving one. */
const silentTask = (taskId: string) =>
  journal(taskId, [
    { ...filed(taskId), closeoutSchema: { type: 'object' } },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness' },
    { kind: 'settled', at, outcome: 'succeeded' },
  ]);

/** A test runner's stdout, as a check's log and its stdout keep it. */
const refusedOutput = 'ok 1 - builds\nnot ok 2 - parses a trailing comma\n# fail 1\n';

/**
 * A run that froze its workflow, with a step for each thing `nemia get runs` says the run established: verified;
 * refused by its check, with an exit code and without one; still checking; done on its own word; ended
 * without the closeout it was asked for; still running; and waiting behind a refusal.
 */
const r20Steps = [
  { name: 'build', after: [], body: 'Build it.', check: 'npm run build' },
  { name: 'test', after: [], body: 'Test it.', check: 'npm test' },
  { name: 'e2e', after: [], body: 'Try it in a browser.', check: 'npm run e2e' },
  { name: 'lint', after: [], body: 'Lint it.', check: 'npm run lint' },
  { name: 'docs', after: [], body: 'Write it down.' },
  { name: 'notes', after: [], body: 'Say what changed.' },
  { name: 'plan', after: [], body: 'Plan the next one.' },
  { name: 'ship', after: ['test'], body: 'Ship it.' },
];

/**
 * Seeds r-20, a step for each thing the run established (`r20Steps`), its e2e check stopped at its deadline before it printed anything:
 * no exit code, and no session output. And r-21, verified then done on its own word: every step final, and every one lets a follower
 * be filed.
 */
function seedChecks() {
  for (const step of ['build', 'test', 'e2e', 'lint', 'docs']) settledTask(`t-20-${step}`, done);
  checkTask('r-20-build-check', { settled: 'succeeded', exitCode: 0 });
  checkTask('r-20-test-check', { settled: 'failed', exitCode: 1 });
  detachedSession('check', 'r-20-test-check', 1, '', 1);
  checkStreams('r-20-test-check', { stdout: refusedOutput, stderr: 'npm error Test failed.\n' });
  checkTask('r-20-e2e-check', { settled: 'stopped' });
  checkTask('r-20-lint-check', { running: true });
  silentTask('t-20-notes');
  retryingTask('t-20-plan');
  writeRun({
    ...r2,
    id: 'r-20',
    stepsFiles: keepSteps(root, r20Steps),
    /**
     * The folder as somebody left it after `nemia start`: the same steps, and every `check:` taken out. The run is judged by the workflow
     * it froze, so these change nothing.
     */
    workflowDir: workflowFolder(
      Object.fromEntries(
        r20Steps.map((s) => [
          `${s.name}.md`,
          `---\nkind: step\n${s.after.length ? `after: ${s.after.join(', ')}\n` : ''}place: git\n---\n${s.body}\n`,
        ]),
      ),
    ),
    steps: {
      build: { taskId: 't-20-build', check: { taskId: 'r-20-build-check' } },
      test: { taskId: 't-20-test', check: { taskId: 'r-20-test-check' } },
      e2e: { taskId: 't-20-e2e', check: { taskId: 'r-20-e2e-check' } },
      lint: { taskId: 't-20-lint', check: { taskId: 'r-20-lint-check' } },
      docs: { taskId: 't-20-docs' },
      notes: { taskId: 't-20-notes' },
      plan: { taskId: 't-20-plan' },
      ship: { taskId: null },
    },
  });

  settledTask('t-21-build', done);
  checkTask('r-21-build-check', { settled: 'succeeded', exitCode: 0 });
  settledTask('t-21-docs', done);
  writeRun({
    ...r2,
    id: 'r-21',
    workflowDir: path.join(NOWHERE, 'no-such-workflow'),
    stepsFiles: keepSteps(root, [
      { name: 'build', after: [], body: 'Build it.', check: 'npm run build' },
      { name: 'docs', after: ['build'], body: 'Write it down.' },
    ]),
    steps: { build: { taskId: 't-21-build', check: { taskId: 'r-21-build-check' } }, docs: { taskId: 't-21-docs' } },
  });
}

/**
 * A review that loops back to implement, frozen as `nemia start` freezes it: `again` declared boolean in its `output:`,
 * and `rounds:` as the parser sets it for a loop that does not say — the shipped default.
 */
const looped = [
  { name: 'implement', after: [], body: 'Implement it.' },
  {
    name: 'review',
    after: ['implement'],
    body: 'Review it.',
    loop: 'implement',
    rounds: DEFAULT_ROUNDS,
    output: {
      file: 'review.json',
      schema: { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false },
    },
  },
];

/**
 * A run whose loop is on `round`, both steps signed off: implement done — with its `replies`, which a loop's target owes
 * from round 2 — and review saying `again`. Each step has a try behind it for every round before, as `roundFiled` moves it.
 * A declared field is a field of the closeout itself, beside the four every closeout has, and from round 2 an empty `replies` is
 * no answer.
 */
function seedLoop(id: string, round: number, again: boolean) {
  const steps: Record<string, object> = {};
  for (const name of ['implement', 'review']) {
    steps[name] = {
      taskId: `t-${id}-${name}-${round}`,
      tries: Array.from({ length: round - 1 }, (_, i) => ({ taskId: `t-${id}-${name}-${i + 1}`, cause: 'round' })),
    };
  }
  const replies = [{ finding: 'src/flag.ts:12', answer: 'fixed', why: 'parsed before it is read' }];
  settledTask(`t-${id}-implement-${round}`, round > 1 ? { ...done, replies } : done);
  settledTask(`t-${id}-review-${round}`, { ...done, again });
  writeRun({ ...r2, id, workflowDir: path.join(NOWHERE, 'no-such-workflow'), stepsFiles: keepSteps(root, looped), steps });
}

/** A person's ask, as `nemia retry` and `nemia retry --round` leave one: a file of its own beside the run's record, named for its ask. */
function askFor(id: string, name: string, ask: object) {
  plantAsk(root, id, name, `${JSON.stringify({ ...ask, at: later }, null, 2)}\n`);
}

/** A step row as the list and the detail both carry it. */
type Row = Pick<
  RunSummary['steps'][number],
  'name' | 'message' | 'branch' | 'note' | 'roundDue' | 'phase' | 'reason' | 'on' | 'via' | 'verdict'
>;

/**
 * A step row as `list` has it: its codes, its check's verdict only where it was judged by one, a note only where it prints one, and
 * `roundDue` only where a round is due.
 */
const asListed = ({ name, message, branch, note, roundDue, phase, reason, on, via, verdict }: Row) => ({
  name,
  message,
  reason,
  ...(on ? { on } : {}),
  ...(via ? { via } : {}),
  phase,
  ...(verdict ? { verdict } : {}),
  branch,
  ...(note === null ? {} : { note }),
  ...(roundDue ? { roundDue } : {}),
});

type Judgement = [
  id: string,
  status: string,
  moving: boolean,
  waitingOnYou: string[],
  rows: Array<[name: string, message: string, note: string | null]>,
  why: string,
];

/**
 * Each run on both endpoints: where it stands, whether it moves, who it waits on, each step's word and note — and those are `nemia get
 * runs`'s.
 */
async function expectJudged(cases: readonly Judgement[]) {
  const e = engine(process.env);
  for (const [id, status, moving, waitingOnYou, rows, why] of cases) {
    const words = await runWith(e, list(e, runsNow(root).runs.read(id)));
    for (const [where, run] of [
      ['list', await listed(id)],
      ['detail', (await objectOf(app, id)).status],
    ] as const) {
      assert.deepEqual([run.status, run.moving, run.waitingOnYou], [status, moving, waitingOnYou], `${id}, ${where}: ${why}`);
      assert.deepEqual(
        run.steps.map((s) => [s.name, s.message, s.note]),
        rows,
        `${id}, ${where}: ${why}`,
      );
      assert.deepEqual(run.steps.map(asListed), words.steps, `${id}, ${where}: nemia get runs's words and notes`);
      assert.deepEqual(run.waitingOnYou, words.waitingOnYou, `${id}, ${where}: who nemia get runs says is waited on`);
    }
  }
}

describe("what a run established, read as the tick and `nemia get runs` have it: each step's words, the run's status and whether it moves, a refused check with retries left, a loop out of rounds sent round again, and the commands it offers", () => {
  const s = story(test);
  s.test("each step says what the run established, in `nemia get runs`'s words, on both endpoints", async () => {
    seedChecks();
    const words = [
      ['build', 'verified ✓'],
      ['test', 'failed ✗ check (exit 1)'],
      ['e2e', 'failed ✗ check (unfinished)'],
      ['lint', 'checking'],
      ['docs', 'unverified · done'],
      ['notes', 'unsigned'],
      ['plan', 'starting'],
      ['ship', 'pending'],
    ];
    const detail = (await objectOf(app, 'r-20')).status;
    const summary = await listed('r-20');
    assert.deepEqual(
      detail.steps.map((s) => [s.name, s.message]),
      words,
    );
    assert.deepEqual(
      summary.steps.map((s) => [s.name, s.message]),
      words,
    );
    assert.deepEqual(
      detail.waitingOnYou,
      ['test', 'e2e', 'notes'],
      'the refusals and the step that never signed; not a check still running, nor a step done on its own word',
    );
    assert.deepEqual(summary.waitingOnYou, ['test', 'e2e', 'notes']);
    assert.equal(detail.warning, null);
  });
  s.test("the api's words, and who it says is waited on, are `list`'s — a refused check's exit code among them", async () => {
    const e = engine(process.env);
    for (const id of ['r-20', 'r-21']) {
      const words = await runWith(e, list(e, runsNow(root).runs.read(id)));
      const detail = (await objectOf(app, id)).status;
      for (const [where, run] of [
        ['list', await listed(id)],
        ['detail', detail],
      ] as const) {
        assert.deepEqual(
          run.steps.map(({ name, message, branch, phase, reason, on, via, verdict }) => ({
            name,
            message,
            reason,
            ...(on ? { on } : {}),
            ...(via ? { via } : {}),
            phase,
            ...(verdict ? { verdict } : {}),
            branch,
          })),
          words.steps,
          `${id}, ${where}`,
        );
        assert.deepEqual(run.waitingOnYou, words.waitingOnYou, `${id}, ${where}`);
      }
    }
  });
  s.test(
    "a run's status is where `assess` puts it on both endpoints, in one word under one key: a run at its gate alone is awaiting approval and one waiting on an answer blocked, REFUSED failed, which is a run in which a step broke",
    async () => {
      settledTask('t-gate', done);
      writeRun({
        ...r2,
        id: 'r-gate',
        gates: ['implement'],
        steps: { implement: { taskId: 't-gate', branch: 'wf/r-gate/implement' }, review: { taskId: null } },
      });
      const cases: Array<[id: string, status: RunSummary['status'], why: string]> = [
        ['r-5', 'running', 'a step filed and queued for a slot, its follower still to be filed'],
        ['r-7', 'running', 'a step on its second attempt'],
        ['r-21', 'succeeded', 'verified, then done on its own word'],
        ['r-20', 'failed', 'a check refused, so what waits on that step waits for ever: a step broke'],
        ['r-8', 'waiting', 'a step signed off blocked: it waits on an answer, and nothing broke'],
        ['r-gate', 'awaiting approval', 'a step signed off at its gate: it waits for a yes, and nothing broke'],
        ['r-2', 'cancelled', 'called off, whatever its steps say'],
      ];
      for (const [id, status, why] of cases) {
        const row = (await listed(id)) as unknown as Record<string, unknown>;
        const full = (await objectOf(app, id)).status as unknown as Record<string, unknown>;
        assert.equal(row.status, status, `${id} listed: ${why}`);
        assert.equal(full.status, status, `${id} in full: ${why}`);
        assert.deepEqual(['stoppedOn' in row, 'stoppedOn' in full], [false, false], `${id}: the word has one key`);
      }
      assert.equal(
        (await runListOf(app, 'fieldSelector=status.state!%3Dfinished')).unjudged?.find((entry) => entry.name === 'r-3')?.state,
        'inFlight',
        'called off, its folder gone and no workflow frozen: unjudged and in flight, as the tick leaves it',
      );
      await saysAsListed('r-3');
    },
  );
  s.test('a run moves while the engine holds a task of it, or a tick would still file one — whatever `assess` calls it', async () => {
    const gone = path.join(NOWHERE, 'no-such-workflow');

    settledTask('t-24-a', done);
    checkTask('r-24-a-check', { settled: 'failed', exitCode: 1 });
    journal('t-24-b', [filed('t-24-b'), { kind: 'starting', at, attempt: 1 }, { kind: 'spawned', at, attempt: 1 }]);
    writeRun({
      ...r2,
      id: 'r-24',
      workflowDir: gone,
      stepsFiles: keepSteps(root, [
        { name: 'a', after: [], body: 'A.', check: 'npm test' },
        { name: 'b', after: [], body: 'B.' },
        { name: 'c', after: ['a', 'b'], body: 'C.' },
      ]),
      steps: { a: { taskId: 't-24-a', check: { taskId: 'r-24-a-check' } }, b: { taskId: 't-24-b' }, c: { taskId: null } },
    });
    const r24 = (await listed('r-24')).steps;
    assert.deepEqual(
      r24.map((s) => s.name),
      ['a', 'b', 'c'],
      "one root's check refused while its sibling's session still runs, and c, which waits on both, will never be filed",
    );
    assert.deepEqual(
      r24.map((s) => s.message),
      ['failed ✗ check (exit 1)', 'starting', 'pending'],
    );

    journal('t-25-a', [
      filed('t-25-a'),
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
      { kind: 'ended', at, attempt: 1, sessionId: 'ae/t-25-a/1', observed: 'failed', reason: 'harness' },
      { kind: 'settled', at, outcome: 'failed' },
    ]);
    settledTask('t-25-b', done);
    writeRun({
      ...r2,
      id: 'r-25',
      workflowDir: gone,
      stepsFiles: keepSteps(root, [
        { name: 'a', after: [], body: 'A.' },
        { name: 'b', after: [], body: 'B.' },
        { name: 'c', after: ['b'], body: 'C.' },
        { name: 'd', after: ['a'], body: 'D.' },
      ]),
      steps: { a: { taskId: 't-25-a' }, b: { taskId: 't-25-b' }, c: { taskId: null }, d: { taskId: null } },
    });

    writeRun({ ...r2, id: 'r-23', steps: { implement: { taskId: 't-7', branch: 'wf/r-23/implement' }, review: { taskId: null } } });
    plantMarker(root, 'r-23', 'cancelled', '2026-09-12T03:00:00.000Z');

    writeRun({ ...r2, id: 'r-26', workflowDir: gone, steps: { implement: { taskId: null }, review: { taskId: null } } });

    const cases: Array<[id: string, status: string, moving: boolean, why: string]> = [
      ['r-24', 'failed', true, "a check refused while a sibling's session still runs"],
      ['r-25', 'failed', true, 'a step failed, nothing is running, and a step waiting only on its sibling is still to file'],
      ['r-20', 'failed', true, 'a check refused, and another check and a session still run'],
      ['r-23', 'cancelled', true, 'called off, its session not stopped yet'],
      ['r-5', 'running', true, 'a step queued for a slot'],
      ['r-8', 'waiting', false, 'a step signed off blocked, and its follower is not filed'],
      ['r-21', 'succeeded', false, 'verified, then done on its own word'],
      ['r-2', 'cancelled', false, 'called off, nothing left running'],
      ['r-4', 'failed', false, 'a step the engine has lost: it reads lost and breaks its run, and it holds nothing, so nothing moves'],
    ];
    for (const [id, status, moving, why] of cases) {
      const summary = await listed(id);
      const detail = (await objectOf(app, id)).status;
      assert.deepEqual([summary.status, summary.moving], [status, moving], `${id} listed: ${why}`);
      assert.deepEqual([detail.status, detail.moving], [status, moving], `${id} in full: ${why}`);
    }
    assert.equal(
      (await runListOf(app, 'fieldSelector=status.state!%3Dfinished')).unjudged?.find((entry) => entry.name === 'r-26')?.state,
      'inFlight',
      'a record with no frozen workflow, its folder gone and not called off: unjudged and in flight, as the tick leaves it',
    );
    await saysAsListed('r-26');
  });
  s.test(
    'a check that refused with `retries:` left reads as the tick has it — running, moving, waiting on nobody — and one that did not finish, failed and waiting on you',
    async () => {
      const gone = path.join(NOWHERE, 'no-such-workflow');
      const retried = [
        { name: 'a', after: [], body: 'A.', check: 'npm test', retries: 1 },
        { name: 'b', after: ['a'], body: 'B.' },
      ];
      settledTask('t-27-a', done);
      checkTask('r-27-a-check', { settled: 'failed', exitCode: 1 });
      detachedSession('check', 'r-27-a-check', 1, refusedOutput, 1);
      writeRun({
        ...r2,
        id: 'r-27',
        workflowDir: gone,
        stepsFiles: keepSteps(root, retried),
        steps: { a: { taskId: 't-27-a', check: { taskId: 'r-27-a-check' } }, b: { taskId: null } },
      });
      settledTask('t-28-a', done);
      checkTask('r-28-a-check', { settled: 'failed' });
      writeRun({
        ...r2,
        id: 'r-28',
        workflowDir: gone,
        stepsFiles: keepSteps(root, retried),
        steps: { a: { taskId: 't-28-a', check: { taskId: 'r-28-a-check' } }, b: { taskId: null } },
      });

      const e = engine(process.env);
      const cases: Array<[id: string, status: string, moving: boolean, waitingOnYou: string[], word: string, why: string]> = [
        [
          'r-27',
          'running',
          true,
          [],
          'failed ✗ check (exit 1)',
          'the check ran to its end and exited 1, with a try left: the next tick files it',
        ],
        [
          'r-28',
          'failed',
          false,
          ['a'],
          'failed ✗ check (unfinished)',
          'stopped at its deadline, failed with no exit code, so it did not finish: no try is spent, it waits on a person, and no tick files a thing',
        ],
      ];
      for (const [id, status, moving, waitingOnYou, word, why] of cases) {
        assert.deepEqual(
          (await runWith(e, list(e, runsNow(root).runs.read(id)))).waitingOnYou,
          waitingOnYou,
          `${id}, nemia get runs: ${why}`,
        );
        for (const [where, run] of [
          ['list', await listed(id)],
          ['detail', (await objectOf(app, id)).status],
        ] as const) {
          assert.deepEqual(
            [run.status, run.moving, run.waitingOnYou, run.steps[0].message],
            [status, moving, waitingOnYou, word],
            `${id}, ${where}: ${why}`,
          );
        }
      }
    },
  );
  s.test(
    'a loop out of rounds reads `rounds exhausted`, waits on you, and does not move — until a person sends it round again',
    async () => {
      seedLoop('r-30', DEFAULT_ROUNDS, true);
      seedLoop('r-31', DEFAULT_ROUNDS, true);
      askFor('r-31', 'round-review-4', { step: 'review', round: 4 });

      await expectJudged([
        [
          'r-30',
          'waiting',
          false,
          ['review'],
          [
            ['implement', 'unverified · done', 'round 3 of 3'],
            ['review', 'rounds exhausted', 'round 3 of 3, and it asked again — once more: nemia retry r-30 review --round'],
          ],
          'at its cap, and it asked again: a person decides, and no tick files a thing',
        ],
        [
          'r-31',
          'running',
          true,
          [],
          [
            ['implement', 'unverified · done', 'round 3 of 3'],
            ['review', 'rounds exhausted', 'round 4 asked (nemia retry --round) — the next tick files implement'],
          ],
          'a person asked for round 4: the next tick files it, and nobody is waited on',
        ],
      ]);
      assert.deepEqual(
        (await listed('r-31')).steps.map((s) => [s.name, s.roundDue]),
        [
          ['implement', false],
          ['review', true],
        ],
        'the round asked is a fact beside the note, never read off its words',
      );
    },
  );
  s.test(
    "a run's lines read answers its decide line, and each step's approve, retry and say lines, built off the command table",
    async () => {
      seedLoop('r-34', 1, true);
      const entry = (name: string) => COMMANDS.find((c) => c.name === name)!;
      const run = await linesOf(app, 'r-34');
      assert.equal(run.decide, 'nemia decide r-34');
      assert.deepEqual(
        Object.entries(run.steps),
        ['implement', 'review'].map((step) => [
          step,
          {
            approve: commandLine(entry('approve'), { runId: 'r-34', step }),
            retry: commandLine(entry('retry'), { runId: 'r-34', step }),
            say: commandLine(entry('say'), { runId: 'r-34', step }),
          },
        ]),
      );
      assert.deepEqual(run.steps.review, {
        approve: 'nemia approve r-34 review',
        retry: 'nemia retry r-34 review',
        say: 'nemia say r-34 review',
      });
    },
  );
  s.test(
    'a round the loop asked for, and a try a person asked for, read as the tick has them: a note beside the step, and the run moving',
    async () => {
      seedLoop('r-32', 1, true);
      settledTask('t-33-implement', blocked);
      writeRun({
        ...r2,
        id: 'r-33',
        workflowDir: path.join(NOWHERE, 'no-such-workflow'),
        stepsFiles: keepSteps(root, [
          { name: 'implement', after: [], body: 'Implement it.' },
          { name: 'review', after: ['implement'], body: 'Review it.' },
        ]),
        steps: { implement: { taskId: 't-33-implement' }, review: { taskId: null } },
      });
      askFor('r-33', 'retry-implement-2', { mode: 'continue' });

      await expectJudged([
        [
          'r-32',
          'running',
          true,
          [],
          [
            ['implement', 'unverified · done', null],
            ['review', 'unverified · done', `round 2 of ${DEFAULT_ROUNDS} due — review asked again, and the next tick files implement`],
          ],
          'review asked again with rounds left and nothing of the run in flight: a round due moves the run as a try due does',
        ],
        [
          'r-33',
          'running',
          true,
          [],
          [
            ['implement', 'succeeded · BLOCKED', 'try 2 asked (--continue) — the next tick files it'],
            ['review', 'pending', null],
          ],
          'signed off blocked, and a person asked for another try: the next tick files it, and nobody is waited on',
        ],
      ]);
    },
  );
});

describe("a step's check read on the board: its command, and once it refused its exit and each stream's last lines, `unfinished` when it was ended, and an answer still where its output cannot be read", () => {
  const s = story(test);
  s.test("a step with a `check:` carries its command, and once its check refused, the exit and each stream's last lines", async () => {
    const run = (await objectOf(app, 'r-20')).status;
    const checkOf = (name: string) => timed(run.steps.find((s) => s.name === name)?.check);
    assert.deepEqual(checkOf('build'), {
      command: 'npm run build',
      taskId: 'r-20-build-check',
      verdict: { result: 'passed', exit: 0 },
      refused: null,
      unblock: null,
      oomKilled: null,
    });
    assert.deepEqual(checkOf('lint'), {
      command: 'npm run lint',
      taskId: 'r-20-lint-check',
      verdict: { result: 'running', exit: null },
      refused: null,
      unblock: null,
      oomKilled: null,
    });
    assert.deepEqual(checkOf('test'), {
      command: 'npm test',
      taskId: 'r-20-test-check',
      verdict: { result: 'failed', exit: 1 },
      refused: {
        exit: 'exit 1',
        stdout: { lines: ['ok 1 - builds', 'not ok 2 - parses a trailing comma', '# fail 1'], truncated: false },
        stderr: { lines: ['npm error Test failed.'], truncated: false },
        unreadable: null,
      },
      unblock: 'retry',
      oomKilled: null,
      blocker: { reason: 'CheckFailed', pressable: true, lines: ['nemia retry r-20 test', 'nemia retry r-20 test --recheck'] },
    });
    assert.deepEqual(
      checkOf('e2e'),
      {
        command: 'npm run e2e',
        taskId: 'r-20-e2e-check',
        verdict: { result: 'unfinished', exit: null },
        refused: {
          exit: 'unfinished',
          stdout: { lines: ['(no output yet)'], truncated: false },
          stderr: { lines: [], truncated: false },
          unreadable: null,
        },
        unblock: 'recheck',
        oomKilled: null,
        blocker: { reason: 'CheckUnfinished', pressable: true, lines: ['nemia retry r-20 e2e --recheck', 'nemia retry r-20 e2e'] },
      },
      'stopped before it printed: no number, no stderr, no log',
    );
    for (const name of ['docs', 'notes', 'plan', 'ship'])
      assert.equal(checkOf(name), null, `${name}: no check: in the workflow the run froze`);
  });
  s.test(
    'a check its deadline or an operator ended reads `unfinished` whatever code it recorded, and one its harness ended reads its exit',
    async () => {
      const cases = [
        ['deadline', { settled: 'failed', exitCode: 1, reason: 'deadline' }],
        ['operator', { settled: 'failed', exitCode: 1, reason: 'operator' }],
        ['harness', { settled: 'failed', exitCode: 1 }],
      ] as const;
      for (const [name, how] of cases) {
        settledTask(`t-72-${name}`, done);
        checkTask(`r-72-${name}-check`, how);
        checkStreams(`r-72-${name}-check`, { stdout: refusedOutput, stderr: '' });
      }
      writeRun({
        ...r2,
        id: 'r-72',
        workflowDir: path.join(NOWHERE, 'no-such-workflow'),
        stepsFiles: keepSteps(
          root,
          cases.map(([name]) => ({ name, after: [], body: 'Test it.', check: 'npm test' })),
        ),
        steps: Object.fromEntries(cases.map(([name]) => [name, { taskId: `t-72-${name}`, check: { taskId: `r-72-${name}-check` } }])),
      });

      const { steps } = (await objectOf(app, 'r-72')).status;
      const words = Object.fromEntries(steps.map((s) => [s.name, [s.message, s.verdict, s.check?.verdict, s.check?.refused?.exit]]));
      const unfinished = { result: 'unfinished', exit: null };
      assert.deepEqual(words, {
        deadline: ['failed ✗ check (unfinished)', unfinished, unfinished, 'unfinished'],
        operator: ['failed ✗ check (unfinished)', unfinished, unfinished, 'unfinished'],
        harness: ['failed ✗ check (exit 1)', { result: 'failed', exit: 1 }, { result: 'failed', exit: 1 }, 'exit 1'],
      });
    },
  );
  s.test("an earlier try's check its deadline ended reads `unfinished` whatever code it recorded", async () => {
    settledTask('r-73-implement', done);
    checkTask('r-73-implement-check', { settled: 'failed', exitCode: 1, reason: 'deadline' });
    settledTask('r-73-implement-try2', done);
    checkTask('r-73-implement-try2-check', { settled: 'succeeded', exitCode: 0 });
    writeRun({
      ...r2,
      id: 'r-73',
      workflowDir: path.join(NOWHERE, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', check: 'npm test', retries: 1 }]),
      steps: {
        implement: {
          taskId: 'r-73-implement-try2',
          check: { taskId: 'r-73-implement-try2-check' },
          tries: [{ taskId: 'r-73-implement', check: { taskId: 'r-73-implement-check' }, cause: 'retries' }],
        },
      },
    });

    const tries = await triesOf(app, 'r-73', 'implement');
    const first = tries[0].check;
    assert.deepEqual([first?.verdict, first?.refused?.exit], [{ result: 'unfinished', exit: null }, 'unfinished']);
    assert.deepEqual(tries[1].check?.verdict, { result: 'passed', exit: 0 });
  });
  s.test('a refused check that kept no stdout is read off its log, as `nemia decide` reads it', async () => {
    settledTask('t-74-e2e', done);
    checkTask('r-74-e2e-check', { settled: 'stopped' });
    detachedSession('check', 'r-74-e2e-check', 1, 'starting the browser\n', 1);
    writeRun({
      ...r2,
      id: 'r-74',
      workflowDir: path.join(NOWHERE, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'e2e', after: [], body: 'Try it in a browser.', check: 'npm run e2e' }]),
      steps: { e2e: { taskId: 't-74-e2e', check: { taskId: 'r-74-e2e-check' } } },
    });

    const [e2e] = (await objectOf(app, 'r-74')).status.steps;
    assert.deepEqual(e2e.check?.refused?.stdout, { lines: ['starting the browser'], truncated: false });
  });
  s.test('a refused check whose output cannot be read still answers, and says how to read it from the command line', async () => {
    settledTask('t-22-test', done);
    checkTask('r-22-test-check', { settled: 'failed', exitCode: 2 });
    detachedSession('check', 'r-22-test-check', 1, { unreadable: true }, 2);
    writeRun({
      ...r2,
      id: 'r-22',
      workflowDir: path.join(NOWHERE, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'test', after: [], body: 'Test it.', check: 'npm test' }]),
      steps: { test: { taskId: 't-22-test', check: { taskId: 'r-22-test-check' } } },
    });

    const [test] = (await objectOf(app, 'r-22')).status.steps;
    assert.equal(test.message, 'failed ✗ check (exit 2)');
    const refused = test.check?.refused;
    assert.ok(refused);
    assert.deepEqual(
      { ...refused, unreadable: undefined },
      {
        exit: 'exit 2',
        stdout: { lines: [], truncated: false },
        stderr: { lines: [], truncated: false },
        unreadable: undefined,
      },
    );
    assert.ok(refused.unreadable);
    assert.ok(refused.unreadable.includes('r-22-test-check'), 'it names the task');
    assert.ok(refused.unreadable.includes('nemia decide r-22'), 'and the command that reads it');
  });
  s.test(
    'a refused check whose stderr the engine cannot give still answers with its stdout, and says how to read it from the command line',
    async () => {
      settledTask('t-71-test', done);
      checkTask('r-71-test-check', { settled: 'failed', exitCode: 1 });
      detachedSession('check', 'r-71-test-check', 1, '', 1);
      checkStreams('r-71-test-check', { stdout: refusedOutput, stderr: { unreadable: true } });
      writeRun({
        ...r2,
        id: 'r-71',
        workflowDir: path.join(NOWHERE, 'no-such-workflow'),
        stepsFiles: keepSteps(root, [{ name: 'test', after: [], body: 'Test it.', check: 'npm test' }]),
        steps: { test: { taskId: 't-71-test', check: { taskId: 'r-71-test-check' } } },
      });

      const [test] = (await objectOf(app, 'r-71')).status.steps;
      const refused = test.check?.refused;
      assert.ok(refused);
      assert.deepEqual(
        { ...refused, unreadable: undefined },
        {
          exit: 'exit 1',
          stdout: { lines: ['ok 1 - builds', 'not ok 2 - parses a trailing comma', '# fail 1'], truncated: false },
          stderr: { lines: [], truncated: false },
          unreadable: undefined,
        },
      );
      assert.ok(refused.unreadable?.includes('r-71-test-check'), 'it names the task');
      assert.ok(refused.unreadable?.includes('nemia decide r-71'), 'and the command that reads it');
    },
  );
});

const gone = path.join(NOWHERE, 'no-such-workflow');

describe("a step's tries and its closeout: every try of a looped step off one observation, each declared field's schema as the run froze it, and a statement that could not be read as it came", () => {
  const s = story(test);
  s.test(
    'a step on its third try, in the second round of its loop, carries every try: its round, what replaced it, its task, check and closeout — off one observation',
    async () => {
      const findings = [
        { file: 'src/cache.ts', line: 12, finding: 'The cache never expires.' },
        { file: 'src/cache.ts', line: 40, finding: 'A miss is counted twice.' },
      ];
      const replies = [
        {
          finding: 'src/cache.ts:12 — the cache never expires',
          answer: 'fixed',
          why: 'Entries expire after the TTL now, and a test waits it out.',
        },
        { finding: 'src/cache.ts:40 — a miss is counted twice', answer: "won't fix", why: 'It is counted once per layer, on purpose.' },
      ];
      const said = {
        implement: { ...done, summary: 'Added the cache.' },
        implement2: { ...done, summary: 'Fixed the failing test.' },
        implement3: { ...done, summary: 'Answered the review.', replies },
        review: { ...done, summary: 'Two findings.', again: true, findings },
        review2: { ...done, summary: 'Nothing left.', again: false, findings: [] },
      };
      settledTask('r-50-implement', said.implement);
      checkTask('r-50-implement-check', { settled: 'failed', exitCode: 1 });
      checkStreams('r-50-implement-check', { stdout: refusedOutput, stderr: 'npm error Test failed.\n' });
      settledTask('r-50-implement-try2', said.implement2);
      checkTask('r-50-implement-try2-check', { settled: 'succeeded', exitCode: 0 });
      settledTask('r-50-review', said.review);
      settledTask('r-50-implement-try3', said.implement3);
      checkTask('r-50-implement-try3-check', { settled: 'succeeded', exitCode: 0 });
      settledTask('r-50-review-try2', said.review2);
      const reviewOutput = {
        type: 'object',
        properties: { again: { type: 'boolean' }, findings: { type: 'array' } },
        required: ['again', 'findings'],
        additionalProperties: false,
      };
      writeRun({
        ...r2,
        id: 'r-50',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [
          { name: 'implement', after: [], body: 'Implement it.', check: 'npm test', retries: 1 },
          {
            name: 'review',
            after: ['implement'],
            body: 'Review it.',
            loop: 'implement',
            rounds: DEFAULT_ROUNDS,
            output: { file: 'review.json', schema: reviewOutput },
          },
        ]),
        /**
         * implement's check refused its first try, and `retries: 1` filed a second, which passed; review asked for another round, and the
         * loop filed implement's third try, which answered the findings and passed; review then asked for no more.
         */
        steps: {
          implement: {
            taskId: 'r-50-implement-try3',
            check: { taskId: 'r-50-implement-try3-check' },
            tries: [
              { taskId: 'r-50-implement', check: { taskId: 'r-50-implement-check' }, cause: 'retries' },
              { taskId: 'r-50-implement-try2', check: { taskId: 'r-50-implement-try2-check' }, cause: 'round' },
            ],
          },
          review: { taskId: 'r-50-review-try2', tries: [{ taskId: 'r-50-review', cause: 'round' }] },
        },
      });

      const run = (await objectOf(app, 'r-50')).status;

      const once = {
        count: 1,
        latest: { startedAt: at, ended: 'succeeded', endedAt: at, reason: 'harness', release: null, harness: null, model: null },
      };
      const closeout = (raw: { summary: string }, more: object = {}) => ({
        apiVersion: null,
        outcome: 'done',
        summary: raw.summary,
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
        outputLeftOut: [],
        ...more,
      });
      const passed = (taskId: string) => ({
        command: 'npm test',
        taskId,
        verdict: { result: 'passed', exit: 0 },
        refused: null,
        unblock: null,
        oomKilled: null,
      });
      const [implement, review] = run.steps;
      assert.deepEqual([implement.message, implement.note, implement.attempts], ['verified ✓', 'round 2 of 3', once]);
      const implementTries = await triesOf(app, 'r-50', 'implement');
      assert.deepEqual(
        timedTries(implementTries),
        [
          {
            try: 1,
            round: 1,
            cause: 'retries',
            current: false,
            taskId: 'r-50-implement',
            note: null,
            phase: 'succeeded',
            reason: 'Succeeded',
            on: null,
            via: null,
            message: 'succeeded',
            attempts: once,
            /** Its check refused: the verdict, and the stderr the runtime kept. Its stdout is not read for a try that is over. */
            check: {
              command: 'npm test',
              taskId: 'r-50-implement-check',
              verdict: { result: 'failed', exit: 1 },
              refused: { exit: 'exit 1', stdout: null, stderr: { lines: ['npm error Test failed.'], truncated: false }, unreadable: null },
              unblock: 'retry',
              oomKilled: null,
              blocker: {
                reason: 'CheckFailed',
                pressable: false,
                lines: ['nemia retry r-50 implement', 'nemia retry r-50 implement --recheck'],
              },
            },
            closeout: closeout(said.implement),
            unreadable: null,
            answer: null,
            asked: ASKS_NONE,
          },
          {
            try: 2,
            round: 1,
            cause: 'round',
            current: false,
            taskId: 'r-50-implement-try2',
            note: 'try 2, by retries: 1',
            phase: 'succeeded',
            reason: 'Succeeded',
            on: null,
            via: null,
            message: 'succeeded',
            attempts: once,
            check: passed('r-50-implement-try2-check'),
            closeout: closeout(said.implement2),
            unreadable: null,
            answer: null,
            asked: ASKS_NONE,
          },
          {
            try: 3,
            round: 2,
            cause: null,
            current: true,
            taskId: 'r-50-implement-try3',
            note: 'round 2 of 3',
            phase: 'succeeded',
            reason: 'CheckPassed',
            on: null,
            via: null,
            message: 'verified ✓',
            attempts: once,
            check: passed('r-50-implement-try3-check'),
            closeout: closeout(said.implement3, { replies }),
            unreadable: null,
            answer: null,
            asked: ASKS_NONE,
          },
        ],
        "each closeout answers its replies in the api's shape",
      );
      assert.deepEqual(
        [implement.check, (await closeoutOf(app, 'r-50', 'implement'))?.closeout],
        [implementTries[2].check, implementTries[2].closeout],
        "the step's own check and closeout are its current try's",
      );

      assert.deepEqual(timedTries(await triesOf(app, 'r-50', 'review')), [
        {
          try: 1,
          round: 1,
          cause: 'round',
          current: false,
          taskId: 'r-50-review',
          note: null,
          phase: 'succeeded',
          reason: 'Succeeded',
          on: null,
          via: null,
          message: 'succeeded',
          attempts: once,
          check: null,
          /**
           * What it declared, in its schema's order: the findings implement was handed, and each field's schema off the frozen
           * workflow.
           */
          closeout: closeout(said.review, { output: { again: true, findings }, schema: reviewOutput.properties }),
          unreadable: null,
          answer: null,
          asked: ASKS_NONE,
        },
        {
          try: 2,
          round: 2,
          cause: null,
          current: true,
          taskId: 'r-50-review-try2',
          note: 'round 2 of 3',
          phase: 'succeeded',
          reason: 'Succeeded',
          on: null,
          via: null,
          message: review.message,
          attempts: once,
          check: null,
          closeout: closeout(said.review2, { output: { again: false, findings: [] }, schema: reviewOutput.properties }),
          unreadable: null,
          answer: null,
          asked: ASKS_NONE,
        },
      ]);
      assert.equal(review.message, 'unverified · done');
    },
  );
  s.test(
    "a closeout carries each declared field's schema off the workflow the run froze — given or missing — and never the statement as it was recorded",
    async () => {
      const schema = {
        type: 'object',
        properties: {
          approach: { type: 'string', description: 'The change in a paragraph.' },
          files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, change: { type: 'string' } } } },
        },
        required: ['approach', 'files'],
        additionalProperties: false,
      };
      const said = {
        outcome: 'finished',
        summary: 'A plan.',
        needs: null,
        artifacts: ['PLAN.md', 7],
        approach: 'Cache it.',
        aside: { mood: 'fine' },
      };
      settledTask('r-51-plan', said);
      writeRun({
        ...r2,
        id: 'r-51',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [{ name: 'plan', after: [], body: 'Plan it.', output: { file: 'plan.json', schema } }]),
        steps: { plan: { taskId: 'r-51-plan' } },
      });
      const closeout = (await closeoutOf(app, 'r-51', 'plan'))?.closeout;
      assert.ok(closeout);
      assert.deepEqual(
        [closeout.outcome, closeout.artifacts, closeout.output, closeout.missing],
        ['done', [{ path: 'PLAN.md', relativePath: 'PLAN.md' }], { approach: 'Cache it.' }, ['files']],
        'an outcome that is neither word, an artifact that is not a path, a field nobody declared: read forgivingly',
      );
      assert.deepEqual(
        closeout.schema,
        schema.properties,
        "the folder is gone: the schema is the record's, a field's own, files among them though it was not given",
      );
      assert.equal(closeout.raw, null, 'and never the statement as said, which may be any length (`closeoutNarrowed`)');
    },
  );
  s.test(
    'a statement that could not be read reaches the board as it came, with why — and a readable one has nothing unreadable',
    async () => {
      const cut = '{"outcome": "done", "summary": "Cut off';
      for (const [id, said] of [
        ['r-52-cut', cut],
        ['r-52-list', ['done']],
      ] as const) {
        settledTask(id, said as unknown as object);
      }
      settledTask('r-52-fine', { outcome: 'done', summary: 'Fine.' });
      writeRun({
        ...r2,
        id: 'r-52',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [
          { name: 'cut', after: [], body: 'Say it.' },
          { name: 'list', after: [], body: 'Say it.' },
          { name: 'fine', after: [], body: 'Say it.' },
        ]),
        steps: { cut: { taskId: 'r-52-cut' }, list: { taskId: 'r-52-list' }, fine: { taskId: 'r-52-fine' } },
      });
      const [c, l, f] = await Promise.all(['cut', 'list', 'fine'].map((step) => closeoutOf(app, 'r-52', step)));
      assert.ok(c && l && f, 'each step has a try');
      assert.equal(c.closeout, null);
      assert.ok(c.unreadable);
      assert.equal(c.unreadable.raw, cut, 'cut off mid-string: not a closeout, and what the agent said, shown whole');
      assert.match(c.unreadable.error, /\S/);
      assert.deepEqual((await triesOf(app, 'r-52', 'cut')).at(-1)?.unreadable, c.unreadable, 'the try carries it too');
      assert.equal(l.closeout, null);
      assert.ok(l.unreadable);
      assert.deepEqual(l.unreadable.raw, ['done'], 'an array: not a closeout, and what the agent said, shown whole');
      assert.equal(f.unreadable, null);
      assert.equal(f.closeout?.summary, 'Fine.');
    },
  );
});

describe("what a step runs with: the workflow's effort, context and tools, the mode its harness gives its session, and the model a person's retry asked for, on that try alone", () => {
  const s = story(test);
  s.test(
    "a step says what it runs with: the workflow's effort, context window and tools, and what the engine filed its try with where the workflow says nothing",
    async () => {
      await Effect.runPromise(
        engine(process.env).file({
          id: 'r-51-implement',
          brief: 'Implement it.',
          cwd: '/code/app',
          harness: 'claude',
          /** Filed as the tick files a step, with its effort, window and tools, and as a step that sets no deadline, with none. */
          config: { effort: 'high', contextTokens: 200_000, tools: ['Read', 'Grep'] },
        }),
      );
      writeRun({
        ...r2,
        id: 'r-51',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [
          {
            name: 'implement',
            after: [],
            body: 'Implement it.',
            harness: 'claude',
            effort: 'high',
            context: 200_000,
            tools: ['Read', 'Grep'],
          },
          { name: 'review', after: ['implement'], body: 'Review it.' },
        ]),
        steps: { implement: { taskId: 'r-51-implement' }, review: { taskId: null } },
      });

      const run = await objectOf(app, 'r-51');
      const [implement, review] = run.status.steps;
      assert.deepEqual(specOf(run, 'implement'), {
        name: 'implement',
        harness: 'claude',
        model: null,
        effort: 'high',
        context: 200_000,
        after: [],
        consumes: [],
        produces: null,
        place: null,
        resume: null,
        fence: null,
        sandbox: null,
        tools: ['Read', 'Grep'],
        deadlineSeconds: null,
        loop: null,
        rounds: null,
      });
      assert.deepEqual(
        implement.filed,
        {
          model: null,
          askedModel: null,
          memory: null,
          effort: 'high',
          contextTokens: 200_000,
          fence: null,
          runsIn: null,
          remote: null,
          bridge: null,
          tools: ['Read', 'Grep'],
          deadlineSeconds: null,
        },
        "the engine's defaults, off its journal: one attempt, no deadline, which is no limit, and no model, which is the harness's; and no mode, which no session has said yet",
      );
      assert.equal(review.filed, null, 'not filed: nothing the engine could say');
      assert.equal((await objectOf(app, 'r-4')).status.steps[0].filed, null, 'nor for a task the engine has no record of');
    },
  );
  s.test(
    "a step says the mode its session ran in, as its attempt recorded it — the mode filed, the harness's choice where none was, or another its harness put it in — and none before a session said one",
    async () => {
      const cases: Array<
        [id: string, spec: { harness: string; permissionMode?: string }, ranIn: string | undefined, runsIn: object | null]
      > = [
        ['r-54-claude', { harness: 'claude' }, 'auto', { mode: 'auto', by: 'default' }],
        ['r-54-claude-mode', { harness: 'claude', permissionMode: 'dontAsk' }, 'dontAsk', { mode: 'dontAsk', by: 'filed' }],
        ['r-54-claude-dropped', { harness: 'claude', permissionMode: 'auto' }, 'default', { mode: 'default', by: 'harness' }],
        ['r-54-claude-unsaid', { harness: 'claude', permissionMode: 'auto' }, undefined, null],
        ['r-54-codex', { harness: 'codex' }, 'workspace-write', { mode: 'workspace-write', by: 'default' }],
        ['r-54-codex-narrowed', { harness: 'codex', permissionMode: 'workspace-write' }, 'read-only', { mode: 'read-only', by: 'harness' }],
      ];
      for (const [id, spec, ranIn, runsIn] of cases) {
        const { harness, ...config } = spec;
        const taskId = `${id}-implement`;
        journal(taskId, [
          { ...filed(taskId), harness, config },
          { kind: 'starting', at, attempt: 1 },
          { kind: 'spawned', at, attempt: 1 },
          ...(ranIn === undefined ? [] : [{ kind: 'image', at, attempt: 1, ranIn }]),
        ]);
        writeRun({
          ...r2,
          id,
          workflowDir: gone,
          stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', ...spec }]),
          steps: { implement: { taskId } },
        });
        const [implement] = (await objectOf(app, id)).status.steps;
        assert.deepEqual(implement.filed?.runsIn, runsIn, `${id}: its attempt's ranIn beside the mode filed`);
      }
    },
  );
  s.test(
    "a model a person's `nemia retry --model` asked for is on the try it was asked for, past a recheck — and on no other",
    async () => {
      await Effect.runPromise(
        engine(process.env).file({
          id: 'r-55-implement-try2',
          brief: 'Implement it.',
          cwd: '/code/app',
          harness: 'claude',
          config: { model: 'sonnet' },
        }),
      );
      const asked = { taskId: 'r-55-implement', cause: 'fresh', model: 'sonnet' };
      const cases: Array<[id: string, tries: object[], askedModel: string | null]> = [
        ['r-55', [asked], 'sonnet'],
        ['r-56', [asked, { taskId: 'r-55-implement-try2', cause: 'recheck' }], 'sonnet'],
        ['r-57', [{ taskId: 'r-55-implement', cause: 'continue' }], null],
        ['r-58', [{ taskId: 'r-55-implement', cause: 'retries' }], null],
      ];
      for (const [id, tries, askedModel] of cases) {
        writeRun({
          ...r2,
          id,
          workflowDir: gone,
          stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'claude' }]),
          steps: { implement: { taskId: 'r-55-implement-try2', tries } },
        });
        const { filed } = (await objectOf(app, id)).status.steps[0];
        assert.ok(filed, id);
        assert.deepEqual([filed.model, filed.askedModel], ['sonnet', askedModel], id);
      }
    },
  );
});

/** A PNG of one pixel. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** An SVG that carries a script: an agent's markup, which would run on the board's origin opened as a page of its own. */
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>parent.pwned = true</script><rect width="10" height="10"/></svg>\n';

/**
 * r-52's `shoot`, which named its files: some in its files directory, at its top or in a folder beneath it, and some not, or not by a
 * path the api serves. `../outside.png` is named as a step spells it, not as `path.join` resolves it, and `link.png` and `out`, a link
 * to the folder beside the directory, are made afresh on each call.
 */
function seedFiles() {
  const dir = path.join(root, 'runs', 'r-52', 'artifacts', 'shoot');
  const files: Record<string, string | Buffer> = {
    'shot.png': PNG,
    'notes.txt': 'It rendered.\n',
    'trace.zip': 'PK',
    'check.stdout': '12 passed\n',
    'sub/deep.png': PNG,
    /** Markup that would run on the board's origin opened as a page: served sandboxed, and the HTML as text. The page is not named. */
    'diagram.svg': SVG,
    'page.html': '<script>parent.pwned = true</script>\n',
    /** Each a file the directory has, which a refusal alone keeps from being served. */
    '..shot.png': PNG,
    'a\\b.png': PNG,
    /** Beside the directory, where `..` leads. */
    '../outside.png': PNG,
  };
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  fs.rmSync(path.join(dir, 'link.png'), { force: true });
  fs.symlinkSync(path.join(dir, '..', 'outside.png'), path.join(dir, 'link.png'));
  fs.rmSync(path.join(dir, 'out'), { force: true });
  fs.symlinkSync(path.join(dir, '..'), path.join(dir, 'out'));
  const named = [
    'shot.png',
    'notes.txt',
    'trace.zip',
    'diagram.svg',
    '../outside.png',
    'sub/deep.png',
    'link.png',
    '..shot.png',
    'gone.png',
    'out/outside.png',
    'check.stdout',
  ].map((name) => path.join(dir, name));
  named[4] = `${dir}/../outside.png`;
  settledTask('t-52-shoot', { ...done, artifacts: [...named, 'RESPONSE.md', '/etc/hosts'] });
  writeRun({
    ...r2,
    id: 'r-52',
    workflowDir: gone,
    stepsFiles: keepSteps(root, [{ name: 'shoot', after: [], body: 'Shoot it.' }]),
    steps: { shoot: { taskId: 't-52-shoot' } },
  });
  return { dir, named };
}

describe("a step's files: a closeout's files with where they are served, each served by its path with its type and refused as a path out, and read removed once `nemia prune --artifacts` removed them", () => {
  const s = story(test);
  s.test(
    "a closeout's files under the step's files directory, at its top or in a folder beneath it, carry where the api serves them, their kind and size — any other path is the path alone",
    async () => {
      const { dir, named } = seedFiles();
      const shoot = await closeoutOf(app, 'r-52', 'shoot');
      assert.ok(shoot?.closeout);
      const served = (name: string, kind: string, size: number) => ({
        path: path.join(dir, name),
        relativePath: name,
        state: 'kept',
        name,
        url: `/api/runs/r-52/steps/shoot/files/${encodeURIComponent(name)}`,
        kind,
        size,
      });
      assert.deepEqual(
        shoot.closeout.artifacts,
        [
          served('shot.png', 'image', PNG.length),
          served('notes.txt', 'text', 13),
          served('trace.zip', 'other', 2),
          served('diagram.svg', 'image', Buffer.byteLength(SVG)),
          { path: named[4] },
          { ...served('sub/deep.png', 'image', PNG.length), path: named[5] },
          { path: named[6], relativePath: 'link.png' },
          { path: named[7], relativePath: '..shot.png' },
          { path: named[8], relativePath: 'gone.png' },
          { path: named[9], relativePath: path.join('out', 'outside.png') },
          served('check.stdout', 'text', 10),
          { path: 'RESPONSE.md', relativePath: 'RESPONSE.md' },
          { path: '/etc/hosts' },
        ],
        'a file in a folder under the directory is served by its path, as one at its top; the path alone: outside the directory however it is spelled, a link out of it to a file or through a folder, a name the route refuses, a file it does not have, a path on the branch, and an absolute path anywhere else, which is not looked at',
      );
      const nested = shoot.closeout.artifacts[5];
      assert.ok(nested && 'url' in nested, 'the nested file carries its url');
      assert.equal(nested.url, '/api/runs/r-52/steps/shoot/files/sub%2Fdeep.png', 'its path encoded whole, one segment');
      assert.deepEqual(Buffer.from(await (await app.request(nested.url)).arrayBuffer()), PNG, 'and its url serves it');
      assert.deepEqual((await triesOf(app, 'r-52', 'shoot'))[0].closeout?.artifacts, shoot.closeout.artifacts);
    },
  );
  s.test(
    "a step's file is served by its path under the directory, with its type, asked again each time — and a path that climbs out, is absolute, passes a link or is not there is refused",
    async () => {
      const { dir } = seedFiles();
      const base = '/api/runs/r-52/steps/shoot/files';

      const image = await app.request(`${base}/shot.png`);
      assert.equal(image.status, 200);
      assert.equal(image.headers.get('content-type'), 'image/png');
      assert.equal(image.headers.get('cache-control'), 'private, no-cache');
      assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);

      const text = await app.request(`${base}/notes.txt`);
      assert.deepEqual(
        [text.status, text.headers.get('content-type'), text.headers.get('cache-control'), await text.text()],
        [200, 'text/plain; charset=utf-8', 'private, no-cache', 'It rendered.\n'],
      );
      const printed = await app.request(`${base}/check.stdout`);
      assert.deepEqual(
        [printed.status, printed.headers.get('content-type'), await printed.text()],
        [200, 'text/plain; charset=utf-8', '12 passed\n'],
        'what a command printed is served as text',
      );
      assert.equal((await app.request(`${base}/trace.zip`)).headers.get('content-type'), 'application/octet-stream');

      const svg = await app.request(`${base}/diagram.svg`);
      assert.deepEqual(
        [svg.status, svg.headers.get('content-type'), await svg.text()],
        [200, 'image/svg+xml', SVG],
        "markup an agent wrote runs no script on the board's origin, opened in a tab: an SVG is served as an image under a policy that sandboxes it",
      );
      assert.equal((await app.request(`${base}/page.html`)).headers.get('content-type'), 'text/plain; charset=utf-8', 'and HTML as text');
      for (const name of ['diagram.svg', 'page.html', 'shot.png', 'notes.txt', 'trace.zip']) {
        const policy = (await app.request(`${base}/${name}`)).headers.get('content-security-policy') ?? '';
        assert.ok(policy.split(/\s*;\s*/).includes('sandbox'), `${name} is served sandboxed: ${policy || 'no policy'}`);
        assert.match(policy, /\bdefault-src 'none'/, `${name}: ${policy}`);
      }

      const nested = await app.request(`${base}/sub%2Fdeep.png`);
      assert.deepEqual(
        [nested.status, nested.headers.get('content-type'), Buffer.from(await nested.arrayBuffer())],
        [200, 'image/png', PNG],
        'a file in a folder under the directory is served by its path, encoded whole',
      );

      const small = await app.request(`${base}/shot.png?as=thumbnail`);
      assert.deepEqual(
        [small.status, small.headers.get('content-type'), small.headers.get('cache-control')],
        [200, 'image/webp', 'private, no-cache'],
        'a picture asked as a thumbnail is a WebP, asked again each time',
      );

      const again = () => app.request(`${base}/notes.txt`, { headers: { 'if-none-match': text.headers.get('etag') ?? '' } });
      const same = await again();
      assert.deepEqual(
        [same.status, same.headers.get('cache-control'), await same.text()],
        [304, 'private, no-cache', ''],
        'a file asked again with the tag it was given, still the same, sends nothing',
      );
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'It rendered twice.\n');
      const other = await again();
      assert.deepEqual([other.status, await other.text()], [200, 'It rendered twice.\n'], 'and is sent whole once the step wrote it again');

      const drawn = async (height: number) =>
        sharp({ create: { width: 800, height, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 60 } } })
          .png()
          .toBuffer();
      fs.writeFileSync(path.join(dir, 'x-before.png'), await drawn(450));
      fs.writeFileSync(path.join(dir, 'x-after.png'), await drawn(1800));
      const widthOf = async (name: string, beside: string) => {
        const res = await app.request(`${base}/${name}?as=preview&beside=${encodeURIComponent(`${base}/${beside}`)}`);
        const [, data = ''] = /base64,([^"]+)"/.exec(await res.text()) ?? [];
        return (await sharp(Buffer.from(data, 'base64')).metadata()).width;
      };
      assert.equal(
        await widthOf('x-before.png', 'x-after.png'),
        await widthOf('x-after.png', 'x-before.png'),
        'a before and an after of one width are previews of one width, however tall each is',
      );

      const refused = {
        'a path that climbs out': '..%2Foutside.png',
        'a path that climbs out from a folder': 'sub%2F..%2F..%2Foutside.png',
        'an absolute path': encodeURIComponent(path.join(dir, '..', 'outside.png')),
        'a path with an empty part': 'sub%2F%2Fdeep.png',
        'a name with a backslash': 'a%5Cb.png',
        'a name with `..` in it': '..shot.png',
      };
      for (const [what, name] of Object.entries(refused)) {
        const res = await app.request(`${base}/${name}`);
        assert.equal(res.status, 400, `${what}, ${name}, names a file on disk: only the refusal stands between it and the response`);
      }
      const missing = {
        'a file not there': 'gone.png',
        'a folder': 'sub',
        'a link to a file out': 'link.png',
        'a link to a folder out': 'out%2Foutside.png',
      };
      for (const [what, name] of Object.entries(missing)) {
        const res = await app.request(`${base}/${name}`);
        assert.equal(res.status, 404, `${what}, ${name}: not a regular file under the directory`);
      }
      const noRun = (await (await app.request('/api/runs/no-such-run/steps/shoot/files/shot.png')).json()) as Status;
      assert.deepEqual(noRun.details, { kind: 'Run', name: 'no-such-run' }, 'no such run');
      assert.equal((await app.request('/api/runs/r-52/steps/deploy/files/shot.png')).status, 404, 'no such step');
    },
  );
  s.test(
    "once `nemia prune --artifacts` removed a run's files, each file a closeout named there reads removed, and the run's page and its decision still answer",
    async () => {
      const { dir, named } = seedFiles();
      const files = { at: '2026-09-28T09:00:00.000Z', bytes: 3 * 1024 * 1024 };
      plantMarker(root, 'r-52', 'pruned', JSON.stringify({ at: files.at, worktrees: [], artifacts: files }));
      fs.rmSync(path.join(root, 'runs', 'r-52', 'artifacts'), { recursive: true });
      try {
        const run = await objectOf(app, 'r-52');
        const marked = { at: files.at, worktrees: [], artifacts: files };
        assert.deepEqual(run.status.pruned, { ...marked, said: `${prunedWords(marked)}; ${prunedKept(marked)}` });
        const shoot = await closeoutOf(app, 'r-52', 'shoot');
        assert.ok(shoot?.closeout);
        const removedOf = (i: number, kind: string) => {
          const name = path.relative(dir, named[i]);
          return { path: named[i], relativePath: name, state: 'removed', name, kind, size: null };
        };
        assert.deepEqual(
          shoot.closeout.artifacts,
          [
            removedOf(0, 'image'),
            removedOf(1, 'text'),
            removedOf(2, 'other'),
            removedOf(3, 'image'),
            { path: named[4] },
            ...[5, 6, 7, 8, 9].map((i) => removedOf(i, 'image')),
            removedOf(10, 'text'),
            { path: 'RESPONSE.md', relativePath: 'RESPONSE.md' },
            { path: '/etc/hosts' },
          ],
          'every file named in the directory went with it, one beneath it and one the route refuses by name included; beside the directory is not in it: the path alone',
        );
        assert.deepEqual((await triesOf(app, 'r-52', 'shoot'))[0].closeout?.artifacts, shoot.closeout.artifacts);

        const base = '/api/runs/r-52/steps/shoot/files';
        for (const name of ['shot.png', 'gone.png']) {
          const gone = await app.request(`${base}/${name}`);
          assert.equal(gone.status, 410, name);
          assert.equal(((await gone.json()) as Status).details?.state, 'removed');
        }
        assert.equal(
          (await app.request(`${base}/..%2Foutside.png`)).status,
          400,
          'a path that climbs out is refused, pruned or not: the prune answers only for a path the route would serve',
        );

        const decision = await app.request('/api/runs/r-52/decision');
        assert.equal(decision.status, 200, await decision.clone().text());
      } finally {
        dropMarker(root, 'r-52', 'pruned');
      }
      seedFiles();
      const missing = await app.request('/api/runs/r-52/steps/shoot/files/gone.png');
      assert.equal(missing.status, 404, 'its files back, unpruned: a file the directory lacks is missing, a 404, and says so');
      assert.equal(((await missing.json()) as Status).reason, 'NotFound');
      assert.ok(fs.existsSync(path.join(dir, 'shot.png')));
    },
  );
});

/** A task as the engine journals one: filed, a slot taken and spawned, and — given an end — ended and settled. */
const ranTask = (
  taskId: string,
  harness: string,
  filedAt: string,
  spawnedAt: string,
  ended?: { at: string; outcome: 'succeeded' | 'failed'; more?: object },
) =>
  journal(taskId, [
    { kind: 'filed', at: filedAt, brief: filedBrief(taskId), cwd: '/code/app', maxAttempts: 1, harness },
    { kind: 'starting', at: spawnedAt, attempt: 1 },
    { kind: 'spawned', at: spawnedAt, attempt: 1 },
    ...(ended
      ? [
          {
            kind: 'ended',
            at: ended.at,
            attempt: 1,
            sessionId: `ae/${taskId}/1`,
            observed: ended.outcome === 'succeeded' ? 'done' : 'failed',
            reason: 'harness',
            ...ended.more,
          },
          { kind: 'settled', at: ended.at, outcome: ended.outcome },
        ]
      : []),
  ]);

describe("where a run's time and tokens went, on its list line and its page, and the calls its attempts were denied", () => {
  const s = story(test);
  s.test(
    "the detail carries where each step's time went — per try and per check, filed when each task's view says — and the run's, in the package's words",
    async () => {
      const T = (m: number, s = 0) => new Date(Date.UTC(2026, 8, 13, 9, m, s)).toISOString();
      ranTask('r-60-implement', 'codex', T(0), T(0, 12), {
        at: T(19, 54),
        outcome: 'succeeded',
        more: { closeout: done, usage: { responses: 54, toolCalls: 146 } },
      });
      ranTask('r-60-implement-check', 'check', T(19, 56), T(19, 57), { at: T(20, 55), outcome: 'failed', more: { exitCode: 1 } });
      ranTask('r-60-implement-try2', 'codex', T(21), T(21, 3), { at: T(26, 38), outcome: 'succeeded', more: { closeout: done } });
      ranTask('r-60-implement-try2-check', 'check', T(26, 40), T(26, 41));
      const record = {
        ...r2,
        id: 'r-60',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [
          { name: 'implement', after: [], body: 'Implement it.', check: 'npm test', retries: 1 },
          { name: 'review', after: ['implement'], body: 'Review it.' },
        ]),
        /** implement's check refused try 1, and try 2's check is still running. Each task's rows have its filing. */
        steps: {
          implement: {
            taskId: 'r-60-implement-try2',
            check: { taskId: 'r-60-implement-try2-check' },
            tries: [{ taskId: 'r-60-implement', check: { taskId: 'r-60-implement-check' }, cause: 'retries' }],
          },
          review: { taskId: null },
        },
      };
      writeRun(record);

      const run = await timelineOf(app, 'r-60');
      const [implement, review] = run.steps;
      const words = (
        s: { at: string; filedAt: string | null; spawnedAt: string | null; endedAt: string | null; queued: string; ran: string } | null,
      ) => s && { at: s.at, filedAt: s.filedAt, spawnedAt: s.spawnedAt, endedAt: s.endedAt, queued: s.queued, ran: s.ran };
      assert.deepEqual(
        implement.tries.map((x: { try: number; round: number; sessionOf: number | null }) => [x.try, x.round, x.sessionOf]),
        [
          [1, 1, null],
          [2, 1, null],
        ],
      );
      assert.deepEqual(words(implement.tries[0].session), {
        at: 'ended',
        filedAt: T(0),
        spawnedAt: T(0, 12),
        endedAt: T(19, 54),
        queued: '12s',
        ran: '19m42s',
      });
      assert.deepEqual(words(implement.tries[0].check), {
        at: 'ended',
        filedAt: T(19, 56),
        spawnedAt: T(19, 57),
        endedAt: T(20, 55),
        queued: '1s',
        ran: '58s',
      });
      assert.deepEqual(words(implement.tries[1].check), {
        at: 'running',
        filedAt: T(26, 40),
        spawnedAt: T(26, 41),
        endedAt: null,
        queued: '1s',
        ran: 'still running, no end yet',
      });
      assert.deepEqual(
        implement.tries[0].used,
        {
          usage: { responses: 54, toolCalls: 146 },
          used: '54 responses · 146 tool calls · tokens in not measured · tokens out not measured',
          cost: 'not measured',
          costUsd: null,
          apiMs: null,
          toolMs: null,
          read: null,
          peak: null,
          rebuilt: 0,
        },
        "what each session used, in nemia decide's words, as the step's used is",
      );
      assert.deepEqual(review.tries, [], 'a step not filed has no try on the clock');
      assert.deepEqual(
        [run.run.tasks, run.run.inFlight, run.run.queued, run.run.ran, run.run.wall],
        [4, 1, '17s', '26m15s, 1 still running', 'still going'],
      );

      const e = engine(process.env);
      const views = new Map((await Effect.runPromise(e.list())).views.map((view) => [view.id, view]));
      const theirs = timeline(runsNow(root).runs.read('r-60'), views, []);
      const lessCost = ({ cost, ...total }: { cost: unknown }) => (assert.equal(cost, null, 'nobody priced these sessions'), total);
      assert.deepEqual(
        { rounds: run.rounds.map(lessCost), run: lessCost(run.run) },
        JSON.parse(JSON.stringify({ rounds: theirs.rounds, run: theirs.run })),
        "the package's timeline over the engine's own views, word for word, less the cost the totals carry beside it",
      );
      const lessUsed = (tries: ReadonlyArray<{ used?: unknown }>) => JSON.parse(JSON.stringify(tries.map(({ used: _, ...x }) => x)));
      assert.deepEqual(
        lessUsed(implement.tries),
        lessUsed(theirs.steps.implement),
        'each try as the package has it, less used, which the api words as nemia decide does',
      );

      ranTask('r-60-implement-try3', 'codex', T(40), T(40, 7));
      writeRun({
        ...record,
        steps: {
          ...record.steps,
          implement: {
            taskId: 'r-60-implement-try3',
            tries: [
              ...record.steps.implement.tries,
              { taskId: 'r-60-implement-try2', check: { taskId: 'r-60-implement-try2-check' }, cause: 'continue' },
            ],
          },
        },
      });
      const again = await timelineOf(app, 'r-60');
      assert.deepEqual(
        words(again.steps[0].tries[2].session),
        {
          at: 'running',
          filedAt: T(40),
          spawnedAt: T(40, 7),
          endedAt: null,
          queued: '7s',
          ran: 'still running, no end yet',
        },
        'a try filed later is known on the next poll',
      );
    },
  );
  s.test(
    "a run's list line and its page say what it took — its time at work and its sessions' tokens — as the package has them off the same views",
    async () => {
      const T = (m: number) => new Date(Date.UTC(2026, 8, 14, 9, m)).toISOString();
      const used = (input: number, read: number, write: number, output: number) => ({
        inputTokens: input,
        cacheReadTokens: read,
        cacheWriteTokens: write,
        uncachedTokens: input - read - write,
        outputTokens: output,
      });
      ranTask('r-61-plan', 'codex', T(0), T(0), {
        at: T(20),
        outcome: 'succeeded',
        more: { closeout: done, usage: used(1_000_000, 900_000, 80_000, 10_000) },
      });
      ranTask('r-61-plan-check', 'check', T(20), T(20), { at: T(22), outcome: 'succeeded', more: { exitCode: 0 } });
      ranTask('r-61-build', 'codex', T(90), T(90), {
        at: T(100),
        outcome: 'succeeded',
        more: { closeout: done, usage: used(2_000_000, 1_800_000, 150_000, 30_000) },
      });
      writeRun({
        ...r2,
        id: 'r-61',
        workflowDir: gone,
        stepsFiles: keepSteps(root, [
          { name: 'plan', after: [], body: 'Plan it.', check: 'npm test' },
          { name: 'build', after: ['plan'], body: 'Build it.' },
        ]),
        steps: { plan: { taskId: 'r-61-plan', check: { taskId: 'r-61-plan-check' } }, build: { taskId: 'r-61-build' } },
      });

      const summary = await listed('r-61');
      const run = (await objectOf(app, 'r-61')).status;
      assert.deepEqual(
        [summary.atWork, run.atWork],
        [
          { ms: 32 * 60_000, since: null, endedAt: T(100) },
          { ms: 32 * 60_000, since: null, endedAt: T(100) },
        ],
        'the session, its check, and the next step an hour later: 32 minutes at work, the wait between counted for nothing',
      );
      assert.equal(summary.tokens?.said, '3.04M tokens');
      assert.deepEqual(run.tokens, summary.tokens, "the run's page carries the same total, with its split");
      assert.equal(run.tokens?.split, '2.7M read from the cache · 230k written to it · 70k uncached · 40k out');

      const views = new Map((await Effect.runPromise(engine(process.env).list())).views.map((view) => [view.id, view]));
      const record = runsNow(root).runs.read('r-61');
      assert.deepEqual(
        { atWork: summary.atWork, tokens: summary.tokens },
        JSON.parse(JSON.stringify({ atWork: atWork(record, views), tokens: runTokens(record, views) })),
        "the package's figures over the engine's own views, word for word",
      );
    },
  );
  s.test(
    "a step whose attempts were denied calls says which, on the list and on the run's page, beside a status that is unchanged",
    async () => {
      journal('t-denied', [
        { ...filed('t-denied'), maxAttempts: 2 },
        { kind: 'starting', at, attempt: 1 },
        { kind: 'spawned', at, attempt: 1 },
        {
          kind: 'ended',
          at,
          attempt: 1,
          sessionId: 'ae/t-denied/1',
          observed: 'failed',
          reason: 'lost',
          denials: [
            { tool: 'Skill', what: 'look' },
            { tool: 'Bash', what: 'pytest' },
          ],
        },
        { kind: 'starting', at, attempt: 2 },
        { kind: 'spawned', at, attempt: 2 },
        {
          kind: 'ended',
          at,
          attempt: 2,
          sessionId: 'ae/t-denied/2',
          observed: 'done',
          reason: 'harness',
          closeout: { outcome: 'done', summary: 'did it', artifacts: [], needs: null },
          denials: [
            { tool: 'Skill', what: 'look' },
            { tool: 'Edit', what: '/tmp/a\nb' },
            { tool: 'Bash', what: 'make', unchecked: 'NoVerdict' },
          ],
        },
        { kind: 'settled', at, outcome: 'succeeded' },
      ]);
      settledTask('t-clean', { outcome: 'done', summary: 'did it', artifacts: [], needs: null });
      writeRun({
        ...r2,
        id: 'r-denied',
        steps: { implement: { taskId: 't-denied', branch: 'wf/r-denied/implement' }, review: { taskId: 't-clean' } },
      });
      const denied = {
        words: 'denied: Skill(look), Bash(pytest), Edit(/tmp/a b) · not checked: Bash(make)',
        calls: ['Skill(look)', 'Bash(pytest)', 'Edit(/tmp/a\nb)'],
        unchecked: [{ call: 'Bash(make)', reason: 'NoVerdict' }],
      };

      const [implement, review] = (await listed('r-denied')).steps;
      assert.deepEqual(
        implement.denied,
        denied,
        'two attempts denied look and pytest, then look again and a path with a newline in it: each call once, and the one nobody judged apart',
      );
      assert.equal(implement.message, 'unverified · done', 'and the word the chip reads as it was');
      assert.equal(implement.note, null, 'nor in the note: the board says it once, from its own field');
      assert.equal(review.denied, null, 'a step denied nothing: null, not an empty list');
      const page = (await objectOf(app, 'r-denied')).status.steps;
      assert.deepEqual([page[0].message, page[0].denied, page[1].denied], ['unverified · done', denied, null]);
    },
  );
});
