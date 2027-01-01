/**
 * The tick acts on proposals as the daemon runs it (`withProposalsPass`, the one way a program running the pass is given its proposals
 * pass): a run-end proposal of a real run stays approved while the tick judges its run at work, and applies on the pass after the tick
 * judges it succeeded — and `nemia tick`, a person's one pass, applies it as the daemon's loop does. The deciders and each rule are
 * `proposals.test.ts`'s; this file holds the wiring alone.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { plantFactory } from '../testing.ts';
import { staged, story } from './story.ts';
import { startRun, tickRun, runWith } from '../src/runner.ts';
import { main } from '../src/cli/main.ts';
import { engineOf } from '../src/runtime-client.ts';
import { proposeProgram } from '../src/propose/propose.verb.ts';
import { approveProgram, proposalGet } from '../src/approval/approve.verb.ts';
import { withProposalsPass } from '../src/apply/pass.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-proposals-tick-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined, WF_MAX_CONCURRENT: undefined };
const stage = staged({ runWith, main, engineOf, env: ENV });

const PLACE = { home: ROOT, repo: ROOT };
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** The stage's engine, its own tick answering no task, so a pass reads only the store. */
const quiet = () => {
  const b = stage.board();
  Object.assign(b.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  return b.e;
};

/** One pass of the tick over the whole store, with the proposals pass the daemon gives it. */
const tick = () => stage.runWith(quiet(), withProposalsPass(tickRun()));

/** A program run on the stage's engine and place. */
const run = <A, E>(program: Effect.Effect<A, E, any>) => stage.runWith(stage.board().e, program);

/** A templated factory `name` whose tree holds the workflow `dev` of one step, `plan`: its tree. */
function factory(name: string) {
  const factories = path.join(ROOT, 'factories');
  fs.mkdirSync(factories, { recursive: true });
  plantFactory(
    ROOT,
    name,
    JSON.stringify({
      volumes: [{ path: scratch('wf-proposals-tick-repo-'), readOnly: false }],
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  const tree = path.join(factories, name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'dev'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), '---\nkind: step\nplace: folder\n---\nPlan the change.\n');
  return tree;
}

/** The run `started` of a workflow of one step, `plan`, in a repository of the stage's place, and its run-end proposal approved. */
async function approvedAtRunEnd(factoryName: string) {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nplan it\n');
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const started = await stage.runPlaced(startRun({ brief: 'the proposing run', repo, workflowDir: dir }));
  await tick();
  const now = await run(currentOf(PLACE, factoryName, 'Workflow', 'dev'));
  const spec = now.spec as { nodes: { name: string; body: string }[] };
  const object: ProposedObject = {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...spec, nodes: spec.nodes.map((s) => (s.name === 'plan' ? { ...s, body: 'At the end.\n' } : s)) },
  };
  const caller = { kind: 'agent', agent: 'implementer', factory: factoryName, run: started.id, step: 'plan' } as const;
  const p = await run(proposeProgram(caller, factoryName, { title: 'A change', objects: [object], applyAt: 'run-end' }, PLACE));
  await run(approveProgram(OWNER, factoryName, p.metadata.name, PLACE));
  return { run: started.id, proposal: p.metadata.name };
}

describe('nemia tick applies an approved proposal whose run succeeded, as the daemon does: every tick acts on proposals', () => {
  let tree!: string;
  let id!: string;
  let proposal!: string;
  beforeAll(async () => {
    const t = teardowns();
    tree = factory('typed');
    ({ run: id, proposal } = await approvedAtRunEnd('typed'));
    return t.end;
  });
  const s = story(test);
  s.test('its run at work, nemia tick leaves the proposal approved', async () => {
    await stage.main(['tick'], quiet());
    assert.equal((await run(proposalGet(OWNER, 'typed', proposal, PLACE))).status.phase, 'approved');
  });
  s.test('its run succeeded, nemia tick applies it, and the workflow says what it proposed', async () => {
    stage.board().settle(`${id}-plan`, 'succeeded', SIGNED);
    await stage.main(['tick'], quiet());
    await stage.main(['tick'], quiet());
    assert.equal((await run(proposalGet(OWNER, 'typed', proposal, PLACE))).status.phase, 'applied');
    assert.match(fs.readFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), 'utf8'), /At the end\./);
  });
});

test('a run-end proposal applies on the tick after its run is judged succeeded, through the proposals pass the daemon gives the tick', async () => {
  const tree = factory('ticked');
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nplan it\n');
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const started = await stage.runPlaced(startRun({ brief: 'the proposing run', repo, workflowDir: dir }));
  await tick();

  const now = await run(currentOf(PLACE, 'ticked', 'Workflow', 'dev'));
  const spec = now.spec as { nodes: { name: string; body: string }[] };
  const object: ProposedObject = {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...spec, nodes: spec.nodes.map((s) => (s.name === 'plan' ? { ...s, body: 'At the end.\n' } : s)) },
  };
  const caller = { kind: 'agent', agent: 'implementer', factory: 'ticked', run: started.id, step: 'plan' } as const;
  const p = await run(proposeProgram(caller, 'ticked', { title: 'A change', objects: [object], applyAt: 'run-end' }, PLACE));
  await run(approveProgram(OWNER, 'ticked', p.metadata.name, PLACE));

  await tick();
  assert.equal((await run(proposalGet(OWNER, 'ticked', p.metadata.name, PLACE))).status.phase, 'approved', 'its run is at work');

  stage.board().settle(`${started.id}-plan`, 'succeeded', SIGNED);
  await tick();
  await tick();
  assert.equal(
    (await run(proposalGet(OWNER, 'ticked', p.metadata.name, PLACE))).status.phase,
    'applied',
    'applied once the tick judged its run',
  );
  assert.match(fs.readFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), 'utf8'), /At the end\./);
});
