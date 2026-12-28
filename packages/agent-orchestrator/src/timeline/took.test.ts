/**
 * What a run took, off the engine's views of its tasks, as tables: its time at work, the union of the intervals its tasks ran in
 * (`atWork`, `unionMs`, `ranMs`), the tokens its sessions used, with their words (`runTokens`), and the one rule of a gate's wait
 * (`gateWaitOf`, `tryEndOf`), which `nemia stats`, the tick's metric and the run's `gate` row all read — K17's one table of it; the
 * three agreeing on one run is the end-to-end check of `test/measured-run.test.ts`. Pure: no disk, no engine.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RepositoryRun } from '../record/record.ts';
import type { Consumed } from '../usage/usage.ts';
import type { StepSpec } from '../step/step.ts';
import { timeline, type AttemptClock, type TaskClock } from './timeline.ts';
import { atWork, checksMsOf, conditionWaitsOf, gateWaitOf, ranMs, runTokens, tryEndOf, unionMs } from './took.ts';
import { filedViews } from '../../test/filed.ts';

const run = (steps: RepositoryRun['steps']) =>
  ({
    id: 'r-1',
    repo: '/repo',
    workspace: '/wt',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'add a flag',
    workflowDir: '/wf',
    createdAt: '2026-01-01T00:00:00Z',
    steps,
  }) satisfies RepositoryRun;

/** An instant `h` hours and `m` minutes into the fixtures' day. */
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 4, h, m)).toISOString();

/** An attempt spawned at `from` and ended at `to` (null: still running), in `turn`, with `usage` on it. */
const attempt = (from: string, to: string | null, more: Partial<AttemptClock> = {}) =>
  ({
    startedAt: from,
    spawnedAt: from,
    endedAt: to,
    reason: to ? 'harness' : null,
    usage: null,
    ...more,
  }) satisfies AttemptClock;

/** A task's view: its attempts, settled as `settled` says, and what the attempt in flight has used so far. */
const task = (attempts: AttemptClock[], settled: 'succeeded' | 'failed' | 'stopped' | null = 'succeeded', more: Partial<TaskClock> = {}) =>
  ({
    state: { brief: 'filed', settled, attempts },
    ...more,
  }) satisfies TaskClock;

const MIN = 60_000;

const used = (input: number, output: number, read?: number, write?: number) =>
  ({
    inputTokens: input,
    outputTokens: output,
    ...(read !== undefined ? { cacheReadTokens: read, cacheWriteTokens: write!, uncachedTokens: input - read - write! } : {}),
  }) satisfies Consumed;

const ASK = { name: 'ask', gate: true, after: [] } as unknown as StepSpec;

/** A run of one gated step held open on task `T`: it signed off blocked, a person answered, and its second try is that answer's turn. */
const answered = (approved: { try: number; at: string }) =>
  ({
    ...run({ ask: { taskId: 'T', tries: [{ taskId: 'T', cause: 'continue' }] } }),
    approvals: [{ step: 'ask', ...approved }],
  }) satisfies RepositoryRun;

/** The held session: a first turn that ended at 10:05, and the answer's turn from 10:11 to `end`, signed and waiting on a person. */
const held = (end: string | null = at(10, 20)) =>
  task(
    [attempt(at(10), at(10, 5), { turn: 0, ended: 'succeeded' }), attempt(at(10, 11), end, { turn: 1, ended: end ? 'succeeded' : null })],
    null,
    end ? { phase: 'input-required' } : {},
  ) satisfies TaskClock;

describe("`atWork`, `unionMs` and `ranMs`: a run's time at work is the union of the intervals its tasks ran in, a wait counting for nothing", () => {
  test('two steps side by side count once: the union of their intervals, not their sum', () => {
    const r = run({ a: { taskId: 'a' }, b: { taskId: 'b' } });
    const views = new Map([
      ['a', task([attempt(at(10), at(10, 30))])],
      ['b', task([attempt(at(10, 10), at(10, 40))])],
    ]);
    assert.deepEqual(atWork(r, views), { ms: 40 * MIN, since: null, endedAt: at(10, 40) });
  });
  test('a wait at a gate counts for nothing: the session, its check, and the next step after the gate', () => {
    const r = run({ plan: { taskId: 'p', check: { taskId: 'pc' } }, build: { taskId: 'b' } });
    const views = new Map([
      ['p', task([attempt(at(10), at(10, 20))])],
      ['pc', task([attempt(at(10, 20), at(10, 22))])],
      ['b', task([attempt(at(13), at(13, 10))])],
    ]);
    assert.deepEqual(atWork(r, views), { ms: 32 * MIN, since: null, endedAt: at(13, 10) });
  });
  test('a task held open counts turn by turn: between the turn that signed and the next, a person was deciding', () => {
    const r = run({ chat: { taskId: 'c' } });
    const turns = [
      attempt(at(10), at(10, 20), { turn: 0, ended: 'succeeded' }),
      attempt(at(12), at(12, 5), { turn: 1, ended: 'succeeded' }),
    ];
    assert.equal(atWork(r, new Map([['c', task(turns)]])).ms, 25 * MIN);
  });
  test('while a task runs, `since` is when it started and `ms` what ran before it; an interval that ran past `since` is cut there', () => {
    const r = run({ a: { taskId: 'a' }, b: { taskId: 'b' } });
    const ended = task([attempt(at(10), at(10, 20))]);
    const running = task([attempt(at(10, 30), null)], null);
    assert.deepEqual(
      atWork(
        r,
        new Map([
          ['a', ended],
          ['b', running],
        ]),
      ),
      { ms: 20 * MIN, since: at(10, 30), endedAt: null },
    );
    const across = task([attempt(at(10), at(10, 40))]);
    assert.deepEqual(
      atWork(
        r,
        new Map([
          ['a', across],
          ['b', running],
        ]),
      ),
      { ms: 30 * MIN, since: at(10, 30), endedAt: null },
    );
  });
  test('an attempt that never started, a task the engine has no record of, and another run’s task add nothing; a task held open and signed has ended', () => {
    const r = run({ a: { taskId: 'a' }, b: { taskId: 'b' }, gone: { taskId: 'x' } });
    const views = new Map([
      ['a', task([attempt(at(9), at(9, 1), { reason: 'unstartable' }), attempt(at(10), at(10, 10))])],
      [
        'b',
        task([attempt(at(10, 10), at(10, 15), { ended: 'succeeded' })], null, {
          phase: 'input-required',
        }),
      ],
      ['other', task([attempt(at(8), at(18))])],
    ]);
    assert.deepEqual(atWork(r, views), { ms: 15 * MIN, since: null, endedAt: at(10, 15) });
  });
  test('`unionMs` counts an overlap once and a span inside another not at all; `ranMs` is one task turn by turn, a turn still running left out', () => {
    assert.equal(
      unionMs([
        { from: 30, to: 40 },
        { from: 0, to: 10 },
        { from: 5, to: 15 },
        { from: 32, to: 35 },
      ]),
      25,
    );
    assert.equal(unionMs([]), 0);
    const turns = [attempt(at(10), at(10, 20), { turn: 0, ended: 'succeeded' }), attempt(at(12), null, { turn: 1 })];
    assert.equal(ranMs(task(turns, null)), 20 * MIN, 'the second turn still runs');
    assert.equal(ranMs(task([attempt(at(9), at(9, 1), { reason: 'unstartable' })])), 0, 'an attempt that never started');
  });
  test("a check's wait on its condition is time at work: ended, it joins the union; open, `since` is when it began", () => {
    const r = run({ a: { taskId: 'a' } });
    const views = new Map([['a', task([attempt(at(10), at(10, 20))])]]);
    const [from, to] = [Date.parse(at(10, 15)), Date.parse(at(10, 45))];
    assert.deepEqual(atWork(r, views, [{ from, to }]), { ms: 45 * MIN, since: null, endedAt: at(10, 45) });
    assert.deepEqual(atWork(r, views, [{ from, to: null }]), { ms: 15 * MIN, since: at(10, 15), endedAt: null });
  });
  test('nothing ran: no time at work, and no end', () => {
    assert.deepEqual(atWork(run({ a: { taskId: null } }), new Map()), { ms: 0, since: null, endedAt: null });
  });
});

describe("`runTokens`: the tokens a run's sessions used, every try's, each session once, and none measured no figure", () => {
  test('a run’s tokens are every session’s of every try, once — a recheck’s try shares its session, and a check measures nothing', () => {
    const r = run({
      plan: { taskId: 'p2', check: { taskId: 'pc2' }, tries: [{ taskId: 'p1', check: { taskId: 'pc1' }, cause: 'retries' }] },
      build: { taskId: 'b1', tries: [{ taskId: 'b1', check: { taskId: 'bc1' }, cause: 'recheck' }] },
    });
    const views = new Map([
      ['p1', task([attempt(at(10), at(10, 5), { usage: used(1_000_000, 10_000, 900_000, 80_000) })])],
      ['pc1', task([attempt(at(10, 5), at(10, 6), { usage: used(5, 5, 0, 0) })])],
      ['p2', task([attempt(at(10, 6), at(10, 9), { usage: used(2_000_000, 20_000, 1_900_000, 50_000) })])],
      ['b1', task([attempt(at(11), at(11, 9), { usage: used(3_000_000, 30_000, 2_800_000, 150_000) })])],
    ]);
    const tokens = runTokens(r, views)!;
    assert.deepEqual(
      [tokens.total, tokens.input, tokens.output, tokens.cacheRead, tokens.cacheWrite, tokens.uncached],
      [6_060_000, 6_000_000, 60_000, 5_600_000, 280_000, 120_000],
    );
    assert.equal(tokens.cacheRead! + tokens.cacheWrite! + tokens.uncached!, tokens.input, 'the split adds up to the input');
    assert.deepEqual([tokens.measured, tokens.unmeasured, tokens.said], [3, 0, '6.06M tokens']);
    assert.equal(tokens.split, '5.6M read from the cache · 280k written to it · 120k uncached · 60k out');
  });
  test('REFUSED: a session that measured nothing marks the total as the least it was, a part one session lacks is left out, and none measured is no figure', () => {
    const r = run({ a: { taskId: 'a' }, b: { taskId: 'b' }, c: { taskId: 'c' }, d: { taskId: 'd' } });
    const views = new Map([
      ['a', task([attempt(at(10), at(10, 5), { usage: used(1_000_000, 10_000, 900_000, 80_000) })])],
      ['b', task([attempt(at(10), at(10, 5), { usage: used(500_000, 6_000) })])],
      ['c', task([attempt(at(10), at(10, 5))])],
      ['d', task([], null)],
    ]);
    const tokens = runTokens(r, views)!;
    assert.deepEqual([tokens.total, tokens.cacheRead, tokens.measured, tokens.unmeasured], [1_516_000, null, 2, 1]);
    assert.equal(tokens.said, '≥1.52M tokens');
    assert.equal(tokens.split, '1.5M in · 16k out; 1 session measured nothing');
    assert.equal(runTokens(run({ c: { taskId: 'c' }, d: { taskId: 'd' } }), views), null);
  });
  test("a command node's task ran no session: it is in neither count, and the total is exact", () => {
    const r = run({ a: { taskId: 'a' }, b: { taskId: 'b' } });
    const command = task([attempt(at(10), at(10, 1))]);
    const views = new Map([
      ['a', task([attempt(at(10), at(10, 5), { usage: used(1_000_000, 10_000) })])],
      ['b', { ...command, state: { ...command.state, harness: 'command' } }],
    ]);
    const tokens = runTokens(r, views)!;
    assert.deepEqual([tokens.measured, tokens.unmeasured, tokens.said], [1, 0, '1.01M tokens']);
  });
  test('the attempt in flight counts what it has used so far, off the view', () => {
    const r = run({ a: { taskId: 'a' } });
    const live = task([attempt(at(10), null)], null, { usage: used(2_000_000, 1_000) });
    assert.equal(runTokens(r, new Map([['a', live]]))!.total, 2_001_000);
  });
});

describe("`gateWaitOf` and `tryEndOf`: a gate waited from its try's end — an answered try's from its turn's end — to its approval", () => {
  test("a gate approved on a try that answered an earlier try's session waited from the end of that answer's turn", () => {
    const r = answered({ try: 2, at: at(10, 29) });
    const tl = timeline(r, new Map([['T', held()]]), []);
    const [one, two] = tl.steps.ask;
    assert.equal(two.session, null, 'the answered try has no session of its own');
    assert.equal(tryEndOf(two), at(10, 20));
    assert.equal(gateWaitOf(r, tl, ASK, two), 9 * MIN);
    assert.equal(gateWaitOf(r, tl, ASK, one), null, 'the approval names try 2');
  });
  test("the opposite order: an approval that names the try owning the session waits from the session's end, as it did", () => {
    const r = answered({ try: 1, at: at(10, 29) });
    const tl = timeline(r, new Map([['T', held()]]), []);
    const [one, two] = tl.steps.ask;
    assert.equal(tryEndOf(one), one.session!.endedAt);
    assert.equal(gateWaitOf(r, tl, ASK, one), 9 * MIN);
    assert.equal(gateWaitOf(r, tl, ASK, two), null);
  });
  test("REFUSED: a recheck's try waits from its check's end, and an answered try whose turn has not ended has no wait", () => {
    const rechecked = {
      ...run({ ask: { taskId: 'T', check: { taskId: 'c2' }, tries: [{ taskId: 'T', check: { taskId: 'c1' }, cause: 'recheck' }] } }),
      approvals: [{ step: 'ask', try: 2, at: at(11) }],
    } as RepositoryRun;
    const views = new Map([
      ['T', task([attempt(at(10), at(10, 5))])],
      ['c1', task([attempt(at(10, 5), at(10, 10))], 'failed')],
      ['c2', task([attempt(at(10, 40), at(10, 45))])],
    ]);
    const tl = timeline(rechecked, views, []);
    assert.equal(tl.steps.ask[1].turn, undefined, 'a recheck ran no turn');
    assert.equal(gateWaitOf(rechecked, tl, ASK, tl.steps.ask[1]), 15 * MIN);
    const running = answered({ try: 2, at: at(10, 29) });
    const during = timeline(running, new Map([['T', held(null)]]), []);
    assert.equal(tryEndOf(during.steps.ask[1]), null);
    assert.equal(gateWaitOf(running, during, ASK, during.steps.ask[1]), null, 'not a wait from the first turn, which ended earlier');
  });
});

describe("`conditionWaitsOf` and `checksMsOf`: a check on a condition runs nothing while it waits, and its wait is the checks' time", () => {
  const SHIP = {
    name: 'ship',
    kind: 'step',
    after: [],
    body: '',
    checks: [
      { name: 'local', run: 'npm test', after: [] },
      { name: 'ci', condition: 'ci', after: ['local'] },
    ],
  } as unknown as StepSpec;
  const done = (from: string, to: string, settled: 'succeeded' | 'failed' = 'succeeded') =>
    ({ state: { brief: 'x', settled, attempts: [attempt(from, to)] } }) satisfies TaskClock;
  const laid = (local: string, ci: string) => ({ taskId: local, tasks: { local, ci } });
  const read = (steps: RepositoryRun['steps'], tasks: Record<string, [string, TaskClock]>) => {
    const r = run(steps);
    const views = filedViews(
      new Map(Object.entries(tasks).map(([id, [, view]]) => [id, view])),
      new Map(Object.entries(tasks).map(([id, [filed]]) => [id, filed])),
    );
    return { r, views, tl: timeline(r, views, [SHIP]) };
  };
  const passed = (views: ReadonlyMap<string, TaskClock>) => (id: string) => views.get(id)?.state.settled === 'succeeded';
  const ONE = { ship: { taskId: 's', check: laid('sl', 'sc') } } satisfies RepositoryRun['steps'];
  const SESSION: Record<string, [string, TaskClock]> = {
    s: [at(10), done(at(10), at(10, 20))],
    sl: [at(10, 20), done(at(10, 21), at(10, 25))],
  };
  const rows = [
    {
      name: 'a condition decided waited from the end of the checks it comes after to the filing of its task',
      steps: ONE,
      tasks: { ...SESSION, sc: [at(11, 5), done(at(11, 5), at(11, 5))] },
      open: true,
      waits: [{ step: 'ship', try: 1, name: 'ci', from: Date.parse(at(10, 25)), to: Date.parse(at(11, 5)) }],
      checksMs: [44 * 60_000],
    },
    {
      name: 'a condition not decided on the try the step is on still waits, and no time of it is counted until it is',
      steps: ONE,
      tasks: SESSION,
      open: true,
      waits: [{ step: 'ship', try: 1, name: 'ci', from: Date.parse(at(10, 25)), to: null }],
      checksMs: [4 * 60_000],
    },
    {
      name: 'read with no word of what passed, only the waits that ended are read',
      steps: ONE,
      tasks: SESSION,
      open: false,
      waits: [],
      checksMs: [4 * 60_000],
    },
    {
      name: 'a check it comes after that failed: the condition is never waited on',
      steps: ONE,
      tasks: { ...SESSION, sl: [at(10, 20), done(at(10, 21), at(10, 25), 'failed')] },
      open: true,
      waits: [],
      checksMs: [4 * 60_000],
    },
    {
      name: 'a try left behind undecided waited a time nobody dated; the next waits from its own checks, never before the try behind ended',
      steps: {
        ship: { taskId: 's', check: laid('sl2', 'sc2'), tries: [{ taskId: 's', check: laid('sl', 'sc'), cause: 'recheck' }] },
      } as unknown as RepositoryRun['steps'],
      tasks: { ...SESSION, sl2: [at(11), done(at(11), at(11, 4))], sc2: [at(11, 30), done(at(11, 30), at(11, 30))] },
      open: true,
      waits: [{ step: 'ship', try: 2, name: 'ci', from: Date.parse(at(11, 4)), to: Date.parse(at(11, 30)) }],
      checksMs: [4 * 60_000, 30 * 60_000],
    },
  ] as const;
  for (const row of rows)
    test(row.name, () => {
      const { r, views, tl } = read(row.steps, row.tasks as Record<string, [string, TaskClock]>);
      const waits = conditionWaitsOf(r, tl, [SHIP], row.open ? passed(views) : undefined);
      assert.deepEqual(waits, row.waits);
      assert.deepEqual(
        (tl.steps.ship ?? []).map((t) => checksMsOf(t, waits, 'ship')),
        row.checksMs,
      );
    });
});
