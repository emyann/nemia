/**
 * The upgrade of a store the release before this one wrote, each header's value in plain text: every value is moved to a Secret of its
 * factory or let go, and none is left in the raw bytes of the database, its free pages, its log or the library's file. The store is made by
 * the doors, then set back to the migration before; each place holds a value of its own, so a place forgotten is named by its value.
 */
import { afterEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Cause, Effect, Exit, Logger, Scope } from 'effect';
import { engineSecretOf } from '../src/secret/index.ts';
import { secretValueAt } from '../src/secret/secret.store.ts';
import { keyspaceFile, keyspaceIn, keyspacesClosed, type Keyspace } from '../src/keyspace/keyspace.store.ts';
import { headersDropped } from '../src/library/headers-dropped.store.ts';
import { journalsOfPack } from '../src/task-events/packs.store.ts';
import { beforeHeadersMoved, FACTORY, PLANTED, storeBefore } from './headers-before.ts';

/** Every file under `dir`. */
const filesUnder = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .map((name) => path.join(dir, name))
        .filter((file) => fs.statSync(file).isFile())
    : [];

/** The names of the planted values `bytes` holds. */
const plantedIn = (bytes: Buffer | string) =>
  Object.entries(PLANTED)
    .filter(([, value]) => bytes.includes(value))
    .map(([name]) => name);

/** Each planted value found outside the Secrets, as `<file>: <the value's name>`, the packs unpacked. */
const foundIn = (home: string) => {
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  const packs = db.prepare('SELECT doc FROM task_packs').all() as { doc: Uint8Array }[];
  db.close();
  return [
    ...filesUnder(home)
      .filter((file) => !file.startsWith(path.join(home, 'secrets')))
      .flatMap((file) => plantedIn(fs.readFileSync(file)).map((name) => `${path.relative(home, file)}: ${name}`)),
    ...packs.flatMap(({ doc }) => plantedIn(JSON.stringify([...journalsOfPack(doc)])).map((name) => `a pack: ${name}`)),
  ];
};

let scopes: Scope.Closeable[] = [];
afterEach(async () => {
  for (const scope of scopes) await Effect.runPromise(Scope.close(scope, Exit.void));
  scopes = [];
  await Effect.runPromise(keyspacesClosed);
});

/** The store `home` opened, and so upgraded, by a client of its own. */
const upgraded = async (home: string) => {
  const scope = Scope.makeUnsafe();
  scopes.push(scope);
  return (await Effect.runPromise(keyspaceIn(keyspaceFile(home), scope))) satisfies Keyspace;
};
const valueOf = (home: string, name: string, key: string, factory = FACTORY) => secretValueAt(home, engineSecretOf(factory, { name, key }));
const named = (name: string, key: string) => ({ valueFrom: { secretKeyRef: { name, key } } });

/** The `mcp` of each filing of a task's journal, packed or not. */
const filedIn = (home: string, task: string) => {
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  const rows = (db.prepare('SELECT doc FROM task_events WHERE task = ? ORDER BY seq').all(task) as { doc: string }[]).map((r) => r.doc);
  const packs = db.prepare('SELECT doc FROM task_packs').all() as { doc: Uint8Array }[];
  db.close();
  const docs = [...rows, ...packs.flatMap(({ doc }) => journalsOfPack(doc).get(task) ?? [])];
  return docs.map((doc) => JSON.parse(doc)).flatMap((e) => (e.kind === 'filed' ? [e.config.mcp] : []));
};

describe('a store of the release before, its headers in plain text, is upgraded', () => {
  test('no value is left in a byte of the store but the Secrets, the packs unpacked, once the daemon swept', async () => {
    const home = await storeBefore();
    assert.deepEqual(plantedIn(JSON.stringify(foundIn(home))), [], 'the search names a value and never says it');
    assert.equal(new Set(foundIn(home).map((line) => line.split(': ')[1])).size, Object.keys(PLANTED).length, 'each was there before');
    const keyspace = await upgraded(home);
    assert.equal(await Effect.runPromise(keyspace.rebuildOwed), true);
    assert.notDeepEqual(foundIn(home), [], 'the free pages and the log hold what the rows held');
    await Effect.runPromise(keyspace.rebuilt);
    assert.deepEqual(foundIn(home), []);
    assert.equal(await Effect.runPromise(keyspace.rebuildOwed), false);
  });

  test('each value a session may be started with is in a Secret of its factory, and its record names it', async () => {
    const home = await storeBefore();
    await upgraded(home);
    assert.deepEqual([valueOf(home, 'docs', 'X-Key'), valueOf(home, 'docs', 'X-Key-2')], [PLANTED.own, PLANTED.running]);
    assert.equal(valueOf(home, 'docs', 'X-Key-3'), PLANTED.proposed);
    assert.equal(valueOf(home, 'shared', 'X-Key'), PLANTED.library);
    const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
    const servers = JSON.parse(String(db.prepare('SELECT doc FROM servers WHERE name = ?').get(FACTORY)?.doc)).servers;
    db.close();
    assert.deepEqual(servers.docs.headers, { 'X-Key': named('docs', 'X-Key') });
    const library = JSON.parse(fs.readFileSync(path.join(home, 'workflows', 'mcpservers.json'), 'utf8')).servers;
    assert.deepEqual(library.shared.headers, { 'X-Key': named('shared', 'X-Key') });
    const [mcp] = filedIn(home, 'r-open-look');
    assert.deepEqual(mcp.docs.headers, undefined);
    assert.deepEqual(mcp.docs.secretHeaders, { 'X-Key': engineSecretOf(FACTORY, { name: 'docs', key: 'X-Key-2' }) });
  });

  test('a value nothing starts with again is in no Secret, and a library server no factory adds is named with its header', async () => {
    const home = await storeBefore();
    await upgraded(home);
    const kept = filesUnder(path.join(home, 'secrets')).flatMap((file) => plantedIn(fs.readFileSync(file)));
    assert.deepEqual(kept.sort(), ['library', 'own', 'proposed', 'running']);
    assert.deepEqual(headersDropped(home), [{ server: 'unused', header: 'X-Key' }]);
  });

  test('the upgrade says each Secret it made, each value it let go and each record it cannot read, and never a value', async () => {
    const home = await storeBefore();
    const broken = new DatabaseSync(keyspaceFile(home));
    broken.prepare('UPDATE servers SET doc = ? WHERE name = ?').run(`{"servers":{"docs":{"headers":{"X-Key":"${PLANTED.own}"`, FACTORY);
    broken.close();
    const said: string[] = [];
    const keeper = Logger.make(
      ({ logLevel, message, cause }) => void said.push(`${logLevel} ${JSON.stringify(message)} ${Cause.pretty(cause)}`),
    );
    const scope = Scope.makeUnsafe();
    scopes.push(scope);
    await Effect.runPromise(keyspaceIn(keyspaceFile(home), scope).pipe(Effect.provide(Logger.layer([keeper]))));
    const line = (...words: string[]) => said.some((text) => words.every((word) => text.includes(word)));
    assert.ok(line('Info', 'shared', FACTORY), 'the Secret made for a library server is named');
    assert.ok(line('Warn', 'unused', 'X-Key'), 'the value let go is named by its server and header');
    assert.ok(line('Warn', 'servers', FACTORY), 'the record that does not read is named by its place');
    assert.deepEqual(plantedIn(said.join('\n')), []);
  });

  test("a header Nemia publishes is left in plain text, and so is a plain header's order and every other key of a record", async () => {
    const home = await storeBefore();
    await upgraded(home);
    const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
    const record = JSON.parse(String(db.prepare('SELECT doc FROM servers WHERE name = ?').get(FACTORY)?.doc));
    db.close();
    assert.equal(typeof record.servers.github.headers['X-MCP-Toolsets'], 'string');
    assert.equal(record.checked, '2026-10-21T00:00:00.000Z');
  });

  test('an upgrade that is run again, its migration set back, ends as it did', async () => {
    const home = await storeBefore();
    await upgraded(home);
    const secrets = () =>
      filesUnder(path.join(home, 'secrets')).map((file) => [file, Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')))]);
    const before = secrets();
    beforeHeadersMoved(home);
    const keyspace = await upgraded(home);
    await Effect.runPromise(keyspace.rebuilt);
    assert.deepEqual(secrets(), before);
    assert.deepEqual(headersDropped(home), [{ server: 'unused', header: 'X-Key' }]);
    assert.deepEqual(foundIn(home), []);
  });

  test('a read another process holds keeps the rebuild owed, and the next sweep, the read over, ends it', async () => {
    const home = await storeBefore();
    const keyspace = await upgraded(home);
    const reader = new DatabaseSync(keyspaceFile(home), { readOnly: true });
    reader.exec('BEGIN');
    reader.prepare('SELECT COUNT(*) FROM servers').get();
    await Effect.runPromise(keyspace.rebuilt);
    assert.equal(await Effect.runPromise(keyspace.rebuildOwed), true);
    reader.exec('COMMIT');
    reader.close();
    await Effect.runPromise(keyspace.rebuilt);
    assert.equal(await Effect.runPromise(keyspace.rebuildOwed), false);
    assert.deepEqual(foundIn(home), []);
  });
});
