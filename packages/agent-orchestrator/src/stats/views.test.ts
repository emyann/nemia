/**
 * The views of the stats (`statsViewOf`, `views.ts`) over hand-built facts: each answers only what its tab draws, against the same number
 * of days just before its range, and a figure of a window that counted nothing is null, never 0. What the window decides is proved by its
 * contract (`contracts/stats-window.contract.ts`); these show it wired into each view.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { healthOf } from '../series/series.ts';
import { statsViewOf } from './views.ts';
import type { Facts, RunFact, StatsQuery, TryFact } from './stats.ts';

const NOW = new Date('2026-12-12T08:00:00.000Z');
const RANGE = { from: '2026-12-06', to: '2026-12-12' } as const;

/** A try that ended on `day`, of `step` and `agent`, with what `more` says. */
const tryOn = (day: string, more: Partial<TryFact> = {}) =>
  ({
    run: `r-${day}`,
    factory: 'f',
    workflow: 'flow',
    repo: null,
    day,
    step: 'work',
    try: 1,
    agent: 'doer',
    ranMs: 1000,
    checkMs: 500,
    costUsd: 1,
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    uncachedTokens: null,
    toolCalls: null,
    check: 'passed',
    gateWaitMs: null,
    denied: [],
    deniedCommands: [],
    offered: null,
    listingBudget: null,
    skills: null,
    due: null,
    rules: null,
    tallies: [],
    ...more,
  }) satisfies TryFact;

/** A run that finished on `day`. */
const runOn = (day: string) =>
  ({
    run: `r-${day}`,
    factory: 'f',
    workflow: 'flow',
    repo: null,
    day,
    steps: ['work'],
    agents: ['doer'],
    rounds: [],
    merged: true,
    costUsd: 2,
    clock: { wallMs: 10, sessionsMs: 6, checksMs: 2, personMs: 1, slotMs: 0, runsMs: 0, cardsMs: 0, restMs: 1 },
  }) satisfies RunFact;

/** The query of a view worked out from the runs: every one but the idle time. */
type RunsQuery = Parameters<typeof statsViewOf>[1];

const viewOf = (facts: Partial<Facts>, view: RunsQuery['view'], query: Omit<RunsQuery, 'view'> = {}) =>
  statsViewOf({ tries: [], runs: [], frozen: [], ...facts }, { view, ...RANGE, ...query }, NOW);

/** Each field a view of a tab answers that the whole read keeps for itself. */
const TALLY_KEYS = ['tallies', 'talliesLeft', 'groups', 'all'];

describe('the views of the stats, each over the range and the same number of days before it', () => {
  test('the overview counts the range and the seven days before it apart, and its days span both', () => {
    const answer = viewOf(
      { tries: [tryOn('2026-12-07'), tryOn('2026-12-01'), tryOn('2026-12-02')], runs: [runOn('2026-12-07'), runOn('2026-12-01')] },
      'overview',
    );
    assert.equal(answer?.view, 'overview');
    if (answer?.view !== 'overview') return;
    assert.deepEqual(answer.before, { from: '2026-11-29', to: '2026-12-05' });
    assert.deepEqual([answer.range.tries, answer.range.runs], [1, 1]);
    assert.deepEqual([answer.previous?.tries, answer.previous?.runs], [2, 1]);
    assert.deepEqual([answer.days[0]?.day, answer.days.at(-1)?.day], ['2026-11-29', '2026-12-12']);
  });

  test('a window before that counted nothing leaves every figure null, in each view that compares', () => {
    const tries = [tryOn('2026-12-07', { skills: ['s'], offered: [{ skill: 's', listed: 3, perTurn: 1 }] })];
    const overview = viewOf({ tries, runs: [runOn('2026-12-07')] }, 'overview');
    assert.equal(overview?.view === 'overview' ? overview.previous : 'wrong view', null);
    const steps = viewOf({ tries }, 'steps');
    assert.deepEqual(steps?.view === 'steps' ? steps.steps.map((s) => s.before) : 'wrong view', [null]);
    const agents = viewOf({ tries }, 'agents');
    assert.deepEqual(agents?.view === 'agents' ? agents.agents.map((s) => s.before) : 'wrong view', [null]);
    const skills = viewOf({ tries }, 'skills');
    assert.deepEqual(skills?.view === 'skills' ? skills.skills.map((s) => s.before) : 'wrong view', [null]);
    const checks = viewOf({ tries }, 'checks');
    assert.deepEqual(checks?.view === 'checks' ? checks.checks.map((s) => s.before) : 'wrong view', [null]);
  });

  test('a row new to the range has no before, though other rows counted in the window before', () => {
    const tries = [tryOn('2026-12-07'), tryOn('2026-12-07', { step: 'fresh' }), tryOn('2026-12-02')];
    const answer = viewOf({ tries }, 'steps');
    if (answer?.view !== 'steps') throw new Error('not the steps view');
    assert.deepEqual(
      answer.steps.map((s) => [s.step, s.before === null]),
      [
        ['work', false],
        ['fresh', true],
      ],
    );
  });

  test('the whole read says no tile before where the days before counted nothing', () => {
    const answer = viewOf({ tries: [tryOn('2026-12-07')] }, 'all');
    assert.equal(answer?.view === 'all' ? answer.all.tiles.before : 'wrong view', null);
  });

  test('a window before that counted something gives a row its figures', () => {
    const answer = viewOf({ tries: [tryOn('2026-12-07'), tryOn('2026-12-02', { costUsd: 4 })] }, 'steps');
    assert.deepEqual(answer?.view === 'steps' ? answer.steps[0]?.before?.costUsd : 'wrong view', 4);
  });

  test('one skill offered in two steps is one row, summing both, with its rules', () => {
    const offered = [{ skill: 'review', listed: 10, perTurn: 2 }];
    const tries = [
      tryOn('2026-12-07', {
        step: 'a',
        offered,
        skills: ['review'],
        rules: [{ skill: 'review', rule: 'r1', says: 'be kind', broken: false }],
      }),
      tryOn('2026-12-08', { step: 'b', offered, skills: [], rules: [{ skill: 'review', rule: 'r1', says: 'be kind', broken: true }] }),
    ];
    const answer = viewOf({ tries }, 'skills');
    if (answer?.view !== 'skills') throw new Error('not the skills view');
    assert.equal(answer.skills.length, 1);
    const [row] = answer.skills;
    assert.deepEqual([row?.offered, row?.loaded, row?.loads, row?.loadRate, row?.steps], [2, 1, 1, 0.5, ['a', 'b']]);
    assert.deepEqual(row?.rules, [{ rule: 'r1', says: 'be kind', kept: 1, broken: 1 }]);
  });

  test('the agents view keeps each call refused with its commands, five calls at most', () => {
    const calls = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
    const answer = viewOf(
      { tries: [tryOn('2026-12-07', { denied: calls, deniedCommands: [{ call: 'c1', command: 'git push' }] })] },
      'agents',
    );
    if (answer?.view !== 'agents') throw new Error('not the agents view');
    const [row] = answer.agents;
    assert.equal(row?.denials.length, 5);
    assert.deepEqual(row?.denials[0]?.commands, [{ command: 'git push', count: 1, runs: 1 }]);
  });

  test('the checks view has a row per named check and one for the step as a whole', () => {
    const tries = [
      tryOn('2026-12-07', {
        check: 'refused',
        checks: [
          { name: 'lint', ms: 10, verdict: 'passed' },
          { name: 'test', ms: 20, verdict: 'refused' },
        ],
      }),
    ];
    const answer = viewOf({ tries }, 'checks');
    if (answer?.view !== 'checks') throw new Error('not the checks view');
    assert.deepEqual(
      answer.checks.map((c) => [c.check, c.count, c.refused]),
      [
        ['lint', 1, 0],
        ['test', 1, 1],
        [null, 1, 1],
      ],
    );
  });

  test('the steps view has its memory where a try ran a session of its own, and null where none did', () => {
    const withMemory = tryOn('2026-12-07', { memory: { peakBytes: 100, inUsePeakBytes: 80, askedBytes: 50 } });
    const without = tryOn('2026-12-07', { step: 'other' });
    const answer = viewOf({ tries: [withMemory, without] }, 'steps');
    if (answer?.view !== 'steps') throw new Error('not the steps view');
    assert.deepEqual(
      answer.steps.map((s) => [s.step, s.memory?.aboveAsked ?? null]),
      [
        ['work', 1],
        ['other', null],
      ],
    );
  });

  test('no view of a tab carries tallies, and the headline holds the total and the range marks alone', () => {
    for (const view of ['headline', 'overview', 'steps', 'agents', 'skills', 'checks'] as const) {
      const answer = viewOf({ tries: [tryOn('2026-12-07')] }, view);
      for (const key of TALLY_KEYS) assert.equal(key in (answer ?? {}), false, `${view} has ${key}`);
    }
    const headline = viewOf({ tries: [tryOn('2026-12-07')] }, 'headline');
    assert.equal(headline?.view === 'headline' ? headline.total.spentUsd : 'wrong view', 1);
  });

  test('the factories view has a row per factory against its window before, most spent first, and the machine', () => {
    const health = { ...healthOf([]), queued: 3, waitMs: 90_000 };
    const run = (day: string, factory: string) => ({ ...runOn(day), run: `${factory}-${day}`, factory });
    const facts = {
      tries: [
        tryOn('2026-12-07', { run: 'a-1', factory: 'a', costUsd: 1 }),
        tryOn('2026-12-08', { run: 'b-1', factory: 'b', costUsd: 5 }),
        tryOn('2026-12-09', { run: 'c-1', factory: 'c', costUsd: null }),
        tryOn('2026-12-01', { run: 'a-0', factory: 'a', costUsd: 2 }),
      ],
      runs: [run('2026-12-07', 'a'), run('2026-12-08', 'b'), run('2026-12-09', 'c'), run('2026-12-01', 'a')],
      frozen: [],
    } satisfies Facts;
    const answer = statsViewOf(facts, { view: 'factories', ...RANGE }, NOW, [], () => health);
    if (answer?.view !== 'factories') throw new Error('not the factories view');
    assert.deepEqual(
      answer.factories.map((f) => [f.factory, f.range.runs, f.range.spentUsd, f.before?.runs ?? null]),
      [
        ['b', 1, 5, null],
        ['a', 1, 1, 1],
        ['c', 1, null, null],
      ],
    );
    assert.equal(answer.range.runs, 3);
    assert.equal(answer.previous?.runs, 1);
    assert.equal(answer.machine.queued, 3);
    for (const key of [...TALLY_KEYS, 'steps', 'agents']) assert.equal(key in answer, false, `has ${key}`);
  });

  test('the steps view and the whole read answer the long-lived sessions that ended in the range, a label or a step asked none, and no other view any', () => {
    const attempt = (day: string, name: string) =>
      ({ kind: 'program', name, factory: 'f', day, askedBytes: 100, peakBytes: 90, inUsePeakBytes: 50 }) as const;
    const facts = {
      tries: [tryOn('2026-12-07')],
      sessions: [
        attempt('2026-12-05', 'before'),
        attempt('2026-12-06', 'first'),
        attempt('2026-12-12', 'last'),
        attempt('2026-12-13', 'after'),
      ],
    };
    const namesOf = (view: RunsQuery['view'], query: Omit<RunsQuery, 'view'> = {}) => {
      const answer = viewOf(facts, view, query);
      return answer !== undefined && 'sessions' in answer ? answer.sessions.map((s) => s.name) : undefined;
    };
    assert.deepEqual(
      [namesOf('steps'), namesOf('all')],
      [
        ['first', 'last'],
        ['first', 'last'],
      ],
    );
    for (const query of [
      { factory: 'other' },
      { step: 'work' },
      { selectors: [[{ key: 'a', op: '=', value: 'b' }]] } as unknown as StatsQuery,
    ])
      assert.deepEqual(namesOf('steps', query), []);
    for (const view of ['headline', 'overview', 'factories', 'agents', 'skills', 'checks'] as const) assert.equal(namesOf(view), undefined);
  });

  test('the whole read is the default view, and keeps its tallies', () => {
    const answer = viewOf({ tries: [tryOn('2026-12-07')] }, undefined);
    assert.equal(answer?.view, 'all');
    assert.equal(answer !== undefined && 'tallies' in answer.all, true);
  });
});
