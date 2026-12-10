/**
 * A run's stats record (`run-stats.ts`): its facts come back from it as they went in, the keys of a record are pinned beside
 * `RUN_STATS_VERSION` so a fact that grows a field cannot be answered stale, and a text that is no record of this code reads as none.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { factsOfRecord, formerFactsStamp, recordOf, RUN_STATS_VERSION, unmergedOf, unreadableOf, type RunStatsFacts } from './run-stats.ts';
import { formerIn, recordIn } from './run-stats.store.ts';
import type { RunFact, TryFact } from './stats.ts';
import type { RunFrozen } from './marks.ts';

const keys = { factory: 'acme', workflow: 'dev', repo: '/repos/home' };

/** A try with every field of a fact set. */
const tryFact = {
  run: 'r-1',
  ...keys,
  day: '2026-09-28',
  step: 'work',
  agent: 'worker',
  ranMs: 3_600_000,
  checkMs: 60_000,
  costUsd: 1.5,
  check: 'passed',
  gateWaitMs: 30_000,
  denied: ['Bash(git push)'],
  deniedCommands: [{ call: 'Bash(git push)', command: 'git push' }],
  offered: [{ skill: 'git', listed: 40, perTurn: 12 }],
  listingBudget: 2000,
  skills: ['git'],
  due: [{ skill: 'git', due: true }],
  rules: [{ skill: 'git', rule: 'no-push', says: 'Never push.', broken: true }],
  tallies: [{ tally: 'findings', value: 2 }],
  checks: [{ name: 'check', ms: 60_000, verdict: 'passed' }],
  pictures: { handed: 2, shown: 1 },
  memory: { peakBytes: 1_000, askedBytes: 1_500 },
} as unknown as TryFact;

const runFact: RunFact = {
  run: 'r-1',
  ...keys,
  day: '2026-09-28',
  steps: ['work'],
  agents: ['worker', null],
  rounds: [2],
  merged: false,
  costUsd: 1.5,
  wallMs: 7_200_000,
};

const frozen: RunFrozen = {
  run: 'r-1',
  ...keys,
  day: '2026-09-28',
  at: '2026-09-28T09:00:00.000Z',
  workflowDir: '/repos/home/workflows/dev',
  items: [{ kind: 'skill', name: 'git', digest: 'abc', steps: ['work'], agents: ['worker'] }],
};

const facts: RunStatsFacts = { frozen, tries: [tryFact], runs: [runFact] };

test('the facts of a run come back from its record as they went in, the run keys put back on each', () => {
  const record = recordOf('record=3', facts);
  assert.deepStrictEqual(factsOfRecord('r-1', JSON.parse(JSON.stringify(record))), facts);
  assert.equal(record.stamp, 'record=3');
  assert.equal(unmergedOf(record), true);
  assert.equal(unmergedOf(recordOf('record=3', { ...facts, runs: [{ ...runFact, merged: null }] })), false);
});

test('the keys of a record, of its facts and of its frozen items are pinned beside RUN_STATS_VERSION: a field added or dropped is a new version', () => {
  const record = recordOf('s', facts);
  assert.equal(RUN_STATS_VERSION, 3);
  assert.deepEqual(Object.keys(record).sort(), ['frozen', 'keys', 'runs', 'stamp', 'tries', 'unreadable', 'version']);
  assert.deepEqual(Object.keys(record.keys).sort(), ['factory', 'repo', 'workflow']);
  assert.deepEqual(Object.keys(record.frozen).sort(), ['at', 'day', 'items', 'workflowDir']);
  assert.deepEqual(Object.keys(record.frozen.items[0] ?? {}).sort(), ['agents', 'digest', 'kind', 'name', 'steps']);
  assert.deepEqual(Object.keys(record.runs[0] ?? {}).sort(), ['agents', 'costUsd', 'day', 'merged', 'rounds', 'steps', 'wallMs']);
  assert.deepEqual(Object.keys(record.tries[0] ?? {}).sort(), [
    'agent',
    'check',
    'checkMs',
    'checks',
    'costUsd',
    'day',
    'denied',
    'deniedCommands',
    'due',
    'gateWaitMs',
    'listingBudget',
    'memory',
    'offered',
    'pictures',
    'ranMs',
    'rules',
    'skills',
    'step',
    'tallies',
  ]);
});

test('a text that is no record, or has not its fields, reads as none; a record of another version reads as a former one, for a migration', () => {
  const text = JSON.stringify(recordOf('s', facts));
  assert.notEqual(recordIn(text), null);
  assert.equal(recordIn('{"version":'), null);
  assert.equal(recordIn('[]'), null);
  assert.equal(recordIn(JSON.stringify({ ...JSON.parse(text), tries: 'none' })), null);
  assert.equal(recordIn(JSON.stringify({ ...JSON.parse(text), unreadable: undefined })), null);
  const former = JSON.stringify({ ...JSON.parse(text), version: 2, labels: {}, unreadable: undefined });
  assert.equal(recordIn(former), null);
  assert.equal(formerIn(former)?.version, 2);
  assert.equal(formerIn('[]'), null);
});

test('a record that could not read its journals keeps what the run froze alone, marked unreadable', () => {
  const record = unreadableOf('s', frozen);
  assert.equal(record.unreadable, true);
  assert.deepEqual([record.tries, record.runs], [[], []]);
  assert.deepStrictEqual(Object.keys(record).sort(), Object.keys(recordOf('s', facts)).sort());
});

test("a former stamp loses the parts of a person's marks and keeps the rest", () => {
  const stamp = 'record=74;approve-design-1=75;mark:cancelled=80;mark:labels=6433;mark:pruned=6145;mark:assignee=3';
  assert.equal(formerFactsStamp(stamp), 'record=74;approve-design-1=75;mark:cancelled=80');
  assert.equal(formerFactsStamp('record=3'), 'record=3');
});
