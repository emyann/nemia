/**
 * The files store's feed is bounded (`core/engine/feed.ts`, `core/engine/feed-bound.ts`): rotated once its head holds a file's worth
 * of lines, and every rotation keeps only a file's worth of history, so the disk and every read of the whole feed stay near twice
 * that however long the store has run, and a cursor before what is kept has expired and is told so. The bound is shortened to 4 KiB.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Journal } from '../src/core/engine/journal.ts';
import { readFeed } from '../src/core/engine/feed.ts';
import { ioCounts } from '../src/core/engine/tally.ts';
import { scratch } from 'test-kit/scratch';

const FILE = 4096;
const filed = { kind: 'filed', at: '2026-10-05T00:00:00Z', brief: 'b', cwd: '/r', config: {} };
const said = (n: number) => ({ kind: 'input', at: '2026-10-05T00:01:00Z', attempt: 1, text: `n${n} ${'x'.repeat(60)}` });

/** A store with one task, `t`, filed, and then `lines` of input appended through the files store with a bound of `FILE` bytes. */
const store = async (lines: number, fileBytes = FILE) => {
  const root = scratch('ae-feed-bound-');
  const ops = Journal.filesOps(root, undefined, fileBytes);
  await Effect.runPromise(ops.append('t', filed as never));
  for (let n = 1; n <= lines; n++) await Effect.runPromise(ops.append('t', said(n) as never));
  return { root, ops };
};

const size = (root: string, f: string) => (fs.existsSync(path.join(root, f)) ? fs.statSync(path.join(root, f)).size : 0);
const bytesOfRead = (run: () => unknown) => {
  const before = ioCounts().bytesRead;
  run();
  return ioCounts().bytesRead - before;
};

describe("the feed's disk and a read of it whole stay bounded however long the history", () => {
  test('the head stays under a file and a read of the whole feed reads under three files', async () => {
    for (const lines of [FILE / 4, FILE]) {
      const { root } = await store(lines);
      assert.ok(size(root, 'feed.jsonl') < FILE * 1.5, `head ${size(root, 'feed.jsonl')} bytes after ${lines} lines`);
      assert.ok(size(root, 'feed.sealed.jsonl') < FILE * 2, `sealed ${size(root, 'feed.sealed.jsonl')} bytes after ${lines} lines`);
      const read = bytesOfRead(() => readFeed(root, 0));
      assert.ok(read < FILE * 3, `a whole read read ${read} bytes after ${lines} lines`);
    }
  });
  test('a forget reads under three files whatever was appended before, and counts the kept lines of the task', async () => {
    const { root, ops } = await store(FILE);
    const read = bytesOfRead(() => Effect.runSync(ops.forget!(['t'])));
    assert.ok(read < FILE * 3, `a forget read ${read} bytes`);
    assert.equal(readFeed(root, 0).entries.length, 0);
  });
});

describe('a cursor before the oldest line kept has expired', () => {
  test('is answered with the floor and the kept lines in order, each once; a cursor at the floor is not', async () => {
    const root0 = scratch('ae-feed-bound-');
    const ops = Journal.filesOps(root0, undefined, FILE);
    await Effect.runPromise(ops.append('t', filed as never));
    const parked = readFeed(root0, 0).cursor;
    for (let n = 1; n <= FILE / 2; n++) await Effect.runPromise(ops.append('t', said(n) as never));
    const old = readFeed(root0, parked);
    assert.ok(old.expired !== undefined && old.expired > parked, 'the parked cursor has expired');
    const kept = readFeed(root0, old.expired);
    assert.equal(kept.expired, undefined);
    assert.deepEqual(old.entries, kept.entries, 'the same lines a read from the floor gets');
    assert.equal(readFeed(root0, old.cursor).expired, undefined);
    assert.deepEqual(readFeed(root0, old.cursor).entries, []);
  });
  test('a store written without a floor reads with none until its head passes the bound', async () => {
    const { root } = await store(10, 1 << 20);
    assert.equal(readFeed(root, 0).expired, undefined);
  });
});
