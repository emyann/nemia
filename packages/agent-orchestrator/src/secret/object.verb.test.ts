/**
 * A factory's Secrets as they are read and written (`object.verb.ts`), on a scratch store: a key is listed once something names it, by
 * the factory's own server or by one it added from the library, and awaited while it has no value. Which use is awaited is proved
 * (`contracts/secret-awaited.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest } from '../../test/placed.ts';
import { plantFactory, writeFactoryServers } from '../../testing.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryDoorAt } from '../factory/door/factories.store.ts';
import { writeLibraryAdds, writeLibraryServers } from '../library/library.store.ts';
import { removeSecret, secretObject, secretObjects, setSecretKey, unsetSecretKey } from './object.verb.ts';
import { secretDoorAt } from './secret.store.ts';

const ROOT = scratch('wf-secret-objects-');
const stand = eachTest(testPlace);
const run = <A, E>(program: Effect.Effect<A, E, any>) =>
  Effect.runPromise(
    program.pipe(
      Effect.provide(secretDoorAt(ROOT)),
      Effect.provide(factoryDoorAt(ROOT)),
      Effect.provide(stand().layer),
      Effect.provideService(StoreRoot, ROOT),
    ) as Effect.Effect<A, E>,
  );
const starting = (env: Record<string, unknown>) =>
  ({ type: 'stdio', package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' }, args: [], env }) as never;
const from = (name: string, key: string) => ({ valueFrom: { secretKeyRef: { name, key } } });

plantFactory(ROOT, 'shop', JSON.stringify({ volumes: [] }));
writeFactoryServers(ROOT, 'shop', { notes: starting({ TOKEN: from('github', 'token'), LOG: 'info' }) });
const MAIL = starting({ PASS: from('mail', 'password') });
writeLibraryServers(ROOT, { mail: MAIL });
writeLibraryAdds(ROOT, 'shop', [{ kind: 'McpServer', name: 'mail', server: MAIL }]);

const NOTES = { kind: 'McpServer', name: 'notes', as: 'TOKEN' };
const keysOf = async (name: string) =>
  (await run(secretObject('shop', name))).status.keys.map(({ key, setAt, usedBy }) => ({ key, set: setAt !== null, usedBy }));

test('a Secret is listed once a server names it, the library added among them, and its key is awaited until it is set', async () => {
  assert.deepEqual(
    (await run(secretObjects('shop'))).map(({ metadata }) => metadata.name),
    ['github', 'mail'],
  );
  assert.deepEqual(await keysOf('mail'), [{ key: 'password', set: false, usedBy: [{ kind: 'McpServer', name: 'mail', as: 'PASS' }] }]);
  await run(setSecretKey({ factory: 'shop', name: 'github', key: 'token', value: 'one' }, true));
  assert.deepEqual(await keysOf('github'), [{ key: 'token', set: false, usedBy: [NOTES] }], 'a dry run sets nothing');
  await run(setSecretKey({ factory: 'shop', name: 'github', key: 'token', value: 'one' }, false));
  assert.deepEqual(await keysOf('github'), [{ key: 'token', set: true, usedBy: [NOTES] }]);
});

test('a Secret removed while named answers who awaits it, and is awaited again; one that nothing names is gone', async () => {
  await run(setSecretKey({ factory: 'shop', name: 'github', key: 'token', value: 'one' }, false));
  await run(setSecretKey({ factory: 'shop', name: 'github', key: 'spare', value: 'two' }, false));
  const { awaited } = await run(removeSecret('shop', 'github'));
  assert.deepEqual(awaited, [{ key: 'token', setAt: null, usedBy: [NOTES] }]);
  assert.deepEqual(await keysOf('github'), [{ key: 'token', set: false, usedBy: [NOTES] }]);
  await run(setSecretKey({ factory: 'shop', name: 'alone', key: 'token', value: 'one' }, false));
  assert.deepEqual((await run(unsetSecretKey('shop', 'alone', 'token'))).status.keys, []);
  for (const gone of [secretObject('shop', 'alone'), removeSecret('shop', 'alone'), unsetSecretKey('shop', 'github', 'token')])
    assert.equal(((await run(Effect.flip(gone as Effect.Effect<unknown, unknown, any>))) as { _tag: string })._tag, 'NotFound');
});
