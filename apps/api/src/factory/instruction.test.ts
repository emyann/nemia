/**
 * A factory's instruction on the board (instruction.ts and the routes the table generates): a story of the instruction read where its
 * file says it is kept, moved between its first folder and the store, and the store's text written and cleared; and one table of what the
 * routes refuse — in a scratch store whose factory is filed with the package's own verb. Every write is read back from disk, and every
 * refusal leaves the factory's file and the store's folder as they were.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { factoryInstruction } from 'agent-orchestrator';
import { addFactory, factoriesNow, recordText, setInstruction } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

type FactoryInstruction = import('agent-orchestrator').FactoryInstruction;

const folder = scratch('nemia-api-instruction-folder-');
addFactory({ name: 'mill', volumes: [folder].map((r) => `${r}:rw`) });

const RECORD = '/registry/factories/mill';
const STORE = path.join(root, 'factories', 'mill');

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown) =>
  app.request(url, { method, headers: json, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** What the request answered, its status asserted. */
async function answered(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as { instruction: FactoryInstruction };
  assert.equal(answer.status, status, JSON.stringify(body));
  return body.instruction;
}

/** The factory's file and the store's folder: what a refusal must leave as it was. */
const held = () => [recordText(root, RECORD) ?? '', fs.existsSync(STORE) ? fs.readdirSync(STORE) : []];

/** A request refused with `status`, its words, and the factory's file and the store's folder as they were. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = held();
  const answer = await res();
  const body = (await answer.json()) as { error: string };
  assert.equal(answer.status, status, body.error);
  assert.deepEqual(held(), before, 'a refused request leaves the factory as it was');
  return body.error;
}

/** What the package itself throws for `call`, to compare with what the api answered. */
function packageSays(call: () => unknown) {
  try {
    call();
  } catch (err) {
    return (err as Error).message;
  }
  throw new Error('the package refused nothing');
}

describe("a person moves a factory's instruction from its folder to the store, writes its words, and takes both back", () => {
  const s = story(test);
  s.test("GET reads NEMIA.md in the factory's first folder", async () => {
    const bare = await answered(app.request('/api/factories/mill/words'));
    assert.deepEqual(bare, {
      name: 'mill',
      path: null,
      store: false,
      file: path.join(folder, 'NEMIA.md'),
      words: null,
      error: null,
      stored: false,
    });
    fs.writeFileSync(path.join(folder, 'NEMIA.md'), 'Read the folder.\n');
    assert.equal((await answered(app.request('/api/factories/mill/words'))).words, 'Read the folder.\n');
  });
  s.test("PUT a path as the place reads that file, and the factory's file keeps it", async () => {
    fs.mkdirSync(path.join(folder, 'docs'));
    fs.writeFileSync(path.join(folder, 'docs', 'NEMIA.md'), 'Read the docs.\n');
    const moved = await answered(send('PUT', '/api/factories/mill/words', { place: { path: 'docs/NEMIA.md' } }));
    assert.deepEqual([moved.path, moved.file, moved.words], ['docs/NEMIA.md', path.join(folder, 'docs', 'NEMIA.md'), 'Read the docs.\n']);
    assert.deepEqual(JSON.parse(recordText(root, RECORD) ?? '').instruction, { path: 'docs/NEMIA.md' });
  });
  s.test("PUT the store as the place, then the instruction's words, writes the store's file and leaves the folder's", async () => {
    const stored = await answered(send('PUT', '/api/factories/mill/words', { place: { store: true } }));
    assert.deepEqual([stored.store, stored.file, stored.words], [true, path.join(STORE, 'NEMIA.md'), null]);
    const written = await answered(send('PUT', '/api/factories/mill/words', { instruction: '  Keep it short.\n\n' }));
    assert.deepEqual([written.words, written.stored], ['Keep it short.\n', true]);
    assert.equal(fs.readFileSync(path.join(STORE, 'NEMIA.md'), 'utf8'), 'Keep it short.\n');
    assert.equal(
      fs.existsSync(path.join(folder, 'NEMIA.md')) && fs.readFileSync(path.join(folder, 'NEMIA.md'), 'utf8'),
      'Read the folder.\n',
    );
  });
  s.test("PUT null as the instruction clears the store's file", async () => {
    const cleared = await answered(send('PUT', '/api/factories/mill/words', { instruction: null }));
    assert.deepEqual([cleared.words, cleared.stored, fs.existsSync(path.join(STORE, 'NEMIA.md'))], [null, false, false]);
  });
  s.test("PUT null as the place reads the folder's NEMIA.md again, the key gone from the factory's file", async () => {
    const back = await answered(send('PUT', '/api/factories/mill/words', { place: null }));
    assert.deepEqual([back.path, back.store, back.words], [null, false, 'Read the folder.\n']);
    assert.equal('instruction' in JSON.parse(recordText(root, RECORD) ?? ''), false, 'a clear removes the key');
  });
});

describe('the instruction routes: what a read or a write refuses, changing nothing', () => {
  test("a factory the store does not have is a 404 in the package's words", async () => {
    const ghost = await refused(() => app.request('/api/factories/ghost/words'), 404);
    assert.equal(
      ghost,
      packageSays(() => factoriesNow(root, factoryInstruction(root, 'ghost'))),
    );
    for (const fact of ['ghost', 'mill']) assert.ok(ghost.includes(fact), `${fact}: ${ghost}`);
    assert.match(await refused(() => send('PUT', '/api/factories/ghost/words', { place: { store: true } }), 404), /Nothing was changed\.$/);
  });
  test("the default factory is a 409 in the package's words", async () => {
    const fallback = await refused(() => app.request('/api/factories/default/words'), 409);
    assert.equal(
      fallback,
      packageSays(() => factoriesNow(root, factoryInstruction(root, 'default'))),
    );
    await refused(() => send('PUT', '/api/factories/default/words', { instruction: 'No.' }), 409);
  });
  test("words for an instruction kept in the folder are a 409 naming the folder's file, and no store file is written", async () => {
    const inFolder = await refused(() => send('PUT', '/api/factories/mill/words', { instruction: 'Not here.' }), 409);
    assert.ok(inFolder.includes(path.join(folder, 'NEMIA.md')), inFolder);
    assert.equal(fs.existsSync(path.join(STORE, 'NEMIA.md')), false, 'no store file is written for words refused');
  });
  test("a path out of the folder or an absolute one is a 422 in the package's words, and none at all a 400 naming the document", async () => {
    const out = await refused(() => send('PUT', '/api/factories/mill/words', { place: { path: '../NEMIA.md' } }), 422);
    assert.equal(
      out,
      packageSays(() => setInstruction({ factory: 'mill', at: { path: '../NEMIA.md' } })),
    );
    const absolute = await refused(() => send('PUT', '/api/factories/mill/words', { place: { path: '/etc/passwd' } }), 422);
    assert.ok(absolute.includes('is absolute'), absolute);
    const none = await refused(() => send('PUT', '/api/factories/mill/words', { place: {} }), 400);
    assert.ok(none.includes('GET /openapi/v3/nemia/v1'), none);
  });
  test('blank words for the store are a 422', async () => {
    await answered(send('PUT', '/api/factories/mill/words', { place: { store: true } }));
    const blank = await refused(() => send('PUT', '/api/factories/mill/words', { instruction: ' \n' }), 422);
    assert.match(blank, /^the instruction of mill is blank/);
    await answered(send('PUT', '/api/factories/mill/words', { place: null }));
  });
  test("a name that is no factory's is a 422 in the package's words, to read and to write", async () => {
    await refused(() => app.request('/api/factories/Not%20One/words'), 422);
    await refused(() => send('PUT', '/api/factories/Not%20One/words', { instruction: 'x' }), 422);
  });
});
