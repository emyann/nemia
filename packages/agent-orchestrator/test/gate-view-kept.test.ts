/**
 * The gate view a run is given at its start (`gateView:`), read back from its step after the workflow's file was edited: the run keeps
 * the one it started with, and a run started after the edit has the new one.
 */
import { runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { closeoutIn, gateAsksOf } from '../src/resource/tries.verb.ts';
import { closeoutReader } from '../src/views/views.verb.ts';
import { stepsOf } from '../src/steps/steps.verb.ts';
import { taskPhasesRead } from '../src/views/views.verb.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-gate-view-kept-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });

/** A gate view that counts the risks, called `many`. */
const counting = (many: string) =>
  JSON.stringify({
    root: 'root',
    elements: {
      root: { type: 'Stack', props: {}, children: ['risks'] },
      risks: { type: 'Count', props: { items: { $state: '/output/risks' }, one: 'risk', many }, children: [] },
    },
  });

describe('a run serves the gate view it started with', () => {
  const s = story(test);
  const repo = path.join(ROOT, 'repo');
  const dir = path.join(repo, 'workflows', 'work');
  const view = path.join(dir, 'plan.gate-view.json');
  const plan = path.join(dir, 'plan.md');

  const started = async () => {
    const { id } = await stage.runPlaced(startRun({ brief: 'The work', repo, workflowDir: dir }));
    const { e } = stage.board();
    await stage.runWith(e, advanceRun(runRecord(ROOT, id)));
    stage
      .board()
      .settle(`${id}-plan`, 'succeeded', { outcome: 'done', summary: 'did it', artifacts: [], needs: null, risks: ['one', 'two'] });
    return id;
  };

  const servedOn = (id: string) =>
    stage.runWith(
      stage.board().e,
      Effect.gen(function* () {
        const run = runRecord(ROOT, id);
        const steps = yield* stepsOf(run);
        const step = steps.find((one) => one.name === 'plan');
        assert.ok(step);
        const { views } = yield* taskPhasesRead(run);
        const asks = gateAsksOf(run, step, steps, closeoutReader(views, run, steps), () => undefined);
        return closeoutIn(ROOT, run, 'plan', step, `${id}-plan`, views, steps, new Map(), asks)?.gateView;
      }),
    );
  const countedOn = async (id: string) => (await servedOn(id))?.elements.risks?.props.many;

  let first = '';
  s.test('a run started on a workflow whose gate view counts risks serves that view', async () => {
    fs.mkdirSync(dir, { recursive: true });
    stage.place().world.repository(repo, { 'a.txt': 'one\n' });
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(
      plan,
      '---\nkind: step\nplace: git\ngate: true\noutput: plan.schema.json\ngateView: plan.gate-view.json\n---\nplan it\n',
    );
    fs.writeFileSync(
      path.join(dir, 'plan.schema.json'),
      JSON.stringify({
        type: 'object',
        properties: { risks: { type: 'array', items: { type: 'string' } } },
        required: ['risks'],
        additionalProperties: false,
      }),
    );
    fs.writeFileSync(view, counting('risks'));
    first = await started();
    assert.equal(await countedOn(first), 'risks');
  });
  s.test('its file edited, then its line removed, the run serves the one it started with', async () => {
    fs.writeFileSync(view, counting('dangers'));
    assert.equal(await countedOn(first), 'risks');
    assert.equal(await countedOn(await started()), 'dangers', 'a run started after the edit has the new one');
    fs.writeFileSync(plan, fs.readFileSync(plan, 'utf8').replace(/^gateView: .*\n/m, ''));
    fs.rmSync(view);
    assert.equal(await countedOn(first), 'risks');
    const bare = await servedOn(await started());
    assert.deepEqual([bare?.source, bare?.elements['count:risks']?.type], ['default', 'Count'], 'and one started with none has Nemia’s');
  });
});
