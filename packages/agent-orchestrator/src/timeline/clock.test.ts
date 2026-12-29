/**
 * A run's clock (`clockOf`): its wall time in seven parts that add up to it, each instant in the first part that covers it. Pure: a
 * hand-built record, the views of its tasks and their filing times, and each part pinned to the value worked out by hand, since parts made
 * by subtraction add up whatever they hold. One table, each edge case a row; a whole run's clock is read in `test/measured-run.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RepositoryRun } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { clockAtEndOf, clockOf, clockReadingOf, waitingSinceOf, workedMs, type RunClock } from './clock.ts';
import { atWork, checkWaitsOf } from './took.ts';
import { clockNow } from '../run-status/index.ts';
import type { AttemptClock, TaskClock } from './timeline.ts';
import { filedViews } from '../../test/filed.ts';

const MIN = 60_000;

/** An instant `h` hours and `m` minutes into the fixtures' day. */
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 4, h, m)).toISOString();

/** A task that spawned at `from` and ended at `to`, settled; still running, and not settled, where `to` is null. */
const ran = (from: string, to: string | null, more: Partial<AttemptClock> = {}) =>
  ({
    state: {
      brief: 'filed',
      settled: to ? 'succeeded' : null,
      attempts: [{ startedAt: from, spawnedAt: from, endedAt: to, reason: to ? 'harness' : null, usage: null, ...more }],
    },
  }) satisfies TaskClock;

/** A task filed and given no attempt yet: waiting for a slot. */
const QUEUED: TaskClock = { state: { brief: 'filed', settled: null, attempts: [] } };

const STEPS = [
  { name: 'plan', kind: 'step' as const, after: [], body: '', gate: true },
  { name: 'side', kind: 'step' as const, after: [], body: '' },
  { name: 'build', kind: 'step' as const, after: ['plan'], body: '' },
] as unknown as StepSpec[];

/**
 * A run created at 10:00 that waited on another run until 10:10, then for a run slot until its first filing at 10:20. `plan`, gated,
 * ran 10:22 → 10:40 and its check 10:41 → 10:45; `side`, filed beside it, waited for a slot until 10:50 and ran until 11:10.
 */
const run = (more: Partial<RepositoryRun> = {}) =>
  ({
    id: 'r-1',
    repo: '/repo',
    workspace: '/wt',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'add a flag',
    workflowDir: '/wf',
    createdAt: at(10),
    after: ['r-0'],
    slotHeldAt: at(10, 10),
    steps: { plan: { taskId: 'p', check: { taskId: 'pc' } }, side: { taskId: 's' }, build: { taskId: null } },
    ...more,
  }) satisfies RepositoryRun;

const VIEWS = new Map<string, TaskClock>([
  ['p', ran(at(10, 22), at(10, 40))],
  ['pc', ran(at(10, 41), at(10, 45))],
  ['s', ran(at(10, 50), at(11, 10))],
]);

const FILED = new Map([
  ['p', at(10, 20)],
  ['pc', at(10, 40)],
  ['s', at(10, 20)],
  ['b', at(11, 40)],
]);

/** The plan approved at 11:30, the run held for another until 11:40, and `build` filed then: its record, and the view of its task. */
const approved = (build: TaskClock) => ({
  run: run({
    approvals: [{ step: 'plan', try: 1, at: at(11, 30) }],
    lifted: [{ from: at(11, 30), to: at(11, 40), until: ['r-9'] }],
    steps: { plan: { taskId: 'p', check: { taskId: 'pc' } }, side: { taskId: 's' }, build: { taskId: 'b' } },
  }),
  views: new Map([...VIEWS, ['b', build]]),
});

/** The run with nothing filed and no slot held: it still waits on the run it was started after. */
const unfiled = () => run({ slotHeldAt: undefined, steps: { plan: { taskId: null }, side: { taskId: null }, build: { taskId: null } } });

const UNTIL = Date.parse(at(12));

const CHECKS = [
  { name: 'local', run: 'npm test', after: [] },
  { name: 'ci', condition: 'ci', after: ['local'] },
];
const CHECKED = [{ name: 'ship', kind: 'step', after: [], body: '', checks: CHECKS }] as unknown as StepSpec[];
/** The step `ship`, which ran 10:00 → 10:20, its check `local` ended at `local`, and `ci` after it, filed at `ci` where it was. */
const checking = (local: string, ci?: string) => ({
  steps: CHECKED,
  views: new Map([['s', ran(at(10), at(10, 20))], ['sl', ran(at(10, 20), local)], ...(ci ? [['sc', ran(ci, at(11, 45))] as const] : [])]),
  filed: new Map([['s', at(10)], ['sl', at(10, 20)], ...(ci ? [['sc', ci] as const] : [])]),
});

/** The seven parts of a clock, added up. */
const partsOf = (c: RunClock) => c.sessionsMs + c.checksMs + c.personMs + c.slotMs + c.runsMs + c.cardsMs + c.restMs;

describe("`clockOf` and `waitingSinceOf`: a run's wall in seven parts that add up to it, each instant in the first part that covers it, and when its present wait on a person began", () => {
  test("a clock's parts add up to its wall, each instant in the first part that covers it, on a run with a gate, a queue, a hold and a wait on a run", () => {
    const { run: r, views } = approved(ran(at(11, 42), null));
    const clock = clockOf(r, filedViews(views, FILED), STEPS, [], UNTIL);
    assert.deepEqual(clock, {
      wallMs: 120 * MIN,
      sessionsMs: 56 * MIN,
      checksMs: 4 * MIN,
      personMs: 25 * MIN,
      slotMs: 15 * MIN,
      runsMs: 20 * MIN,
      cardsMs: 0,
      restMs: 0,
    });
    assert.equal(partsOf(clock), clock.wallMs);
    const summed = (18 + 20 + 18 + 4 + 45 + 10 + 2 + 1 + 30 + 2) * MIN;
    assert.notEqual(summed + clock.restMs, clock.wallMs, 'the durations summed count the overlaps twice: more than the wall');
  });
  test('a wait still open on a person runs to the instant the clock is read at; with no step waiting, the same time is the rest', () => {
    const open = clockOf(run(), filedViews(VIEWS, FILED), STEPS, ['plan'], UNTIL);
    assert.deepEqual(open, {
      wallMs: 120 * MIN,
      sessionsMs: 38 * MIN,
      checksMs: 4 * MIN,
      personMs: 55 * MIN,
      slotMs: 13 * MIN,
      runsMs: 10 * MIN,
      cardsMs: 0,
      restMs: 0,
    });
    const nobody = clockOf(run(), filedViews(VIEWS, FILED), STEPS, [], UNTIL);
    assert.equal(nobody.personMs, 0);
    assert.equal(nobody.slotMs, 18 * MIN, 'the slot wait of side, 10:45 → 10:50, is no longer under a wait on a person');
    assert.equal(nobody.restMs, 50 * MIN);
    assert.equal(partsOf(nobody), nobody.wallMs);
  });
  test('a task filed and not spawned waits for a slot until the clock is read; one whose filing is not known waits for none', () => {
    const { run: r, views } = approved(QUEUED);
    const clock = clockOf(r, filedViews(views, FILED), STEPS, [], UNTIL);
    assert.deepEqual(clock, {
      wallMs: 120 * MIN,
      sessionsMs: 38 * MIN,
      checksMs: 4 * MIN,
      personMs: 25 * MIN,
      slotMs: 33 * MIN,
      runsMs: 20 * MIN,
      cardsMs: 0,
      restMs: 0,
    });
    const unfiled = clockOf(r, filedViews(views, new Map([...FILED].filter(([id]) => id !== 'b'))), STEPS, [], UNTIL);
    assert.equal(unfiled.slotMs, 13 * MIN);
    assert.equal(unfiled.restMs, 20 * MIN);
  });
  test('a step held at its gate before it is filed waits on a person from the end of the steps it comes after', () => {
    const clock = clockOf(run(), filedViews(VIEWS, FILED), STEPS, ['build'], UNTIL);
    assert.equal(clock.personMs, 55 * MIN, 'from the end of the check of plan, 10:45, less the session that ran meanwhile');
  });
  test('a blocked sign-off waits on a person until the turn that answers it spawns', () => {
    const BLOCKED = { outcome: 'blocked', summary: 'two flags could be meant', artifacts: [], needs: 'which flag?' };
    const asked: RepositoryRun = {
      ...run({ after: undefined, slotHeldAt: undefined }),
      steps: { side: { taskId: 'c', tries: [{ taskId: 'c', cause: 'continue' }] as RepositoryRun['steps'][string]['tries'] } },
    };
    const view: TaskClock = {
      state: {
        brief: 'filed',
        settled: 'succeeded',
        attempts: [
          {
            startedAt: at(10),
            spawnedAt: at(10),
            endedAt: at(10, 5),
            reason: 'harness',
            usage: null,
            ended: 'succeeded',
            turn: 0,
            closeout: BLOCKED,
          },
          {
            startedAt: at(10, 30),
            spawnedAt: at(10, 30),
            endedAt: at(10, 40),
            reason: 'harness',
            usage: null,
            ended: 'succeeded',
            turn: 1,
          },
        ],
      },
    };
    const clock = clockOf(asked, filedViews(new Map([['c', view]]), new Map([['c', at(10)]])), STEPS, [], Date.parse(at(11)));
    assert.deepEqual(clock, {
      wallMs: 60 * MIN,
      sessionsMs: 15 * MIN,
      checksMs: 0,
      personMs: 25 * MIN,
      slotMs: 0,
      runsMs: 0,
      cardsMs: 0,
      restMs: 20 * MIN,
    });
  });
  test("a check's wait on its condition — CI's verdict — is the checks' time, while it waits and once it is decided", () => {
    const SHIP = [
      {
        name: 'ship',
        kind: 'step' as const,
        after: [],
        body: '',
        checks: [
          { name: 'local', run: 'npm test', after: [] },
          { name: 'ci', condition: 'ci', after: ['local'] },
        ],
      },
    ] as unknown as StepSpec[];
    const shipped = run({
      after: undefined,
      slotHeldAt: undefined,
      steps: { ship: { taskId: 's', check: { taskId: 'sl', tasks: { local: 'sl', ci: 'sc' } } } },
    });
    const views = new Map([
      ['s', ran(at(10), at(10, 20))],
      ['sl', ran(at(10, 20), at(10, 25))],
    ]);
    const filed = new Map([
      ['s', at(10)],
      ['sl', at(10, 20)],
      ['sc', at(11, 5)],
    ]);
    const waiting = clockReadingOf(shipped, filedViews(views, filed), SHIP, [], UNTIL);
    assert.equal(waiting.growing, 'checksMs');
    assert.deepEqual(waiting.clock, {
      wallMs: 120 * MIN,
      sessionsMs: 20 * MIN,
      checksMs: 100 * MIN,
      personMs: 0,
      slotMs: 0,
      runsMs: 0,
      cardsMs: 0,
      restMs: 0,
    });
    const decided = clockOf(shipped, filedViews(new Map([...views, ['sc', ran(at(11, 5), at(11, 5))]]), filed), SHIP, [], UNTIL);
    assert.deepEqual(decided, {
      wallMs: 120 * MIN,
      sessionsMs: 20 * MIN,
      checksMs: 45 * MIN,
      personMs: 0,
      slotMs: 0,
      runsMs: 0,
      cardsMs: 0,
      restMs: 55 * MIN,
    });
    const actor = { kind: 'user' as const, user: 'owner' };
    const ci = {
      step: 'ship',
      name: 'ci',
      try: 1,
      status: 'True' as const,
      message: 'ok',
      at: at(11, 5),
      transitionedAt: at(11, 5),
      by: null,
      actor,
    };
    const byHand = { ...shipped, steps: { ship: { ...shipped.steps.ship, conditions: { ci } } } };
    const written = clockOf(byHand, filedViews(new Map([...views, ['sc', ran(at(11, 5), at(11, 5))]]), filed), SHIP, [], UNTIL);
    assert.deepEqual([written.checksMs, written.personMs], [5 * MIN, 40 * MIN], "a condition a person wrote is the person's wait");
  });
  describe('a recheck keeps the check that passed, and its wait on a condition starts when the recheck was filed', () => {
    const CI = { name: 'ci', condition: 'ci', after: [] as string[] };
    const [LOCAL, AFTER] = [
      { name: 'local', run: 'npm test', after: [] },
      { ...CI, after: ['local'] },
    ];
    const step = (checks: readonly object[]) => [{ name: 'ship', kind: 'step', after: [], body: '', checks }] as unknown as StepSpec[];
    const views = new Map([
      ['s', ran(at(10), at(10, 20))],
      ['sl', ran(at(10, 20), at(10, 25))],
      ['c1', ran(at(10, 30), at(10, 30))],
      ['c2', ran(at(11, 30), at(11, 30))],
    ]);
    const filed = new Map([
      ['s', at(10)],
      ['sl', at(10, 20)],
      ['c1', at(10, 30)],
      ['c2', at(11, 30)],
    ]);
    const both = (ci: string) => ({ taskId: 'sl', tasks: { local: 'sl', ci } });
    const alone = (ci: string) => ({ taskId: ci, tasks: { ci } });
    const again = { recheckedAt: at(11, 20) };
    const rows = [
      { name: 'asked by a person, the time before it is theirs', checks: [LOCAL, AFTER], of: both, over: again, says: [20, 50] },
      {
        name: 'filed by the run, the time before it is nobody’s',
        checks: [LOCAL, AFTER],
        of: both,
        over: { ...again, retried: true },
        says: [20, 0],
      },
      {
        name: 'after a pause, the time before it is nobody’s',
        checks: [LOCAL, AFTER],
        of: both,
        over: { ...again, paused: true },
        says: [20, 0],
      },
      { name: 'on a record with no date, the gap is not the checks’', checks: [LOCAL, AFTER], of: both, over: {}, says: [10, 0] },
      { name: 'a step whose one check is the condition', checks: [CI], of: alone, over: again, says: [20, 50] },
    ];
    for (const row of rows)
      test(row.name, () => {
        const tries = [{ taskId: 's', cause: 'recheck' as const, check: row.of('c1'), ...row.over }];
        const steps = { ship: { taskId: 's', check: row.of('c2'), tries } } as RepositoryRun['steps'];
        const r = run({ after: undefined, slotHeldAt: undefined, steps });
        const clock = clockOf(r, filedViews(views, filed), step(row.checks), [], UNTIL);
        assert.deepEqual([clock.checksMs / MIN, clock.personMs / MIN], row.says);
      });
  });
  test('a run waited on the runs it was started after until the cap held it, else until its first filing, and waits still where neither came', () => {
    const views = filedViews(VIEWS, FILED);
    assert.equal(clockOf(run(), views, STEPS, [], UNTIL).runsMs, 10 * MIN);
    assert.equal(clockOf(run({ slotHeldAt: undefined }), views, STEPS, [], UNTIL).runsMs, 20 * MIN);
    assert.equal(clockOf(unfiled(), new Map(), STEPS, [], UNTIL).runsMs, 120 * MIN);
    assert.equal(clockOf(run({ after: undefined }), views, STEPS, [], UNTIL).runsMs, 0, 'started after none');
  });
  test('a clock read before the run was created is empty, never negative', () => {
    assert.deepEqual(clockOf(run(), filedViews(VIEWS, FILED), STEPS, ['plan'], Date.parse(at(9))), {
      wallMs: 0,
      sessionsMs: 0,
      checksMs: 0,
      personMs: 0,
      slotMs: 0,
      runsMs: 0,
      cardsMs: 0,
      restMs: 0,
    });
  });
  test('a run at its second gate has waited since the second gate was reached, while its clock sums both waits', () => {
    const { run: r, views } = approved(ran(at(11, 42), at(11, 50)));
    assert.equal(waitingSinceOf(r, filedViews(views, FILED), STEPS, ['build'], null), at(11, 50));
    assert.equal(
      clockOf(r, filedViews(views, FILED), STEPS, ['build'], UNTIL).personMs,
      35 * MIN,
      '25 at the first gate, 10 open at the second',
    );
  });
  test('a step held at its gate before it is filed has waited since the end of the steps it comes after', () => {
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, ['build'], null), at(10, 45));
  });
  test('with several waits open, the present wait began at the earliest, in whichever order they are named', () => {
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, ['plan', 'side'], null), at(10, 45));
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, ['side', 'plan'], null), at(10, 45));
  });
  test("a join that asks about a stopped part waits on a person since it turned to them; one whose part asks for itself is the run's rest", () => {
    const join = { split: 'ship', parts: [], since: at(11, 20) };
    const joining = run({
      steps: { plan: { taskId: 'p', check: { taskId: 'pc' } }, side: { taskId: 's' }, build: { taskId: null, join } },
    });
    const views = filedViews(VIEWS, FILED);
    assert.equal(waitingSinceOf(joining, views, STEPS, ['build'], null), at(11, 20));
    const [asked, rest] = [['build'], []].map((waiting) => clockOf(joining, views, STEPS, waiting, UNTIL));
    assert.equal((asked?.personMs ?? 0) - (rest?.personMs ?? 0), 40 * MIN);
    assert.equal((rest?.restMs ?? 0) - (asked?.restMs ?? 0), 40 * MIN);
  });
  test('a hold only a person lifts dates the wait from its placing, and an earlier step that waits dates it before', () => {
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, [], at(11, 30)), at(11, 30));
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, ['side'], at(11, 30)), at(11, 10));
  });
  test('a wait the record does not date began at no instant: nothing waits, or the waiting step has no try that ended', () => {
    assert.equal(waitingSinceOf(run(), filedViews(VIEWS, FILED), STEPS, [], null), null);
    assert.equal(waitingSinceOf(run(), filedViews(new Map(), FILED), STEPS, ['side'], null), null);
  });
});

describe("`clockReadingOf` on a wait node: its wait on its conditions is the checks' time, but where a person decides one", () => {
  const LANDING = [
    { name: 'work', kind: 'step' as const, after: [], body: '', gate: true },
    {
      name: 'land',
      kind: 'wait' as const,
      after: ['work'],
      body: '',
      waitsFor: ['turn', 'merged'],
      checks: [
        { name: 'turn', condition: 'turn', after: [] },
        { name: 'merged', condition: 'merged', after: [] },
      ],
    },
  ] as unknown as StepSpec[];
  const LAND = { taskId: null, check: { taskId: 'lt', tasks: { turn: 'lt', merged: 'lm' } } };
  const written = (by: 'owner' | null) => ({
    merged: {
      step: 'land',
      name: 'merged',
      try: 1,
      status: 'True' as const,
      message: 'done',
      at: at(10, 42),
      transitionedAt: at(10, 42),
      by: null,
      ...(by === null ? {} : { actor: { kind: 'user' as const, user: by } }),
    },
  });
  const read = (of: {
    merged?: string;
    turn?: 'succeeded' | 'failed';
    more?: Partial<RepositoryRun>;
    land?: Partial<RepositoryRun['steps'][string]>;
    waiting?: string[];
    behind?: Record<string, string>;
  }) => {
    const turn = ran(at(10, 30), at(10, 30));
    const views = new Map<string, TaskClock>([
      ['w', ran(at(10), at(10, 20))],
      ['lt', { state: { ...turn.state, settled: of.turn ?? 'succeeded' } }],
      ...(of.merged ? [['lm', ran(of.merged, of.merged)] as const] : []),
      ...Object.entries(of.behind ?? {}).map(([id, when]) => [id, ran(when, when)] as const),
    ]);
    const filed = new Map([
      ['w', at(10)],
      ['lt', at(10, 30)],
      ...(of.merged ? [['lm', of.merged] as const] : []),
      ...Object.entries(of.behind ?? {}),
    ]);
    const landing = run({
      after: undefined,
      slotHeldAt: undefined,
      steps: { work: { taskId: 'w' }, land: { ...LAND, ...of.land } },
      ...of.more,
    });
    return { landing, views: filedViews(views, filed), waiting: of.waiting ?? [] };
  };
  const said = (of: Parameters<typeof read>[0]) => {
    const { landing, views, waiting } = read(of);
    const { clock, growing } = clockReadingOf(landing, views, LANDING, waiting, Date.parse(at(11)));
    return [clock.checksMs / MIN, clock.personMs / MIN, clock.restMs / MIN, growing];
  };
  const rows = [
    {
      name: 'decided, from the end of the step before it to the filing of its last condition',
      of: { merged: at(10, 42) },
      says: [22, 0, 18, 'restMs'],
    },
    { name: 'undecided, it grows', of: {}, says: [40, 0, 0, 'checksMs'] },
    { name: 'on a cancelled run, it stops at the cancellation', of: { more: { cancelledAt: at(10, 50) } }, says: [30, 0, 10, 'restMs'] },
    {
      name: 'on a pruned run, one undecided has no end anybody dated',
      of: { more: { pruned: { at: at(12), worktrees: [] } } },
      says: [10, 0, 30, 'restMs'],
    },
    { name: 'undecided beside one that refused, it stopped at the refusal', of: { turn: 'failed' as const }, says: [10, 0, 30, 'restMs'] },
    {
      name: "decided by a person, its time is the person's",
      of: { merged: at(10, 42), land: { conditions: written('owner') } },
      says: [10, 12, 18, 'restMs'],
    },
    {
      name: "decided by a program, its time is the checks'",
      of: { merged: at(10, 42), land: { conditions: written(null) } },
      says: [22, 0, 18, 'restMs'],
    },
    {
      name: 'undecided on a node that waits on a person now, its time is theirs',
      of: { waiting: ['land'] },
      says: [10, 30, 0, 'personMs'],
    },
    {
      name: 'after a gate, it starts at the approval',
      of: { merged: at(10, 42), more: { approvals: [{ step: 'work', try: 1, at: at(10, 25) }] } },
      says: [17, 5, 18, 'restMs'],
    },
    {
      name: 'after a hold, it starts when its checks were laid, and the hold is the rest',
      of: { merged: at(10, 42), land: { check: { ...LAND.check, laidAt: at(10, 28) } } },
      says: [14, 0, 26, 'restMs'],
    },
    {
      name: "tried again by a person, each try waits from when it was laid, and the time from the refusal to the retry is the person's",
      of: {
        merged: at(10, 42),
        behind: { l1: at(10, 24), m1: at(10, 25) },
        land: {
          tries: [
            {
              taskId: null,
              cause: 'recheck' as const,
              check: { taskId: 'l1', tasks: { turn: 'l1', merged: 'm1' }, laidAt: at(10, 21) },
              recheckedAt: at(10, 40),
            },
          ],
        },
      },
      says: [6, 15, 19, 'restMs'],
    },
    {
      name: 'tried again twice, a condition left undecided on the try between has no end anybody dated',
      of: {
        merged: at(10, 42),
        behind: { l1: at(10, 24), m1: at(10, 25), l2: at(10, 32), l3: at(10, 41) } as Record<string, string>,
        land: {
          check: { taskId: 'l3', tasks: { turn: 'l3', merged: 'lm' } },
          tries: [
            {
              taskId: null,
              cause: 'recheck' as const,
              check: { taskId: 'l1', tasks: { turn: 'l1', merged: 'm1' }, laidAt: at(10, 21) },
              recheckedAt: at(10, 30),
            },
            {
              taskId: null,
              cause: 'recheck' as const,
              check: { taskId: 'l2', tasks: { turn: 'l2', merged: 'm2' } },
              recheckedAt: at(10, 40),
            },
          ],
        },
      },
      says: [8, 13, 19, 'restMs'],
    },
    {
      name: 'tried again on a record that dates no laying, the time nobody dated is the rest',
      of: {
        merged: at(10, 42),
        behind: { l1: at(10, 24), m1: at(10, 25) },
        land: { tries: [{ taskId: null, cause: 'recheck' as const, check: { taskId: 'l1', tasks: { turn: 'l1', merged: 'm1' } } }] },
      },
      says: [5, 0, 35, 'restMs'],
    },
  ];
  for (const row of rows) test(row.name, () => assert.deepEqual(said(row.of), row.says));
  for (const [name, of, minutes] of [
    ['a landed run', { merged: at(10, 42) }, 42],
    ['a cancelled run', { more: { cancelledAt: at(10, 50) } }, 50],
  ] as const)
    test(`the time at work of ${name} is its clock's sessions and checks, read where its work stopped`, () => {
      const { landing, views } = read(of);
      const clock = clockAtEndOf(landing, views, LANDING);
      assert.equal(workedMs(clock), minutes * MIN);
      assert.equal(clock.wallMs, minutes * MIN);
      assert.equal(atWork(landing, views, checkWaitsOf(landing, views, LANDING, []).checks).ms, workedMs(clock));
    });
});

describe('the time a run was held is the part of its clock that what the hold waited on names, while it stands and once it is lifted', () => {
  const approvals = [{ step: 'plan', try: 1, at: at(11, 55) }];
  const span = { from: at(11, 20), to: at(11, 50) };
  const nothing = { plan: { taskId: null }, side: { taskId: null }, build: { taskId: null } };
  type Says = [person: number, slot: number, runs: number, cards: number, rest: number, growing: string];
  const shipped = {
    after: undefined,
    slotHeldAt: undefined,
    steps: { ship: { taskId: 's', check: { taskId: 'sl', tasks: { local: 'sl', ci: 'sc' } } } },
  };
  const waiting = { ...shipped, steps: { ship: { taskId: 's', check: { taskId: 'sl', tasks: { local: 'sl' } } } } };
  const rows: { name: string; of: Partial<RepositoryRun>; on?: ReturnType<typeof checking>; says: Says }[] = [
    {
      name: 'held for a run still, while a check waits on its condition: the hold is the wait on the run',
      of: { ...waiting, hold: { at: at(10, 30), until: ['r-9'] } },
      on: checking(at(10, 25)),
      says: [0, 0, 90, 0, 0, 'runsMs'],
    },
    {
      name: "held for a run while a check waited on its condition, which was filed after the lift: the wait but for the hold is the checks'",
      of: { ...shipped, lifted: [{ from: at(10, 30), to: at(11, 30), until: ['r-9'] }] },
      on: checking(at(10, 25), at(11, 40)),
      says: [0, 0, 60, 0, 15, 'restMs'],
    },
    {
      name: 'held for a run no longer, while a check waits on its condition still: its wait grows again',
      of: { ...waiting, lifted: [{ from: at(10, 30), to: at(11, 30), until: ['r-9'] }] },
      on: checking(at(10, 25)),
      says: [0, 0, 60, 0, 0, 'checksMs'],
    },
    {
      name: "held for a run while a check ran: the time it ran is the checks', and the wait on the condition after it the run's",
      of: { ...waiting, hold: { at: at(10, 30), until: ['r-9'] } },
      on: checking(at(10, 50)),
      says: [0, 0, 70, 0, 0, 'runsMs'],
    },
    {
      name: "held until a person lifts it, while a check waits on its condition: the hold is the person's",
      of: { ...waiting, hold: { at: at(10, 30), until: [] } },
      on: checking(at(10, 25)),
      says: [90, 0, 0, 0, 0, 'personMs'],
    },
    {
      name: "held for a run while its step was at its gate: the hold is the run's, the rest of the gate the person's",
      of: { approvals, lifted: [{ ...span, until: ['r-9'] }] },
      says: [20, 13, 40, 0, 5, 'restMs'],
    },
    {
      name: 'held for a run and a card: a wait on the run',
      of: { approvals, lifted: [{ ...span, until: ['r-9'], cards: ['c-1'] }] },
      says: [20, 13, 40, 0, 5, 'restMs'],
    },
    { name: 'held for a card', of: { approvals, lifted: [{ ...span, until: [], cards: ['c-1'] }] }, says: [20, 13, 10, 30, 5, 'restMs'] },
    { name: 'held until a person lifts it', of: { lifted: [{ ...span, until: [] }] }, says: [30, 18, 10, 0, 20, 'restMs'] },
    {
      name: 'held twice, each hold for what it waited on',
      of: {
        lifted: [
          { from: at(11, 10), to: at(11, 20), until: ['r-9'] },
          { ...span, until: [], cards: ['c-1'] },
        ],
      },
      says: [0, 18, 20, 30, 10, 'restMs'],
    },
    { name: 'held for a run still', of: { hold: { at: at(11, 20), until: ['r-9'] } }, says: [0, 18, 50, 0, 10, 'runsMs'] },
    { name: 'held for a card still', of: { hold: { at: at(11, 20), until: [], cards: ['c-1'] } }, says: [0, 18, 10, 40, 10, 'cardsMs'] },
    { name: 'held still, until a person lifts it', of: { hold: { at: at(11, 20), until: [] } }, says: [40, 18, 10, 0, 10, 'personMs'] },
    {
      name: 'held for a run before it started, with its slot not taken',
      of: { steps: nothing, hold: { at: at(10, 30), until: ['r-9'] } },
      says: [0, 20, 100, 0, 0, 'runsMs'],
    },
    {
      name: 'cancelled while held: the hold ends at the cancellation',
      of: { cancelledAt: at(11, 40), hold: { at: at(11, 20), until: ['r-9'] } },
      says: [0, 18, 30, 0, 30, 'restMs'],
    },
    {
      name: 'held by a hold that says no moment: dated by none',
      of: { hold: { at: '', until: ['r-9'] } },
      says: [0, 18, 10, 0, 50, 'restMs'],
    },
  ];
  for (const { name, of, on, says } of rows)
    test(name, () => {
      const { steps, views: seen, filed } = on ?? { steps: STEPS, views: of.steps === undefined ? VIEWS : new Map(), filed: FILED };
      const [r, views] = [run(of), filedViews(seen, filed)];
      const { clock, growing } = clockReadingOf(r, views, steps, [], UNTIL);
      assert.deepEqual([...[clock.personMs, clock.slotMs, clock.runsMs, clock.cardsMs, clock.restMs].map((ms) => ms / MIN), growing], says);
      assert.equal(partsOf(clock), clock.wallMs);
      const worked = atWork(r, views, checkWaitsOf(r, views, steps, []).checks);
      assert.equal(worked.ms + (worked.since === null ? 0 : UNTIL - Date.parse(worked.since)), workedMs(clock));
      const later = UNTIL + 7 * MIN;
      assert.deepEqual(clockNow(clock, growing, UNTIL, later), clockOf(r, views, steps, [], later));
    });
});

describe("`clockReadingOf`'s growing part: laid to a later instant by `clockNow`, a clock is the clock read there", () => {
  const LATER = UNTIL + 7 * MIN;
  const rows = [
    { name: 'a session at work', growing: 'sessionsMs', read: () => ({ ...approved(ran(at(11, 42), null)), waiting: [] as string[] }) },
    {
      name: 'a check running',
      growing: 'checksMs',
      read: () => ({ run: run(), views: new Map([...VIEWS, ['pc', ran(at(10, 41), null)]]), waiting: [] as string[] }),
    },
    { name: 'a wait on a person', growing: 'personMs', read: () => ({ run: run(), views: VIEWS, waiting: ['plan'] }) },
    { name: 'a task waiting for a slot', growing: 'slotMs', read: () => ({ ...approved(QUEUED), waiting: [] as string[] }) },
    {
      name: 'a wait on the runs it was started after',
      growing: 'runsMs',
      read: () => ({ run: unfiled(), views: new Map<string, TaskClock>(), waiting: [] as string[] }),
    },
    { name: 'nothing open', growing: 'restMs', read: () => ({ run: run(), views: VIEWS, waiting: [] as string[] }) },
  ] as const;
  for (const row of rows)
    test(`${row.name}: ${row.growing} grows, and the clock laid to a later instant is the clock read there`, () => {
      const { run: r, views, waiting } = row.read();
      const filed = filedViews(views, FILED);
      const now = clockReadingOf(r, filed, STEPS, waiting, UNTIL);
      assert.equal(now.growing, row.growing);
      assert.deepEqual(clockNow(now.clock, now.growing, UNTIL, LATER), clockOf(r, filed, STEPS, waiting, LATER));
    });
});
