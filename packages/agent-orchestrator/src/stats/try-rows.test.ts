/**
 * A run's facts as rows and back (`try-rows.ts`): a try's fact, its checks and the run's own facts go into the rows the tables hold and
 * come out equal, whatever the fact holds; `filedOf` names the tries and checks a record files by the keys of their rows. Which rows are
 * due is the contract's (`contracts/try-rows.contract.ts`).
 */
import { test } from 'vitest';
import { Schema } from 'effect';
import assert from 'node:assert/strict';
import type { Run } from '../record/record.ts';
import type { RunFrozen } from './marks.ts';
import type { RunFact, TryFact } from './stats.ts';
import { checkRowsOf, factsOfRows, type RunDoc, type TryDoc, filedOf, runFactsRowOf, tryRowOf } from './try-rows.ts';

const docIn = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const KEYS = { run: 'r-1', factory: 'default', workflow: 'dev', repo: '/repo' };

const FROZEN: RunFrozen = { ...KEYS, day: '2026-09-01', at: '2026-09-01T08:00:00.000Z', workflowDir: '/repo/workflows/dev', items: [] };

const CLOCK = {
  wallMs: 3_600_000,
  sessionsMs: 2_000_000,
  checksMs: 1_000_000,
  personMs: 300_000,
  slotMs: 200_000,
  runsMs: 60_000,
  cardsMs: 0,
  restMs: 40_000,
};

const RUN: RunFact = {
  ...KEYS,
  day: '2026-09-02',
  steps: ['plan', 'implement'],
  agents: ['reviewer', null],
  rounds: [2],
  merged: true,
  costUsd: 12.5,
  clock: CLOCK,
};

const TRY: TryFact = {
  ...KEYS,
  day: '2026-09-02',
  step: 'implement',
  try: 2,
  agent: 'implementer',
  ranMs: 1000,
  checkMs: 200,
  costUsd: 3.25,
  inputTokens: 1200,
  outputTokens: 340,
  cacheReadTokens: 900,
  cacheWriteTokens: 100,
  uncachedTokens: 200,
  toolCalls: 7,
  check: 'refused',
  gateWaitMs: 540_000,
  denied: ['Bash(git push)'],
  deniedCommands: [{ call: 'Bash(git push)', command: 'git push' }],
  offered: [{ skill: 'tsverify', listed: 40, perTurn: 120 }],
  listingBudget: 800,
  skills: ['tsverify'],
  due: [],
  rules: [],
  tallies: [],
  checks: [
    { name: 'lint', ms: 80, verdict: 'passed' },
    { name: 'types', ms: 120, verdict: 'refused' },
  ],
  pictures: { handed: 2, shown: 1 },
  memory: { peakBytes: 512 * 1024 ** 2, inUsePeakBytes: 300 * 1024 ** 2, askedBytes: 1024 ** 3 },
};

/** A fact's rows as the tables hold them, read back. */
const held = (fact: TryFact) => ({
  tries: [{ ...tryRowOf(fact), run: fact.run, ended: 1, doc: docIn(tryRowOf(fact).doc) as TryDoc }],
  checks: checkRowsOf(fact).map((c) => ({ ...c, run: fact.run })),
});

test('a try, its checks and its run go into rows and come out the facts they were', () => {
  const run = runFactsRowOf(KEYS, FROZEN, RUN, false, CLOCK);
  const { tries, checks } = held(TRY);
  const out = factsOfRows({ ...run, run: 'r-1', unreadable: 0, doc: docIn(run.doc) as RunDoc }, tries, checks);
  assert.deepEqual(out.tries, [TRY]);
  assert.deepEqual(out.runs, [RUN]);
  assert.deepEqual(out.frozen, FROZEN);
});

test('a run with no fact of its own, and a try that measured nothing, keep their nulls', () => {
  const bare: TryFact = {
    ...TRY,
    ranMs: null,
    checkMs: null,
    costUsd: null,
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    uncachedTokens: null,
    toolCalls: null,
    check: null,
    gateWaitMs: null,
    denied: null,
    deniedCommands: null,
    checks: [],
  };
  const run = runFactsRowOf(KEYS, FROZEN, null, true, null);
  const { tries, checks } = held(bare);
  const out = factsOfRows({ ...run, run: 'r-1', unreadable: 1, doc: docIn(run.doc) as RunDoc }, tries, checks);
  assert.deepEqual(out.tries, [bare]);
  assert.deepEqual(out.runs, []);
});

test("a record's tries and checks are named by the keys of their rows, a step's tries numbered from one", () => {
  const run = {
    steps: {
      plan: { taskId: 'p-2', tries: [{ taskId: 'p-1', cause: 'fresh' }] },
      implement: { taskId: 'i-1', check: { taskId: 'c-1', tasks: { lint: 'c-1', types: 'c-2' } } },
      review: { taskId: null },
    },
  } as unknown as Run;
  assert.deepEqual(filedOf(run), [
    { key: 'plan/1', task: 'p-1' },
    { key: 'plan/2', task: 'p-2' },
    { key: 'implement/1', task: 'i-1' },
    { key: 'implement/1/lint', task: 'c-1' },
    { key: 'implement/1/types', task: 'c-2' },
  ]);
});
