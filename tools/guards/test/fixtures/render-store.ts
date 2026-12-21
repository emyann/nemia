/**
 * A store whose first pass renders an agent, for the heap measure's boundary test: `node render-store.ts <dir>` writes `<dir>/wf`,
 * `<dir>/ae` and `<dir>/volume` through the product's doors. The volume holds an agent with instructions and a workflow of one session
 * node that names it; the factory names both; one run has filed nothing and holds no pins, so the pass resolves it afresh and renders
 * the agent's files again (`firstResolve`, `renderAgain`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { copyEnvOf } from '../../../store-measure/report.ts';
import { keepSteps } from '../../../store-measure/test/store.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node render-store.ts <dir>');
const root = path.resolve(dir);
const volume = path.join(root, 'volume');
const workflow = path.join(volume, 'workflows', 'measure-render');
fs.mkdirSync(workflow, { recursive: true });
fs.mkdirSync(path.join(volume, 'workflows', 'agents'), { recursive: true });
fs.mkdirSync(path.join(root, 'ae'), { recursive: true });
fs.writeFileSync(path.join(volume, 'workflows', 'agents', 'writer.md'), '---\ndescription: Use this to write.\n---\nYou write what you are asked.\n');
fs.writeFileSync(path.join(workflow, 'WORKFLOW.md'), '---\ndescription: One session node, for a render.\n---\n');
fs.writeFileSync(path.join(workflow, 'write.md'), '---\nkind: step\nagent: writer\nplace: folder\n---\nWrite it down.\n');

const orch = await import('agent-orchestrator');
const { wf, env } = copyEnvOf(root);
const stepsFiles = keepSteps(wf, [{ name: 'write', after: [], body: 'Write it down.', harness: 'claude', workspace: 'folder', permissionMode: 'dontAsk' }]);
await Effect.runPromise(
  orch.doorAt(wf, (door) =>
    door.factories.create({ name: 'measure', volumes: [{ path: volume, readOnly: false }], workflows: ['measure-render'], hires: {}, schedules: {} }),
  ) as Effect.Effect<unknown>,
);
const record = {
  id: 'render-1',
  place: { kind: 'folder' },
  workspace: root,
  brief: 'A run that has filed nothing.',
  workflowDir: workflow,
  stepsFiles,
  factory: 'measure',
  createdAt: new Date().toISOString(),
  steps: {},
};
await Effect.runPromise(
  Effect.flatMap(orch.RunDoor, (door) => door.runs.create(record as never)).pipe(Effect.provide(orch.storeRootLayer(env))) as Effect.Effect<unknown>,
);
