/**
 * The Factory's own writes the command line had alone, served as endpoints of `objects`' `Api` and calling the package's entries by
 * type: its revisions policy (`nemia edit factories/<factory>`), a workflow attached and
 * detached (`nemia edit factories/<factory>`), a harness setting set and taken off (`nemia edit factories/<factory>`) and the
 * factory removed
 * (`nemia delete factories/<name>`). Each is a story in a scratch store whose factories are filed with the package's own verb:
 * the write answered and
 * read back from disk, then its refusals, each by its status, leaving the factory's file as it was. Its places trusted again (`nemia
 * factory trust`) are trust.boundary.test.ts's, which a real repository needs.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { addFactory, attachWorkflow, factoryText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

type Factory = import('objects').Factory;
type FactoryRemoved = import('objects').FactoryRemoved;

/** A factory's place: a plain folder, since no write here asks the place for anything. */
const repo = scratch('nemia-api-factory-writes-');
for (const name of ['mill', 'gone', 'kept']) addFactory({ name, volumes: [repo].map((r) => `${r}:rw`) });
attachWorkflow({ factory: 'mill', workflow: 'alpha' });

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown = {}) => app.request(url, { method, headers: json, body: JSON.stringify(body) });

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** The factory's file as it is on disk, or null where there is none: what a refusal must leave as it was. */
const fileOf = (name: string) => {
  return factoryText(root, name) ?? null;
};

/** That `res` was refused with `status`, and the factory `name`'s file is as it was before. */
async function refused(name: string, res: () => Response | Promise<Response>, status: number) {
  const before = fileOf(name);
  const answer = await res();
  assert.equal(answer.status, status, await answer.text());
  assert.equal(fileOf(name), before, `${name}'s file is left as it was`);
}

describe('a person removes a factory: its file is gone and the answer says so, and a factory unknown or the default is refused', () => {
  const s = story(test);
  s.test('a DELETE removes its file, answering it, and a GET of it is a 404 after', async () => {
    const removed = await answered<FactoryRemoved>(send('DELETE', '/api/factories/gone'));
    assert.equal(removed.name, 'gone');
    assert.equal(removed.file, '/registry/factories/gone');
    assert.equal(fileOf('gone'), null);
    assert.equal((await app.request('/api/factories/gone')).status, 404);
  });
  s.test('REFUSED: a factory not filed is a 404, a name that is no slug a 422, the default a 409, and every other is kept', async () => {
    await refused('gone', () => send('DELETE', '/api/factories/gone'), 404);
    await refused('kept', () => send('DELETE', '/api/factories/Not_A_Slug'), 422);
    await refused('kept', () => send('DELETE', '/api/factories/default'), 409);
    assert.notEqual(fileOf('kept'), null);
  });
});

describe('a person writes a factory whole by PUT, at the version it was read at; a factory not filed, a changed hire or volume, and a stale version are refused', () => {
  const s = story(test);
  const read = (name: string) => answered<Factory>(app.request(`/api/factories/${name}`));
  s.test('a PUT of the Factory read, its cost line set, answers the Factory and is written in its file', async () => {
    const was = await read('mill');
    const put = await answered<Factory>(
      send('PUT', '/api/factories/mill', {
        metadata: { resourceVersion: was.metadata.resourceVersion },
        spec: { ...was.spec, costLines: { alpha: 5 } },
      }),
    );
    assert.deepEqual(put.spec.costLines, { alpha: 5 });
    assert.deepEqual((JSON.parse(fileOf('mill') ?? '{}') as { costLines?: unknown }).costLines, { alpha: 5 });
  });
  s.test(
    'REFUSED: a factory not filed is a 404, a changed hire or volume a 422, a version read before another write a 409; each leaves its file',
    async () => {
      const was = await read('kept');
      const put =
        (name: string, spec: object, resourceVersion = was.metadata.resourceVersion) =>
        () =>
          send('PUT', `/api/factories/${name}`, { metadata: { resourceVersion }, spec });
      await refused('kept', put('nope', was.spec), 404);
      await refused('kept', put('kept', { ...was.spec, hires: { 'alpha/write': 'scout' } }), 422);
      await refused('kept', put('kept', { ...was.spec, volumes: [] }), 422);
      await refused('kept', put('kept', was.spec, 'stale'), 409);
    },
  );
});

describe('a person checks a factory PUT with ?dryRun=All: every refusal of the write, and the Factory it would leave, the file untouched', () => {
  const s = story(test);
  const read = (name: string) => answered<Factory>(app.request(`/api/factories/${name}`));
  const put = (name: string, spec: object, resourceVersion: string, query = '') =>
    send('PUT', `/api/factories/${name}${query}`, { metadata: { resourceVersion }, spec });
  const causesOf = async (res: Response) => ({
    status: res.status,
    details: ((await res.json()) as { details?: { causes?: unknown } }).details,
  });
  s.test('REFUSED: a changed hire is a 422 and a stale version a 409, with the causes the write gives, and the file kept', async () => {
    const was = await read('kept');
    const before = fileOf('kept');
    const changed = { ...was.spec, hires: { 'alpha/write': 'scout' } };
    for (const [spec, version] of [
      [changed, was.metadata.resourceVersion],
      [was.spec, 'stale'],
    ] as const) {
      const dry = await causesOf(await put('kept', spec, version, '?dryRun=All'));
      const real = await causesOf(await put('kept', spec, version));
      assert.deepEqual(dry, real);
    }
    assert.equal(fileOf('kept'), before);
  });
  s.test('a good PUT answers the Factory as the write leaves it, with the file it would write, and writes nothing', async () => {
    const was = await read('mill');
    const before = fileOf('mill');
    const spec = { ...was.spec, costLines: { alpha: 9 } };
    const dry = await answered<Factory & { written: { file: string } }>(put('mill', spec, was.metadata.resourceVersion, '?dryRun=All'));
    assert.deepEqual(dry.spec.costLines, { alpha: 9 });
    assert.equal(dry.written.file, '/registry/factories/mill');
    assert.equal(fileOf('mill'), before, 'the file is as it was');
    assert.deepEqual((await read('mill')).spec, was.spec, 'and so is the factory read');
    const real = await answered<Factory>(put('mill', spec, was.metadata.resourceVersion));
    assert.deepEqual([real.spec, real.metadata.generation], [dry.spec, dry.metadata.generation], 'the write answers what the dry run did');
  });
});
