/**
 * The files a closeout handed on, on the step's route: each with why, and its before with the address that serves it; and which reads of
 * a run ask its place for that. The rule that pairs them is the orchestrator's.
 *
 * On the stand-ins: the runtime's test engine, its task settled by hand, and the test place, whose `read` is noted.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService } from 'agent-orchestrator';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import type { StepCloseout } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** A run on a repository whose base holds `card.png`, its step `implement` signed off naming the picture it changed; and its api. */
function paired(id: string) {
  const repo = scratch('nemia-api-paired-');
  const baseRef = stand().world.repository(repo, { 'web/card.png': 'was' });
  const files = path.join(root, 'runs', id, 'artifacts', 'implement', 'web');
  fs.mkdirSync(files, { recursive: true });
  fs.writeFileSync(path.join(files, 'card.png'), 'is now');
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef,
      branch: 'main',
      isolate: true,
      brief: 'Draw it.',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-12-02T06:00:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'implement', kind: 'step', after: [], body: 'Draw it.', harness: 'claude' }]),
      steps: { implement: { taskId: `t-${id}` } },
    }),
  );
  Effect.runSync(engineFor(engine()).file({ id: `t-${id}`, brief: 'Do it.', cwd: repo, harness: 'claude' }));
  const artifacts = [{ path: 'web/card.png', says: 'The title wraps.', before: null }];
  engine().settle(`t-${id}`, 'succeeded', { exitCode: 0, closeout: { outcome: 'done', summary: 'Drew it.', needs: null, artifacts } });
  const asks: string[] = [];
  const { place } = stand();
  const noting = PlaceService.layer({
    ...place,
    ask: (verb, request, options) => {
      if (verb === 'read') asks.push(verb);
      return place.ask(verb, request, options);
    },
  });
  return { app: appOver(engine(), stand(), noting), asks };
}

test('a picture the step changed carries its sentence and its before, whose address serves the picture as the base has it', async () => {
  const { app } = paired('paired-served');
  const res = await app.request('/api/runs/paired-served/steps/implement?include=artifacts');
  assert.equal(res.status, 200, await res.clone().text());
  const [tried] = ((await res.json()) as { tries: { closeout: StepCloseout }[] }).tries;
  const [file] = tried?.closeout.artifacts ?? [];
  assert.equal(file?.says, 'The title wraps.');
  const before = file.before;
  assert.ok(before && 'url' in before, JSON.stringify(file));
  assert.deepEqual([before.path, before.from], ['web/card.png', 'base']);
  assert.equal(await (await app.request(before.url)).text(), 'was');
  assert.ok('url' in file);
  assert.equal(await (await app.request(file.url)).text(), 'is now');
});

test('a list of runs, a run, and a step read without its files ask the place for no file of the base', async () => {
  const { app, asks } = paired('paired-asks');
  const step = '/api/runs/paired-asks/steps/implement';
  for (const url of ['/api/runs', '/api/runs/paired-asks', step, `${step}?include=tries,told`]) {
    const res = await app.request(url);
    assert.equal(res.status, 200, `${url}: ${await res.text()}`);
  }
  assert.deepEqual(asks, []);
  await (await app.request(`${step}?include=artifacts`)).text();
  assert.equal(asks.length, 1, 'the one read that pairs them');
});
