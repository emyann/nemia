/**
 * A list item is sized for a list: no step of a run listed says what its files come to (`products`), at either door of the RunList
 * and by a field, so a list reads no row of a file and no folder; the run's own read (`GET /api/runs/:name`) does.
 *
 * On the stand-ins: the runtime's test engine, its task settled by hand, and the test place, under the record this file seeds.
 */
import { detailsOf, root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Run, RunList, StepRead } from 'objects';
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

/** The picture the step left, as a read says it. */
const shot = {
  path: path.join(root, 'runs', R, 'artifacts', 'write', 'shot.png'),
  relativePath: 'shot.png',
  state: 'kept',
  name: 'shot.png',
  url: `/api/runs/${R}/steps/write/files/shot.png`,
  kind: 'image',
  size: 3,
} as const;

const read = async <T>(address: string) => {
  const res = await app().request(address);
  assert.equal(res.status, 200, `${address}: ${await res.clone().text()}`);
  return (await res.json()) as T;
};

test("the run's own read says what each step's files come to, and no list item at either door or by a field does", async () => {
  const run = await read<Run>(`/api/runs/${R}`);
  const write = run.status.steps.find((step) => step.name === 'write');
  assert.deepEqual(write?.products, { count: 1, size: 3, gone: 0, deeper: false, error: null });
  for (const address of ['/api/runs', '/api/namespaces/default/runs', '/api/runs?fieldSelector=status.state%3Dfinished']) {
    const item = (await read<RunList>(address)).items.find((one) => one.metadata.name === R);
    assert.ok(item, `${address} lists ${R}`);
    assert.ok(item.status.steps.length > 0, `${address}: ${R}'s item has its steps`);
    assert.ok(
      item.status.steps.every((step) => !('products' in step)),
      `${address}: no step of a list item says what its files come to`,
    );
  }
});

test("a step's files are read a page at a time off the step's own read; one whose bytes are gone is a 410 that says it is lost", async () => {
  const folder = path.join(root, 'runs', R, 'artifacts', 'write');
  fs.writeFileSync(path.join(folder, 'notes.md'), 'n');
  const step = `/api/runs/${R}/steps/write`;
  const first = await read<StepRead>(`${step}?include=files&filesLimit=1`);
  assert.deepEqual([first.files?.count, first.files?.size, first.files?.next], [2, 4, 'shot.png']);
  const last = await read<StepRead>(`${step}?include=files&filesLimit=1&filesFrom=shot.png`);
  assert.deepEqual(last.files, { count: 2, size: 4, gone: 0, items: [shot], next: null });
  assert.equal((await app().request(`${step}?include=files&filesLimit=0`)).status, 422);
  assert.equal('files' in (await read<StepRead>(step)), false, 'not asked, they are not listed');

  fs.rmSync(path.join(folder, 'shot.png'));
  const gone = await app().request(shot.url);
  assert.equal(gone.status, 410);
  assert.deepEqual(detailsOf(await gone.json())?.state, 'lost');
  const { url: _url, ...lost } = shot;
  const after = await read<StepRead>(`${step}?include=files&filesFrom=shot.png`);
  assert.deepEqual(after.files, { count: 2, size: 1, gone: 1, items: [{ ...lost, state: 'lost' }], next: null });
});
