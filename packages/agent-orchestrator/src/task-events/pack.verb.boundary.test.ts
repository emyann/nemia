/**
 * A run judged before and after the daemon's sweep packs its tasks' journals, each time by a new engine over the store's rows: the engine's
 * own fold of the entries is the subject, so it is the real one, which starts nothing here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { runOver } from '../../test/placed.ts';
import { journalsPackedAt, keepSteps, plantRun, runRecord, taskEntriesWritten } from '../../testing.ts';
import { engine, runWith as runEngine, taskStoreOps } from '../runtime-client.ts';
import { judgedNow } from '../summary/summary.verb.ts';

const at = '2026-12-01T10:00:00.000Z';

/** The entries of a task that ran once and settled, signing off with `closeout`. */
const ran = (taskId: string, closeout: object) => [
  { kind: 'filed', at, brief: `The brief of ${taskId}.`, cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
  { kind: 'starting', at, attempt: 1 },
  { kind: 'spawned', at, attempt: 1 },
  { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
  { kind: 'settled', at, outcome: 'succeeded' },
];
const DONE = { outcome: 'done', summary: 'It is done.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Half of it is done.', needs: 'Which database?', artifacts: [] };

test('a run judged again by a new engine once its tasks are packed answers as it did', async () => {
  const root = scratch('wf-pack-judged-');
  const env = { ...process.env, WF_ROOT: root };
  const steps = [
    { name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.', harness: 'codex' },
    { name: 'build', kind: 'step' as const, after: ['plan'], body: 'Build it.', harness: 'codex' },
  ];
  const step = (name: string) => ({ taskId: `r-old-${name}`, workspace: root, branch: '', filedAt: at, try: 1, triesBefore: 0 });
  plantRun(
    root,
    'r-old',
    JSON.stringify({
      id: 'r-old',
      brief: 'Judge it again',
      createdAt: at,
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, steps),
      workspace: root,
      place: { kind: 'folder' },
      steps: { plan: step('plan'), build: step('build') },
    }),
  );
  taskEntriesWritten(root, 'r-old-plan', ran('r-old-plan', DONE));
  taskEntriesWritten(root, 'r-old-build', ran('r-old-build', BLOCKED));
  const { mark } = taskStoreOps(root);
  assert.ok(mark);
  Effect.runSync(
    mark([
      { taskId: 'r-old-plan', attempts: 1 },
      { taskId: 'r-old-build', attempts: 1 },
    ]),
  );
  const runWith = runOver(runEngine, () => testPlace().layer, env);
  const judged = async () => {
    const e = engine(env);
    return runWith(e, judgedNow(e, root, [runRecord(root, 'r-old')]));
  };
  const before = await judged();
  assert.match(JSON.stringify(before), /Which database/, 'the judgement rests on what the journal says');
  assert.equal((await journalsPackedAt(root, Date.parse(at) + 5 * 86_400_000)).journals, 2);
  assert.deepEqual(await judged(), before);
});
