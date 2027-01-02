/**
 * A start in a factory refuses a workflow node that starts a run of a workflow the factory does not offer, and a card node that files cards
 * for one, before any run is written:
 * `Invalid`, exit 2, naming the node and the attach that offers it. The rest of what a start in a factory refuses is
 * `factory-start.test.ts`'s. The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { addFactoryAt, attachWorkflowAt, clearFactories, runFolderNames, runIds } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { told } from './typed.ts';
import { refusedFor } from './assessed.ts';

const ROOT = scratch('wf-factory-nodes-');
const ENV: Record<string, string | undefined> = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });

/** The runs written under the store: none after a refusal. */
const runsWritten = () => [...runFolderNames(ROOT), ...runIds(ROOT)] satisfies string[];

describe('a workflow node whose workflow the factory does not offer refuses the start, and a node it offers does not', () => {
  let repo!: string;
  let courier!: string;
  beforeAll(() => {
    const t = teardowns();
    clearFactories(ROOT);
    repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, { 'README.md': 'x\n' });
    addFactoryAt(ROOT, { name: 'acme', volumes: [`${repo}:rw`] });
    const team = fs.mkdtempSync(path.join(ROOT, 'team-'));
    courier = path.join(team, 'courier');
    fs.mkdirSync(courier);
    fs.writeFileSync(path.join(courier, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(courier, 'hand-on.md'), '---\nkind: workflow\nplace: git\nworkflow: waybill\n---\nHand it on.\n');
    attachWorkflowAt(ROOT, { factory: 'acme', workflow: 'courier' });
    return t.end;
  });
  const s = story(test);
  const start = () => stage.runPlaced(startRun({ brief: 'hand it on', repo, workflowDir: courier, factory: 'acme' }));
  s.test('REFUSED: the node names a workflow the factory has not attached, the node and the attach named, no run written', async () => {
    const before = runsWritten();
    await assert.rejects(start, refusedFor('Invalid', 'Unoffered', { kind: 'Workflow', name: 'courier', field: 'steps[hand-on]' }));
    assert.deepEqual(runsWritten(), before, 'no run written');
  });
  s.test('REFUSED: a card node whose cards that name none are for a workflow the factory has not attached', async () => {
    const clerk = path.join(path.dirname(courier), 'clerk');
    fs.mkdirSync(clerk);
    fs.writeFileSync(path.join(clerk, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(clerk, 'plan.md'), '---\nkind: step\nplace: git\nproduces: plan\noutput: plan.schema.json\n---\nPlan it.\n');
    const properties = { cards: { 'x-shape': 'changes' } };
    const schema = { type: 'object', properties, required: ['cards'], additionalProperties: false };
    fs.writeFileSync(path.join(clerk, 'plan.schema.json'), JSON.stringify(schema));
    fs.writeFileSync(path.join(clerk, 'file.md'), '---\nkind: card\nplace: git\nforEach: plan.cards\nworkflow: waybill\n---\nFile them.\n');
    attachWorkflowAt(ROOT, { factory: 'acme', workflow: 'clerk' });
    await assert.rejects(
      () => stage.runPlaced(startRun({ brief: 'file them', repo, workflowDir: clerk, factory: 'acme' })),
      refusedFor('Invalid', 'Unoffered', { kind: 'Workflow', name: 'clerk', field: 'steps[file]' }),
    );
  });
});
