/**
 * What an engine's pass reads of a store of settled tasks, on the files store and through the meter (`Engine.io()`): once
 * a pass has folded a settled task, the passes after it read only the feed's new bytes and the journals the feed names, each whole,
 * until the engine is made again (`core/engine/memo.ts`): the files store keeps a settled task's journal only once it is read on two
 * passes running (`journalReader` in `core/engine/journal.ts`), so one read again on one pass alone is read from its file.
 *
 * The harness is a `AsyncRunner` that lists nothing and refuses every spawn, so each task settles on its first pass and
 * the only bytes a pass reads are the journal's: a detached harness would read its run files through the same meter.
 */
import { Effect } from 'effect';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Engine, Journal, TaskId } from '../src/index.ts';
import { nameFor } from '../src/core/name.ts';
import { scratch } from 'test-kit/scratch';
import { asyncOps, type AsyncRunner } from './promise-runner.ts';
import { builtEngine } from './engine.ts';
import { story } from 'test-kit/checkpoints';

const refusing: AsyncRunner = {
  spawn: async () => {
    throw Object.assign(new Error('not today'), { refused: true });
  },
  observe: async () => new Map(),
  stop: async () => {},
  logs: async () => '',
};

const N = 40;

/**
 * An entry a settled task still takes, appended to `id`'s journal under `root` through the Task door, as another writer would: what
 * it measured. A task is filed once (`appendRefusal`), so this is how a write reaches a settled task's journal.
 */
const measuredInto = (root: string, id: string) =>
  Effect.runPromise(
    Effect.flatMap(Effect.service(Journal), (journal) =>
      journal.append(TaskId.read(id), { kind: 'measured', at: new Date().toISOString(), attempt: 1, usage: { costUsd: 1 } }),
    ).pipe(Effect.provide(Journal.files(root))),
  );

/**
 * A store of `N` tasks that settled on the first pass, and an engine whose second pass has folded each once more (the feed names each
 * settling) and whose third has skipped each, and so marked it: the store holds a mark of every task.
 */
const settledStore = async () => {
  const root = scratch('ae-memo-root-');
  const cwd = scratch('ae-memo-cwd-');
  const engine = builtEngine(Engine.layer({ root, harnesses: { refusing: asyncOps(refusing) } }));
  const ids: string[] = [];
  for (let i = 0; i < N; i++) ids.push(await Effect.runPromise(engine.file({ brief: `task ${i}`, cwd })));
  const first = await Effect.runPromise(engine.tick());
  assert.equal(first.views.length, 0, 'every task settled on the first pass');
  await Effect.runPromise(engine.tick());
  await Effect.runPromise(engine.tick());
  return { root, cwd, engine, ids };
};

const sizeOf = (file: string) => fs.statSync(file).size;

describe("a quiet board costs nothing per pass, and one append costs the feed's new bytes and the one journal it names, read whole", () => {
  let root!: string;
  let engine!: import('../src/index.ts').EngineShape;
  let ids!: string[];
  beforeAll(async () => {
    const t = teardowns();
    ({ root, engine, ids } = await settledStore());
    return t.end;
  });
  const s = story(test);
  s.test('a pass over settled tasks nothing has written to reads no journal, and nothing of a feed with nothing new', async () => {
    const before = Effect.runSync(engine.io());
    const report = await Effect.runPromise(engine.tick());
    const after = Effect.runSync(engine.io());
    assert.equal(report.tasks, N, 'every task is still counted');
    assert.deepEqual(report.refused, [], 'and no skipped task is refused');
    assert.equal(after.bytesRead - before.bytesRead, 0, 'no byte read');
    assert.equal(after.reads - before.reads, 0, 'no read made');
  });
  s.test(
    "an entry appended to a settled task's journal: the next pass reads the feed's new bytes and that one journal whole, once each",
    async () => {
      const feed = path.join(root, 'feed.jsonl');
      const feed0 = sizeOf(feed);
      const journalFile = path.join(root, 'tasks', `${ids[7]}.jsonl`);
      const journal0 = sizeOf(journalFile);
      await measuredInto(root, ids[7]);
      const grown = sizeOf(feed) - feed0;
      assert.ok(grown > 0, 'the entry was written to the feed');
      const appended = sizeOf(journalFile) - journal0;
      assert.ok(appended > 0, 'the entry was written to the journal');

      const before = Effect.runSync(engine.io());
      await Effect.runPromise(engine.tick());
      const after = Effect.runSync(engine.io());
      assert.equal(
        after.bytesRead - before.bytesRead,
        grown + sizeOf(journalFile),
        `read ${after.bytesRead - before.bytesRead}; the feed grew ${grown} and the journal is read whole once, as no pass before read it`,
      );
      assert.equal(after.reads - before.reads, 2, "the feed's new bytes, then the one journal it names, once");
    },
  );
  s.test('a settled task is not kept after the pass that saw it settle: each view of it reads its whole journal', async () => {
    const file = path.join(root, 'tasks', `${ids[3]}.jsonl`);
    for (const round of [1, 2]) {
      const before = Effect.runSync(engine.io());
      await Effect.runPromise(engine.view(ids[3]));
      const after = Effect.runSync(engine.io());
      assert.equal(after.reads - before.reads, 1, `view ${round} reads the journal`);
      assert.equal(after.bytesRead - before.bytesRead, sizeOf(file), `view ${round} reads the whole journal`);
    }
  });
  s.test('the pass after it reads nothing: folded, the task is skipped again', async () => {
    const again = Effect.runSync(engine.io());
    await Effect.runPromise(engine.tick());
    assert.equal(Effect.runSync(engine.io()).bytesRead - again.bytesRead, 0, 'folded, it is skipped again');
  });
  s.test('a settled task viewed on two passes running is held: its view on the third reads nothing', async () => {
    const file = path.join(root, 'tasks', `${ids[3]}.jsonl`);
    const second = Effect.runSync(engine.io());
    await Effect.runPromise(engine.view(ids[3]));
    assert.equal(
      Effect.runSync(engine.io()).bytesRead - second.bytesRead,
      sizeOf(file),
      'viewed on the pass before, it is read whole once more',
    );
    await Effect.runPromise(engine.tick());
    const third = Effect.runSync(engine.io());
    await Effect.runPromise(engine.view(ids[3]));
    const after = Effect.runSync(engine.io());
    assert.deepEqual([after.reads - third.reads, after.bytesRead - third.bytesRead], [0, 0], 'held, its view reads nothing');
  });
  s.test('a held task no pass views is let go: two passes on, its view reads its whole journal', async () => {
    const file = path.join(root, 'tasks', `${ids[3]}.jsonl`);
    await Effect.runPromise(engine.tick());
    await Effect.runPromise(engine.tick());
    const before = Effect.runSync(engine.io());
    await Effect.runPromise(engine.view(ids[3]));
    assert.equal(Effect.runSync(engine.io()).bytesRead - before.bytesRead, sizeOf(file), 'let go, it is read whole');
  });
});

/** The tasks whose journals `opened` was asked to open, by id. */
const journalsOpened = (opened: { mock: { calls: unknown[][] } }) => [
  ...new Set(
    opened.mock.calls.flatMap(([file]) =>
      typeof file === 'string' && file.includes(`${path.sep}tasks${path.sep}`) ? path.basename(file, '.jsonl') : [],
    ),
  ),
];

const freshEngine = (root: string, runner: AsyncRunner = refusing) =>
  builtEngine(Engine.layer({ root, harnesses: { refusing: asyncOps(runner) } }));

describe('a fresh engine on a settled store: what its first passes read, with a feed beside the journals and with none', () => {
  test("a fresh engine's first pass opens no settled journal: it reads the store's marks once, and the journal of the one task filed since", async () => {
    const { root, cwd, ids, engine: earlier } = await settledStore();
    const late = await Effect.runPromise(earlier.file({ brief: 'filed after', cwd }));
    const engine = freshEngine(root);
    const opened = vi.spyOn(fs, 'openSync');
    try {
      const before = Effect.runSync(engine.io());
      await Effect.runPromise(engine.tick());
      const first = Effect.runSync(engine.io());
      assert.deepEqual(journalsOpened(opened), [late], 'only the task the store holds no mark of is opened');
      const marks = sizeOf(path.join(root, 'settled.jsonl'));
      const settled = ids.reduce((sum, id) => sum + sizeOf(path.join(root, 'tasks', `${id}.jsonl`)), 0);
      const read = first.bytesRead - before.bytesRead;
      assert.ok(read >= marks, 'the marks file is read');
      assert.ok(
        read < marks + settled,
        `read ${read}: the marks (${marks}) and one journal, where the ${ids.length} settled ones hold ${settled}`,
      );
      opened.mockClear();
      await Effect.runPromise(engine.tick());
      assert.deepEqual(journalsOpened(opened), [late], 'its second pass folds the one task its own first pass wrote to, and no other');
    } finally {
      opened.mockRestore();
    }
  });
  test('a settled task appended to since its mark is folded by a fresh engine, once, and marked again: the pass after reads none', async () => {
    const { root, ids } = await settledStore();
    await measuredInto(root, ids[7]);
    const opened = vi.spyOn(fs, 'openSync');
    try {
      const engine = freshEngine(root);
      await Effect.runPromise(engine.tick());
      assert.deepEqual(journalsOpened(opened), [ids[7]], 'only the task whose journal is not the size its mark says is opened');
      opened.mockClear();
      await Effect.runPromise(engine.tick());
      assert.deepEqual(journalsOpened(opened), [], 'folded, it is skipped again');
      await Effect.runPromise(freshEngine(root).tick());
      assert.deepEqual(journalsOpened(opened), [], 'and marked again: the next fresh engine opens no journal');
    } finally {
      opened.mockRestore();
    }
  });
  test("a harness that lists a marked task's session has that task folded and its session let go of, once", async () => {
    const { root, ids } = await settledStore();
    const released: string[] = [];
    const listing: AsyncRunner = {
      ...refusing,
      observe: async () => new Map([[nameFor(ids[2], 1), { sessionId: 'listed', state: 'completed' as const }]]),
      release: async (session) => {
        released.push(session.sessionId);
      },
    };
    const opened = vi.spyOn(fs, 'openSync');
    try {
      await Effect.runPromise(freshEngine(root, listing).tick());
      assert.deepEqual(journalsOpened(opened), [ids[2]], 'only the task whose session the harness lists is opened');
      assert.deepEqual(released, ['listed'], 'and its session is let go of');
    } finally {
      opened.mockRestore();
    }
  });
  test('a fresh engine on a store whose journals have no feed beside them reads the feed from its start once one is written: a marked task appended to is folded again', async () => {
    const { root, ids } = await settledStore();
    fs.rmSync(path.join(root, 'feed.jsonl'));
    const engine = builtEngine(Engine.layer({ root, harnesses: { refusing: asyncOps(refusing) } }));
    await Effect.runPromise(engine.tick());
    assert.equal(fs.existsSync(path.join(root, 'feed.jsonl')), false, 'its first pass wrote no feed');
    const journal = path.join(root, 'tasks', `${ids[5]}.jsonl`);
    await measuredInto(root, ids[5]);
    const before = Effect.runSync(engine.io());
    await Effect.runPromise(engine.tick());
    const read = Effect.runSync(engine.io()).bytesRead - before.bytesRead;
    assert.equal(
      read,
      sizeOf(path.join(root, 'feed.jsonl')) + sizeOf(journal),
      `read ${read}: the feed written since, from its start, and the one journal it names, whole`,
    );
  });
});
