/**
 * A factory's Secrets wherever the daemon is killed: the real functions on real files, killed before each write (`exploreKills`). A key
 * being replaced reads as its old value or its new one, never as neither; and a factory removed, then another filed under its name,
 * hands the new one no value of the old. A planted fault in each shows the search finds one.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../src/config/root.store.ts';
import { factoryDoorAt } from '../src/factory/door/factories.store.ts';
import { FACTORY_ADD, FACTORY_RM } from '../src/factory/factory.verb.ts';
import { engineSecretOf } from '../src/secret/reference.ts';
import { secretDoorAt, secretFiles, secretValueAt } from '../src/secret/secret.store.ts';
import { createFactoryAt, factoryText } from '../testing.ts';
import { testPlace } from '../place/memory/index.ts';

const HELD = scratch('wf-secret-kills-');
const folder = () => fs.mkdtempSync(path.join(HELD, 'w-'));
const AT = '2026-12-31T00:00:00.000Z';
const TOKEN = engineSecretOf('mill', { name: 'github', key: 'token' });

const verdictOf = (world: Parameters<typeof exploreKills>[0]) =>
  exploreKills(world).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );

/** A key replaced, over a store that holds its old value; `torn` writes the file in place, as the fault. */
const replaced = (torn: boolean) => () => {
  const root = folder();
  const { secrets } = secretFiles(root);
  secrets.set('mill', 'github', 'token', 'old', AT);
  const file = path.join(root, 'secrets', 'mill', 'github');
  const after = () => secrets.set('mill', 'github', 'token', 'new', AT);
  const inPlace = () => {
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, '');
    fs.writeFileSync(file, text.replace('old', 'new'));
  };
  return {
    program: torn ? inPlace : after,
    recovery: () => {},
    invariant: () => {
      try {
        const read = secretValueAt(root, TOKEN);
        return read === 'old' || read === 'new' ? null : 'the key reads as neither value';
      } catch {
        return 'the file does not read';
      }
    },
    close: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

test('a key replaced holds its old value or its new one, wherever the write is killed', async () => {
  await exploreKills(replaced(false));
});

test('REFUSED: a file written in place loses the value', async () => {
  assert.equal(await verdictOf(replaced(true)), 'broken');
});

const mill = { name: 'mill', volumes: [], workflows: [], hires: {}, schedules: {} };

/** A factory removed with its Secrets, then another filed under its name; `kept` files it without clearing what was left, as the fault. */
const refiled = (kept: boolean) => () => {
  const root = folder();
  const worked = folder();
  const provided = <A, E>(program: Effect.Effect<A, E, any>) =>
    program.pipe(
      Effect.provide(secretDoorAt(root)),
      Effect.provide(factoryDoorAt(root)),
      Effect.provide(testPlace().layer),
      Effect.provideService(StoreRoot, root),
    ) as Effect.Effect<A, E>;
  const run = <A, E>(program: Effect.Effect<A, E, any>) => Effect.runSync(provided(program));
  createFactoryAt(root, mill);
  secretFiles(root).secrets.set('mill', 'github', 'token', 'old', AT);
  const removed = () => void run(Effect.exit(FACTORY_RM.handler({ factory: 'mill' })));
  return {
    program: removed,
    recovery: async () => {
      if (factoryText(root, 'mill') !== undefined) removed();
      if (kept) return void createFactoryAt(root, mill);
      await Effect.runPromise(provided(FACTORY_ADD.handler({ name: 'mill', volumes: [`${worked}:ro`], noTrust: true })));
    },
    invariant: () => {
      if (factoryText(root, 'mill') === undefined) return 'no factory was filed again';
      return secretValueAt(root, TOKEN) === undefined ? null : 'the new factory reads a value of the old';
    },
    close: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

test('a factory filed under the name of one whose removal was killed has none of its Secrets', async () => {
  await exploreKills(refiled(false));
});

test('REFUSED: a factory filed without the clearing is handed what the removal left', async () => {
  assert.equal(await verdictOf(refiled(true)), 'broken');
});
