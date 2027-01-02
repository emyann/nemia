/**
 * The daemon's own state made rows at the upgrade (`daemon-state.store.ts`), over a store the release before left at migration 37: every
 * old file's records are in its table and the files under `imported/state/`; an open cut after the files moved imports them at the next;
 * and a file that does not read whole stays where it is, its good records taken, and is said once on the feed.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Logger, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';
import { readScheduleTries } from '../factory/schedule/schedule.store.ts';
import { PHASES } from '../meter/index.ts';
import { recentPasses } from '../meter/passes.store.ts';
import { programsKept } from '../program/record.store.ts';
import { readStanding } from '../standing/standing.store.ts';
import { stateLeftSaid } from '../store-files/imported-folder.store.ts';
import { keyspaceFile, keyspaceIn } from './keyspace.store.ts';
import { KEYSPACE_SCHEMA } from './schema.store.ts';

const ROOT = scratch('wf-daemon-state-');

/** Opens `file` and closes it: whether it opened, and what was logged. */
const opens = async (file: string) => {
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const scope = Scope.makeUnsafe();
  const exit = await Effect.runPromiseExit(keyspaceIn(file, scope).pipe(Effect.provide(Logger.layer([keeper]))));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return { opened: Exit.isSuccess(exit), logged };
};

/** What `use` answers over the database of the store `home`. */
const over = <A>(home: string, use: (db: DatabaseSync) => A) => {
  const db = new DatabaseSync(keyspaceFile(home));
  try {
    return use(db);
  } finally {
    db.close();
  }
};

const AT = '2026-12-29T10:00:00.000Z';
const pass = (ms: number) => ({
  at: AT,
  ms,
  runs: 1,
  tasks: 0,
  queued: 0,
  admitted: 0,
  records: 0,
  reads: 0,
  phases: Object.fromEntries(PHASES.map((p) => [p, 0])),
});
const answer = (key: 'heads' | 'tips') => ({
  [key]: { main: 'a'.repeat(40) },
  branches: [{ branch: 'wf/r/run', tip: 'b'.repeat(40), onBase: 'no', pastBase: null, ahead: 1 }],
});
const task = { id: 'program-land-1', program: 'land', shared: true, generation: 2, factories: ['mill'], leaving: ['press'] };
const BARE = 'program-mill-watch-2';
const tried = { due: AT, at: AT, refused: true, why: 'no workflow' };

/** The files an earlier release kept, every record of them good. */
const FILES: Readonly<Record<string, string>> = {
  'standing.json': JSON.stringify({
    v: 1,
    at: AT,
    places: [
      { repo: '/a', base: 'main', at: AT, answer: answer('tips') },
      { repo: '/b', base: 'main', at: AT, answer: answer('heads') },
      { repo: '/c', base: 'main', at: AT, unread: 'the place refused: no repository' },
    ],
  }),
  'tick-recent.json': JSON.stringify([pass(1), pass(2), pass(3)]),
  'programs.json': JSON.stringify([task, BARE]),
  'schedules/mill/build.json': JSON.stringify(tried),
  'schedules/press/stats-review.json': JSON.stringify({ due: AT, at: AT, run: 'r-1' }),
};

/** A store the release before left at migration 37, with `files`, and a running notice of `imported/`. */
const left = async (files: Readonly<Record<string, string>>) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  assert.ok((await opens(keyspaceFile(home))).opened);
  over(home, (db) => {
    db.exec(`${NO_DAEMON_STATE} DELETE FROM effect_sql_migrations WHERE migration_id >= 38`);
    db.exec("INSERT INTO conversions (namespace, name, revision, created_revision, doc) VALUES ('', 'imported', 1, 1, '{}')");
    db.exec(
      `INSERT INTO session_tokens (digest, task, factory, attempt, agent, holds, asks) VALUES ('d', '${BARE}', 'mill', 1, 'watch', 'program', 0)`,
    );
  });
  for (const [at, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(home, at)), { recursive: true });
    fs.writeFileSync(path.join(home, at), text);
  }
  return home;
};

/** What the store holds of the daemon's state, as each table's own store reads it. */
const held = (home: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      const tries = yield* readScheduleTries(home);
      const standing = yield* readStanding(home);
      return {
        at: standing?.at,
        places: standing?.places.map((p) => [p.repo, 'answer' in p ? Object.keys(p.answer.tips) : p.unread]),
        passes: (yield* recentPasses(home)).map((p) => p.ms),
        programs: yield* programsKept(home),
        tries: [tries('mill', 'build'), tries('press', 'stats-review')?.run],
      };
    }),
  );

const WHOLE = {
  at: AT,
  places: [
    ['/a', ['main']],
    ['/b', ['main']],
    ['/c', 'the place refused: no repository'],
  ],
  passes: [1, 2, 3],
  programs: [task, { id: BARE, program: 'watch', shared: false, generation: 1, factories: ['mill'], leaving: [] }],
  tries: [tried, 'r-1'],
};

const there = (home: string, at: string) => fs.existsSync(path.join(home, at));
const aside = (home: string) => Object.keys(FILES).map((at) => [there(home, at), there(home, path.join('imported/state', at))]);
const MOVED = Object.keys(FILES).map(() => [false, true]);
const marks = (home: string) =>
  over(home, (db) =>
    db
      .prepare('SELECT name FROM conversions ORDER BY name')
      .all()
      .map((row) => row.name),
  );

/** What the next sweep says on the feed of the files left, if anything. */
const said = (home: string) => Effect.runSync(stateLeftSaid(home))?.lines.map((line) => line.note);

describe("the daemon's state of an earlier release, made rows once", () => {
  test("every file's records are in its table, in order, the files are under imported/state/, and its notice starts again", async () => {
    const home = await left(FILES);
    assert.ok((await opens(keyspaceFile(home))).opened);
    assert.deepEqual([held(home), aside(home), there(home, 'schedules'), marks(home)], [WHOLE, MOVED, false, []]);
    assert.equal(said(home), undefined);
  });

  test('an open cut after the files moved commits nothing, and the next one imports them from where they were moved', async () => {
    const home = await left(FILES);
    over(home, (db) => db.exec("CREATE TRIGGER cut BEFORE DELETE ON conversions BEGIN SELECT RAISE(ABORT, 'cut'); END"));
    assert.equal((await opens(keyspaceFile(home))).opened, false);
    assert.deepEqual(aside(home), MOVED);
    over(home, (db) => db.exec('DROP TRIGGER cut'));
    assert.ok((await opens(keyspaceFile(home))).opened);
    assert.deepEqual([held(home), aside(home)], [WHOLE, MOVED]);
  });

  test('a file written again since a cut open is the one imported, not the older copy beside it', async () => {
    const home = await left({
      'tick-recent.json': JSON.stringify([pass(9)]),
      'imported/state/tick-recent.json': JSON.stringify([pass(1)]),
    });
    assert.ok((await opens(keyspaceFile(home))).opened);
    assert.deepEqual(held(home).passes, [9]);
  });

  test('a second open imports nothing, a file put back included', async () => {
    const home = await left(FILES);
    assert.ok((await opens(keyspaceFile(home))).opened);
    fs.writeFileSync(path.join(home, 'tick-recent.json'), JSON.stringify([pass(9)]));
    assert.ok((await opens(keyspaceFile(home))).opened);
    assert.deepEqual([held(home), there(home, 'tick-recent.json')], [WHOLE, true]);
  });

  test("a database that is not a store's own looks for no file", async () => {
    const home = fs.mkdtempSync(path.join(ROOT, 'other-'));
    fs.writeFileSync(path.join(home, 'programs.json'), FILES['programs.json'] ?? '');
    assert.ok((await opens(path.join(home, 'db', 'audit.db'))).opened);
    assert.ok(there(home, 'programs.json'));
  });
});

test('REFUSED: a file that does not read whole is left where it is, its good records taken, logged by its name and never its text, and said once on the feed', async () => {
  const home = await left({
    'standing.json': '{"v":1,"secret-word',
    'tick-recent.json': JSON.stringify([pass(1), { ...pass(2), ms: 'secret-word' }, pass(3)]),
    'programs.json': JSON.stringify([task, { id: 'secret-word' }]),
    'schedules/mill/build.json': 'secret-word',
    'schedules/press/stats-review.json': FILES['schedules/press/stats-review.json'] ?? '',
  });
  const { opened, logged } = await opens(keyspaceFile(home));
  assert.ok(opened);
  assert.deepEqual(held(home), { at: undefined, places: undefined, passes: [1, 3], programs: [task], tries: [undefined, 'r-1'] });
  const stays = ['standing.json', 'tick-recent.json', 'programs.json', 'schedules/mill/build.json'];
  assert.deepEqual(
    stays.map((at) => [there(home, at), there(home, path.join('imported/state', at))]),
    stays.map(() => [true, false]),
  );
  assert.ok(there(home, 'imported/state/schedules/press/stats-review.json'));
  const lines = said(home) ?? [];
  assert.equal(lines.length, 1);
  for (const words of [logged.join(' '), lines.join(' ')]) {
    assert.deepEqual(
      stays.filter((at) => !words.includes(at)),
      [],
    );
    assert.ok(!words.includes('secret-word'));
  }
  assert.deepEqual([said(home), marks(home)], [undefined, []]);
  assert.equal(
    over(home, (db) => db.prepare('SELECT MAX(migration_id) AS at FROM effect_sql_migrations').get()?.at),
    KEYSPACE_SCHEMA,
  );
});

test('a file reached through a link is imported, stays where it is and is said on the feed', async () => {
  const home = await left({ 'programs.json': FILES['programs.json'] ?? '' });
  const elsewhere = path.join(fs.mkdtempSync(path.join(ROOT, 'elsewhere-')), 'recent.json');
  fs.writeFileSync(elsewhere, FILES['tick-recent.json'] ?? '');
  fs.symlinkSync(elsewhere, path.join(home, 'tick-recent.json'));
  assert.ok((await opens(keyspaceFile(home))).opened);
  assert.deepEqual(held(home).passes, [1, 2, 3]);
  assert.ok(fs.lstatSync(path.join(home, 'tick-recent.json')).isSymbolicLink());
  assert.ok(said(home)?.[0]?.includes('tick-recent.json'));
});

test("a store whose imported is a regular file opens, the old file's records taken and the file left and said on the feed", async () => {
  const home = await left({ 'tick-recent.json': FILES['tick-recent.json'] ?? '', imported: 'a note of mine' });
  assert.ok((await opens(keyspaceFile(home))).opened);
  assert.deepEqual([held(home).passes, there(home, 'tick-recent.json')], [[1, 2, 3], true]);
  assert.equal(fs.readFileSync(path.join(home, 'imported'), 'utf8'), 'a note of mine');
  assert.ok(said(home)?.[0]?.includes('tick-recent.json'));
});
