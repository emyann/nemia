/**
 * `GET /api/runs/:name` answers the run as one object (`nemia get runs/<name>`'s, the package's `Run`) and takes no view.
 * `GET /api/runs/:name/record` answers the record part as `nemia record` prints it, and the parts it is asked for beside it.
 *
 * On the stand-ins: the runtime's test engine, its task filed and settled by hand, and the test place, under the records this file seeds.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { plantRecord, runKey, testPlace, keepSteps } from 'agent-orchestrator/testing';
import { recordOf, RunObject } from 'agent-orchestrator';
import type { Run as RunAnswer } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));
const runWith = runOver(() => stand().layer);

const R = 'r-show';
/** A run's record of one step, its task `t-<id>`. */
const record = (id: string) => ({
  id,
  repo: '/code/app',
  workspace: '/code/app',
  baseRef: 'abc123',
  branch: 'main',
  isolate: true,
  brief: 'Show it',
  workflowDir: path.join(root, 'no-such-workflow'),
  createdAt: '2026-11-02T06:00:00.000Z',
  stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'claude' }]),
  steps: { implement: { taskId: `t-${id}` } },
});
fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
plantRecord(root, runKey(R), JSON.stringify(record(R)));
beforeEachTest(() => {
  Effect.runSync(engine().file({ id: `t-${R}`, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(`t-${R}`, 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Built it.', needs: null, artifacts: [] },
  });
});

test("the run's route answers the run object, nemia/v1's Run, as nemia get runs/<name> prints it", async () => {
  const res = await app().request(`/api/runs/${R}`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as RunAnswer;
  assert.deepEqual(Schema.decodeUnknownSync(RunObject.Run)(body), body, "the package's Run decodes the answer");
  assert.equal(body.apiVersion, 'nemia/v1');
  assert.equal(body.kind, 'Run');
  assert.equal(body.metadata.name, R);
});

test('REFUSED: no such run, or a path made of an id, is a 404', async () => {
  assert.equal((await app().request('/api/runs/r-nowhere')).status, 404, 'no such run');
  assert.equal((await app().request(`/api/runs/..%2Fruns%2F${R}`)).status, 404, 'a path is no id');
});

test('the run takes no view: `?view=` and `?raw=` are no query of its endpoint, which answers the object whatever they say', async () => {
  for (const query of ['view=page', 'view=frob', 'raw=true']) {
    const res = await app().request(`/api/runs/${R}?${query}`);
    assert.equal(res.status, 200, query);
    assert.equal(((await res.json()) as RunAnswer).kind, 'Run', `${query}: the object`);
  }
});

test("GET /api/runs/:name/record?include=timeline answers where the run's time went, which the run object no longer holds", async () => {
  const res = await app().request(`/api/runs/${R}/record?include=timeline`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    timeline: { rounds: unknown[]; run: { tasks: number }; slot: unknown; steps: { name: string; tries: unknown[] }[] };
  };
  assert.deepEqual(Object.keys(body), ['timeline'], 'the part asked, and none beside it');
  assert.deepEqual(Object.keys(body.timeline), ['rounds', 'run', 'slot', 'steps']);
  assert.deepEqual(
    body.timeline.steps.map((x) => [x.name, x.tries.length]),
    [['implement', 1]],
    "each step by its name, in the workflow's order, with its tries on the clock",
  );
  assert.equal(body.timeline.run.tasks, 1);
  const both = await (await app().request(`/api/runs/${R}/record?include=record,lines,concluded,timeline`)).json();
  assert.deepEqual(Object.keys(both as object), ['record', 'lines', 'concluded', 'timeline'], 'each part asked');
  const object = (await (await app().request(`/api/runs/${R}`)).json()) as RunAnswer;
  assert.equal('timeline' in object.status, false, "the run's status holds no timeline");
  assert.deepEqual(
    object.status.steps.map((x) => 'timeline' in x),
    [false],
    "nor does a step's",
  );
});

test("GET /api/runs/:name/record answers the run's record as nemia record prints it; no such run a 404, a part it has not a 400", async () => {
  const res = await app().request(`/api/runs/${R}/record`);
  assert.equal(res.status, 200);
  const printed = await runWith(engine(), recordOf(R));
  assert.deepEqual(
    await res.json(),
    { record: JSON.parse(JSON.stringify(printed)) },
    'the record nemia record prints, and no part beside it',
  );
  assert.deepEqual(
    Object.keys((await (await app().request(`/api/runs/${R}/record?include=record,lines,concluded`)).json()) as object),
    ['record', 'lines', 'concluded'],
    'each part asked',
  );
  assert.equal((await app().request(`/api/runs/${R}/record?include=nonesuch`)).status, 400, 'a part it has not');
  assert.equal((await app().request('/api/runs/r-nowhere/record')).status, 404, 'no such run');
});
