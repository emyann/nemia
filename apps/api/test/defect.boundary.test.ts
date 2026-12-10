/**
 * A 500 the `Api` answers for a defect, which HttpApi answers with no body, says the defect beside its request line, at Error, with its
 * stack (`causesKept` and `causesSaid`, src/objects/serve.ts). A boundary test: the runtime's stand-in models no engine whose call
 * throws as no refusal does, so the engine here is the stand-in with each call made to throw by hand.
 */
import { root } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect, Layer, Logger, References } from 'effect';
import { keepSteps, plantRun } from 'agent-orchestrator/testing';
import { testEngine } from 'agent-runtime/testing';
import { appOf, liveOf } from '../src/app.ts';
import { Engine } from '../src/store.ts';

/** A line the app said: its level, its message, and the annotations the fiber carried when it was said. */
type Said = { level: string; text: string; annotations: Record<string, unknown> };

/**
 * The engine over the runtime's stand-in, each of its calls throwing `broke` as no refusal does, but its count of reads, which every
 * request reads before its handler runs.
 * @param broke What each call throws.
 */
const engineThrowing = (broke: Error) =>
  Layer.effect(Engine)(
    Effect.gen(function* () {
      const e = yield* Engine;
      return new Proxy(e, {
        get: (on, key) => {
          const value: unknown = Reflect.get(on, key);
          if (key === 'io' || typeof value !== 'function') return value;
          return () => {
            throw broke;
          };
        },
      });
    }),
  ).pipe(Layer.provide(Engine.over(testEngine().layer)));

/**
 * An app over the live layer and `engine`, whose lines are kept in `said` rather than printed, and the lines it has said so far.
 * @param engine The engine the app's handlers read.
 */
function appSaying(engine: Layer.Layer<Engine>) {
  const said: Said[] = [];
  const keeper = Logger.make<unknown, void>(({ message, logLevel, fiber }) =>
    said.push({
      level: logLevel,
      text: (Array.isArray(message) ? message : [message]).join(' '),
      annotations: { ...fiber.getRef(References.CurrentLogAnnotations) },
    }),
  );
  return { ...appOf(Layer.mergeAll(liveOf(), engine, Logger.layer([keeper]))), said };
}

test('a 500 the Api answered with no body, for a defect, says the defect beside its request line, at Error, its stack whole', async () => {
  const broke = new Error('the engine broke as no refusal does');
  plantRun(
    root,
    'req-broke',
    JSON.stringify({
      id: 'req-broke',
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', 'req-broke', 'work'),
      brief: 'Break.',
      createdAt: '2026-10-04T10:00:00.000Z',
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: 'req-broke-write' } },
    }),
  );
  const { app, said } = appSaying(engineThrowing(broke));
  const res = await app.request('/api/namespaces/default/runs/req-broke');
  assert.equal(res.status, 500);
  assert.equal(await res.text(), '', 'a defect is answered with no body');
  assert.equal(said.length, 2, `the request line and the defect, nothing else: ${JSON.stringify(said)}`);
  assert.ok(
    said.some((line) => line.text.startsWith('GET /api/namespaces/default/runs/req-broke 500 ')),
    `the request line: ${JSON.stringify(said)}`,
  );
  const defect = said.find((line) => line.annotations['exception.stacktrace'] !== undefined);
  assert.ok(defect, `a line says the defect: ${JSON.stringify(said)}`);
  assert.equal(defect.level, 'Error');
  assert.equal(defect.annotations['exception.type'], 'Error');
  const stack = String(defect.annotations['exception.stacktrace']);
  assert.ok(stack.includes(broke.message), 'its stack says the defect');
  assert.ok(stack.includes('defect.boundary.test.ts'), 'and where it was thrown');
  assert.ok(defect.text.includes(stack), 'and the line itself carries the stack, for a log read as text');
});
