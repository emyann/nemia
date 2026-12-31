/**
 * A run read alone and the same run in a list never disagree on what they show at one revision: the same metadata, `resourceVersion`
 * included, and the same status. The list's item is the status record the run controller wrote; the run's own read judges the run, so
 * the two are read at one revision, with what each step's files come to and what the run holds on the disk the two things the list leaves
 * out, and once the files of the finished run were listed, which the first read of it does. A finished run's own read carries the same
 * frozen wall time and clock as the list asked by state.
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
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

const R = 'li-shot';
const AT = '2026-11-04T10:00:00.000Z';
const ENDED = '2026-11-04T10:05:00.000Z';

beforeEachTest(() => {
  Effect.runSync(engine().file({ id: `${R}-write`, brief: 'Write it.', cwd: root, harness: 'codex' }));
  standIn().settle(`${R}-write`, 'succeeded', {
    startedAt: AT,
    spawnedAt: AT,
    endedAt: ENDED,
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] },
  });
  fs.mkdirSync(path.join(root, 'runs', R, 'artifacts', 'write'), { recursive: true });
  fs.writeFileSync(path.join(root, 'runs', R, 'artifacts', 'write', 'shot.png'), 'png');
  plantRun(
    root,
    R,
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

test('the run read alone and the run in the list carry the same metadata, resourceVersion included, and the same status, once its files were listed', async () => {
  for (const address of ['/api/runs', `/api/runs/${R}`]) await read(address);
  const listed = (await read<RunList>('/api/runs')).items.find((item) => item.metadata.name === R);
  const alone = await read<Run>(`/api/runs/${R}`);
  assert.ok(listed, 'the run is listed');
  assert.deepEqual(listed.metadata, alone.metadata);
  const { wallMs: _wallMs, clock: _clock, storage, ...aloneStatus } = alone.status;
  const withoutProducts = { ...aloneStatus, steps: aloneStatus.steps.map(({ products: _products, ...step }) => step) };
  assert.deepEqual(
    listed.status,
    withoutProducts,
    "but for what each step's files come to and what the run holds on the disk, which only the run's own read carries",
  );
  assert.deepEqual(storage?.products, { count: 1, size: 3 }, 'the one file it left, summed on its own read');
});

test("a finished run's own read carries the clock the list froze at its finish", async () => {
  const listed = (await read<RunList>('/api/runs?fieldSelector=status.state%3Dfinished')).items.find((item) => item.metadata.name === R);
  const alone = await read<Run>(`/api/runs/${R}`);
  assert.ok(listed?.status.wallMs !== undefined && listed.status.clock !== undefined, 'the list carries the frame');
  assert.deepEqual(alone.status.wallMs, listed.status.wallMs);
  assert.deepEqual(alone.status.clock, listed.status.clock);
  assert.equal(alone.status.clock?.wallMs, alone.status.wallMs);
  assert.equal(alone.status.wallMs, Date.parse(ENDED) - Date.parse(AT), 'frozen at its finish, not measured to the read');
});
