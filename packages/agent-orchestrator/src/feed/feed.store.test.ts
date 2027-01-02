/**
 * The Feed door over the store's table: the door's walks (`test/feed-walks.ts`) on a fresh scratch store each, and what only the store can
 * be asked — the import of the feed file of before (`feedImported`), the fold a pass keeps read afresh where its cursor is past the end
 * (`feedPass`), what a drop carries of each kind of line, a drop cut short and a carried row that does not read, and the default door's
 * root. The malformed-line reads are `feed.test.ts`'s.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { act, done, doorFrom, walksOn } from '../../test/door-walks.ts';
import { FEED_WALKS } from '../../test/feed-walks.ts';
import { FeedDoor, feedDoorAt, feedDoorOver, feedPass, feedRows, parseLine } from './feed.store.ts';
import { foldFeed, freshFold, freshMemo, isRunLine, upgraded, type FeedLine } from './feed.ts';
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

const AT = '2026-11-01T00:00:00.000Z';
/**
 * One line of each kind the fold keeps apart: words that stand, one-shots counted, a denial, a hold put, a run removed, the store's and a
 * factory's.
 */
const EVERY_KIND: readonly FeedLine[] = [
  { at: AT, run: 'r-1', word: 'running' },
  { at: AT, run: 'r-1', step: 'build', word: 'working', note: 'try 1' },
  { at: AT, run: 'r-1', step: 'build', word: 'denied: Bash(git push)', note: 'try 1', call: 'Bash(git push)', try: 1 },
  { at: AT, run: 'r-1', step: 'build', word: 'denied: Bash(git push)', note: 'try 1', call: 'Bash(git push)', try: 1 },
  { at: AT, run: 'r-1', word: 'hold put', note: AT },
  { at: AT, run: 'r-2', word: 'running' },
  { at: AT, run: 'r-2', word: 'hold put', note: AT },
  { at: AT, store: 'store', word: 'store paused', note: AT },
  { at: AT, store: 'store', word: 'not ready', note: 'git: install it', reason: 'NotReady' } as FeedLine,
  { at: AT, factory: 'mill', word: 'conflicts pending', note: 'two files', reason: 'ConflictsPending' } as FeedLine,
  { at: AT, factory: 'mill', word: 'triggers clash', reason: 'TriggersClash', labels: { factory: 'mill', card: 'c-1' } } as FeedLine,
  { at: AT, factory: 'mill', word: 'triggers clash', reason: 'TriggersClash', labels: { factory: 'mill', card: 'c-2' } } as FeedLine,
  { at: AT, factory: 'mill', word: 'clash settled', reason: 'ClashSettled', labels: { factory: 'mill', card: 'c-1' } } as FeedLine,
  {
    at: AT,
    run: 'r-1',
    step: 'build',
    word: 'blocked',
    blockers: [
      { reason: 'CheckFailed', message: 'no label', remedy: 'Label it' },
      { reason: 'no code', message: 'a reason that is no code' },
      { message: 'no reason at all' },
    ],
    questions: 2,
    toDo: 1,
  } as FeedLine,
  { at: AT, run: 'r-2', word: 'removed' },
  { at: AT, daemon: 42, word: 'daemon started' },
].map((line) => upgraded(line as FeedLine));

test('the fold carried and moved on by the lines kept is the fold of every line, wherever the drops fell', () => {
  const whole = foldFeed(freshFold(), EVERY_KIND);
  assert.ok(
    Object.values(whole).every((part) => part.size > 0),
    'each part of the fold holds something',
  );
  for (let kept = 0; kept < EVERY_KIND.length; kept++) {
    const { door } = store();
    for (const line of EVERY_KIND) {
      done(door.lines.append([line]));
      done(door.lines.drop({ lines: kept, slack: 2 }));
    }
    const { cursor, fold } = done(door.lines.folded());
    assert.deepEqual(foldFeed(fold, done(door.lines.read(cursor)).lines), whole, `${kept} lines kept`);
  }
});

test('a pass with no fold of its own, after a drop, says no word the lines dropped said again', () => {
  const { door } = store();
  const now = new Map(['r-1', 'r-2', 'r-3'].map((id) => [id, { run: { word: 'running' }, steps: [{ name: 'build', word: 'working' }] }]));
  const pass = () => done(feedPass(door, freshMemo(), now, { at: AT })).lines.length;
  assert.equal(pass(), 6);
  assert.equal(done(door.lines.drop({ lines: 1, slack: 0 })), 5);
  assert.equal(pass(), 0);
});

test('a drop that dies once the fold is written, before the lines go, leaves the lines and the floor as they were, and the next one finishes', () => {
  const { root, door } = store();
  const killed = new Error('killed');
  done(door.lines.append(EVERY_KIND));
  const dying = feedDoorOver(
    feedRows(
      Effect.map(keyspaceAt(keyspaceFile(root)), (keyspace) => ({
        ...keyspace,
        within: (body) =>
          keyspace.within((tx) =>
            body({
              ...tx,
              rows: {
                ...tx.rows,
                run: (sql, params) => (sql.startsWith('DELETE FROM feed WHERE') ? Effect.die(killed) : tx.rows.run(sql, params)),
              },
            }),
          ),
      })),
    ),
  );
  const room = { lines: 3, slack: 0 };
  assert.throws(
    () => act(dying.lines.drop(room)),
    (thrown) => thrown === killed,
  );
  assert.deepEqual(done(door.lines.span()), { floor: 0, end: EVERY_KIND.length });
  assert.equal(done(door.lines.read(0)).lines.length, EVERY_KIND.length);
  assert.equal(done(door.lines.drop(room)), EVERY_KIND.length - 3);
});

test('a carried fold that does not read refuses the pass, which writes nothing, rather than start from none', () => {
  const { root, door } = store();
  done(door.lines.append(EVERY_KIND));
  done(door.lines.drop({ lines: 1, slack: 0 }));
  done(
    Effect.flatMap(keyspaceAt(keyspaceFile(root)), (k) => k.within((tx) => tx.rows.run("UPDATE feed_folded SET doc = '{}'"))).pipe(
      Effect.orDie,
    ),
  );
  const now = new Map([['r-1', { run: { word: 'running' }, steps: [] }]]);
  assert.deepEqual(act(feedPass(door, freshMemo(), now, { at: AT })), { refused: 'Invalid' });
  assert.equal(done(door.lines.end()), EVERY_KIND.length);
});

test('a line whose word of whose decision it was does not read keeps the rest of itself', () => {
  const line = { at: AT, run: 'r-1', step: 'plan', word: 'approved', actor: { kind: 'user', user: 'ann' } };
  const read = (decided: unknown) => parseLine(JSON.stringify({ ...line, decided })).flatMap((l) => (isRunLine(l) ? [l] : []))[0];
  assert.deepEqual([read({ how: 'guessed' })?.decided, read({ how: 'guessed' })?.actor], [undefined, line.actor]);
  assert.deepEqual(read({ how: 'relayed', of: 'bo' })?.decided, { how: 'relayed', of: 'bo' });
});

test('the default door reads the feed at the store root the program is given, and refuses Invalid where it was given none', () => {
  const { root, door } = store();
  done(door.lines.append([aLine('running')]));
  const end = Effect.flatMap(FeedDoor, (d) => d.lines.end());
  assert.equal(act(Effect.provideService(end, StoreRoot, root)), 1);
  assert.deepEqual(act(end), { refused: 'Invalid' });
});
