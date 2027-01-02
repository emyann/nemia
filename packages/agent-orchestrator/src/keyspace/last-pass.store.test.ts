/**
 * What the last pass cost and ran with made rows at the upgrade (`last-pass.store.ts`), over a store the release before left at migration
 * 39: each old file's record is in its table and the file under `imported/state/`; an open cut after they moved imports them at the next;
 * and a file that does not read stays where it is and is said once on the feed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { NO_LAST_PASS } from '../../test/daemon-state-before.ts';
import { lastCeilings } from '../daemon/ceilings.store.ts';
import { PHASES } from '../meter/index.ts';
import { lastPassCost } from '../meter/passes.store.ts';
import { stateLeftSaid } from '../store-files/imported-folder.store.ts';
import { keyspaceFile, keyspaceIn } from './keyspace.store.ts';

const ROOT = scratch('wf-last-pass-');

/** Opens the store `home` and closes it: whether it opened. */
const opens = async (home: string) => {
  const scope = Scope.makeUnsafe();
  const exit = await Effect.runPromiseExit(keyspaceIn(keyspaceFile(home), scope));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return Exit.isSuccess(exit);
};

/** Runs `sql` on the database of the store `home`. */
const ran = (home: string, sql: string) => {
  const db = new DatabaseSync(keyspaceFile(home));
  try {
    db.exec(sql);
  } finally {
    db.close();
  }
};

const COST = {
  at: '2026-12-30T10:00:00.000Z',
  ms: 12,
  phases: Object.fromEntries(PHASES.map((p) => [p, { ms: 1, calls: 1, bytes: 0, reads: 0, spawned: 0 }])),
  harnesses: { claude: { calls: 1, ms: 3, listed: 2, spawned: 1 } },
  records: 4,
  bytes: 0,
  spawned: 0,
  overheadMs: 0.1,
  unobserved: ['harness `claude`: timed out'],
};
const CEILINGS = { sessions: 4, runs: 2 };
const NAMES = ['tick-stats.json', 'tick.json'];
const FILES = { 'tick-stats.json': JSON.stringify(COST, null, 2), 'tick.json': JSON.stringify(CEILINGS, null, 2) };

/** A store the release before left at migration 39, with `files`, and a running notice of `imported/`. */
const left = async (files: Readonly<Record<string, string>>) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  assert.ok(await opens(home));
  ran(
    home,
    `${NO_LAST_PASS} DELETE FROM effect_sql_migrations WHERE migration_id >= 40;
     INSERT INTO conversions (namespace, name, revision, created_revision, doc) VALUES ('', 'imported', 1, 1, '{}');`,
  );
  for (const [at, text] of Object.entries(files)) fs.writeFileSync(path.join(home, at), text);
  return home;
};

const held = (home: string) => Effect.runSync(Effect.all({ cost: lastPassCost(home), ceilings: lastCeilings(home) }));
/** Which of the two files are at their old place, and which are moved aside. */
const places = (home: string) => ({
  stay: NAMES.filter((name) => fs.existsSync(path.join(home, name))),
  moved: NAMES.filter((name) => fs.existsSync(path.join(home, 'imported/state', name))),
});
/** What the next sweep says on the feed of the files left, if anything. */
const said = (home: string) => Effect.runSync(stateLeftSaid(home))?.lines.map((line) => line.note);

test('each record is in its table and its file under imported/state/, and a second open imports nothing', async () => {
  const home = await left(FILES);
  assert.ok(await opens(home));
  assert.deepEqual(
    [held(home), places(home)],
    [
      { cost: COST, ceilings: CEILINGS },
      { stay: [], moved: NAMES },
    ],
  );
  assert.equal(said(home), undefined);
  fs.writeFileSync(path.join(home, 'tick.json'), JSON.stringify({ sessions: 9, runs: 9 }));
  assert.ok(await opens(home));
  assert.deepEqual(held(home).ceilings, CEILINGS);
});

test('an open cut after the files moved commits nothing, and the next one imports them from where they were moved', async () => {
  const home = await left(FILES);
  ran(home, "CREATE TRIGGER cut BEFORE DELETE ON conversions BEGIN SELECT RAISE(ABORT, 'cut'); END");
  assert.equal(await opens(home), false);
  assert.deepEqual(places(home), { stay: [], moved: NAMES });
  ran(home, 'DROP TRIGGER cut');
  assert.ok(await opens(home));
  assert.deepEqual(held(home), { cost: COST, ceilings: CEILINGS });
});

test('REFUSED: a file that does not read stays where it is, makes no row, and is said once on the feed; the store opens', async () => {
  const bad = [{ sessions: 4, runs: -1 }, { sessions: 4, runs: 1.5 }, { sessions: '4', runs: 2 }, { sessions: 4 }, [4, 2]];
  for (const text of ['{"sessions": 4', ...bad.map((one) => JSON.stringify(one))]) {
    const home = await left({ 'tick-stats.json': FILES['tick-stats.json'].slice(0, 80), 'tick.json': text });
    assert.ok(await opens(home), text);
    assert.deepEqual(
      [held(home), places(home)],
      [
        { cost: undefined, ceilings: undefined },
        { stay: NAMES, moved: [] },
      ],
      text,
    );
    const lines = said(home) ?? [];
    assert.deepEqual([lines.length, NAMES.filter((name) => !lines[0]?.includes(name))], [1, []]);
    assert.equal(said(home), undefined);
  }
});
