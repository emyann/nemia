/**
 * A run read alone while it is being removed is the run or a 404, never a run left unjudged: found, then gone with the steps it froze
 * before it is judged, it answers `NotFound`, as it would asked a moment later.
 *
 * A boundary test because its engine is made by hand: the runtime's test engine, but for a `list` that removes the run as it is asked,
 * between finding the run and judging it, which the stand-in has no way to be told. The place is the test place.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { Status } from 'objects';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { dropRun, plantRun, testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';
import { Engine } from '../store.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);

const R = 'rm-midway';
/** A digest of steps no frozen folder holds, as the steps of a run are once they went with it. */
const GONE = 'e'.repeat(64);

const planted = () =>
  plantRun(
    root,
    R,
    JSON.stringify({
      id: R,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', R, 'work'),
      brief: 'Remove it.',
      createdAt: '2026-11-04T10:00:00.000Z',
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: GONE,
      steps: { write: { taskId: null } },
    }),
  );

/** The app over an engine that does `during` as a read lists the run's tasks, once it has found the run. */
const appDuring = (during: () => void) => {
  const e = engineFor(standIn());
  const list: typeof e.list = (ids) => Effect.suspend(() => (during(), e.list(ids)));
  return appOver(standIn(), stand(), Layer.succeed(Engine)({ ...e, list }));
};

test('REFUSED 404: a run removed between being found and being judged, where one still there is left unjudged, 502', async () => {
  planted();
  const there = await appDuring(() => undefined).request(`/api/runs/${R}`);
  assert.equal(there.status, 502, 'its steps do not read, and it is there');
  for (const address of [`/api/runs/${R}`, `/api/namespaces/default/runs/${R}`]) {
    planted();
    const res = await appDuring(() => dropRun(root, R)).request(address);
    assert.equal(res.status, 404, await res.clone().text());
    assert.equal(((await res.json()) as Status).reason, 'NotFound');
  }
});
