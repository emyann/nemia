/**
 * Context without a wait, as the board reads and writes it: `GET /api/runs/:runId/record?include=concluded`, the section a run started
 * with `--from` would
 * be handed; the Card's `PUT`, a card's `spec.from` set and taken off; and a step's `taskParts` on
 * `GET /api/runs/:id/steps/:step?include=told`, each `## From run` section labelled by how the run was handed it — in the harness's
 * scratch store
 * (`root`), on the stand-ins: the runtime's test engine and the test place.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Card, Status } from 'objects';
import { addToInbox, StoreRoot } from 'agent-orchestrator';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { cardText, keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor } from './placed.ts';
import { objectOf, toldOf } from './run-reads.ts';

/** `program`, one of the package's inbox verbs, run on the harness's store (`root`): its refusal thrown as itself. */
const onStore = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => Effect.runSync(Effect.provideService(program, StoreRoot, root));

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

const JSON_TYPE = { 'content-type': 'application/json' };

const writeRun = (run: { id: string } & Record<string, unknown>) => {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRun(
    root,
    run.id,
    JSON.stringify({
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${run.id}`,
      workflowDir: '/code/app/workflows',
      createdAt: '2026-09-12T00:00:00.000Z',
      steps: { implement: { taskId: null } },
      ...run,
    }),
  );
};

/** A task filed with `brief` and waiting for a slot: the package's engine files every task queued. */
const queuedTask = (taskId: string, brief: string) =>
  Effect.runSync(engine().file({ id: taskId, brief, cwd: '/code/app', harness: 'codex' }));

const section = (run: string, asked: string) =>
  ['', `## From run ${run}`, '', `Words about ${run}.`, '', 'What it was asked, the first line:', '```', asked, '```'].join('\n');

describe("context without a wait: a run's concluded section read, a card's from: set and taken off, and a step's From run sections labelled by how each was handed", () => {
  const s = story(test);
  s.test(
    'GET /api/runs/:runId/record?include=concluded answers the run, whether it succeeded and its section in context words; an unknown run is a 404',
    async () => {
      writeRun({ id: 'source-c1' });
      const res = await app().request('/api/runs/source-c1/record?include=concluded');
      assert.equal(res.status, 200);
      const answer = ((await res.json()) as { concluded: { run: string; succeeded: boolean; section: string } }).concluded;
      assert.equal(answer.run, 'source-c1');
      assert.equal(answer.succeeded, false, 'a run still to start has not succeeded');
      assert.match(answer.section, /^\n## From run source-c1\n/);
      assert.match(answer.section, /Not succeeded, not judged/);

      const missing = await app().request('/api/runs/nobody-z9/record?include=concluded');
      assert.equal(missing.status, 404);
      assert.deepEqual(((await missing.json()) as Status).details, { kind: 'Run', name: 'nobody-z9' });
    },
  );
  s.test(
    'GET /api/runs/:runId/record?include=concluded refuses an id that is not a name, never reading the record a path names — REFUSED: `..%2Fescape`',
    async () => {
      writeRun({ id: '../escape' });
      const res = await app().request('/api/runs/..%2Fescape/record?include=concluded');
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as Status).reason, 'Invalid');
    },
  );
  s.test(
    "PUT /api/namespaces/default/cards/:name sets a card's spec.from, and a write without it takes it off — REFUSED: a run the store does not have is a 404, nothing written",
    async () => {
      writeRun({ id: 'source-f1' });
      const { card } = onStore(addToInbox({ text: 'Read what source-f1 concluded' }));
      const at = `/api/namespaces/default/cards/${card.name}`;
      const read = (await (await app().request(at)).json()) as Card;
      const put = (from: string[]) =>
        app().request(at, {
          method: 'PUT',
          headers: JSON_TYPE,
          body: JSON.stringify({ metadata: {}, spec: { ...read.spec, ...(from.length ? { from } : {}) } }),
        });

      const set = await put(['source-f1']);
      assert.equal(set.status, 200);
      assert.deepEqual(((await set.json()) as Card).spec.from, ['source-f1']);
      assert.match(cardText(root, card.name) ?? '', /^from: source-f1$/m);

      const before = cardText(root, card.name) ?? '';
      const unknown = await put(['nobody-z9']);
      assert.equal(unknown.status, 404);
      const { remedies, ...about } = ((await unknown.json()) as Status).details ?? {};
      assert.deepEqual(about, { kind: 'Run', name: 'nobody-z9', causes: [{ reason: 'FieldValueNotFound', field: 'spec.from' }] });
      assert.equal(remedies?.length, 1, 'served with its way out');
      assert.equal(cardText(root, card.name) ?? '', before, 'a refused from: writes nothing');

      const off = await put([]);
      assert.equal(off.status, 200);
      assert.equal(((await off.json()) as Card).spec.from, undefined);
      assert.doesNotMatch(cardText(root, card.name) ?? '', /^from:/m);
    },
  );
  s.test(
    "a step's taskParts label each From run section by how its run was handed it: waited on for --after, read for --from",
    async () => {
      const brief = ['Do the work.', section('waited-a1', 'Build the cache.'), section('read-b2', 'Measure the cache.'), ''].join('\n');
      queuedTask('t-context', brief);
      writeRun({
        id: 'child-c3',
        after: ['waited-a1'],
        context: ['read-b2'],
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
        steps: { implement: { taskId: 't-context' } },
      });

      const run = await objectOf(app(), 'child-c3');
      assert.deepEqual(run.spec.context, ['read-b2']);
      const parts = (await toldOf(app(), 'child-c3', 'implement')).taskParts ?? [];
      assert.deepEqual(
        parts.map((p) => (p.kind === 'from' ? [p.run, p.how, p.asked] : [p.kind])),
        [['text'], ['waited-a1', 'waited', 'Build the cache.'], ['read-b2', 'read', 'Measure the cache.']],
      );
    },
  );
});
