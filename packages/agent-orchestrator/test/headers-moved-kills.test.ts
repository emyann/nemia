/**
 * The move of the headers' values wherever the upgrade is killed: the real open of a store of the release before, on real files, killed
 * before each file it writes (`exploreKills`), its transaction rolled back as a dead process leaves it, then opened again. Whatever the
 * kill, no value a session may be started with is lost or kept twice, each record names the key that holds its own, and what is let go is
 * said. A planted fault, a header named before its Secret is written, shows the search finds one.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Scope } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import { engineSecretOf } from '../src/secret/index.ts';
import { secretFiles, secretValueAt, valueMoved } from '../src/secret/secret.store.ts';
import { keyspaceFile, keyspaceIn } from '../src/keyspace/keyspace.store.ts';
import { headersDropped } from '../src/library/headers-dropped.store.ts';
import { FACTORY, PLANTED, storeBefore } from './headers-before.ts';

const HELD = scratch('wf-headers-kills-');
const AT = '2026-12-31T00:00:00.000Z';
const LIBRARY = ['workflows', 'mcpservers.json'];
/** The values a session may still be started with, sorted. */
const KEPT = [PLANTED.library, PLANTED.own, PLANTED.proposed, PLANTED.running].sort();

/** The store opened, and so upgraded, then closed: synchronous, as the search cuts it. */
const upgrade = (home: string) => {
  const scope = Scope.makeUnsafe();
  const opened = Effect.runSyncExit(keyspaceIn(keyspaceFile(home), scope));
  Effect.runSync(Scope.close(scope, Exit.void));
  if (Exit.isFailure(opened)) throw new Error('the upgrade was cut');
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
  const files = db.prepare("SELECT name, digest FROM files WHERE namespace = 'mill'").all() as { name: string; digest: string }[];
  db.close();
  if (given(home, JSON.parse(String(doc)).servers.docs) !== PLANTED.own) return "the factory's server names another value";
  const library = JSON.parse(fs.readFileSync(path.join(home, ...LIBRARY), 'utf8')).servers;
  if (given(home, library.shared) !== PLANTED.library) return "the library's server names another value";
  if (JSON.stringify(headersDropped(home)) !== JSON.stringify([{ server: 'unused', header: 'X-Key' }])) return 'a value let go is not said';
  const stale = files.filter(({ name, digest }) => digest !== digestOf(path.join(home, 'files', FACTORY, name)));
  return stale.length > 0 ? 'a file of a proposal is not what its row says' : null;
};
const digestOf = (file: string) => `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;

/** A copy of the store `before` each time, upgraded by `program`, then opened again after the kill. */
const upgradedFrom =
  (before: string, program = upgrade) =>
  () => {
    const home = fs.mkdtempSync(path.join(HELD, 'w-'));
    fs.cpSync(before, home, { recursive: true });
    return {
      program: () => program(home),
      recovery: () => upgrade(home),
      invariant: () => wrongWith(home),
      close: () => fs.rmSync(home, { recursive: true, force: true }),
    };
  };

test('a store upgraded loses no value a session may be started with, wherever the upgrade is killed', async () => {
  const report = await exploreKills(upgradedFrom(await storeBefore()));
  const seen = JSON.stringify(report);
  for (const written of ['secrets', 'headers-dropped.json', 'mcpservers.json', 'files', 'servers.json'])
    assert.ok(seen.includes(written), `the search cut the write of ${written}`);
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
  const verdict = await exploreKills(upgradedFrom(await storeBefore(), named)).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );
  assert.equal(verdict, 'broken');
});

test('a Secret a person set under the first key keeps its value, and the header names the next', async () => {
  const home = await storeBefore();
  secretFiles(home).secrets.set(FACTORY, 'docs', 'X-Key', 'a value of their own', AT);
  upgrade(home);
  assert.equal(secretValueAt(home, engineSecretOf(FACTORY, { name: 'docs', key: 'X-Key' })), 'a value of their own');
  assert.equal(secretValueAt(home, engineSecretOf(FACTORY, { name: 'docs', key: 'X-Key-2' })), PLANTED.own);
});
