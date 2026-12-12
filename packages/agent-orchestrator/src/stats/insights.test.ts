/**
 * The Insights of the overview, through `statsViewOf` over hand-built facts: each rule's wiring, its figures and names, the cap of three
 * and the order. Whether a signal is an Insight, and of what kind and action, is proved by `contracts/stats-insight.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { statsViewOf } from './views.ts';
import type { RunFact, TryFact } from './stats.ts';

const NOW = new Date('2026-12-12T08:00:00.000Z');
const RANGE = { from: '2026-12-06', to: '2026-12-12' } as const;
const HOUR = 3_600_000;

/** A try that ended on `day`, with what `more` says. */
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

/** A run that finished on `day`, taking `wallMs`. */
const runOn = (day: string, id: string, wallMs: number) =>
  ({
    run: id,
    factory: 'f',
    workflow: 'flow',
    repo: null,
    day,
    steps: ['work'],
    agents: ['doer'],
    rounds: [],
    merged: true,
    costUsd: 2,
    wallMs,
  }) satisfies RunFact;

/** The Insights the overview answers over the facts. */
function insightsOver(tries: TryFact[], runs: RunFact[] = [], marks: readonly unknown[] = []) {
  const answer = statsViewOf({ tries, runs, frozen: [], marks } as never, { view: 'overview', ...RANGE }, NOW);
  assert.equal(answer?.view, 'overview');
  return answer?.view === 'overview' ? answer.insights : [];
}

/** `n` tries of `doer` over the range, each on its own run and refused `calls` calls. */
const rangeTries = (n: number, calls: string[]) =>
  Array.from({ length: n }, (_, i) => tryOn(`2026-12-${String(7 + i).padStart(2, '0')}`, { run: `in-${i}`, denied: calls }));

describe('the Insights of the overview', () => {
  test('an agent refused far more calls a try than before is one of access, to review', () => {
    const tries = [...rangeTries(5, ['Tool(x)', 'Tool(x)', 'Tool(x)']), tryOn('2026-12-01', { denied: ['Tool(x)'] }), tryOn('2026-12-02')];
    const found = insightsOver(tries).filter((i) => i.rule === 'agent-blocked-more');
    assert.equal(found.length, 1);
    assert.deepEqual([found[0]?.kind, found[0]?.action, found[0]?.agent], ['access', 'review-access', 'doer']);
    assert.match(found[0]?.finding ?? '', /3/);
    assert.match(found[0]?.finding ?? '', /0\.5/);
    assert.match(found[0]?.detail ?? '', /Tool\(x\)/);
  });

  test('an agent with no window before is no Insight', () => {
    const found = insightsOver(rangeTries(5, ['Tool(x)', 'Tool(x)', 'Tool(x)'])).filter((i) => i.rule === 'agent-blocked-more');
    assert.equal(found.length, 0);
  });

  test('runs taking much longer than before are one of speed, to see', () => {
    const runs = [
      ...['07', '08', '09'].map((d) => runOn(`2026-12-${d}`, `n-${d}`, 3 * HOUR)),
      ...['01', '02', '03'].map((d) => runOn(`2026-12-${d}`, `o-${d}`, HOUR)),
    ];
    const found = insightsOver([], runs).filter((i) => i.rule === 'runs-slower');
    assert.equal(found.length, 1);
    assert.deepEqual(
      [found[0]?.kind, found[0]?.action, found[0]?.agent, found[0]?.step, found[0]?.call],
      ['speed', 'see-runs', null, null, null],
    );
    assert.match(found[0]?.finding ?? '', /3h/);
    assert.match(found[0]?.finding ?? '', /1h/);
  });

  test('a step whose checks refuse most tries is one of quality, to see', () => {
    const tries = [
      ...Array.from({ length: 4 }, (_, i) =>
        tryOn('2026-12-08', { run: `c-${i}`, check: 'refused', checks: [{ name: 'gate', ms: 1, verdict: 'refused' }] as never }),
      ),
      ...Array.from({ length: 2 }, (_, i) => tryOn('2026-12-08', { run: `p-${i}`, check: 'passed' })),
    ];
    const found = insightsOver(tries).filter((i) => i.rule === 'checks-fail');
    assert.equal(found.length, 1);
    assert.deepEqual([found[0]?.kind, found[0]?.action, found[0]?.step], ['quality', 'see-checks', 'work']);
    assert.match(found[0]?.detail ?? '', /gate/);
  });

  test('a call refused often is allowed where it names what it ran, and reviewed where it is bare', () => {
    const many = (call: string) => Array.from({ length: 3 }, (_, i) => tryOn('2026-12-08', { run: `k-${i}`, denied: Array(7).fill(call) }));
    const narrow = insightsOver(many('Tool(x)')).filter((i) => i.rule === 'call-blocked-often');
    assert.deepEqual([narrow[0]?.action, narrow[0]?.call, narrow[0]?.step], ['allow', 'Tool(x)', 'work']);
    const bare = insightsOver(many('Tool')).filter((i) => i.rule === 'call-blocked-often');
    assert.equal(bare[0]?.action, 'review-access');
  });

  test('at most three Insights of a rule are kept, the most refused first, and rules come in order', () => {
    const tries = ['a', 'b', 'c', 'd', 'e'].flatMap((step, s) =>
      Array.from({ length: 3 }, (_, i) => tryOn('2026-12-08', { step, run: `${step}-${i}`, denied: Array(7 + s).fill('Tool(x)') })),
    );
    const found = insightsOver(tries);
    const calls = found.filter((i) => i.rule === 'call-blocked-often');
    assert.deepEqual(
      calls.map((i) => i.step),
      ['e', 'd', 'c'],
    );
    assert.ok(found.length <= 10);
    const order = ['agent-blocked-more', 'runs-slower', 'checks-fail', 'call-blocked-often'];
    const at = found.map((i) => order.indexOf(i.rule));
    assert.deepEqual(
      at,
      [...at].sort((a, b) => a - b),
    );
  });
});
