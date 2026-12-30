/**
 * The places on the api, over the app as it ships, so the place is git's: listed and read as `Place`s with the factories that use it, on
 * a store with no factory and then on one with three, the list as a Table where the request asks for one, and an unknown place a 404.
 * Which factories use it is proved by the orchestrator's `contracts/place-users.contract.ts`; here, that the store's factories reach it.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Schema } from 'effect';
import { plantFactory } from 'agent-orchestrator/testing';
import { Place, PlaceList, TABLE_ACCEPT, Table } from 'objects';
import { app } from '../app.ts';

/** The api's answer to a GET of `url`: its status and its body. */
async function get(url: string, headers?: Record<string, string>) {
  const res = await app.request(url, headers === undefined ? undefined : { headers });
  return { status: res.status, body: await res.json() };
}

/** The one place of the list, and the list's own revision. */
async function listed() {
  const { status, body } = await get('/api/places');
  assert.equal(status, 200);
  const { items, metadata } = Schema.decodeUnknownSync(PlaceList)(body);
  const [place, ...more] = items;
  assert.ok(place !== undefined && more.length === 0, 'Nemia comes with one place');
  return { place, head: Number(metadata.resourceVersion) };
}

/** The factory `name` filed with one volume, a folder its steps only read or may write. */
const filed = (name: string, readOnly: boolean) =>
  plantFactory(root, name, JSON.stringify({ volumes: [{ path: path.join(root, 'code', name), readOnly }] }));

describe('the git place, before any factory is filed and after', () => {
  test('with no factory it is listed as builtin, says what it is for, and is used by none', async () => {
    const { place } = await listed();
    assert.equal(place.metadata.name, 'git');
    assert.equal(place.metadata.namespace, undefined, 'no namespace holds it');
    assert.equal(place.status.origin, 'builtin');
    assert.notEqual(place.spec.description, '');
    assert.deepEqual(place.status.factories, []);
  });

  test('it names the factory that works on a repository, not one that only reads or one that does not read, at a later revision', async () => {
    const before = await listed();
    filed('forge', false);
    filed('reader', true);
    plantFactory(root, 'broken', '{ not json');
    const after = await listed();
    assert.deepEqual(after.place.status.factories, ['forge']);
    assert.ok(
      Number(after.place.metadata.resourceVersion) > Number(before.place.metadata.resourceVersion),
      'a factory filed moves the place, whose users it may change',
    );
    assert.ok(after.head >= Number(after.place.metadata.resourceVersion));
    const one = await get('/api/places/git');
    assert.equal(one.status, 200);
    assert.deepEqual(Schema.decodeUnknownSync(Place)(one.body), after.place, 'read by its name it is the place the list holds');
  });

  test('the list is a Table where the request asks for one', async () => {
    const { status, body } = await get('/api/places', { accept: TABLE_ACCEPT });
    assert.equal(status, 200);
    const [row] = Schema.decodeUnknownSync(Table)(body).rows;
    assert.deepEqual([row?.cells[0], row?.cells.at(-1)], ['git', 'forge']);
  });
});

test('a place Nemia does not have is a 404', async () => {
  assert.equal((await get('/api/places/nowhere')).status, 404);
});
