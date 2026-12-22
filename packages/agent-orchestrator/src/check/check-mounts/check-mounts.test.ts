/**
 * What a command filed beside a step is mounted, off its environment and its step (`checkMountsOf`): the wiring round the decision its
 * contract proves (`contracts/check-mounts.contract.ts`), which needs no row here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Beside } from '../../../contracts/beside-mounts.contract.ts';
import { run as aRun } from '../../../test/assessed.ts';
import { parseWorkflow } from '../../workflow.ts';
import { checkMountsOf } from './check-mounts.ts';
import { checkEnvOf } from '../check.ts';

const BESIDE: readonly Beside[] = [
  { path: '/code/app/.git', access: 'write' },
  { path: '/etc/person/gitconfig', access: 'read' },
];
const RUN = {
  ...aRun({}),
  mounts: [
    { path: '/code/site', readOnly: true },
    { path: '/code/docs', readOnly: true, claudeMd: true as const },
  ],
  volumes: [{ path: '/shared/cache', readOnly: false, claudeMd: true as const, skills: false as const }],
};
const stepOf = (lines = '') => parseWorkflow('build', `---\nkind: step\nplace: git\n${lines}---\nBuild.\n`);

/**
 * Each path mounted for a check of `step`, by its mode; every one of them for the system that runs the check alone, and with no switch of
 * its volume's, which the runtime refuses.
 */
const mounted = (step: ReturnType<typeof stepOf>) => {
  const env = checkEnvOf(RUN, step, {
    workspace: '/w',
    files: '/s/files',
    closeout: '/s/closeout.json',
    workflowFiles: '/s/wf',
    carriedFiles: '/s/carried',
  });
  const mounts = checkMountsOf(RUN, step, env, { beside: BESIDE, reads: ['/s/parent'] });
  for (const m of mounts) assert.deepEqual(m, { path: m.path, readOnly: m.readOnly, backendOnly: true });
  const at = (readOnly: boolean) => mounts.filter((m) => m.readOnly === readOnly).map((m) => m.path);
  return { reads: at(true), writes: at(false) };
};

const TOLD = ['/s/closeout.json', '/s/wf', '/s/carried', '/s/parent'];

test('a check reads what its environment names and writes its artifacts folder, and has each folder of its step at the mode the step has', () => {
  assert.deepEqual(mounted(stepOf('writable: docs\n')), {
    reads: [...TOLD, '/code/site', '/etc/person/gitconfig'],
    writes: ['/s/files', '/code/docs', '/shared/cache', '/code/app/.git'],
  });
});

test('the check of a step that writes nothing writes its artifacts folder alone', () => {
  assert.deepEqual(mounted(stepOf('permissionMode: plan\n')), {
    reads: [...TOLD, '/code/site', '/code/docs', '/shared/cache', '/code/app/.git', '/etc/person/gitconfig'],
    writes: ['/s/files'],
  });
});

test('the check of a step on a remote agent runs here, so it has what its workspace needs, and no folder of the run the step was not given', () => {
  assert.deepEqual(mounted({ ...stepOf(), harness: 'a2a:far' }), {
    reads: [...TOLD, '/etc/person/gitconfig'],
    writes: ['/s/files', '/code/app/.git'],
  });
});
