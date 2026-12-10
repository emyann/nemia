/**
 * The Feed door over the store's table: the door's walks (`test/feed-walks.ts`) on a fresh scratch store each, and what only the store can
 * be asked — the import of the feed file of before (`feedImported`), the fold a pass keeps read afresh where its cursor is past the end
 * (`feedPass`), and the default door's root. The malformed-line reads are `feed.test.ts`'s.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { act, done, doorFrom, walksOn } from '../../test/door-walks.ts';
import { FEED_WALKS } from '../../test/feed-walks.ts';
import { FeedDoor, feedDoorAt, feedPass } from './feed.store.ts';
import { freshMemo } from './feed.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';

for (const [name, body] of walksOn(FEED_WALKS, () => {
  const root = scratch('wf-feed-door-');
  return { door: doorFrom(FeedDoor, feedDoorAt(root)), root, layer: 'store' };
}))
  test(name, body);

/** A fresh store, its Feed door, and the feed file of before the table. */
const store = () => {
  const root = scratch('wf-feed-door-');
  return { root, door: doorFrom(FeedDoor, feedDoorAt(root)), file: path.join(root, 'feed.jsonl') };
};
const aLine = (word: string) => ({ at: '2026-11-01T00:00:00.000Z', run: 'r-1', word });
const text = (...lines: unknown[]) => lines.map((l) => `${JSON.stringify(l)}\n`).join('');

/** The rows `feed_imports` holds in a store. */
const imports = (root: string) =>
  done(
    Effect.flatMap(keyspaceAt(keyspaceFile(root)), (k) =>
      k.rows.all<{ lines: number; skipped: number }>('SELECT lines, skipped FROM feed_imports'),
    ),
  );

test('the file of before the table is imported at the first call: each line in order as a row, a torn line skipped, and the file deleted', () => {
  const { root, door, file } = store();
  fs.writeFileSync(file, `${text(aLine('one'), aLine('two'), aLine('three'))}{"at": "torn`);
  const read = done(door.lines.read(0));
  assert.deepEqual(
    read.lines.map((l) => l.word),
    ['one', 'two', 'three'],
  );
  assert.deepEqual(read.ids, [1, 2, 3]);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(
    imports(root).map((r) => ({ lines: r.lines, skipped: r.skipped })),
    [{ lines: 3, skipped: 1 }],
  );
});

test('the same file put back imports nothing and is deleted again', () => {
  const { door, file } = store();
  const bytes = text(aLine('one'), aLine('two'));
  fs.writeFileSync(file, bytes);
  assert.equal(done(door.lines.end()), 2);
  fs.writeFileSync(file, bytes);
  assert.equal(done(door.lines.end()), 2);
  assert.equal(fs.existsSync(file), false);
});

test('a file whose digest was recorded and which is still there, a crash after the commit, is deleted with no rows added', () => {
  const { root, door, file } = store();
  const bytes = text(aLine('one'));
  fs.writeFileSync(file, bytes);
  done(door.lines.end());
  fs.writeFileSync(file, bytes);
  assert.equal(done(door.lines.read(0)).lines.length, 1);
  assert.equal(fs.existsSync(file), false);
  assert.equal(imports(root).length, 1);
});

test('a leftover file renamed aside by a crash is imported and deleted, and a file appended meanwhile is imported apart', () => {
  const { door, file } = store();
  fs.writeFileSync(`${file}.importing`, text(aLine('one')));
  fs.writeFileSync(file, text(aLine('two')));
  const read = done(door.lines.read(0));
  assert.deepEqual(
    read.lines.map((l) => l.word),
    ['one', 'two'],
  );
  assert.equal(fs.existsSync(`${file}.importing`), false);
  assert.equal(fs.existsSync(file), false);
});

test('a different file dropped later is appended after the rows already there', () => {
  const { door, file } = store();
  fs.writeFileSync(file, text(aLine('one')));
  done(door.lines.end());
  fs.writeFileSync(file, text(aLine('two')));
  const read = done(door.lines.read(0));
  assert.deepEqual(
    read.lines.map((l) => l.word),
    ['one', 'two'],
  );
  assert.deepEqual(read.ids, [1, 2]);
});

test('a fold kept across passes is read again from the start where its cursor is past the end, and says no word the feed holds again', () => {
  const { door } = store();
  const memo = freshMemo();
  const now = new Map([['r-1', { run: { word: 'running' }, steps: [] }]]);
  const pass = () => done(feedPass(door, memo, now, { at: '2026-11-01T00:00:00.000Z' })).lines.map((l) => l.word);
  assert.deepEqual(pass(), ['running']);
  assert.deepEqual(pass(), [], 'a word the feed holds is not said again');
  memo.cursor = 500;
  assert.deepEqual(pass(), [], 'a memo past the end is of another feed: the fold starts afresh, and finds the word in the feed');
  assert.equal(memo.cursor, 1, "its cursor is back at the feed's end");
});

test('the default door reads the feed at the store root the program is given, and refuses Invalid where it was given none', () => {
  const { root, door } = store();
  done(door.lines.append([aLine('running')]));
  const end = Effect.flatMap(FeedDoor, (d) => d.lines.end());
  assert.equal(act(Effect.provideService(end, StoreRoot, root)), 1);
  assert.deepEqual(act(end), { refused: 'Invalid' });
});
