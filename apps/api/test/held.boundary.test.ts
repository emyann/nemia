/**
 * A step whose task is held open, as the board reads it: signed, and waiting for a person's word with nothing running — the engine's
 * `input-required`. Blocked, it reads `input-required · BLOCKED` with its question, waiting on you; gated, it reads `awaiting approval`.
 * Each held to what `nemia get runs` says of the same run, and neither read as a session still going.
 *
 * The runs it seeds: `h-closed`, approved — closed on the pass that filed
 * implement, and not yet settled: the engine settles it on its next pass; `h-answered`, blocked, then answered (`nemia retry --message`) —
 * the answer is the task's next turn, under the same id, and its attempt has not ended.
 *
 * A boundary test, at shipped defaults: the api's own engine over a store this file seeds, and the harness's fake `claude`
 * (test/harness.ts) first on PATH. Its cases are the two the test engine has no model of — a task closed on its journal and not yet
 * settled, and an answer that is the held task's next turn — and the rest are `held.test.ts`'s, on the stand-ins.
 */
import { root } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { listedOf, objectOf, triesOf } from './run-reads.ts';
import { app } from '../src/app.ts';
import { approveRun, engine, list } from 'agent-orchestrator';
import { runWith } from './builtin-place.ts';
import { plantRecord, recordText, runKey, runsNow, keepSteps } from 'agent-orchestrator/testing';

const T0 = Date.parse('2026-09-24T01:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const journal = (taskId: string, events: object[]) =>
  write(path.join(root, 'engine', 'tasks', `${taskId}.jsonl`), events.map((event) => `${JSON.stringify(event)}\n`).join(''));

/** A step's task filed held open that signed off with `closeout` and was neither answered nor closed: no `settled` on its journal. */
const waiting = (taskId: string, closeout: object) =>
  journal(taskId, [
    { kind: 'filed', at: at(0), brief: 'Do it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex', holdOpen: true },
    { kind: 'starting', at: at(1), attempt: 1 },
    { kind: 'spawned', at: at(1), attempt: 1 },
    { kind: 'ended', at: at(9), attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
  ]);

const DONE = { outcome: 'done', summary: 'The plan.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Two ways to go.', needs: 'Warm colours, or cool ones?', artifacts: [] };

/** `plan → implement`, plan's task waiting; gated at plan when `gates` says so. */
function writeRun(id: string, gates?: string[]) {
  plantRecord(
    root,
    runKey(id),
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: `Run ${id}`,
      createdAt: at(0),
      workflowDir: path.join(root, 'no-such-workflow'),
      ...(gates ? { gates } : {}),
      stepsFiles: keepSteps(root, [
        { name: 'plan', after: [], body: 'Plan it.', harness: 'codex' },
        { name: 'implement', after: ['plan'], body: 'Implement it.', harness: 'codex' },
      ]),
      steps: { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, implement: { taskId: null } },
    }),
  );
}
writeRun('h-closed', ['plan']);
waiting('h-closed-plan', DONE);
fs.appendFileSync(path.join(root, 'engine', 'tasks', 'h-closed-plan.jsonl'), `${JSON.stringify({ kind: 'closed', at: at(30) })}\n`);

writeRun('h-answered');
waiting('h-answered-plan', BLOCKED);
fs.appendFileSync(
  path.join(root, 'engine', 'tasks', 'h-answered-plan.jsonl'),
  [
    { kind: 'input', at: at(20), text: 'Warm ones.' },
    { kind: 'starting', at: at(21), attempt: 2 },
    { kind: 'spawned', at: at(21), attempt: 2 },
  ]
    .map((event) => `${JSON.stringify(event)}\n`)
    .join(''),
);
{
  const file = runKey('h-answered');
  const run = JSON.parse(recordText(root, file) ?? '');
  run.steps.plan.tries = [{ taskId: 'h-answered-plan', cause: 'continue' }];
  plantRecord(root, file, JSON.stringify(run));
}

/** What the run object of `id` says of it and its steps (`GET /api/runs/:id`, `status`). */
const detail = async (id: string) => (await objectOf(app, id)).status;
/** What the RunList (`GET /api/runs`) says of `id` and its steps (`status`). */
const summary = async (id: string) => (await listedOf(app, id)).status;

test("a held step closed and not yet settled reads as it signed, never the engine's `between-attempts` for a session still going — as `nemia get runs` says", async () => {
  assert.equal(
    (await Effect.runPromise(engine(process.env).view('h-closed-plan'))).phase,
    'between-attempts',
    'the seed: closed, and the engine has not settled it',
  );
  await runWith(engine(process.env), approveRun('h-closed', 'plan'));
  const listed = await runWith(engine(process.env), list(engine(process.env), runsNow(root).runs.read('h-closed')));
  for (const run of [await detail('h-closed'), await summary('h-closed')]) {
    assert.deepEqual(
      run.steps.map((s) => s.message),
      listed.steps.map((s) => s.message),
    );
    assert.doesNotMatch(run.steps[0].message, /between-attempts|working|running/);
  }
});

test('each try of a held task a person answered is its own turn: the try answered keeps its sign-off and its end, and the turn it started reads none of them', async () => {
  const tries = await triesOf(app, 'h-answered', 'plan');
  assert.deepEqual(
    tries.map((t) => [t.try, t.current, t.taskId]),
    [
      [1, false, 'h-answered-plan'],
      [2, true, 'h-answered-plan'],
    ],
    'one task, two tries',
  );
  const [answered, going] = tries;
  assert.deepEqual(
    [answered.message, answered.attempts.count, answered.attempts.latest?.ended, answered.closeout?.needs],
    ['succeeded', 1, 'succeeded', BLOCKED.needs],
    'the turn answered, as it signed',
  );
  assert.deepEqual(
    [going.attempts.count, going.attempts.latest?.ended, going.closeout],
    [1, null, null],
    'the turn going on: its own attempt, still running, and no sign-off yet',
  );
});
