/**
 * The memory the journal keeps: reading many finished tasks that share one brief leaves the runtime holding no resolved entry of
 * them, whatever their count, and the briefs held for a moment are one text.
 */
import { Effect } from 'effect';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Journal } from '../src/core/engine/journal.ts';
import { TaskId } from '../src/core/model.ts';
import type { Event } from '../src/core/domain.ts';
import { scratch } from 'test-kit/scratch';

v8.setFlagsFromString('--expose-gc');
const collect = () => {
  const gc = vm.runInNewContext('gc') satisfies () => void;
  gc();
  gc();
  return v8.getHeapStatistics().used_heap_size;
};

const PARTS = ['a'.repeat(64_000) + '\n', 'b'.repeat(64_000) + '\n', 'short\n'];
const BRIEF = PARTS.join('');
const filed = () =>
  ({
    kind: 'filed',
    at: '2026-10-05T00:00:00Z',
    brief: BRIEF,
    cwd: '/r',
    config: { model: 'opus' },
    queued: false,
  }) satisfies Event;

const ids = (n: number) => Array.from({ length: n }, (_, at) => `f-${String(at).padStart(3, '0')}`);

test('the heap kept after reading finished tasks that share one brief does not grow with their count', async () => {
  const root = scratch('ae-brief-memory-');
  const journal = Journal.files(root);
  const all = ids(220);
  await Effect.runPromise(
    Effect.forEach(
      all,
      (id) =>
        Effect.gen(function* () {
          const j = yield* Journal;
          yield* j.append(TaskId.read(id), filed(), PARTS);
          yield* j.append(TaskId.read(id), { kind: 'settled', at: '2026-10-05T00:00:01Z', outcome: 'succeeded' } satisfies Event);
        }),
      { discard: true },
    ).pipe(Effect.provide(journal)),
  );
  const kept = async (n: number) => {
    const fresh = Journal.files(root);
    const before = collect();
    const held = await Effect.runPromise(
      Effect.forEach(all.slice(0, n), (id) => Effect.flatMap(Journal, (j) => j.read(TaskId.read(id)))).pipe(Effect.provide(fresh)),
    );
    const after = collect();
    assert.equal(held.length, n);
    return { held, grown: after - before };
  };
  const few = await kept(20);
  const many = await kept(220);
  const bound = (200 * BRIEF.length) / 10;
  assert.ok(
    many.grown - few.grown < bound,
    `220 tasks kept ${many.grown - few.grown} bytes more than 20, where each brief is ${BRIEF.length}`,
  );
  const texts = new Set(many.held.map((events) => (events[0] as { brief: string }).brief));
  assert.equal(texts.size, 1);
});
