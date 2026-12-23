/**
 * What recent runs cost a step, served on the budgets of a gate: a run waiting at its gate, behind finished runs of the same workflow,
 * serves each row's median and p90 (`costsRead`, once for the run), null for a step no run measured; the same run in a list, and once
 * its gate is approved, serves none. The figures themselves are `src/costs/costs.test.ts`'s tables, and what else a row says is
 * `src/budget/budget.test.ts`'s; this holds the wiring from the store's rows to the served one. Finished runs are planted by hand, as
 * `costs-brief.test.ts` plants them, on the engine's stand-in.
 */
import { keepSteps, plantRun, runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, approveRun, runWith, startRun, statsRecorded } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { typed } from './typed.ts';
import { runObject } from '../src/object/run.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-gate-costs-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** The workflow `costed`: design, gated, which proposes budgets, then implement and review. */
const WORKFLOW = path.join(ROOT, 'costed');
fs.mkdirSync(WORKFLOW);
fs.writeFileSync(path.join(WORKFLOW, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(
  path.join(WORKFLOW, 'design.md'),
  '---\nkind: step\nplace: git\ngate: true\noutput: design.schema.json\n---\nDesign it.\n',
);
fs.writeFileSync(
  path.join(WORKFLOW, 'design.schema.json'),
  JSON.stringify({
    type: 'object',
    properties: { budgets: { 'x-shape': 'budgets', description: 'The caps.' } },
    required: ['budgets'],
    additionalProperties: false,
  }),
);
fs.writeFileSync(path.join(WORKFLOW, 'implement.md'), '---\nkind: step\nafter: design\nplace: git\n---\nBuild it.\n');
fs.writeFileSync(path.join(WORKFLOW, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n');

const hour = (i: number) => new Date(Date.UTC(2026, 8, 1, i)).toISOString();

/** A finished run of `costed`, of its one step implement, started at hour `i` and measured at `costUsd`. */
async function finished(id: string, i: number, costUsd: number) {
  const taskId = `${id}-implement`;
  const board = stage.board();
  await Effect.runPromise(board.e.file({ id: taskId, brief: 'Build it.', cwd: ROOT, harness: 'codex' }));
  board.tasks.get(taskId)!.filedAt = hour(i);
  board.end(taskId, 'succeeded', {
    startedAt: hour(i),
    spawnedAt: hour(i),
    endedAt: hour(i + 1),
    closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
    usage: { costUsd },
  });
  plantRun(
    ROOT,
    id,
    JSON.stringify({
      id,
      repo: '/repos/home',
      baseRef: 'abc',
      workspace: '/repos/home',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: hour(i),
      workflowDir: '/elsewhere/costed',
      stepsFiles: keepSteps(ROOT, [{ name: 'implement', kind: 'step' as const, after: [], body: 'Build it.', harness: 'codex' }]),
      steps: { implement: { taskId } },
    }),
  );
}

/** What the gate of design serves of each later step's measured cost, in a read of the run alone or as a list's item. */
const measuredAt = async (id: string, listed = false) => {
  const object = await stage.runWith(
    stage.board().e,
    Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() }, listed }), StoreRoot, ROOT),
  );
  assert.ok('status' in object);
  const budgets = object.status.steps.find((step) => step.name === 'design')?.gate?.budgets;
  return budgets?.steps.map((row) => [row.step, row.measured]);
};

describe("what recent runs cost a step is served on its gate's budgets while the gate waits", () => {
  const s = story(test);
  let id = '';
  s.test('behind three finished runs: implement carries their median and p90, and review, which none measured, null', async () => {
    for (const [i, cost] of [4, 6, 11].entries()) await finished(`old-${i}`, i, cost);
    await stage.runWith(stage.board().e, statsRecorded());
    const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, {});
    const run = await stage.runPlaced(startRun({ brief: 'plan the flag', repo, workflowDir: WORKFLOW, isolate: false }));
    id = run.id;
    const pass = () => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    await pass();
    const budgets = [
      { step: 'implement', usd: 9, why: 'p90' },
      { step: 'review', usd: 5, why: 'a guess' },
    ];
    stage.board().settle(`${id}-design`, 'succeeded', { outcome: 'done', summary: 'designed', artifacts: [], needs: null, budgets });
    await pass();
    assert.deepEqual(await measuredAt(id), [
      ['implement', { runs: 3, median: 6, p90: 11 }],
      ['review', null],
    ]);
  });
  s.test('in a list, no cost is read', async () => {
    assert.deepEqual(await measuredAt(id, true), [
      ['implement', null],
      ['review', null],
    ]);
  });
  s.test('once the gate is approved, none is read either', async () => {
    await stage.runWith(stage.board().e, approveRun(id, 'design'));
    assert.deepEqual(await measuredAt(id), [
      ['implement', null],
      ['review', null],
    ]);
  });
});
