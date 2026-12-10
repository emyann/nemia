/**
 * A run's tries, checks and figures as rows of the keyspace (`tries`, `checks`, `run_facts`): the write of the record that files a try or
 * a check makes its row, a write that files nothing new changes no row, a settle fills in the figures, and forgetting the run takes them
 * away. Over the real keyspace; which rows are due is the contract's (`contracts/try-rows.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { RunDoor, runDoorKeyspace } from './runs.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { RunId } from '../record/record.model.ts';
import type { Run } from '../record/record.ts';
import { done, doorFrom } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';

const idOf = (id: string) => RunId.read(id) satisfies RunId;

/** The rows the SQL `sql` reads from the store `root`. */
const rowsOf = (root: string, sql: string) =>
  Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(root)), (ks) => ks.rows.all<Record<string, unknown>>(sql))).map((row) => ({
    ...row,
  }));

/** A store of its own with the run `id` made, its step `implement` on a task with two named checks. */
const stored = (id: string) => {
  const root = scratch('wf-tries-');
  const door = doorFrom(RunDoor, runDoorKeyspace(root));
  const run: Run = {
    ...aRun(id),
    steps: {
      implement: { taskId: `${id}-implement`, check: { taskId: `${id}-lint`, tasks: { lint: `${id}-lint`, types: `${id}-types` } } },
    },
  };
  done(door.runs.create(run));
  return { root, door, run };
};

const ROW = {
  step: 'implement',
  try: 1,
  ended: true,
  agent: 'implementer',
  day: '2026-09-01',
  ranMs: 5,
  checkMs: 2,
  costUsd: 1.5,
  inputTokens: 1200,
  outputTokens: 340,
  cacheReadTokens: 900,
  cacheWriteTokens: 100,
  uncachedTokens: 200,
  toolCalls: 7,
  verdict: 'passed',
  gateWaitMs: null,
  denials: 0,
  doc: '{}',
};

describe("a run's tries and checks have rows from the write that files them", () => {
  test('a write of the record that names a try and its checks makes one row each, with the task each filed', () => {
    const { root, door, run } = stored('t-one');
    done(door.runs.rewrite(run));
    assert.deepEqual(rowsOf(root, "SELECT step, try, task, ended, filed_at IS NOT NULL AS filed FROM tries WHERE run = 't-one'"), [
      { step: 'implement', try: 1, task: 't-one-implement', ended: 0, filed: 1 },
    ]);
    assert.deepEqual(rowsOf(root, "SELECT name, task FROM checks WHERE run = 't-one' ORDER BY name"), [
      { name: 'lint', task: 't-one-lint' },
      { name: 'types', task: 't-one-types' },
    ]);
  });

  test('a second write of the same record changes no row', () => {
    const { root, door, run } = stored('t-two');
    done(door.runs.rewrite(run));
    done(
      door.runs.settle(run, {
        write: false,
        asks: [],
        rounds: [],
        rows: { tries: [ROW], checks: [{ step: 'implement', try: 1, name: 'lint', ms: 2, verdict: 'passed' }] },
      }),
    );
    const before = rowsOf(root, "SELECT * FROM tries WHERE run = 't-two'");
    done(door.runs.rewrite(run));
    assert.deepEqual(rowsOf(root, "SELECT * FROM tries WHERE run = 't-two'"), before);
    assert.deepEqual(rowsOf(root, "SELECT verdict FROM checks WHERE run = 't-two' AND name = 'lint'"), [{ verdict: 'passed' }]);
  });

  test('a retry files the next try beside the one before, whose figures stand; a row moved with no task is given its task and keeps its figures', () => {
    const { root, door, run } = stored('t-three');
    done(door.runs.rewrite(run));
    done(door.runs.settle(run, { write: false, asks: [], rounds: [], rows: { tries: [ROW], checks: [] } }));
    done(
      door.runs.rewrite({
        ...run,
        steps: {
          implement: {
            taskId: 't-three-implement-try2',
            workspace: '/w/implement',
            branch: 'wf/t-three/implement',
            tries: [{ taskId: 't-three-implement', cause: 'fresh' }],
          },
        },
      }),
    );
    assert.deepEqual(rowsOf(root, "SELECT try, task, ended, cost_usd FROM tries WHERE run = 't-three' ORDER BY try"), [
      { try: 1, task: 't-three-implement', ended: 1, cost_usd: 1.5 },
      { try: 2, task: 't-three-implement-try2', ended: 0, cost_usd: null },
    ]);
  });
});

describe('a settle writes the figures a pass read, and the forgetting of the run takes every row', () => {
  test('the figures land in the try, its checks and the run, in the settle', () => {
    const { root, door, run } = stored('t-four');
    done(door.runs.rewrite(run));
    const runFacts = {
      factory: 'default',
      workflow: 'dev',
      repo: '/repo',
      createdAt: run.createdAt,
      day: '2026-09-01',
      unreadable: false,
      costUsd: 1.5,
      wallMs: 9,
      merged: true,
      doc: '{"frozen":{"workflowDir":"/repo/workflows/dev","items":[]},"run":null}',
    };
    done(
      door.runs.settle(run, {
        write: false,
        asks: [],
        rounds: [],
        rows: { tries: [ROW], checks: [{ step: 'implement', try: 1, name: 'types', ms: 3, verdict: 'refused' }], runFacts },
      }),
    );
    assert.deepEqual(rowsOf(root, "SELECT ended, cost_usd, ran_ms, verdict, task FROM tries WHERE run = 't-four'"), [
      { ended: 1, cost_usd: 1.5, ran_ms: 5, verdict: 'passed', task: 't-four-implement' },
    ]);
    assert.deepEqual(
      rowsOf(
        root,
        "SELECT input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, uncached_tokens, tool_calls FROM tries WHERE run = 't-four'",
      ),
      [{ input_tokens: 1200, output_tokens: 340, cache_read_tokens: 900, cache_write_tokens: 100, uncached_tokens: 200, tool_calls: 7 }],
      "the try's tokens and tool calls land in its row",
    );
    assert.deepEqual(rowsOf(root, "SELECT ms, verdict FROM checks WHERE run = 't-four' AND name = 'types'"), [
      { ms: 3, verdict: 'refused' },
    ]);
    assert.deepEqual(rowsOf(root, "SELECT workflow, cost_usd, merged FROM run_facts WHERE run = 't-four'"), [
      { workflow: 'dev', cost_usd: 1.5, merged: 1 },
    ]);
  });

  test('forgetting the run leaves no row in the three tables', () => {
    const { root, door, run } = stored('t-five');
    done(door.runs.rewrite(run));
    done(door.runs.settle(run, { write: false, asks: [], rounds: [], rows: { tries: [ROW], checks: [] } }));
    done(door.runs.forget(idOf('t-five')));
    for (const table of ['tries', 'checks', 'run_facts'])
      assert.deepEqual(rowsOf(root, `SELECT run FROM ${table} WHERE run = 't-five'`), [], table);
  });
});
