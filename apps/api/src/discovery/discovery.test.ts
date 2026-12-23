/**
 * Discovery served (`GET /api`, src/discovery/discovery.ts): an APIResourceList of nemia/v1 naming every kind once under its plural, with
 * its scope and its verbs as its routes serve them, each sub-resource beside it, and no resource of a plural no kind has; and every
 * resource said to list answering a GET of its collection. With `?resource=`, the one it names alone with its fields, at and under the
 * field named; a resource and a field there is none of are 404.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, APIResourceList, KINDS, RESOURCE_PLURALS } from 'objects';
import { app } from '../app.ts';

const discovered = async () => {
  const res = await app.request('/api');
  assert.equal(res.status, 200);
  return Schema.decodeUnknownSync(APIResourceList)(await res.json());
};

const resource = (list: typeof APIResourceList.Type, name: string) => list.resources.find((r) => r.name === name);

test('GET /api lists every kind once under its plural, in nemia/v1', async () => {
  const list = await discovered();
  assert.equal(list.groupVersion, API_VERSION);
  for (const kind of KINDS) {
    const named = list.resources.filter((r) => r.name === RESOURCE_PLURALS[kind]);
    assert.equal(named.length, 1, `${kind} once`);
    assert.equal(named[0]?.kind, kind);
    assert.equal(named[0]?.singularName, kind.toLowerCase());
  }
});

test('each resource says its scope and the verbs its routes serve, sub-resources included, and no builtin', async () => {
  const list = await discovered();
  const verbs = (name: string) => [...(resource(list, name)?.verbs ?? [])].sort();
  assert.deepEqual(verbs('runs'), ['create', 'delete', 'get', 'list', 'watch']);
  assert.equal(resource(list, 'runs')?.namespaced, true);
  assert.deepEqual(verbs('runs/hold'), ['create', 'delete']);
  assert.deepEqual(verbs('cards'), ['create', 'delete', 'get', 'list', 'update', 'watch']);
  assert.deepEqual(verbs('cards/start'), ['create']);
  assert.equal(resource(list, 'factories')?.namespaced, false);
  assert.deepEqual(verbs('templates/workflows'), ['get']);
  assert.deepEqual(verbs('proposals'), ['create', 'get', 'list', 'watch']);
  assert.equal(resource(list, 'proposals')?.namespaced, true);
  assert.deepEqual(verbs('proposals/approve'), ['create']);
  assert.deepEqual(verbs('proposals/decline'), ['create']);
  assert.deepEqual(verbs('proposals/undo'), ['create']);
  assert.equal(
    list.resources.some((r) => r.name.startsWith('builtin')),
    false,
    'a plural no kind has is listed by none',
  );
});

test('GET /api?resource= answers one resource alone with its fields, a field of it with those under it; unasked, none carries fields', async () => {
  const asked = async (resource: string) => {
    const res = await app.request(`/api?resource=${resource}`);
    assert.equal(res.status, 200, resource);
    return Schema.decodeUnknownSync(APIResourceList)(await res.json()).resources;
  };
  const spec = await asked('skilluses.spec');
  assert.deepEqual(
    spec.map((r) => r.name),
    ['skilluses'],
  );
  const paths = spec[0]?.fields?.map((f) => f.path) ?? [];
  assert.ok(paths.includes('spec.gets') && paths.includes('spec.repository'), paths.join(', '));
  assert.ok(
    paths.every((p) => p === 'spec' || p.startsWith('spec.')),
    paths.join(', '),
  );
  const whole = (await asked('SkillUse'))[0]?.fields?.map((f) => f.path) ?? [];
  assert.ok(whole.includes('metadata.name') && whole.includes('spec.gets'), 'a singular names it, with every field');
  assert.ok((await discovered()).resources.every((r) => !('fields' in r)));
});

test('REFUSED: a resource the api serves none of, and a field a resource has not, are 404', async () => {
  for (const resource of ['widgets', 'runs/hold', 'skilluses.spec.nothing'])
    assert.equal((await app.request(`/api?resource=${resource}`)).status, 404, resource);
});

test('every resource said to list answers a GET of its collection', async () => {
  const list = await discovered();
  for (const r of list.resources.filter((r) => r.verbs.includes('list'))) {
    const url = r.namespaced ? `/api/namespaces/default/${r.name}` : `/api/${r.name}`;
    assert.equal((await app.request(url)).status, 200, url);
  }
});
