/**
 * The flow numbers (`factsOf`, `statsOf`, `stats.ts`), off a real timeline (`timeline`) of hand-built views, as one table per function:
 * each number is keyed on a workflow's structure — `loop:` for rounds, the branch standing for merges — never on a step's name, and
 * absent, null, never 0, where nothing measured it. Their words are the client's (`apps/cli/test/rest-lines.test.ts`). `nemia stats`
 * over a store, and its null read through the engine, are the stories of `test/stats.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Run } from '../record/record.ts';
import type { EarlierTry } from '../retry/index.ts';
import type { StepSpec } from '../step/step.ts';
import { taskSpend } from '../status/status.ts';
import { timeline, type TaskClock } from '../timeline/timeline.ts';
import type { RunClock } from '../timeline/clock.ts';
import { filedViews } from '../../test/filed.ts';
import { Invalid } from '../refusal/refusal.ts';
import {
  dayOf,
  dayPlus,
  factsOf,
  headlineOf,
  keysOf,
  checkRowsOf,
  memoryRowsOf,
  statsOf,
  statsQueryOf,
  type Facts,
  type TryFact,
} from './stats.ts';
import type { CheckEnding } from '../check/index.ts';
import type { SkillRule } from '../skills/index.ts';
import { refusedOf } from './discipline.ts';
import type { DeniedCall } from '../../contracts/denials-measured.contract.ts';
import type { TryMemory } from '../out-of-memory/index.ts';

const MIN = 60_000;
const minus = (at: string, ms: number) => new Date(Date.parse(at) - ms).toISOString();

/** A step of a fixture workflow, filled by `agent` where one is named. */
const step = (name: string, after: string[], more: Partial<StepSpec> & { by?: string } = {}) => {
  const { by, ...keys } = more;
  return {
    name,
    kind: 'step' as const,
    after,
    body: '',
    ...(by ? { agent: { name: by, keys: [], body: '', given: {} } } : {}),
    ...keys,
  } satisfies StepSpec;
};

/** The team's shape: a design, the work, a review that loops back to it, and an ending in the checkout. */
const TEAM = [
  step('design', [], { by: 'planner' }),
  step('implement', ['design'], { by: 'implementer' }),
  step('review', ['implement'], { by: 'reviewer', loop: 'implement', rounds: 3 }),
  step('land', ['review'], { by: 'shipper', gate: true, check: 'npm test' }),
];

/**
 * One try of a fixture: when it ended, what its session cost (1 unless given; null for unmeasured), its check's verdict if it has one,
 * why the try after it was filed, whether its session failed, the calls its session was refused, the skills it loaded (unmeasured
 * unless given), whether it is a recheck, sharing the try before it's session, or answers that session, held open, as a turn of it
 * that ends at its end, and the fields its session's closeout declared, where it made one; and, for its check, how many seconds it ran
 * (an hour unless given) and the deadline in seconds its task was filed with. A `wait` try is a wait node's: no session, its check laid
 * as its one condition, which ended with `check` at its end, or is still waiting where it has none; or, given `conditions`, one check
 * per condition, in that order, each passed at the time given.
 */
type Try = {
  end: string;
  cost?: number | null;
  check?: CheckEnding;
  cause?: 'round' | 'retries';
  failed?: true;
  denied?: string[];
  /** Those of `denied` nobody judged. */
  unchecked?: string[];
  skills?: string[];
  offered?: string[];
  budget?: number;
  files?: string[];
  recheck?: true;
  answers?: true;
  closeout?: Record<string, unknown>;
  checkRan?: number;
  deadline?: number;
  memory?: TryMemory;
  wait?: true;
  conditions?: Record<string, string>;
};

/** A session or a check that ran `ranMs`, an hour unless given, and ended at `end`: succeeded, unless `failed`. */
const ended = (end: string, cost: number | null, failed = false, ranMs = 60 * MIN) =>
  ({
    phase: failed ? 'failed' : 'succeeded',
    state: {
      brief: 'x',
      settled: failed ? 'failed' : 'succeeded',
      attempts: [
        {
          startedAt: minus(end, ranMs),
          spawnedAt: minus(end, ranMs),
          endedAt: end,
          reason: 'harness',
          usage: cost === null ? null : { costUsd: cost },
        },
      ],
    },
  }) satisfies TaskClock;

/** `view` answered in the same session: its attempts, then a turn more of ten minutes that ended at `end` and cost fifty cents. */
const answeredBy = (view: TaskClock, end: string) => {
  const turn = Math.max(...view.state.attempts.map((a) => a.turn ?? 0)) + 1;
  const answer = {
    startedAt: minus(end, 10 * MIN),
    spawnedAt: minus(end, 10 * MIN),
    endedAt: end,
    reason: 'harness' as const,
    usage: { costUsd: 0.5 },
    turn,
  };
  return { ...view, state: { ...view.state, attempts: [...view.state.attempts, answer] } } satisfies TaskClock;
};

/**
 * A run's read (`RunRead`) over `steps`, each step's tries as given: a session per try ending at its end, or ten minutes before where it
 * has a check, which ends at the end.
 */
function readOf(id: string, steps: readonly StepSpec[], tries: Record<string, Try[]>, more: Partial<Run> = {}, again = false) {
  const views = new Map<string, TaskClock>();
  const filed = new Map<string, string>();
  const verdicts = new Map<string, CheckEnding>();
  const denied = new Map<string, DeniedCall[]>();
  const skills = new Map<string, string[]>();
  const offered = new Map<string, string[]>();
  const budgets = new Map<string, number>();
  const files = new Map<string, string[]>();
  const closeouts = new Map<string, Record<string, unknown>>();
  const deadlines = new Map<string, number>();
  const memories = new Map<string, TryMemory>();
  const record: Run['steps'] = {};
  for (const [name, list] of Object.entries(tries)) {
    const ids: EarlierTry[] = [];
    list.forEach((t, i) => {
      const own = `${id}-${name}-${i + 1}`;
      const taskId = t.recheck || t.answers ? ids[i - 1].taskId! : own;
      const sessionEnd = t.check ? minus(t.end, 10 * MIN) : t.end;
      if (t.answers) {
        ids[i - 1].cause = 'continue';
        views.set(taskId, answeredBy(views.get(taskId)!, sessionEnd));
      } else if (!t.wait) {
        const view = ended(sessionEnd, t.cost === undefined ? 1 : t.cost, t.failed);
        const command = steps.find((s) => s.name === name)?.run !== undefined;
        views.set(taskId, command ? { ...view, state: { ...view.state, harness: 'command' } } : view);
        filed.set(taskId, minus(sessionEnd, 70 * MIN));
      }
      if (t.denied)
        denied.set(
          taskId,
          t.denied.map((tool) => ({ tool, ...(t.unchecked?.includes(tool) ? { unchecked: 'NoVerdict' as const } : {}) })),
        );
      if (t.skills) skills.set(taskId, t.skills);
      if (t.offered) offered.set(taskId, t.offered);
      if (t.budget !== undefined) budgets.set(taskId, t.budget);
      if (t.files) files.set(taskId, t.files);
      if (t.closeout) closeouts.set(taskId, t.closeout);
      if (t.memory) memories.set(taskId, t.memory);
      if (t.check) {
        views.set(`${own}-check`, ended(t.end, null, false, t.checkRan === undefined ? 60 * MIN : t.checkRan * 1000));
        if (t.deadline !== undefined) deadlines.set(`${own}-check`, t.deadline);
        filed.set(`${own}-check`, minus(t.end, 9 * MIN));
        verdicts.set(`${own}-check`, t.check);
      }
      for (const [condition, end] of Object.entries(t.conditions ?? {})) {
        views.set(`${own}-${condition}`, ended(end, null, false, MIN));
        filed.set(`${own}-${condition}`, minus(end, 2 * MIN));
        verdicts.set(`${own}-${condition}`, 'passed');
      }
      const tasks = t.conditions
        ? Object.fromEntries(Object.keys(t.conditions).map((c) => [c, `${own}-${c}`]))
        : { landed: `${own}-check` };
      const laid = t.wait ? { check: { taskId: Object.values(tasks)[0], tasks } } : {};
      ids.push({
        taskId: t.wait ? null : taskId,
        cause: t.cause ?? 'retries',
        ...(t.check ? { check: { taskId: `${own}-check` } } : {}),
        ...laid,
      });
    });
    const last = ids.at(-1)!;
    record[name] = { taskId: last.taskId, ...(last.check ? { check: last.check } : {}), tries: ids.slice(0, -1) };
  }
  const run = { id, workflowDir: '/r/workflows/dev', repo: '/r', steps: record, ...more } as Run;
  return {
    run,
    steps,
    timeline: timeline(run, filedViews(views, filed), steps),
    succeeded: (taskId: string) => views.get(taskId)?.phase === 'succeeded',
    verdictOf: (taskId: string) => verdicts.get(taskId) ?? null,
    spendOf: (taskId: string) => taskSpend(views.get(taskId)),
    /** What its end says it was denied, read as the stats read a view (`deniedCallsOf`): a try given no `denied` ends saying none. */
    refusedOf: (taskId: string) => {
      const said = denied.get(taskId);
      const view = { state: { attempts: [{ ended: 'succeeded', ...(said ? { denials: said } : {}) }] } };
      return refusedOf(view, (d) => d.tool);
    },
    deniedCommandsOf: (_taskId: string) => [] as Array<{ call: string; command: string }>,
    offeredOf: (taskId: string) => offered.get(taskId) ?? null,
    costOf: (_step: StepSpec, _skill: string) => ({ listed: 5, perTurn: 7 }) as { listed: number; perTurn: number } | null,
    budgetOf: (_step: StepSpec, taskId: string) => budgets.get(taskId) ?? null,
    skillsOf: (taskId: string) => skills.get(taskId) ?? null,
    filesOf: (taskId: string) => files.get(taskId) ?? null,
    rulesOf: (_step: StepSpec) => new Map() satisfies ReadonlyMap<string, readonly SkillRule[]>,
    appliesOf: (_step: StepSpec) => [] as Array<{ skill: string; globs: string[] }>,
    homeApplies: [] as Array<{ skill: string; globs: string[] }>,
    deadlineOf: (taskId: string) => deadlines.get(taskId) ?? null,
    memoryOf: (taskId: string) => memories.get(taskId) ?? { peak: null, inUsePeakBytes: null, askedBytes: null },
    endedOf: (taskId: string) => {
      const view = views.get(taskId);
      return view?.state.settled ? (view.state.attempts.at(-1)?.endedAt ?? null) : null;
    },
    closeoutOfTask: (taskId: string) => {
      const output = closeouts.get(taskId);
      return output && { outcome: 'done' as const, summary: '', artifacts: [], output };
    },
    merged: null as boolean | null,
    clock: null as RunClock | null,
    closeoutOf: (name: string) =>
      steps.find((s) => s.name === name)?.loop ? { outcome: 'done' as const, summary: '', artifacts: [], output: { again } } : undefined,
  };
}

const DAY = '2026-09-10';
const at = (hour: number, day = DAY) => `${day}T${String(hour).padStart(2, '0')}:00:00.000Z`;
const NOW = new Date(`${DAY}T20:00:00.000Z`);

/** A run of the team that went round its loop twice, its branches on the base unless `merged` says otherwise. */
const twoRounds = (id: string, steps = TEAM, merged: boolean | null = true, more: Partial<Run> = {}) => {
  const [design, implement, review, land] = steps.map((s) => s.name);
  const tries = {
    [design]: [{ end: at(1) }],
    [implement]: [
      { end: at(2), check: 'passed' as const, cause: 'round' as const },
      { end: at(4), check: 'passed' as const },
    ],
    [review]: [{ end: at(3), cause: 'round' as const }, { end: at(5) }],
    [land]: [{ end: at(7), check: 'passed' as const }],
  };
  return withMerged(readOf(id, steps, tries, more), merged);
};

/** `r` read with its result branches on the base (`true`), off it (`false`), or not read (`null`). */
const withMerged = <R extends ReturnType<typeof readOf>>(r: R, merged: boolean | null) => ({ ...r, merged }) satisfies R;

const factsOfAll = (...reads: ReturnType<typeof readOf>[]) =>
  ({
    tries: reads.flatMap((r) => factsOf(r).tries),
    runs: reads.flatMap((r) => factsOf(r).runs),
    frozen: [],
  }) satisfies Facts;

/** A day whose `claude` tries ran as jobs, and the moment the stats are read on it. */
const JOBS_DAY = '2026-09-28';
const JOBS_NOW = new Date(`${JOBS_DAY}T20:00:00.000Z`);

/** `r`, its steps' frozen skills declaring the paths `applies`, by step name and then by skill. */
const applying = <R extends ReturnType<typeof readOf>>(r: R, applies: Record<string, Record<string, string[]>>) =>
  ({
    ...r,
    appliesOf: (s: StepSpec) => Object.entries(applies[s.name] ?? {}).map(([skill, globs]) => ({ skill, globs })),
  }) satisfies R;

/** `r`, the run's frozen home holding skills that declare the paths `applies`, by skill. */
const homing = <R extends ReturnType<typeof readOf>>(r: R, applies: Record<string, string[]>) =>
  ({ ...r, homeApplies: Object.entries(applies).map(([skill, globs]) => ({ skill, globs })) }) satisfies R;

const readWithRead: SkillRule = { id: 'read-with-read', says: 'Read a file with Read', breaks: ['Bash(cat:*)', 'Bash(head:*)'] };
const checksBare: SkillRule = { id: 'checks-bare', says: 'Run a check bare', breaks: ['Bash(cd:*)'] };

/** `r`, its steps' frozen skills declaring `declared`, by step name and then by skill. */
const declaring = <R extends ReturnType<typeof readOf>>(r: R, declared: Record<string, Record<string, SkillRule[]>>) =>
  ({
    ...r,
    rulesOf: (s: StepSpec) => new Map(Object.entries(declared[s.name] ?? {})),
  }) satisfies R;

const DAY_BEFORE = '2026-09-09';
const TWO_BEFORE = '2026-09-08';

/** A workflow of one step that tallies its issues and the open ones (`tally:`). */
const TRIAGE = [step('triage', [], { by: 'sorter', tally: ['issues', 'issues.open'] })];

/** A row whose body is its claim: the name says it, `check` asserts it. */
type Row = { name: string; check: () => void };

/** Runs `rows` as subtests of `t`, in order. */
const rowsOf = (rows: readonly Row[]) => {
  for (const row of rows) test(row.name, row.check);
};

describe('`dayOf`, `dayPlus` and `keysOf`: the UTC day of a time, the day n days off, and the keys a run carries', () => {
  rowsOf([
    { name: '23:59Z is its own day', check: () => assert.equal(dayOf('2026-09-10T23:59:00.000Z'), '2026-09-10') },
    { name: '00:01Z the next morning is the next', check: () => assert.equal(dayOf('2026-09-11T00:01:00.000Z'), '2026-09-11') },
    {
      name: 'a time in another zone falls on its UTC day',
      check: () => assert.equal(dayOf('2026-09-10T23:30:00.000-02:00'), '2026-09-11'),
    },
    { name: 'thirteen days before', check: () => assert.equal(dayPlus('2026-09-30', -13), '2026-09-17') },
    { name: 'across a month, forward', check: () => assert.equal(dayPlus('2026-09-30', 1), '2026-10-01') },
    {
      name: 'a run with no factory is the default one, its workflow is its folder by name, its repository null for a folder run',
      check: () =>
        assert.deepEqual(keysOf({ id: 'r', workflowDir: '/r/workflows/dev' } as unknown as Run), {
          run: 'r',
          factory: 'default',
          workflow: 'dev',
          repo: null,
        }),
    },
    {
      name: 'a run of a factory and a repository carries both',
      check: () =>
        assert.deepEqual(keysOf({ id: 'r', factory: 'f', repo: '/r', workflowDir: '/r/workflows/check-in' } as unknown as Run), {
          run: 'r',
          factory: 'f',
          workflow: 'check-in',
          repo: '/r',
        }),
    },
  ]);
});

const renamedLoop = TEAM.map((s) => (s.name === 'review' ? { ...s, name: 'critique' } : s));
const noLoop = TEAM.map(({ loop: _loop, rounds: _rounds, ...s }) => s as StepSpec);
const noEnding = TEAM.filter((s) => s.name !== 'land');
const plain = [step('implement', []), step('document', ['implement'])];
const gated = [
  step('brief', []),
  step('design', ['brief'], { gate: true, by: 'planner' }),
  step('implement', ['design'], { by: 'implementer' }),
];
const gatedTries = {
  brief: [{ end: at(0) }],
  design: [{ end: at(1), check: 'passed' as const, cause: 'retries' as const }, { end: at(3) }],
  implement: [{ end: at(5) }],
};
const answered = { design: [{ end: at(1) }, { end: at(2), answers: true as const }] };
/** How many runs of `plain` finish, its last try `last`. */
const finished = (last: Try) => factsOf(readOf('p', plain, { implement: [{ end: at(1) }], document: [last] })).runs.length;
/** A run of the team whose sessions cost `big`, but its design's, which was not measured. */
const partly = (big: number) =>
  withMerged(
    readOf('partly', TEAM, {
      design: [{ end: at(1), cost: null }],
      implement: [{ end: at(2), cost: big }],
      review: [{ end: at(3), cost: big }],
      land: [{ end: at(7), cost: big, check: 'passed' as const }],
    }),
    true,
  );
const declaredSpec = { design: { 'write-a-spec': [readWithRead] } };
/** A workflow that lands by a wait node (`waitsFor:`): it runs no session and passes once its condition is written True. */
const waitsToLand = [step('implement', [], { by: 'implementer' }), step('land', ['implement'], { waitsFor: ['landed'] })];
/** How many runs of `waitsToLand` finish, and on which day, its implement done on `DAY` and its wait node's try `land`. */
const landedOn = (land: Try) =>
  factsOf(readOf('w', waitsToLand, { implement: [{ end: at(1) }], land: [{ ...land, wait: true }] })).runs.map((r) => r.day);
const planner = [step('design', [], { by: 'planner' })];

describe("`factsOf`: one run's timeline and record as a fact per try that ended, and one for the run once it finished", () => {
  rowsOf([
    {
      name: "a try's check time is all its checks', and a check on a condition took its wait — CI's — not its task's instant",
      check: () => {
        const checks = [
          { name: 'local', run: 'npm test', after: [] },
          { name: 'ci', condition: 'ci', after: ['local'] },
        ];
        const steps = [step('ship', [], { by: 'shipper', checks })];
        const base = readOf('r-ci', steps, { ship: [{ end: at(1) }] });
        const plus = (minutes: number) => minus(at(1), -minutes * MIN);
        const run = { ...base.run, steps: { ship: { taskId: 'r-ci-ship-1', check: { taskId: 'sl', tasks: { local: 'sl', ci: 'sc' } } } } };
        const views = new Map([
          ['r-ci-ship-1', ended(at(1), 1)],
          ['sl', ended(plus(10), null, false, 10 * MIN)],
          ['sc', ended(plus(40), null, false, 0)],
        ]);
        const filed = new Map([
          ['r-ci-ship-1', minus(at(1), 70 * MIN)],
          ['sl', at(1)],
          ['sc', plus(40)],
        ]);
        const [fact] = factsOf({ ...base, run, timeline: timeline(run, filedViews(views, filed), steps) }).tries;
        assert.deepEqual(
          [fact?.checkMs, fact?.ranMs, fact?.checks.map((c) => [c.name, c.ms])],
          [
            40 * MIN,
            100 * MIN,
            [
              ['local', 10 * MIN],
              ['ci', 30 * MIN],
            ],
          ],
        );
      },
    },
    {
      name: 'rounds are the rounds of the step with `loop:`',
      check: () => assert.deepEqual(factsOf(twoRounds('r1')).runs[0].rounds, [2]),
    },
    {
      name: 'the looping step is found by its `loop:`, not by the name review',
      check: () => assert.deepEqual(factsOf(twoRounds('r2', renamedLoop)).runs[0].rounds, [2]),
    },
    { name: 'a workflow with no loop has no rounds', check: () => assert.deepEqual(factsOf(twoRounds('r3', noLoop)).runs[0].rounds, []) },
    {
      name: 'a run whose last node started a run of its own (`sent`) is finished, its end the last step that ran',
      check: () => {
        const steps = [step('design', [], { by: 'planner' }), step('handoff', ['design'], { workflow: 'dev' })];
        const r = readOf('r-sent', steps, { design: [{ end: at(1) }] });
        assert.equal(factsOf(r).runs.length, 0, 'a node never filed nor sent is work left to do');
        r.run.steps.handoff = { taskId: null, sent: { run: 'r-sent-child', at: at(2) } };
        assert.equal(factsOf(r).runs.length, 1, 'the node that sent is done, the run finished');
      },
    },
    {
      name: 'a loop that has not ended accepted is no finished run; an acceptance of the try the loop is on ends it',
      check: () => {
        const r = readOf(
          'r-open',
          TEAM,
          {
            design: [{ end: at(1) }],
            implement: [{ end: at(2) }],
            review: [{ end: at(3) }],
            land: [{ end: at(7), check: 'passed' as const }],
          },
          {},
          true,
        );
        assert.equal(factsOf(r).runs.length, 0, 'a loop that asked for another round nobody accepted has not finished');
        r.run.acceptances = [{ step: 'review', try: 1, at: at(4), message: 'enough' }];
        assert.deepEqual(factsOf(r).runs[0].rounds, [1]);
      },
    },
    {
      name: 'an acceptance of an earlier try of the loop finishes no run: the loop is on another try',
      check: () => {
        const r = readOf(
          'r-earlier',
          TEAM,
          {
            design: [{ end: at(1) }],
            implement: [{ end: at(2), cause: 'round' }, { end: at(4) }],
            review: [{ end: at(3), cause: 'round' }, { end: at(5) }],
            land: [{ end: at(7), check: 'passed' as const }],
          },
          { acceptances: [{ step: 'review', try: 1, at: at(4), message: 'enough' }] },
          true,
        );
        assert.equal(factsOf(r).runs.length, 0, 'the loop is on another try, which nobody accepted');
      },
    },
    {
      name: 'a run whose result branches are all on the base is merged, whatever its steps are called',
      check: () => {
        const [run] = factsOf(
          twoRounds(
            'first',
            TEAM.map((s) => (s.name === 'land' ? { ...s, name: 'ship' } : s)),
          ),
        ).runs;
        assert.equal(run.merged, true);
      },
    },
    {
      name: 'a run whose branches were not read has no merged answer: null',
      check: () => {
        const [run] = factsOf(
          readOf('none', noEnding, { design: [{ end: at(1) }], implement: [{ end: at(2) }], review: [{ end: at(3) }] }),
        ).runs;
        assert.equal(run.merged, null);
      },
    },
    {
      name: 'a run with no ending finishes once each step is done: its last check passed',
      check: () => assert.equal(finished({ end: at(2), check: 'passed' }), 1),
    },
    { name: 'a run with no ending finishes once each step is done: no check', check: () => assert.equal(finished({ end: at(2) }), 1) },
    { name: 'a refused check waits for nemia retry', check: () => assert.equal(finished({ end: at(2), check: 'refused' }), 0) },
    {
      name: 'an unfinished check waits for nemia retry --recheck',
      check: () => assert.equal(finished({ end: at(2), check: 'unfinished' }), 0),
    },
    {
      name: 'a failed session a step after it was filed without holds the run open no more',
      check: () => {
        const fan = [step('east', []), step('west', []), step('gather', ['east', 'west'])];
        const read = readOf('g', fan, { east: [{ end: at(1), failed: true }], west: [{ end: at(1) }], gather: [{ end: at(2) }] });
        assert.equal(factsOf(read).runs.length, 0);
        const gathered = { ...read.run.steps.gather, taskId: 'g-gather-1', without: ['east'] };
        const run = { ...read.run, steps: { ...read.run.steps, gather: gathered } };
        assert.equal(factsOf({ ...read, run }).runs.length, 1);
      },
    },
    { name: 'a failed session waits for nemia retry', check: () => assert.equal(finished({ end: at(2), failed: true }), 0) },
    {
      name: 'a wait node whose conditions passed is done: the run finished, on the day they were answered',
      check: () => assert.deepEqual(landedOn({ end: at(3, '2026-09-11'), check: 'passed' }), ['2026-09-11']),
    },
    { name: 'a wait node still waiting on its conditions is no finished run', check: () => assert.deepEqual(landedOn({ end: at(3) }), []) },
    {
      name: 'a wait node whose condition was written False is no finished run',
      check: () => assert.deepEqual(landedOn({ end: at(3), check: 'refused' }), []),
    },
    {
      name: "a wait node's conditions answered on two days: the run finished on the day of the last, not of the first its record names",
      check: () => assert.deepEqual(landedOn({ end: at(3), conditions: { turn: at(3), landed: at(1, '2026-09-11') } }), ['2026-09-11']),
    },
    {
      name: "a wait node's try, which files no task, is no try fact: the stats' tries count what ran",
      check: () => {
        const r = readOf('w', waitsToLand, { implement: [{ end: at(1) }], land: [{ end: at(3), check: 'passed', wait: true }] });
        assert.deepEqual(
          factsOf(r).tries.map((t) => t.step),
          ['implement'],
        );
      },
    },
    {
      name: 'a step that signed off blocked leaves its run waiting, though its session succeeded',
      check: () => {
        const r = readOf('b', plain, { implement: [{ end: at(1) }], document: [{ end: at(2) }] });
        const blocked = { outcome: 'blocked' as const, summary: 'Which one?', artifacts: [] };
        assert.equal(factsOf(r).runs.length, 1);
        assert.equal(factsOf({ ...r, closeoutOf: (name) => (name === 'document' ? blocked : undefined) }).runs.length, 0);
      },
    },
    {
      name: 'a cancelled run never finishes: its tries are counted, and the run is not',
      check: () => {
        const facts = factsOf(twoRounds('c', TEAM, true, { cancelledAt: at(8) }));
        assert.deepEqual([facts.runs.length, facts.tries.length], [0, 6]);
        assert.equal(factsOf(twoRounds('c')).runs.length, 1, 'the same run, not cancelled, finished');
      },
    },
    {
      name: 'a loop that asked for another round leaves a run with no ending waiting, until a person accepts it',
      check: () => {
        const tries = { design: [{ end: at(1) }], implement: [{ end: at(2) }], review: [{ end: at(3) }] };
        assert.equal(factsOf(readOf('settled', noEnding, tries)).runs.length, 1);
        const r = readOf('asked', noEnding, tries, {}, true);
        assert.equal(factsOf(r).runs.length, 0);
        r.run.acceptances = [{ step: 'review', try: 1, at: at(4), message: 'enough' }];
        assert.deepEqual(
          factsOf(r).runs.map((run) => run.rounds),
          [[1]],
        );
      },
    },
    {
      name: "a landed run's cost is every session's, and absent when one session of it was not measured",
      check: () => {
        assert.equal(factsOf(twoRounds('measured')).runs[0].costUsd, 6, 'six sessions at $1');
        assert.equal(factsOf(partly(1)).runs[0].costUsd, null);
      },
    },
    {
      name: 'a command node ran no session: its run costs what its sessions did, and one of them unmeasured still leaves it unknown',
      check: () => {
        const lands = [step('implement', []), { ...step('file', ['implement']), run: 'node file.ts' }];
        const costing = (cost: number | null) =>
          factsOf(readOf('c', lands, { implement: [{ end: at(1), cost }], file: [{ end: at(2), cost: null }] })).runs.map((r) => r.costUsd);
        assert.deepEqual([costing(3), costing(null)], [[3], [null]]);
      },
    },
    {
      name: "a gate wait runs from the try's end to its approval; none for a try whose approval was an earlier try's",
      check: () => {
        const approved = readOf('g', gated, gatedTries, { approvals: [{ step: 'design', try: 1, at: minus(at(2), 30 * MIN) }] });
        assert.deepEqual(
          factsOf(approved)
            .tries.filter((x) => x.step === 'design')
            .map((x) => x.gateWaitMs),
          [30 * MIN, null],
        );
      },
    },
    {
      name: 'a gated try with no approval waits nothing',
      check: () => assert.equal(factsOf(readOf('n', gated, gatedTries)).tries.find((x) => x.step === 'design')?.gateWaitMs, null),
    },
    {
      name: 'an ending approved before it is filed waits from the end of what it comes after',
      check: () => {
        const ending = readOf(
          'e',
          TEAM,
          { design: [{ end: at(1) }], implement: [{ end: at(2) }], review: [{ end: at(3) }], land: [{ end: at(9) }] },
          { approvals: [{ step: 'land', try: 1, at: at(5) }] },
        );
        assert.equal(factsOf(ending).tries.find((x) => x.step === 'land')?.gateWaitMs, 2 * 60 * MIN);
      },
    },
    {
      name: "a gate approved on a try that answered a session waits from that answer's end, each try with its own cost and its own time",
      check: () => {
        const approved = readOf('a', [step('design', [], { gate: true, by: 'planner' })], answered, {
          approvals: [{ step: 'design', try: 2, at: minus(at(3), 30 * MIN) }],
        });
        const [one, two, ...more] = factsOf(approved).tries;
        assert.deepEqual(more, []);
        assert.deepEqual([one.gateWaitMs, one.costUsd, one.ranMs], [null, 1, 60 * MIN]);
        assert.deepEqual([two.gateWaitMs, two.ranMs, two.costUsd, two.day], [30 * MIN, 10 * MIN, 0.5, DAY]);
        assert.deepEqual(
          factsOf(approved).runs.map((r) => r.costUsd),
          [1.5],
          'a run whose last try answered a session finished; one session, its two turns, counted once',
        );
      },
    },
    {
      name: "an approval of the try that owns the answered session waits from the session's end",
      check: () => {
        const owner = readOf('o', [step('design', [], { gate: true, by: 'planner' })], answered, {
          approvals: [{ step: 'design', try: 1, at: minus(at(3), 30 * MIN) }],
        });
        assert.deepEqual(
          factsOf(owner).tries.map((x) => x.gateWaitMs),
          [30 * MIN, null],
        );
      },
    },
    {
      name: 'denials are measured where its end says them, whenever the try was filed: none denied before 2026-09-23 is [], an end after that does not say is null',
      check: () => {
        const r = declaring(readOf('ends', planner, { design: [{ end: at(1), denied: [] }, { end: at(1, JOBS_DAY) }] }), declaredSpec);
        const tries = factsOf(r).tries;
        assert.deepEqual(
          tries.map((x) => x.denied),
          [[], null],
        );
        assert.deepEqual(
          tries.map((x) => x.rules?.map((rule) => rule.broken) ?? null),
          [[false], null],
          'its rules kept on the measured try, and on the unmeasured one neither kept nor broken',
        );
      },
    },
    {
      name: 'a codex try, whose end says no denials: null, not []',
      check: () =>
        assert.equal(
          factsOf(readOf('codex', [step('design', [], { harness: 'codex' })], { design: [{ end: at(1, JOBS_DAY) }] })).tries[0].denied,
          null,
        ),
    },
    {
      name: 'skills loaded per try: the list, an empty list measured, null where its ends do not say',
      check: () =>
        assert.deepEqual(
          factsOf(
            readOf('skills', planner, { design: [{ end: at(1), skills: ['look', 'effect'] }, { end: at(2), skills: [] }, { end: at(3) }] }),
          ).tries.map((x) => x.skills),
          [['look', 'effect'], [], null],
        ),
    },
    {
      name: 'a skill offered and never loaded has a row with no load, and the step lists what it was offered against its budget',
      check: () => {
        const r = readOf('offer', planner, {
          design: [
            { end: at(1), skills: ['look'], offered: ['look', 'react-aria'], budget: 100 },
            { end: at(2), skills: [], offered: ['look', 'react-aria'], budget: 100 },
          ],
        });
        const [row] = statsOf(factsOfAll(r), {}, NOW).all.steps;
        assert.deepEqual(
          row?.skills.map((x) => [x.skill, x.count, x.tries, x.offered, x.listed, x.perTurn]),
          [
            ['look', 1, 1, 2, 5, 7],
            ['react-aria', 0, 0, 2, 5, 7],
          ],
        );
        assert.deepEqual(row?.listing, { tokens: 10, unread: 0, budget: 100 });
      },
    },
    {
      name: 'a step whose tries were offered no measured skills has no offered count and an empty listing with no budget',
      check: () => {
        const [row] = statsOf(factsOfAll(readOf('unoffered', planner, { design: [{ end: at(1), skills: ['look'] }] })), {}, NOW).all.steps;
        assert.deepEqual(
          row?.skills.map((x) => [x.skill, x.offered, x.listed]),
          [['look', null, null]],
        );
        assert.deepEqual(row?.listing, { tokens: 0, unread: 0, budget: null });
      },
    },
    {
      name: 'a skill that declares no path is due on no try, and a try whose files are not measured is due nothing',
      check: () => {
        const r = applying(
          readOf('due', planner, {
            design: [
              { end: at(1), skills: [], files: ['apps/web/src/a.tsx'] },
              { end: at(3), skills: ['effect'] },
              { end: at(4), files: ['packages/x.ts'] },
            ],
          }),
          { design: { 'change-the-board': ['apps/web/**'], effect: ['packages/**'], shadcn: [] } },
        );
        assert.deepEqual(
          factsOf(r).tries.map((x) => x.due),
          [
            [
              { skill: 'change-the-board', touched: true },
              { skill: 'effect', touched: false },
            ],
            null,
            [
              { skill: 'change-the-board', touched: false },
              { skill: 'effect', touched: true },
            ],
          ],
        );
      },
    },
    {
      name: "a skill of the run's frozen home is due on a try offered it, touched or not, and on no try whose offer was not measured",
      check: () => {
        const r = homing(
          readOf('home', planner, {
            design: [
              { end: at(1), skills: [], offered: ['h'], files: ['apps/web/src/a.tsx'] },
              { end: at(2), skills: [], files: ['apps/web/src/a.tsx'] },
            ],
          }),
          { h: ['apps/web/**'] },
        );
        assert.deepEqual(
          factsOf(r).tries.map((x) => x.due),
          [[{ skill: 'h', touched: true }], []],
        );
        const rows = statsOf(factsOfAll(r), {}, NOW).all.steps[0]?.skills.filter((x) => x.skill === 'h');
        assert.deepEqual(
          rows?.map((x) => [x.touched, x.loadedWhenTouched]),
          [[1, 0]],
        );
      },
    },
    {
      name: "a try keeps or breaks each rule its step's skills declare, by the calls it was denied; a skill that declares none gives none",
      check: () => {
        const r = declaring(readOf('rules', planner, { design: [{ end: at(1, JOBS_DAY), denied: ['Bash(cat)', 'Write(/x)'] }] }), {
          design: { 'write-a-spec': [readWithRead, checksBare], effect: [] },
        });
        assert.deepEqual(factsOf(r).tries[0].rules, [
          { skill: 'write-a-spec', rule: 'read-with-read', says: 'Read a file with Read', broken: true },
          { skill: 'write-a-spec', rule: 'checks-bare', says: 'Run a check bare', broken: false },
        ]);
      },
    },
    {
      name: 'a call nobody judged is no denial of the try, in no count, and breaks a rule its skill declares all the same',
      check: () => {
        const design = [{ end: at(1, JOBS_DAY), denied: ['Bash(cat)', 'Write(/x)'], unchecked: ['Bash(cat)'] }];
        const r = declaring(readOf('unjudged', planner, { design }), { design: { 'write-a-spec': [readWithRead], effect: [] } });
        const [fact] = factsOf(r).tries;
        assert.deepEqual([fact.denied, fact.rules?.map((rule) => rule.broken)], [['Write(/x)'], [true]]);
        assert.deepEqual(
          statsOf(factsOfAll(r), {}, JOBS_NOW).all.steps[0]?.denials.map((d) => d.call),
          ['Write(/x)'],
        );
      },
    },
    {
      name: 'a recheck has no session of its own: it keeps and breaks no rule',
      check: () => {
        const recheck = declaring(
          readOf('recheck', planner, {
            design: [
              { end: at(1, JOBS_DAY), denied: ['Bash(cat)'], check: 'unfinished' },
              { end: at(2, JOBS_DAY), recheck: true, check: 'passed' },
            ],
          }),
          declaredSpec,
        );
        assert.deepEqual(
          factsOf(recheck).tries.map((x) => x.rules?.map((f) => f.broken) ?? null),
          [[true], null],
        );
      },
    },
    {
      name: 'a try whose end does not say its denials — a codex try, an older journal — keeps and breaks no rule',
      check: () => {
        const codex = declaring(
          readOf('codex', [step('design', [], { by: 'planner', harness: 'codex' })], { design: [{ end: at(1, JOBS_DAY) }] }),
          declaredSpec,
        );
        const before = declaring(readOf('before', planner, { design: [{ end: at(1) }] }), declaredSpec);
        for (const r of [codex, before]) assert.equal(factsOf(r).tries[0].rules, null, r.run.id);
      },
    },
    {
      name: 'a measured try of a step whose skills declare no rule has none: [], not null',
      check: () =>
        assert.deepEqual(factsOf(readOf('undeclared', planner, { design: [{ end: at(1, JOBS_DAY), denied: [] }] })).tries[0].rules, []),
    },
    {
      name: "a try's tallies are its own session's closeout's values: a measured empty list is 0",
      check: () => {
        const r = readOf('tallied', TRIAGE, {
          triage: [
            { end: at(1, TWO_BEFORE), closeout: { issues: [{ open: true }, { open: false }, {}] } },
            { end: at(1, DAY_BEFORE), check: 'refused', closeout: { issues: [] } },
          ],
        });
        assert.deepEqual(
          factsOf(r).tries.map((x) => x.tallies.map((v) => v.value)),
          [
            [3, 1],
            [0, 0],
          ],
        );
      },
    },
    {
      name: 'a recheck shares the try before it, and a session that made no closeout measured nothing: null, never 0',
      check: () => {
        const r = readOf('untallied', TRIAGE, {
          triage: [
            { end: at(1, DAY_BEFORE), check: 'refused', closeout: { issues: [] } },
            { end: at(2, DAY_BEFORE), check: 'passed', recheck: true },
            { end: at(3, DAY_BEFORE) },
          ],
        });
        assert.deepEqual(
          factsOf(r)
            .tries.slice(1)
            .map((x) => x.tallies),
          [
            [
              { tally: 'issues', value: null },
              { tally: 'issues.open', value: null },
            ],
            [
              { tally: 'issues', value: null },
              { tally: 'issues.open', value: null },
            ],
          ],
        );
      },
    },
    {
      name: 'a `field.key=*` entry gives a fact per value its session named, and none for a recheck, so no row is named `*`',
      check: () => {
        const each = [step('triage', [], { by: 'sorter', tally: ['issues.kind=*'] })];
        const r = readOf('each', each, {
          triage: [
            { end: at(1, DAY_BEFORE), check: 'refused', closeout: { issues: [{ kind: 'bug' }, { kind: 'bug' }, { kind: 'idea' }] } },
            { end: at(2, DAY_BEFORE), check: 'passed', recheck: true },
          ],
        });
        assert.deepEqual(
          factsOf(r).tries.map((x) => x.tallies),
          [
            [
              { tally: 'issues.kind=bug', value: 2 },
              { tally: 'issues.kind=idea', value: 1 },
            ],
            [],
          ],
        );
      },
    },
    {
      name: 'a step that declares no tally gives none, whatever its closeout holds',
      check: () =>
        assert.deepEqual(factsOf(readOf('plain', planner, { design: [{ end: at(1), closeout: { issues: [1] } }] })).tries[0].tallies, []),
    },
  ]);
});

describe('`headlineOf`: the headline numbers of a set of facts, each mean over what was measured and null over nothing', () => {
  const headline = (...reads: ReturnType<typeof readOf>[]) => headlineOf(factsOfAll(...reads));
  const old = (id: string) =>
    readOf(id, TEAM, {
      design: [{ end: at(1) }],
      implement: [{ end: at(2) }],
      review: [{ end: at(3) }],
      land: [{ end: at(7), check: 'passed' as const }],
    });
  const deniedSteps = [step('design', [], { by: 'planner' }), step('implement', ['design'], { by: 'implementer', harness: 'codex' })];
  const deniedTries = {
    design: [
      { end: at(1, JOBS_DAY), denied: ['Write(/x)', 'Bash(git push)'] },
      { end: at(2, JOBS_DAY), denied: [] },
    ],
    implement: [{ end: at(3, JOBS_DAY) }],
  };
  rowsOf([
    {
      name: 'the mean rounds to acceptance, whatever the looping step is called',
      check: () => assert.equal(headline(twoRounds('r1'), twoRounds('r2', renamedLoop)).rounds, 2),
    },
    { name: 'a workflow with no loop: rounds null, not 0', check: () => assert.equal(headline(twoRounds('r3', noLoop)).rounds, null) },
    {
      name: 'merged counts the runs whose branches are on the base, and a run not read is counted, not merged',
      check: () => {
        const none = readOf('none', noEnding, { design: [{ end: at(1) }], implement: [{ end: at(2) }], review: [{ end: at(3) }] });
        const h = headline(twoRounds('first'), twoRounds('open', TEAM, false), none);
        assert.deepEqual([h.merged, h.runs], [1, 3]);
      },
    },
    {
      name: 'the cost of a landed run is a mean over the measured ones only, never diluted by an unmeasured run',
      check: () => {
        for (const big of [1, 1000])
          assert.equal(headline(twoRounds('measured'), partly(big)).costPerMerged, 6, `unmeasured run at ${big}`);
      },
    },
    {
      name: 'the time of a run is the mean of its sessions and checks, not of its wall time, and the clock the mean of each part',
      check: () => {
        const parts = {
          sessionsMs: 10 * MIN,
          checksMs: 5 * MIN,
          personMs: 60 * MIN,
          slotMs: 0,
          runsMs: 20 * MIN,
          cardsMs: 0,
          restMs: 5 * MIN,
        };
        const first = { ...twoRounds('t1'), clock: { wallMs: 100 * MIN, ...parts } };
        const second = {
          ...twoRounds('t2', TEAM, false),
          clock: { wallMs: 40 * MIN, ...parts, sessionsMs: 30 * MIN, personMs: 0, runsMs: 0 },
        };
        const { clock, timePerRun, timePerMerged } = headline(first, second, twoRounds('unread'));
        assert.deepEqual([timePerRun, timePerMerged], [25 * MIN, 15 * MIN]);
        assert.deepEqual(clock, {
          wallMs: 70 * MIN,
          sessionsMs: 20 * MIN,
          checksMs: 5 * MIN,
          personMs: 30 * MIN,
          slotMs: 0,
          runsMs: 10 * MIN,
          cardsMs: 0,
          restMs: 5 * MIN,
        });
      },
    },
    {
      name: 'no run read its clock: no time and no clock, null, never 0',
      check: () => {
        const { clock, timePerRun, timePerMerged } = headline(twoRounds('u1'));
        assert.deepEqual([clock, timePerRun, timePerMerged], [null, null, null]);
      },
    },
    {
      name: 'runs that never recorded their landing have no landed count: null, never 0',
      check: () => assert.deepEqual([headline(old('o1'), old('o2')).runs, headline(old('o1'), old('o2')).merged], [2, null]),
    },
    {
      name: 'one run of the day that recorded its landing counts it',
      check: () =>
        assert.deepEqual(
          [headline(old('o1'), old('o2'), twoRounds('l')).runs, headline(old('o1'), old('o2'), twoRounds('l')).merged],
          [3, 1],
        ),
    },
    {
      name: 'a run recorded as not landing is counted: 0, not null',
      check: () => assert.equal(headline(twoRounds('aborted', TEAM, false)).merged, 0),
    },
    {
      name: 'refused calls are a mean per measured try: three calls over two, the codex try not one of them',
      check: () => assert.equal(headline(readOf('denied', deniedSteps, deniedTries)).deniedPerTry, 1),
    },
    {
      name: 'a codex step, whose ends say no denials: nothing measured, null, not 0',
      check: () => assert.equal(headline(readOf('codex', deniedSteps, { implement: deniedTries.implement })).deniedPerTry, null),
    },
    {
      name: 'a claude try denied nothing is a measured 0',
      check: () => assert.equal(headline(readOf('none', deniedSteps, { design: [{ end: at(1, JOBS_DAY), denied: [] }] })).deniedPerTry, 0),
    },
    {
      name: 'skills loaded are a mean per measured try: a try whose ends do not say is left out, never 0',
      check: () =>
        assert.equal(
          headline(
            readOf('skills', planner, { design: [{ end: at(1), skills: ['look', 'effect'] }, { end: at(2), skills: [] }, { end: at(3) }] }),
          ).skillsPerTry,
          1,
        ),
    },
    {
      name: 'no try measured its skills: null',
      check: () => assert.equal(headline(readOf('unsaid', planner, { design: [{ end: at(1) }] })).skillsPerTry, null),
    },
    {
      name: 'a session that loaded none is a measured 0',
      check: () => assert.equal(headline(readOf('none', planner, { design: [{ end: at(1), skills: [] }] })).skillsPerTry, 0),
    },
  ]);
});

describe('`checkRowsOf`: a row per named check of a step, its median and p90 over the tries that ran it to a verdict, and the share it refused', () => {
  const tryOf = (n: number, checks: TryFact['checks']) => ({ workflow: 'build', step: 'implement', try: n, checks }) as unknown as TryFact;
  test('own ran 1, 2 and 10 s and refused once: median 2 s, p90 10 s, a third refused; probe, beside it, is a row of its own', () => {
    const rows = checkRowsOf([
      tryOf(1, [
        { name: 'probe', ms: 500, verdict: 'passed' },
        { name: 'own', ms: 1000, verdict: 'passed' },
      ]),
      tryOf(2, [
        { name: 'probe', ms: 500, verdict: 'passed' },
        { name: 'own', ms: 2000, verdict: 'refused' },
      ]),
      tryOf(3, [
        { name: 'probe', ms: 500, verdict: 'passed' },
        { name: 'own', ms: 10_000, verdict: 'passed' },
      ]),
      tryOf(4, [{ name: 'probe', ms: null, verdict: null }]),
    ]);
    assert.deepEqual(
      rows.map((r) => [r.check, r.count, r.medianMs, r.p90Ms, r.refused]),
      [
        ['probe', 3, 500, 500, 0],
        ['own', 3, 2000, 10_000, 1 / 3],
      ],
    );
  });
});

const MI = 1024 ** 2;
const GI = 1024 * MI;

describe("`memoryRowsOf`: a row per workflow step whose tries ran a session, its peaks' median, p90 and highest, what it asks, and how many passed it", () => {
  const tryOf = (step: string, n: number, memory: TryFact['memory']) =>
    ({ workflow: 'build', step, try: n, ...(memory ? { memory } : {}) }) as unknown as TryFact;
  const rows = memoryRowsOf([
    tryOf('implement', 1, { peakBytes: 700 * MI, inUsePeakBytes: 400 * MI, askedBytes: 2 * GI }),
    tryOf('implement', 2, { peakBytes: 3 * GI, inUsePeakBytes: 2.5 * GI, askedBytes: 2 * GI }),
    tryOf('implement', 3, { peakBytes: null, inUsePeakBytes: null, askedBytes: 2 * GI }),
    tryOf('implement', 4, undefined),
    tryOf('implement', 5, { peakBytes: 812 * MI, inUsePeakBytes: null, askedBytes: 2 * GI }),
    tryOf('land', 1, { peakBytes: null, inUsePeakBytes: null, askedBytes: null }),
  ]);
  test('implement: four tries ran a session, three measured, median 812Mi, p90 and highest 3Gi, one above its 2Gi ask', () =>
    assert.deepEqual(rows[0], {
      workflow: 'build',
      step: 'implement',
      tries: 4,
      measured: 3,
      medianBytes: 812 * MI,
      p90Bytes: 3 * GI,
      maxBytes: 3 * GI,
      askedBytes: 2 * GI,
      aboveAsked: 1,
      inUse: { measured: 2, medianBytes: (400 * MI + 2.5 * GI) / 2, p90Bytes: 2.5 * GI, maxBytes: 2.5 * GI, aboveAsked: 1 },
    }));
  test('land: nothing measured is null, never 0', () =>
    assert.deepEqual(rows[1], {
      workflow: 'build',
      step: 'land',
      tries: 1,
      measured: 0,
      medianBytes: null,
      p90Bytes: null,
      maxBytes: null,
      askedBytes: null,
      aboveAsked: 0,
      inUse: { measured: 0, medianBytes: null, p90Bytes: null, maxBytes: null, aboveAsked: 0 },
    }));
  test("a try's session's memory is on its fact, and a recheck, which ran no session of its own, carries none", () => {
    const measured = { peak: { peakBytes: 900 * MI, limitBytes: 6 * GI }, inUsePeakBytes: 600 * MI, askedBytes: GI };
    const r = readOf('peaks', [step('design', [])], {
      design: [
        { end: at(1, JOBS_DAY), check: 'unfinished', memory: measured },
        { end: at(2, JOBS_DAY), recheck: true, check: 'passed' },
      ],
    });
    assert.deepEqual(
      factsOf(r).tries.map((t) => t.memory),
      [{ peakBytes: 900 * MI, inUsePeakBytes: 600 * MI, askedBytes: GI }, undefined],
    );
  });
});

const deniedByCall = {
  design: [
    { end: at(1, JOBS_DAY), denied: ['Write(/z)', 'Write(/a)', 'Bash(git push)'] },
    { end: at(2, JOBS_DAY), denied: ['Bash(git push)', 'Write(/z)', 'Write(/a)', 'Bash(git push)'] },
  ],
};
const skillsBy = {
  design: [{ end: at(1), skills: ['look', 'write-a-spec', 'effect'] }, { end: at(2), skills: ['write-a-spec'] }, { end: at(3) }],
};
const touchedTries = {
  design: [
    { end: at(1), skills: [], files: ['apps/web/src/a.tsx'] },
    { end: at(2), skills: ['change-the-board', 'shadcn'], files: ['apps/web/src/b.tsx'] },
    { end: at(3), skills: ['effect'] },
    { end: at(4), skills: [], files: ['packages/x.ts'] },
  ],
};
const touched = () =>
  applying(readOf('due', planner, touchedTries), { design: { 'change-the-board': ['apps/web/**'], effect: ['packages/**'], shadcn: [] } });
const ruled = () =>
  declaring(readOf('rules', planner, { design: [{ end: at(1, JOBS_DAY), denied: ['Bash(cat)', 'Write(/x)'] }] }), {
    design: { 'write-a-spec': [readWithRead, checksBare], effect: [] },
  });
const tallied = () =>
  readOf('per-day', TRIAGE, {
    triage: [
      { end: at(1, TWO_BEFORE), closeout: { issues: [{ open: true }, { open: true }] } },
      { end: at(2, TWO_BEFORE), closeout: { issues: [{ open: false }] } },
      { end: at(1, DAY_BEFORE) },
    ],
  });
const HEALTH = {
  pass: { p50: 12.34, p95: 80 },
  runs: 40,
  reads: 3,
  load: { p95: 0.5, max: 1.25 },
  queued: 2,
  waitMs: 90_000,
  checkLoad: 0.4,
  quota: [{ harness: 'h', window: 'week', latest: 41.6, peak: 50 }],
};

describe('`statsOf`: the facts bucketed by UTC day and by a key, filtered, totalled per step, and tiled over the range and the days before it', () => {
  rowsOf([
    {
      name: 'a try falls on the UTC day it ended: 23:59Z and 00:01Z the next morning are two days',
      check: () => {
        const r = readOf('d', [step('implement', [])], {
          implement: [{ end: '2026-09-10T23:59:00.000Z', cause: 'retries' }, { end: '2026-09-11T00:01:00.000Z' }],
        });
        assert.deepEqual(
          statsOf(factsOfAll(r), {}, new Date('2026-09-11T12:00:00.000Z')).all.days.map((d) => [d.day, d.tries]),
          [
            ['2026-09-10', 1],
            ['2026-09-11', 1],
          ],
        );
      },
    },
    {
      name: "the tiles are the range and the same number of days just before it, whatever day it is: a try on the range's first day is in the last, one the day before it in the before",
      check: () => {
        const r = readOf('t', [step('implement', [])], {
          implement: [{ end: at(12, '2026-09-17'), cause: 'retries' }, { end: at(12, '2026-09-16') }],
        });
        const { last, before } = statsOf(factsOfAll(r), { from: '2026-09-17', to: '2026-09-30' }, new Date('2026-12-12T08:00:00.000Z')).all
          .tiles;
        assert.deepEqual([last.from, last.to, last.tries], ['2026-09-17', '2026-09-30', 1]);
        assert.deepEqual([before?.from, before?.to, before?.tries], ['2026-09-03', '2026-09-16', 1]);
      },
    },
    {
      name: 'a try whose end does not say its denials leaves the tile before at null, and the last tile is not diluted with 0',
      check: () => {
        const r = readOf('bg', planner, { design: [{ end: at(1) }, { end: at(1, JOBS_DAY), denied: ['Write(/x)'] }] });
        const { all } = statsOf(factsOfAll(r), {}, JOBS_NOW);
        assert.deepEqual([all.tiles.before, all.tiles.last.deniedPerTry], [null, 1]);
      },
    },
    {
      name: 'by agent, a step no agent fills is a group of its own, last, never the group of an agent that fills a step of the same name',
      check: () => {
        const filled = readOf('a', [step('implement', [], { by: 'implementer' })], { implement: [{ end: at(1) }] });
        const bare = readOf('b', [step('implement', [])], { implement: [{ end: at(2) }] });
        assert.deepEqual(
          statsOf(factsOfAll(filled, bare), { by: 'agent' }, NOW).groups.map((g) => [g.key, g.total.tries]),
          [
            ['implementer', 1],
            [null, 1],
          ],
        );
        assert.equal(statsOf(factsOfAll(filled, bare), { agent: 'implementer' }, NOW).all.total.tries, 1);
      },
    },
    {
      name: 'the runs a selector takes keep their facts, and a run it does not take adds none of its tries or its run',
      check: () => {
        const kept = readOf('kept', [step('implement', [])], { implement: [{ end: at(1) }, { end: at(2) }] });
        const left = readOf('left', [step('implement', [])], { implement: [{ end: at(3) }] });
        const facts = factsOfAll(kept, left);
        const every = statsOf(facts, {}, NOW).all.total;
        const taken = statsOf(facts, {}, NOW, [], undefined, (run) => run === 'kept').all.total;
        assert.deepEqual([every.tries, taken.tries], [3, 2], 'the tries of the run taken alone');
      },
    },
    {
      name: 'a day whose runs never recorded their landing has no landed count',
      check: () => {
        const old = (id: string) =>
          readOf(id, TEAM, {
            design: [{ end: at(1) }],
            implement: [{ end: at(2) }],
            review: [{ end: at(3) }],
            land: [{ end: at(7), check: 'passed' as const }],
          });
        const s = statsOf(factsOfAll(old('old-1'), old('old-2')), { by: 'workflow' }, NOW);
        assert.equal(s.groups[0].days.find((d) => d.day === DAY)?.merged, null);
      },
    },
    {
      name: "a day's refused calls are a mean over its measured tries",
      check: () => {
        const steps = [step('design', [], { by: 'planner' }), step('implement', ['design'], { by: 'implementer', harness: 'codex' })];
        const s = statsOf(
          factsOfAll(
            readOf('denied', steps, {
              design: [
                { end: at(1, JOBS_DAY), denied: ['Write(/x)', 'Bash(git push)'] },
                { end: at(2, JOBS_DAY), denied: [] },
              ],
              implement: [{ end: at(3, JOBS_DAY), denied: ['Write(/x)'] }],
            }),
          ),
          {},
          JOBS_NOW,
        );
        assert.equal(s.all.days.find((d) => d.day === JOBS_DAY)?.deniedPerTry, 1);
      },
    },
    {
      name: "a step's refused calls are counted by call, most first and then by call, over its measured tries",
      check: () => {
        const [row] = statsOf(factsOfAll(readOf('by-call', planner, deniedByCall)), {}, JOBS_NOW).all.steps;
        assert.deepEqual([row.deniedCalls, row.deniedTries], [7, 2]);
        assert.deepEqual(row.denials, [
          { call: 'Bash(git push)', count: 3, runs: 1, commands: [] },
          { call: 'Write(/a)', count: 2, runs: 1, commands: [] },
          { call: 'Write(/z)', count: 2, runs: 1, commands: [] },
        ]);
      },
    },
    {
      name: "a codex step's refused calls are null over 0 tries, with no call",
      check: () => {
        const [row] = statsOf(
          factsOfAll(readOf('codex', [step('design', [], { by: 'planner', harness: 'codex' })], { design: [{ end: at(1, JOBS_DAY) }] })),
          {},
          JOBS_NOW,
        ).all.steps;
        assert.deepEqual([row.deniedCalls, row.deniedTries, row.denials], [null, 0, []]);
      },
    },
    {
      name: "a step's pictures are what its record says its first try was handed and shown, 3 and 2, counted once; a step handed none is null",
      check: () => {
        const steps = [step('design', [], { by: 'planner' }), step('implement', ['design'], { by: 'implementer' })];
        const r = readOf('pictured', steps, {
          design: [{ end: at(1, JOBS_DAY) }, { end: at(2, JOBS_DAY) }],
          implement: [{ end: at(3, JOBS_DAY) }],
        });
        r.run.steps.design = {
          ...r.run.steps.design,
          pictures: { shown: ['a.png', 'b.png'], held: [{ name: 'c.png', reason: 'size' }] },
        };
        const rows = statsOf(factsOfAll(r), {}, JOBS_NOW).all.steps;
        assert.deepEqual(
          ['design', 'implement'].map((name) => rows.find((row) => row.step === name)?.pictures),
          [{ handed: 3, shown: 2 }, null],
        );
      },
    },
    {
      name: "a day's skills loaded are a mean over its measured tries",
      check: () => {
        const s = statsOf(
          factsOfAll(
            readOf('skills', planner, { design: [{ end: at(1), skills: ['look', 'effect'] }, { end: at(2), skills: [] }, { end: at(3) }] }),
          ),
          {},
          NOW,
        );
        assert.equal(s.all.days.find((d) => d.day === DAY)?.skillsPerTry, 1);
      },
    },
    {
      name: "a step's skills are counted by skill over its measured tries, most first and then by name, and how many tries were measured",
      check: () => {
        const [row] = statsOf(factsOfAll(readOf('by-skill', planner, skillsBy)), {}, NOW).all.steps;
        assert.deepEqual([row.tries, row.skillLoads, row.skillTries], [3, 4, 2]);
        assert.deepEqual(
          row.skills.map((x) => [x.skill, x.count]),
          [
            ['write-a-spec', 2],
            ['effect', 1],
            ['look', 1],
          ],
        );
      },
    },
    {
      name: "an unmeasured step's skills are null over 0 tries",
      check: () => {
        const [row] = statsOf(factsOfAll(readOf('unsaid', planner, { design: [{ end: at(1) }] })), {}, NOW).all.steps;
        assert.deepEqual([row.skillLoads, row.skillTries, row.skills], [null, 0, []]);
      },
    },
    {
      name: "a skill's tries that touched its paths are counted, and how many of them loaded it, over the tries whose files were measured",
      check: () =>
        assert.deepEqual(statsOf(factsOfAll(touched()), {}, NOW).all.steps[0].skills, [
          { skill: 'change-the-board', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: 2, loadedWhenTouched: 1 },
          { skill: 'effect', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: 1, loadedWhenTouched: 0 },
          { skill: 'shadcn', count: 1, tries: 1, offered: null, listed: null, perTurn: null, touched: null, loadedWhenTouched: null },
        ]),
    },
    {
      name: "a step's rules are kept and broken over its measured tries",
      check: () =>
        assert.deepEqual(statsOf(factsOfAll(ruled()), {}, JOBS_NOW).all.steps[0].rules, [
          { skill: 'write-a-spec', rule: 'read-with-read', says: 'Read a file with Read', kept: 0, broken: 1 },
          { skill: 'write-a-spec', rule: 'checks-bare', says: 'Run a check bare', kept: 1, broken: 0 },
        ]),
    },
    {
      name: 'a try whose denials were not measured — on codex, an older journal — or undeclared gives no row, never a row of zeros',
      check: () => {
        const codex = declaring(
          readOf('codex', [step('design', [], { by: 'planner', harness: 'codex' })], { design: [{ end: at(1, JOBS_DAY) }] }),
          declaredSpec,
        );
        const before = declaring(readOf('before', planner, { design: [{ end: at(1) }] }), declaredSpec);
        const undeclared = readOf('undeclared', planner, { design: [{ end: at(1, JOBS_DAY), denied: [] }] });
        for (const r of [codex, before, undeclared])
          assert.deepEqual(statsOf(factsOfAll(r), {}, JOBS_NOW).all.steps[0].rules, [], r.run.id);
      },
    },
    {
      name: "a rule's kept and broken add up to its step and agent's tries whose denials were measured",
      check: () => {
        const steps = [step('design', [], { by: 'planner' }), step('implement', ['design'], { by: 'implementer' })];
        const r = declaring(
          readOf('identity', steps, {
            design: [
              { end: at(1, JOBS_DAY), denied: ['Bash(cat)'] },
              { end: at(2, JOBS_DAY), denied: [] },
              { end: at(3) },
              { end: at(4, JOBS_DAY), denied: ['Bash(head)', 'Bash(cd)'] },
            ],
            implement: [{ end: at(5, JOBS_DAY), denied: ['Bash(cd)'] }],
          }),
          { design: { 'write-a-spec': [readWithRead, checksBare] }, implement: { 'write-a-spec': [checksBare] } },
        );
        const s = statsOf(factsOfAll(r), {}, JOBS_NOW);
        for (const row of s.all.steps) {
          assert.ok(row.rules.length > 0, row.step);
          for (const rule of row.rules) assert.equal(rule.kept + rule.broken, row.deniedTries, `${row.step} ${rule.rule}`);
        }
        assert.deepEqual(
          s.all.steps[0].rules.map((x) => [x.rule, x.kept, x.broken]),
          [
            ['read-with-read', 1, 2],
            ['checks-bare', 2, 1],
          ],
        );
      },
    },
    {
      name: "a step's tallies are summed per day of the range and over it, over measured tries only, and absent where none was measured",
      check: () =>
        assert.deepEqual(statsOf(factsOfAll(tallied()), { from: TWO_BEFORE }, NOW).all.tallies, [
          {
            step: 'triage',
            tally: 'issues',
            total: { sum: 3, tries: 2, runs: 1 },
            days: [
              { day: TWO_BEFORE, sum: 3, tries: 2, runs: 1 },
              { day: DAY_BEFORE, sum: null, tries: 0, runs: 0 },
              { day: DAY, sum: null, tries: 0, runs: 0 },
            ],
          },
          {
            step: 'triage',
            tally: 'issues.open',
            total: { sum: 2, tries: 2, runs: 1 },
            days: [
              { day: TWO_BEFORE, sum: 2, tries: 2, runs: 1 },
              { day: DAY_BEFORE, sum: null, tries: 0, runs: 0 },
              { day: DAY, sum: null, tries: 0, runs: 0 },
            ],
          },
        ]),
    },
    {
      name: 'a step that declares no tally gives no row',
      check: () =>
        assert.deepEqual(
          statsOf(factsOfAll(readOf('plain', planner, { design: [{ end: at(1), closeout: { issues: [1] } }] })), {}, NOW).all.tallies,
          [],
        ),
    },
    {
      name: 'a workflow with other names gets its own tally rows, keyed by its step and its field, and grouped by its agent',
      check: () => {
        const triaged = readOf('t', TRIAGE, { triage: [{ end: at(1), closeout: { issues: [{}] } }] });
        const noted = readOf('c', [step('check-in', [], { tally: ['notes'] })], { 'check-in': [{ end: at(2), closeout: { notes: 4 } }] });
        assert.deepEqual(
          statsOf(factsOfAll(triaged, noted), {}, NOW).all.tallies.map((row) => [row.step, row.tally, row.total]),
          [
            ['triage', 'issues', { sum: 1, tries: 1, runs: 1 }],
            ['triage', 'issues.open', { sum: 0, tries: 1, runs: 0 }],
            ['check-in', 'notes', { sum: 4, tries: 1, runs: 1 }],
          ],
        );
        assert.deepEqual(
          statsOf(factsOfAll(triaged, noted), { by: 'agent' }, NOW).groups.map((g) => [g.key, g.tallies.map((row) => row.tally)]),
          [
            ['sorter', ['issues', 'issues.open']],
            [null, ['notes']],
          ],
        );
      },
    },
    {
      name: "a step's check time is its checks' run time alone, summed over its tries, and absent — null, not 0 — for a step with no check",
      check: () => {
        const { all } = statsOf(factsOfAll(twoRounds('c1')), {}, NOW);
        assert.deepEqual(Object.fromEntries(all.steps.map((s) => [s.step, s.checkMs])), {
          design: null,
          implement: 2 * 60 * MIN,
          review: null,
          land: 60 * MIN,
        });
        const implement = all.steps.find((s) => s.step === 'implement');
        assert.ok(
          implement && implement.ranMs !== null && implement.checkMs !== null && implement.ranMs > implement.checkMs,
          "the step's run time holds its sessions' too",
        );
      },
    },
    {
      name: "the system's health is read over the days the stats answer",
      check: () => {
        const asked: Array<[string | null, string]> = [];
        const s = statsOf(factsOfAll(twoRounds('h1')), { from: '2026-09-01' }, NOW, [], (from, to) => {
          asked.push([from, to]);
          return HEALTH;
        });
        assert.deepEqual(asked, [['2026-09-01', DAY]]);
        assert.deepEqual(s.health, HEALTH);
      },
    },
  ]);
});

/** The stats of `reads`, as of `now`. */
const statsOfReads = (reads: ReturnType<typeof readOf>[], query = {}, now = NOW) => statsOf(factsOfAll(...reads), query, now);
/** The row of `name` of the steps of `s`'s every run. */
const stepRowOf = (s: ReturnType<typeof statsOf>, name: string) => s.all.steps.find((r) => r.step === name);

describe('what `nemia stats` prints is made of: null where nothing was measured, each row the client words', () => {
  const empty = statsOf({ tries: [], runs: [], frozen: [] }, {}, NOW);
  rowsOf([
    {
      name: 'a fortnight with no run finished measured no round and recorded no landing',
      check: () => {
        assert.deepEqual([empty.all.tiles.last.rounds, empty.all.tiles.last.merged, empty.all.tiles.before], [null, null, null]);
      },
    },
    {
      name: "a day's landed is null where no run recorded it, not 0",
      check: () => {
        const old = (id: string) =>
          readOf(id, TEAM, {
            design: [{ end: at(1) }],
            implement: [{ end: at(2) }],
            review: [{ end: at(3) }],
            land: [{ end: at(7), check: 'passed' as const }],
          });
        const day = statsOfReads([old('old-1'), old('old-2')], { by: 'workflow' }).groups[0]?.days.find((d) => d.day === DAY);
        assert.deepEqual([day?.runs, day?.merged], [2, null]);
      },
    },
    {
      name: 'refused calls: null where none were measured, a measured none 0',
      check: () => {
        const codex = statsOf(
          factsOfAll(readOf('codex', [step('implement', [], { harness: 'codex' })], { implement: [{ end: at(3, JOBS_DAY) }] })),
          {},
          JOBS_NOW,
        );
        assert.equal(codex.all.tiles.last.deniedPerTry, null);
        const none = statsOf(factsOfAll(readOf('none', planner, { design: [{ end: at(1, JOBS_DAY), denied: [] }] })), {}, JOBS_NOW);
        assert.equal(none.all.tiles.last.deniedPerTry, 0);
      },
    },
    {
      name: 'skills loaded: null where none were measured, 0 for a measured none',
      check: () => {
        assert.equal(statsOfReads([readOf('unsaid', planner, { design: [{ end: at(1) }] })]).all.tiles.last.skillsPerTry, null);
        assert.equal(statsOfReads([readOf('none', planner, { design: [{ end: at(1), skills: [] }] })]).all.tiles.last.skillsPerTry, 0);
      },
    },
    {
      name: 'the step row counts its skills loaded over the tries that had them measured, and a row per skill',
      check: () => {
        const design = stepRowOf(statsOfReads([readOf('by-skill', planner, skillsBy)]), 'design');
        assert.deepEqual([design?.skillLoads, design?.skillTries, design?.tries], [4, 2, 3]);
        const spec = design?.skills.find((k) => k.skill === 'write-a-spec');
        assert.deepEqual([spec?.count, spec?.tries, spec?.touched], [2, 2, null]);
      },
    },
    {
      name: "a skill's row counts the touched tries that loaded it, and null where it declares no path",
      check: () => {
        const skills = stepRowOf(statsOfReads([touched()]), 'design')?.skills ?? [];
        const board = skills.find((k) => k.skill === 'change-the-board');
        assert.deepEqual([board?.count, board?.tries, board?.loadedWhenTouched, board?.touched], [1, 1, 1, 2]);
        assert.equal(skills.find((k) => k.skill === 'shadcn')?.touched, null);
      },
    },
    {
      name: 'a rule row counts kept and broken; a step with no rule measured has none',
      check: () => {
        const rules = stepRowOf(statsOfReads([ruled()], {}, JOBS_NOW), 'design')?.rules ?? [];
        assert.deepEqual(
          rules.map((r) => [r.skill, r.rule, r.kept, r.broken]),
          [
            ['write-a-spec', 'read-with-read', 0, 1],
            ['write-a-spec', 'checks-bare', 1, 0],
          ],
        );
        const undeclared = statsOfReads([readOf('undeclared', planner, { design: [{ end: at(1, JOBS_DAY) }] })], {}, JOBS_NOW);
        assert.ok(undeclared.all.steps.every((r) => r.rules.length === 0));
      },
    },
    {
      name: "a tally's sum per day and over the range, null on a day with a try and no closeout that measured it",
      check: () => {
        const tallies = statsOfReads([tallied()], { from: TWO_BEFORE }).all.tallies;
        const issues = tallies.find((r) => r.tally === 'issues');
        assert.deepEqual(issues?.total, { sum: 3, tries: 2, runs: 1 });
        assert.deepEqual(
          issues?.days.find((d) => d.day === '2026-09-08'),
          { day: '2026-09-08', sum: 3, tries: 2, runs: 1 },
        );
        const open = tallies.find((r) => r.tally === 'issues.open')?.days.find((d) => d.day === '2026-09-09');
        assert.deepEqual([open?.sum ?? null, open?.tries ?? 0], [null, 0]);
      },
    },
    {
      name: 'a step row carries its tries, its time, its check time and its cost',
      check: () => {
        const implement = stepRowOf(statsOfReads([twoRounds('c1')]), 'implement');
        assert.deepEqual(
          [implement?.agent, implement?.tries, implement?.ranMs, implement?.checkMs, implement?.costUsd],
          ['implementer', 2, 4 * 3_600_000, 2 * 3_600_000, 2],
        );
      },
    },
    {
      name: 'a run left out because a journal of it does not read is named',
      check: () =>
        assert.deepEqual(statsOf({ tries: [], runs: [], frozen: [] }, {}, NOW, ['marks-2', 'spoilt']).unreadable, ['marks-2', 'spoilt']),
    },
  ]);
});

const QUERIES: Array<{ name: string; given: Parameters<typeof statsQueryOf>[0]; query: ReturnType<typeof statsQueryOf> | 'refused' }> = [
  {
    name: 'a key to go by, a day and a filter are taken as given',
    given: { by: 'repo', from: '2026-09-01', agent: 'implementer' },
    query: { by: 'repo', from: '2026-09-01', agent: 'implementer' },
  },
  { name: 'nothing given is the whole store', given: {}, query: {} },
  {
    name: 'the same day for from and to',
    given: { from: '2026-09-01', to: '2026-09-01' },
    query: { from: '2026-09-01', to: '2026-09-01' },
  },
  { name: 'REFUSED: a key to go by it does not know', given: { by: 'colour' }, query: 'refused' },
  { name: 'REFUSED: a from that is not a day', given: { from: '2026-13-40' }, query: 'refused' },
  { name: 'REFUSED: a to of another shape', given: { to: '2026-9-1' }, query: 'refused' },
  { name: 'REFUSED: a day that does not exist', given: { to: '2026-02-30' }, query: 'refused' },
  { name: 'REFUSED: a from after its to', given: { from: '2026-09-02', to: '2026-09-01' }, query: 'refused' },
  { name: 'REFUSED: an empty filter', given: { factory: '' }, query: 'refused' },
  { name: 'a view is taken as given', given: { view: 'skills', from: '2026-09-01' }, query: { view: 'skills', from: '2026-09-01' } },
  { name: 'the whole read takes a key to go by', given: { view: 'all', by: 'agent' }, query: { view: 'all', by: 'agent' } },
  { name: 'REFUSED: a view it does not know', given: { view: 'nope' }, query: 'refused' },
  { name: 'REFUSED: a key to go by with a view of a tab', given: { view: 'steps', by: 'agent' }, query: 'refused' },
  { name: 'REFUSED: a tally key with a view of a tab', given: { view: 'skills', tally: 'x.y' }, query: 'refused' },
];

/** Whether a refusal names a cause on a `query.` key, as every refusal of a query does. */
const queryCauseOf = (err: Invalid) => err.details?.causes?.[0]?.field?.startsWith('query.') === true;

describe('`statsQueryOf`: a query off what a person gave, refused by its kind where a key, a day or a range is no such thing', () => {
  for (const row of QUERIES)
    test(row.name, () => {
      const read = () => statsQueryOf(row.given, (k) => `--${k}`);
      if (row.query !== 'refused') return assert.deepEqual(read(), row.query);
      assert.throws(read, (err: unknown) => err instanceof Invalid && err._tag === 'Invalid' && err.exitCode === 2 && queryCauseOf(err));
    });
  test('REFUSED: a view that is none names the query key, and no object', () => {
    assert.throws(
      () => statsQueryOf({ view: 'nope' }, (k) => `--${k}`),
      (err: unknown) => {
        assert.ok(err instanceof Invalid);
        assert.deepEqual(err.details, { causes: [{ reason: 'FieldValueNotSupported', field: 'query.view' }] });
        return true;
      },
    );
  });
});
