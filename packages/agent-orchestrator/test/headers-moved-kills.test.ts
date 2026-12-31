/**
 * The move of the headers' values wherever the upgrade is killed: the real open of a store of the release before and the rebuild it owes,
 * on real files, killed before each file written and before each statement run but a `SELECT` (`exploreKills`), then opened and swept
 * again. The search cuts `node:fs` alone, so a tracer makes a folder named for the statement as each one starts (`cutAt`), and a kill
 * lands there. The open transaction is rolled back, as a dead process leaves it; a statement is never cut inside. Whatever the kill, no
 * value a session may be started with is lost or kept twice, each record and journal names the key that holds its own, what is let go is
 * said, and no old value is left in a byte outside the Secrets. Two planted faults show the search finds one: a header named before its
 * Secret is written, and a rebuild said done before the log is cut.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope, Tracer } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import { engineSecretOf } from '../src/secret/index.ts';
import { secretFiles, secretValueAt, valueMoved } from '../src/secret/secret.store.ts';
import { keyspaceFile, keyspaceIn } from '../src/keyspace/keyspace.store.ts';
import { headersDropped } from '../src/library/headers-dropped.store.ts';
import { FACTORY, filedIn, foundIn, PLANTED, storeBefore } from './headers-before.ts';

const HELD = scratch('wf-headers-kills-');
const AT = '2026-12-31T00:00:00.000Z';
const LIBRARY = ['workflows', 'mcpservers.json'];
/** The values a session may still be started with, sorted. */
const KEPT = [PLANTED.library, PLANTED.own, PLANTED.proposed, PLANTED.running].sort();

/** A write the search may cut at, made as `statement` starts: a folder named for it, beside the store. */
const cutAt = (home: string, statement: string) => {
  const marks = `${home}.statements`;
  const count = fs.existsSync(marks) ? fs.readdirSync(marks).length : 0;
  fs.mkdirSync(
    path.join(
      marks,
      `${count} ${statement
        .replace(/[^A-Za-z_]+/g, ' ')
        .trim()
        .slice(0, 60)}`,
    ),
    { recursive: true },
  );
};

/** A tracer that lets the search cut before each statement but a read. */
const cutting = (home: string) =>
  Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      const attribute = span.attribute.bind(span);
      span.attribute = (key, value) => {
        if (key === 'db.query.text' && !/^\s*SELECT/i.test(String(value))) cutAt(home, String(value));
        attribute(key, value);
      };
      return span;
    },
  });

/** The store opened, and so upgraded, its owed rebuild run, then closed: synchronous, as the search cuts it. */
const upgrade = (home: string) => {
  const scope = Scope.makeUnsafe();
  const swept = Effect.flatMap(keyspaceIn(keyspaceFile(home), scope), (keyspace) => keyspace.rebuilt);
  const done = Effect.runSyncExit(Effect.withTracer(swept, cutting(home)));
  Effect.runSync(Scope.close(scope, Exit.void));
  if (Exit.isFailure(done)) throw new Error('the upgrade was cut');
};

/** Each value of the factory's Secrets, sorted: one under two keys is there twice. */
const valuesKept = (home: string) =>
  secretFiles(home)
    .secrets.keys(FACTORY)
    .map((held) => secretValueAt(home, engineSecretOf(FACTORY, held)) ?? '')
    .sort();

/** The value the header `X-Key` of `server` resolves to, or its own text where it names no key. */
const given = (home: string, server: { headers: Record<string, unknown> }) => {
  const header = server.headers['X-Key'];
  if (typeof header === 'string') return header;
  const { secretKeyRef } = (header as { valueFrom: { secretKeyRef: { name: string; key: string } } }).valueFrom;
  return secretValueAt(home, engineSecretOf(FACTORY, secretKeyRef));
};

/** What is wrong with the store once it is upgraded, or null. */
const wrongWith = (home: string) => {
  if (JSON.stringify(valuesKept(home)) !== JSON.stringify(KEPT)) return 'a value is lost, or kept twice';
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  const doc = db.prepare('SELECT doc FROM servers WHERE name = ?').get(FACTORY)?.doc;
  const owed = db.prepare('SELECT 1 FROM rebuild_owed').all().length;
  const files = db.prepare("SELECT name, digest FROM files WHERE namespace = 'mill'").all() as { name: string; digest: string }[];
  db.close();
  if (given(home, JSON.parse(String(doc)).servers.docs) !== PLANTED.own) return "the factory's server names another value";
  const library = JSON.parse(fs.readFileSync(path.join(home, ...LIBRARY), 'utf8')).servers;
  if (given(home, library.shared) !== PLANTED.library) return "the library's server names another value";
  if (JSON.stringify(headersDropped(home)) !== JSON.stringify([{ server: 'unused', header: 'X-Key' }])) return 'a value let go is not said';
  const [open] = filedIn(home, 'r-open-look');
  if (secretValueAt(home, open?.docs.secretHeaders?.['X-Key']) !== PLANTED.running) return "the open task's journal names another value";
  if (['r-settled-look', 'r-packed-look'].some((task) => filedIn(home, task).length !== 1)) return 'a journal is lost, or kept twice';
  if (owed > 0) return 'the rebuild is still owed once the store was swept';
  if (foundIn(home).length > 0) return `an old value is left: ${foundIn(home).join(', ')}`;
  const stale = files.filter(({ name, digest }) => digest !== digestOf(path.join(home, 'files', FACTORY, name)));
  return stale.length > 0 ? 'a file of a proposal is not what its row says' : null;
};
const digestOf = (file: string) => `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;

/**
 * A copy of the store `before` each time, upgraded by `program`, then opened again after the kill. A connection of its own holds the
 * database open throughout: the last one closed copies the log into the file and removes it, which a process killed never does.
 */
const upgradedFrom =
  (before: string, program = upgrade) =>
  () => {
    const home = fs.mkdtempSync(path.join(HELD, 'w-'));
    fs.cpSync(before, home, { recursive: true });
    const held = new DatabaseSync(keyspaceFile(home));
    held.prepare('SELECT count(*) FROM servers').get();
    return {
      program: () => program(home),
      recovery: () => upgrade(home),
      invariant: () => wrongWith(home),
      close: () => {
        held.close();
        for (const dir of [home, `${home}.statements`]) fs.rmSync(dir, { recursive: true, force: true });
      },
    };
  };

/** How the search ends where `program` upgrades the store: `explored`, or the verdict it was refused with. */
const verdictOf = async (program: (home: string) => void) =>
  exploreKills(upgradedFrom(await storeBefore(), program)).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );

test('a store upgraded loses no value a session may be started with, wherever the upgrade is killed', async () => {
  const report = await exploreKills(upgradedFrom(await storeBefore()));
  const seen = JSON.stringify(report);
  for (const written of ['secrets', 'headers-dropped.json', 'mcpservers.json', 'files', 'servers.json'])
    assert.ok(seen.includes(written), `the search cut the write of ${written}`);
  for (const statement of [
    'UPDATE task_events',
    'task_packs',
    'INSERT INTO rebuild_owed',
    'VACUUM',
    'wal_checkpoint',
    'DELETE FROM rebuild_owed',
  ])
    assert.ok(seen.includes(statement), `the search cut before ${statement}`);
});

test('REFUSED: a header named before its Secret is written loses the value', async () => {
  const named = (home: string) => {
    const file = path.join(home, ...LIBRARY);
    const library = JSON.parse(fs.readFileSync(file, 'utf8'));
    library.servers.shared.headers['X-Key'] = { valueFrom: { secretKeyRef: { name: 'shared', key: 'X-Key' } } };
    fs.writeFileSync(`${file}.next`, JSON.stringify(library));
    fs.renameSync(`${file}.next`, file);
    valueMoved(home, { factories: [FACTORY], name: 'shared', offered: ['X-Key'], value: PLANTED.library, keep: true, at: AT });
    upgrade(home);
  };
  assert.equal(await verdictOf(named), 'broken');
});

test('REFUSED: a rebuild said done before the log is cut leaves an old value no sweep takes out', async () => {
  const saidEarly = (home: string) => {
    const scope = Scope.makeUnsafe();
    const opened = Effect.runSyncExit(Effect.withTracer(keyspaceIn(keyspaceFile(home), scope), cutting(home)));
    Effect.runSync(Scope.close(scope, Exit.void));
    if (Exit.isFailure(opened)) throw new Error('the upgrade was cut');
    const db = new DatabaseSync(keyspaceFile(home));
    try {
      for (const statement of ['VACUUM', 'DELETE FROM rebuild_owed', 'PRAGMA wal_checkpoint(TRUNCATE)']) {
        cutAt(home, statement);
        db.exec(statement);
      }
    } finally {
      db.close();
    }
  };
  assert.equal(await verdictOf(saidEarly), 'broken');
});

test('a Secret a person set under the first key keeps its value, and the header names the next', async () => {
  const home = await storeBefore();
  secretFiles(home).secrets.set(FACTORY, 'docs', 'X-Key', 'a value of their own', AT);
  upgrade(home);
  assert.equal(secretValueAt(home, engineSecretOf(FACTORY, { name: 'docs', key: 'X-Key' })), 'a value of their own');
  assert.equal(secretValueAt(home, engineSecretOf(FACTORY, { name: 'docs', key: 'X-Key-2' })), PLANTED.own);
});
