/**
 * A run read alone and the same run in a list never disagree on what they show at one revision: the same metadata, `resourceVersion`
 * included, and the same status. The list's item is the status record the run controller wrote; the run's own read judges the run, so
 * the two are read at one revision, with the run's own read of its steps' artifacts folders the one thing the list leaves out.
 *
 * On the stand-ins: the runtime's test engine, its task settled by hand, and the test place, under the record this file seeds.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Run, RunList } from 'objects';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { plantRecord, runKey, testPlace, keepSteps } from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'li-shot';
const AT = '2026-11-04T10:00:00.000Z';

beforeEachTest(() => {
  Effect.runSync(engine().file({ id: `${R}-write`, brief: 'Write it.', cwd: root, harness: 'codex' }));
  standIn().settle(`${R}-write`, 'succeeded', {
    startedAt: AT,
    spawnedAt: AT,
    endedAt: '2026-11-04T10:05:00.000Z',
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] },
  });
  fs.mkdirSync(path.join(root, 'runs', R, 'artifacts', 'write'), { recursive: true });
  fs.writeFileSync(path.join(root, 'runs', R, 'artifacts', 'write', 'shot.png'), 'png');
  plantRecord(
    root,
    runKey(R),
    JSON.stringify({
      id: R,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', R, 'work'),
      brief: 'List it.',
      createdAt: AT,
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: `${R}-write` } },
    }),
  );
});

const read = async <T>(address: string) => {
  const res = await app().request(address);
  assert.equal(res.status, 200, `${address}: ${await res.clone().text()}`);
  return (await res.json()) as T;
};

test('the run read alone and the run in the list carry the same metadata, resourceVersion included, and the same status', async () => {
  const listed = (await read<RunList>('/api/runs')).items.find((item) => item.metadata.name === R);
  const alone = await read<Run>(`/api/runs/${R}`);
  assert.ok(listed, 'the run is listed');
  assert.deepEqual(listed.metadata, alone.metadata);
  const withoutFolders = { ...alone.status, steps: alone.status.steps.map(({ artifactsFolder: _folder, ...step }) => step) };
  assert.deepEqual(listed.status, withoutFolders, "but for each step's artifacts folder, which only the run's own read carries");
});
