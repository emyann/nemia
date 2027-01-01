/**
 * A sample checked in a real worker thread (sample-check.verb.ts): stopped at its time and at its memory with this thread free meanwhile,
 * two at once, ended whatever its end and started once. `process`'s `worker` event hands over each worker as it is made, whose `threadId`
 * is -1 once its thread is gone. And what the real check finds of a whole preview.
 */
import { afterEach, beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Worker } from 'node:worker_threads';
import { Effect, Fiber } from 'effect';
import type { ViewPreviewAsked } from 'objects';
import { importsIn } from 'test-kit/imports';
import { viewPreviewed } from './preview.verb.ts';
import { SAMPLE_LIMITS, sampleChecked, type SampleLimits } from './sample-check.verb.ts';
import type { FieldGiven } from './sample-fault.ts';

/** Every worker made by the test running now, and how many were alive as each was. */
let made: { readonly worker: Worker; readonly alive: number }[] = [];
const alive = () => made.filter(({ worker }) => worker.threadId !== -1).length;
const onWorker = (worker: Worker) => void made.push({ worker, alive: alive() + 1 });
beforeEach(() => {
  made = [];
  process.on('worker', onWorker);
});
afterEach(() => {
  process.off('worker', onWorker);
});

/** `work`, with how long it took and the longest this thread's loop was held meanwhile. */
const loopDuring = async <A>(work: () => Promise<A>) => {
  let last = performance.now();
  let held = 0;
  let on = true;
  const turn = () => {
    const now = performance.now();
    held = Math.max(held, now - last);
    last = now;
    if (on) setImmediate(turn);
  };
  setImmediate(turn);
  const from = performance.now();
  const answer = await work();
  on = false;
  return { answer, took: performance.now() - from, held: Math.max(held, performance.now() - last) };
};

/** A pattern written to backtrack, and a text it never ends on. */
const ENDLESS: FieldGiven = { name: 'a', schema: { type: 'string', pattern: '^(a+)+$' }, value: `${'a'.repeat(60)}!` };
/** Items compared each with every other, as an output at its limit holds them. */
const COMPARED: FieldGiven = {
  name: 'a',
  schema: { type: 'array', uniqueItems: true },
  value: Array.from({ length: 9000 }, (_, i) => [i]),
};
/** Lists in lists, whose checker is far larger than they are. */
const NESTED: FieldGiven = {
  name: 'a',
  schema: Array.from({ length: 1300 }).reduce<Record<string, unknown>>((items) => ({ type: 'array', items }), { type: 'string' }),
  value: [],
};

const within = (limits: Partial<SampleLimits>) => ({ ...SAMPLE_LIMITS, ...limits });

test('the worker loads ajv and its own thread, and nothing it could write a file or reach the store with', () => {
  const program = fs.readFileSync(new URL('./sample-worker.verb.ts', import.meta.url), 'utf8');
  assert.deepEqual(
    importsIn(program).flatMap(({ spec, typeOnly }) => (typeOnly ? [] : [spec])),
    ['node:worker_threads', 'ajv'],
  );
});

describe('a check is stopped at its limits, and holds no one else', () => {
  for (const [what, field] of [
    ['a pattern written to backtrack', ENDLESS],
    ['a list whose items are compared with one another', COMPARED],
  ] as const)
    test(`${what}: stopped at its time, this thread free meanwhile, its worker gone and not started again`, async () => {
      const { answer, took, held } = await loopDuring(() => Effect.runPromise(sampleChecked([field], within({ ms: 400 }))));
      assert.equal(answer, 'time');
      assert.ok(took >= 400, `it ran its whole time: ${took} ms`);
      assert.ok(held < took / 2, `the loop was held ${held} ms of ${took}`);
      assert.deepEqual([made.length, alive()], [1, 0]);
    });

  test('a schema whose check takes more than its memory: stopped there, and this process lives', async () => {
    const answer = await Effect.runPromise(sampleChecked([NESTED], within({ ms: 60_000, heapMb: 24 })));
    assert.ok(answer === 'memory', JSON.stringify(answer).slice(0, 200));
    assert.deepEqual([made.length, alive()], [1, 0]);
  });

  test('a value nested deeper than a worker can be handed: said so, and no worker left', async () => {
    const value = JSON.parse('['.repeat(20_000) + ']'.repeat(20_000)) as unknown;
    assert.equal(await Effect.runPromise(sampleChecked([{ name: 'a', schema: {}, value }])), 'depth');
    assert.equal(alive(), 0);
  });

  test('five slow checks: two at once, each other waiting for one to end, the loop free throughout', async () => {
    const five = Effect.all(
      Array.from({ length: 5 }, () => sampleChecked([ENDLESS], within({ ms: 300 }))),
      { concurrency: 'unbounded' },
    );
    const { answer, took, held } = await loopDuring(() => Effect.runPromise(five));
    assert.deepEqual(answer, ['time', 'time', 'time', 'time', 'time']);
    assert.deepEqual([made.length, Math.max(...made.map((one) => one.alive)), alive()], [5, 2, 0]);
    assert.ok(took >= 900, `three turns of its time: ${took} ms`);
    assert.ok(held < 300, `the loop was held ${held} ms, and a check takes 300`);
  });

  test('a request called off ends its worker, and leaves its turn to the next', async () => {
    const fiber = Effect.runFork(sampleChecked([ENDLESS], within({ ms: 60_000 })));
    await new Promise<void>((resolve) => process.once('worker', () => resolve()));
    await Effect.runPromise(Fiber.interrupt(fiber));
    assert.deepEqual([made.length, alive()], [1, 0]);
    assert.deepEqual(await Effect.runPromise(sampleChecked([{ name: 'a', schema: { type: 'string' }, value: 'x' }])), []);
  });
});

describe('what the check finds of a preview', () => {
  const schemaOf = (properties: Record<string, unknown>) => ({
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const found: readonly (readonly [string, Omit<ViewPreviewAsked, 'use'>, readonly unknown[], RegExp, readonly string[]])[] = [
    [
      'two fields of the wrong type, each at its place',
      { schema: schemaOf({ a: { type: 'string' }, b: { type: 'array', items: { type: 'integer' } } }), output: { a: 1, b: [1, 'x'] } },
      [
        ['output', '/a'],
        ['output', '/b/1'],
      ],
      /string/,
      ['Invalid', 'Invalid'],
    ],
    [
      'a text its pattern refuses',
      { schema: schemaOf({ a: { type: 'string', pattern: '^b' } }), output: { a: 'a' } },
      [['output', '/a']],
      /pattern/,
      ['Invalid'],
    ],
    [
      "a union none of whose branches takes the value: the union's own words, not its first branch's",
      { schema: schemaOf({ a: { anyOf: [{ type: 'string' }, { type: 'null' }] } }), output: { a: 1 } },
      [['output', '/a']],
      /anyOf/,
      ['Invalid'],
    ],
    [
      'an example its own schema refuses: to be mended in the schema',
      { schema: schemaOf({ a: { type: 'integer', examples: ['x'] } }) },
      [['output', '/a']],
      /examples.*save/,
      ['Unsampled'],
    ],
    [
      'a pattern the text made for it breaks, which a save takes: said so',
      { schema: schemaOf({ a: { type: 'string', pattern: '^[a-z]+$' } }) },
      [['output', '/a']],
      /save/,
      ['Unsampled'],
    ],
    [
      'a type there is not, which a save takes: said so',
      { schema: schemaOf({ a: { type: 'text' }, b: { type: 'string' } }) },
      [['schema', 'a']],
      /save/,
      ['Uncheckable'],
    ],
    [
      'a pattern that is no expression',
      { schema: schemaOf({ a: { type: 'string', pattern: '(' } }) },
      [['schema', 'a']],
      /save/,
      ['Uncheckable'],
    ],
    [
      'a wrong value beside a view that is refused: both',
      { schema: schemaOf({ a: { type: 'string' } }), view: {}, output: { a: 1 } },
      [
        ['view', null],
        ['output', '/a'],
      ],
      /root/,
      ['Invalid', 'Invalid'],
    ],
  ];
  for (const [what, asked, places, said, reasons] of found)
    test(what, async () => {
      const { refusals, drawn } = await Effect.runPromise(viewPreviewed({ ...asked, use: 'closeout' }));
      assert.deepEqual(
        refusals.map(({ of, node }) => [of, node]),
        places,
      );
      assert.deepEqual(
        refusals.map(({ reason }) => reason),
        reasons,
      );
      assert.match(refusals[0]?.message ?? '', said);
      assert.equal(drawn, null);
    });
});
