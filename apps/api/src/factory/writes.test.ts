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
import fs from 'node:fs';
import path from 'node:path';
import { addFactory, attachWorkflow, factoryDeletionsOnce, factoryText, keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { EngineService, runStatusesPassed } from 'agent-orchestrator';
import { testEngine } from 'agent-runtime/testing';
import { Effect } from 'effect';
import { eachTest, engineFor, runOver } from '../../test/placed.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

type Factory = import('objects').Factory;
type FactoryDeletion = import('objects').FactoryDeletion;

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(() => stand().layer);

/** A factory's place: a plain folder, since no write here asks the place for anything. */
const repo = scratch('nemia-api-factory-writes-');
for (const name of ['mill', 'gone', 'empty', 'kept', 'busy']) addFactory({ name, volumes: [repo].map((r) => `${r}:rw`) });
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

describe('a person deletes a factory: the delete is asked, a pass carries it out and it reads removed; one unknown, the default, or with a run not finished is refused', () => {
  const s = story(test);
  s.test(
    'a DELETE answers removing, the factory says since when, and after a pass its delete reads removed and a GET of it is a 404',
    async () => {
      await refused('gone', () => app.request('/api/factories/gone/deletion'), 404);
      const unfinished = {
        id: 'r-gone',
        brief: 'Press.',
        factory: 'gone',
        place: { kind: 'folder' },
        workspace: path.join(root, 'runs', 'r-gone', 'work'),
        workflowDir: path.join(root, 'no-such-workflow'),
        createdAt: '2026-12-30T10:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
        steps: { write: { taskId: null } },
      };
      plantRun(root, 'r-gone', JSON.stringify(unfinished));
      assert.equal((await send('DELETE', '/api/factories/gone?cancelRuns=false')).status, 409);
      const asked = await answered<FactoryDeletion>(send('DELETE', '/api/factories/gone?cancelRuns=true'));
      assert.deepEqual([asked.name, asked.state, asked.products, asked.cancelRuns], ['gone', 'removing', 'keep', true]);
      assert.equal((await answered<Factory>(app.request('/api/factories/gone'))).metadata.deletionTimestamp, asked.askedAt);
      const pass = Effect.andThen(Effect.flatMap(EngineService, runStatusesPassed), factoryDeletionsOnce());
      await runWith(engineFor(engine()), Effect.andThen(factoryDeletionsOnce(), pass));
      const over = await answered<FactoryDeletion>(app.request('/api/factories/gone/deletion'));
      assert.deepEqual([over.state, over.runs, over.waiting], ['removed', { removed: 1, left: 0 }, []]);
      assert.equal(fileOf('gone'), null);
      assert.equal((await app.request('/api/factories/gone')).status, 404);
    },
  );
  s.test('a DELETE of a factory with no run answers removed, and a GET of it is a 404 at once', async () => {
    assert.equal((await answered<FactoryDeletion>(send('DELETE', '/api/factories/empty'))).state, 'removed');
    assert.equal((await app.request('/api/factories/empty')).status, 404);
  });
  s.test('REFUSED: a factory not filed is a 404, a name that is no slug a 422, the default a 409, and every other is kept', async () => {
    await refused('gone', () => send('DELETE', '/api/factories/gone'), 404);
    await refused('kept', () => send('DELETE', '/api/factories/Not_A_Slug'), 422);
    await refused('kept', () => send('DELETE', '/api/factories/default'), 409);
    assert.notEqual(fileOf('kept'), null);
  });
  s.test('REFUSED: one with a run not finished is a 409 that names the run, and asks for no delete', async () => {
    plantRun(
      root,
      'r-busy',
      JSON.stringify({ id: 'r-busy', brief: 'Press.', factory: 'busy', createdAt: '2026-12-30T10:00:00.000Z', steps: {} }),
    );
    const answer = await send('DELETE', '/api/factories/busy');
    assert.equal(answer.status, 409);
    assert.deepEqual(((await answer.json()) as { details: { users: string[] } }).details.users, ['r-busy']);
    assert.equal((await app.request('/api/factories/busy/deletion')).status, 404);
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

describe("a factory's settings written whole: one added or changed is judged as a proposal's is, and one left as it is never", () => {
  const s = story(test);
  const place = scratch('nemia-api-factory-settings-');
  const page = path.join(place, 'workflows', 'spending', 'WORKFLOW.md');
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.writeFileSync(
    page,
    '---\ndescription: Spends.\nsettings:\n  budget: { type: number, description: Dollars a run., default: 5 }\n---\n',
  );
  fs.writeFileSync(path.join(path.dirname(page), 'spend.md'), '---\nkind: step\n---\nSpend it.\n');
  const notes = path.join(scratch('nemia-api-factory-settings-notes-'), 'notes');
  fs.mkdirSync(notes);
  addFactory({ name: 'spender', volumes: [`${place}:rw`, `${notes}:ro`], settings: { stray: 'old', budget: 7 } });
  attachWorkflow({ factory: 'spender', workflow: 'spending' });
  const put = async (spec: Partial<Factory['spec']>, query = '') => {
    const was = await answered<Factory>(app.request('/api/factories/spender'));
    const { resourceVersion } = was.metadata;
    return send('PUT', `/api/factories/spender${query}`, { metadata: { resourceVersion }, spec: { ...was.spec, ...spec } });
  };
  const held = () => (JSON.parse(fileOf('spender') ?? '{}') as { settings?: unknown }).settings;
  for (const [what, settings, reason, key] of [
    ['a misspelt setting added', { stray: 'old', budget: 7, budgte: 9 }, 'FieldValueNotFound', 'budgte'],
    ['a setting nothing declares given another value', { stray: 'new', budget: 7 }, 'FieldValueNotFound', 'stray'],
    ['a declared setting given another type', { stray: 'old', budget: 'nine' }, 'FieldValueInvalid', 'budget'],
  ] as const)
    s.test(`REFUSED: ${what} is a 422 at that setting, the same under ?dryRun=All, the file kept`, async () => {
      const before = fileOf('spender');
      for (const query of ['?dryRun=All', '']) {
        const answer = await put({ settings }, query);
        const { details } = (await answer.json()) as { details?: unknown };
        assert.equal(answer.status, 422, query);
        assert.deepEqual(details, { kind: 'Factory', name: 'spender', causes: [{ reason, field: `spec.settings.${key}` }] });
        assert.equal(fileOf('spender'), before);
      }
    });
  s.test('a cost line and a volume change while a setting nothing declares is held, and it is held still', async () => {
    assert.deepEqual((await answered<Factory>(put({ costLines: { spending: 5 } }))).spec.costLines, { spending: 5 });
    await answered(
      send('PUT', '/api/namespaces/spender/volumes/notes', { metadata: {}, spec: { path: notes, readOnly: true, claudeMd: true } }),
    );
    assert.deepEqual(held(), { stray: 'old', budget: 7 });
  });
  s.test('a declared setting changes beside it', async () => {
    await answered(put({ settings: { stray: 'old', budget: 9 } }));
    assert.deepEqual(held(), { stray: 'old', budget: 9 });
  });
  s.test('left out, it is taken off', async () => {
    await answered(put({ settings: { budget: 9 } }));
    assert.deepEqual(held(), { budget: 9 });
  });
});
