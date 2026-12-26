/**
 * A person's ask between the verb that writes it and the pass that picks it up (`pendingAsk`): on the list and on the run read alone, from
 * the moment the api accepts it, whoever asked; until the observed status says the try it asked for, with no read of the old state between;
 * and said to every follower of the feed's stream.
 *
 * On the stand-ins, over an app of the file's own whose lists take no pass of their own (`appOf`), so each read is of what the run
 * controller last wrote and a pass runs where a test says.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect, Layer, Stream } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { dropAsk, keepSteps, plantAsk, plantRun, testPlace } from 'agent-orchestrator/testing';
import { story } from 'test-kit/checkpoints';
import { appOf, liveOf } from '../app.ts';
import { feedEvents } from '../gauges/feed.ts';
import { Engine } from '../store.ts';
import { eachTest, engineFor } from '../../test/placed.ts';
import { passed } from '../../test/passed.ts';
import { listedOf, objectOf, stepOf } from '../../test/run-reads.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const seat = eachTest(() => appOf(Layer.mergeAll(liveOf(), Engine.over(standIn().layer), stand().layer)));

const R = 'r-pending';
const at = (s: number) => new Date(Date.parse('2026-09-16T21:00:00.000Z') + s * 1000).toISOString();

const settled = (taskId: string, closeout: object) => {
  Effect.runSync(engineFor(standIn()).file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'codex' }));
  standIn().settle(taskId, 'succeeded', { exitCode: 0, closeout });
};

/** The run: `plan` waiting at its gate, `build` blocked on a question, its record as `build` stands. */
const planted = (build: object, id = R) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Parse the --flag option',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      gates: ['plan'],
      stepsFiles: keepSteps(root, [
        { name: 'plan', after: [], body: 'Plan it.' },
        { name: 'build', after: [], body: 'Build it.' },
        { name: 'review', after: ['plan', 'build'], body: 'Review it.' },
      ]),
      steps: { plan: { taskId: 't-plan' }, build, review: { taskId: null } },
    }),
  );

const post = async (step: string, act: 'approve' | 'retry', body: object, id = R) => {
  const res = await seat().app.request(`/api/namespaces/default/runs/${id}/steps/${step}/${act}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      origin: 'http://localhost:5173',
      host: '127.0.0.1:8787',
    },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 202, await res.clone().text());
};

/** The act each of the run's steps waits to have picked up, by the list and by the run read alone. */
const pending = async (id = R) => {
  const [listed, read] = await Promise.all([listedOf(seat().app, id), objectOf(seat().app, id)]);
  const actsOf = (run: typeof read) =>
    Object.fromEntries(['plan', 'build', 'review'].map((name) => [name, stepOf(run, name).pendingAsk?.act ?? null]));
  assert.deepEqual(actsOf(listed), actsOf(read), 'the list and the run read alone say the same');
  return actsOf(read);
};

describe("a person's ask is served on its step from its acceptance until the run picks it up", () => {
  const s = story(test);
  s.test('an approval and an answer are on their steps at once, with no pass, and no step had one before', async () => {
    settled('t-plan', { outcome: 'done', summary: 'The plan.', needs: null, artifacts: [] });
    settled('t-build', { outcome: 'blocked', summary: 'Half of it.', needs: 'Which database?', artifacts: [] });
    planted({ taskId: 't-build' });
    await passed(seat().runtime);
    assert.deepEqual(await pending(), { plan: null, build: null, review: null });

    await post('plan', 'approve', {});
    await post('build', 'retry', { mode: 'continue', message: 'Postgres.' });
    assert.deepEqual(await pending(), { plan: 'approve', build: 'retry', review: null });
    const { pendingAsk } = stepOf(await objectOf(seat().app, R), 'build');
    assert.ok(!Number.isNaN(Date.parse(pendingAsk?.at ?? '')), 'when it was asked');
  });
  s.test('the try filed and the ask spent, it stands until the pass writes what it observed, then goes', async () => {
    settled('t-build-2', { outcome: 'done', summary: 'Built.', needs: null, artifacts: [] });
    planted({ taskId: 't-build-2', tries: [{ taskId: 't-build', cause: 'continue' }] });
    dropAsk(root, R, 'retry-build-2');
    plantAsk(root, R, 'done/retry-build-2', JSON.stringify({ step: 'build', try: 2, mode: 'continue', at: at(30) }));
    assert.equal((await pending())['build'], 'retry', 'filed, and not observed yet: the old state is not read again');

    await passed(seat().runtime);
    assert.deepEqual(await pending(), { plan: null, build: null, review: null });
  });
});

test("a recheck a pause left for a check it stopped, and an ask taken back, are no person's ask still waiting", async () => {
  const id = 'r-not-theirs';
  const none = { plan: null, build: null, review: null };
  settled('t-plan', { outcome: 'done', summary: 'The plan.', needs: null, artifacts: [] });
  settled('t-build', { outcome: 'done', summary: 'Built.', needs: null, artifacts: [] });
  planted({ taskId: 't-build' }, id);
  await passed(seat().runtime);

  const retry = { step: 'build', try: 2, mode: 'recheck', at: at(30) };
  plantAsk(root, id, 'retry-build-2', JSON.stringify(retry));
  assert.equal((await pending(id))['build'], 'retry', "a person's recheck is served");
  plantAsk(root, id, 'retry-build-2', JSON.stringify({ ...retry, interrupted: 't-build-check' }));
  assert.deepEqual(await pending(id), none, 'the one the pause wrote is not');
  dropAsk(root, id, 'retry-build-2');

  planted({ taskId: 't-build-2', tries: [{ taskId: 't-build', cause: 'round' }] }, id);
  plantAsk(root, id, 'done/retry-build-2', JSON.stringify({ ...retry, takenBack: { at: at(40) } }));
  assert.deepEqual(await pending(id), none, 'taken back, though its try is filed for another reason');
});

test("an ask reaches a follower of the feed's stream before any line is written of it", async () => {
  settled('t-plan', { outcome: 'done', summary: 'The plan.', needs: null, artifacts: [] });
  settled('t-build', { outcome: 'blocked', summary: 'Half of it.', needs: 'Which database?', artifacts: [] });
  planted({ taskId: 't-build' }, 'r-heard');
  await passed(seat().runtime);
  let sent = false;
  const heard = await seat().runtime.runPromise(
    feedEvents(0, [], '20 millis', '10 millis').pipe(
      Stream.tap(() =>
        Effect.promise(async () => {
          if (sent) return;
          sent = true;
          await post('plan', 'approve', {}, 'r-heard');
        }),
      ),
      Stream.filter((m) => m.event === 'asked' && m.data.run === 'r-heard'),
      Stream.take(1),
      Stream.runCollect,
    ),
  );
  assert.deepEqual([...heard], [{ event: 'asked', data: { run: 'r-heard' } }]);
});
