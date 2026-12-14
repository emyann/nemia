/**
 * A factory's rules on the board (rules.ts and the routes the table generates): a story of the rules read where the store keeps them,
 * written, rewritten, removed, and read with why when a hand wrote them with a frontmatter block; and one table of what the routes refuse
 * — in a scratch store whose factory is filed with the package's own verb. Every write is read back from disk, and every refusal leaves
 * the rules as they were.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { factoryRules } from 'agent-orchestrator';
import { addFactory, factoriesNow } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

type FactoryRules = import('agent-orchestrator').FactoryRules;

addFactory({ name: 'mill', volumes: [scratch('nemia-api-rules-folder-')].map((r) => `${r}:rw`) });

const STORE = path.join(root, 'factories', 'mill');
const FILE = path.join(STORE, 'RULES.md');
const URL = '/api/factories/mill/words';

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown) =>
  app.request(url, { method, headers: json, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** What the request answered, its status asserted. */
async function answered(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as { rules: FactoryRules };
  assert.equal(answer.status, status, JSON.stringify(body));
  return body.rules;
}

/** The rules' file, or null: what a refusal must leave as it was. */
const held = () => (fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : null);

/** A request refused with `status`, its words, and the rules' file as it was. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = held();
  const answer = await res();
  const body = (await answer.json()) as { message: string };
  assert.equal(answer.status, status, body.message);
  assert.equal(held(), before, 'a refused request leaves the rules as they were');
  return body.message;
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

const NONE = { name: 'mill', file: FILE, words: null, error: null };

describe("a person writes a factory's rules, rewrites them and removes them", () => {
  const s = story(test);
  s.test('GET reads no rules, and writes nothing', async () => {
    assert.deepEqual(await answered(app.request(URL)), NONE);
    assert.equal(fs.existsSync(FILE), false, 'a read writes nothing');
  });
  s.test('PUT { rules } writes them in the store, trimmed, and GET reads them back', async () => {
    const written = await answered(send('PUT', URL, { rules: '\n  Never push on a Friday.\n\n' }));
    assert.deepEqual(written, { ...NONE, words: 'Never push on a Friday.' });
    assert.equal(fs.readFileSync(FILE, 'utf8'), 'Never push on a Friday.\n');
    assert.deepEqual(await answered(app.request(URL)), written);
  });
  s.test('a second PUT replaces them', async () => {
    const again = await answered(send('PUT', URL, { rules: 'Write the test first.' }));
    assert.equal(again.words, 'Write the test first.');
    assert.equal(fs.readFileSync(FILE, 'utf8'), 'Write the test first.\n');
  });
  s.test('PUT { rules: null } removes them, and again removes nothing', async () => {
    assert.deepEqual(await answered(send('PUT', URL, { rules: null })), { ...NONE, removed: true });
    assert.equal(fs.existsSync(FILE), false);
    assert.deepEqual(await answered(send('PUT', URL, { rules: null })), { ...NONE, removed: false });
    assert.deepEqual(await answered(app.request(URL)), NONE);
  });
  s.test(
    'rules a hand wrote with a frontmatter block are read with why they cannot be told, never refused, and a write replaces them',
    async () => {
      fs.mkdirSync(STORE, { recursive: true });
      fs.writeFileSync(FILE, '---\nmodel: opus\n---\nBe kind.\n');
      const read = await answered(app.request(URL));
      assert.equal(read.words, '---\nmodel: opus\n---\nBe kind.');
      assert.match(read.error ?? '', /RULES\.md opens with a frontmatter block/);
      assert.equal((await answered(send('PUT', URL, { rules: 'Be kind.' }))).error, null);
      await answered(send('PUT', URL, { rules: null }));
    },
  );
});

describe('the rules routes: what a read or a write refuses, writing nothing', () => {
  test("a factory the store does not have is a 404 in the package's words, and no folder is made for it", async () => {
    const ghost = await refused(() => app.request('/api/factories/ghost/words'), 404);
    assert.equal(
      ghost,
      packageSays(() => factoriesNow(root, factoryRules(root, 'ghost'))),
    );
    for (const fact of ['ghost', 'mill']) assert.ok(ghost.includes(fact), `${fact}: ${ghost}`);
    assert.match(await refused(() => send('PUT', '/api/factories/ghost/words', { rules: 'x' }), 404), /Nothing was written\.$/);
    assert.equal(fs.existsSync(path.join(root, 'factories', 'ghost')), false, 'no folder is made for a factory that is not there');
  });
  test("the default factory is a 409 in the package's words, to read, write and remove", async () => {
    const fallback = await refused(() => app.request('/api/factories/default/words'), 409);
    assert.equal(
      fallback,
      packageSays(() => factoriesNow(root, factoryRules(root, 'default'))),
    );
    assert.match(fallback, /nemia factory words does not take it/);
    await refused(() => send('PUT', '/api/factories/default/words', { rules: 'No.' }), 409);
    await refused(() => send('PUT', '/api/factories/default/words', { rules: null }), 409);
    assert.equal(fs.existsSync(path.join(root, 'factories', 'default')), false);
  });
  test('words that open with a frontmatter block, or are blank, are a 422, and the rules there are kept', async () => {
    await answered(send('PUT', URL, { rules: 'Kept.' }));
    const fenced = await refused(() => send('PUT', URL, { rules: '---\nallowedTools: Bash\n---\nUse Bash.' }), 422);
    assert.match(fenced, /RULES\.md opens with a frontmatter block/);
    assert.match(fenced, /Nothing was written\.$/);
    const blank = await refused(() => send('PUT', URL, { rules: ' \n' }), 422);
    assert.ok(blank.startsWith('the rules of mill are blank'), blank);
    assert.ok(blank.includes('nemia factory words mill --clear-rules'), blank);
    assert.equal(held(), 'Kept.\n');
    await answered(send('PUT', URL, { rules: null }));
  });
  test('words left out, words that are no string, and a body that is not JSON are a 400 naming the route, the key refused, and the document', async () => {
    for (const body of [{ rules: 7 }, { place: 'x' }, 'not json']) {
      const said = await refused(() => send('PUT', URL, body), 400);
      assert.ok(said.startsWith('PUT /api/factories/mill/words'), said);
      assert.ok(said.includes('GET /openapi/v3/nemia/v1'), said);
      if (typeof body === 'object') assert.ok(said.includes(`\`payload.${Object.keys(body)[0]}\``), said);
    }
  });
  test('a put that names no part, or two, is a 422, and writes nothing', async () => {
    await answered(send('PUT', URL, { rules: 'Kept.' }));
    for (const body of [{}, { rules: 'x', instruction: 'y' }, { rules: 'x', place: { store: true } }])
      await refused(() => send('PUT', URL, body), 422);
    assert.equal(held(), 'Kept.\n');
    await answered(send('PUT', URL, { rules: null }));
  });
  test("a name that is no factory's is a 422 in the package's words, to read and to write", async () => {
    await refused(() => app.request('/api/factories/Not%20One/words'), 422);
    await refused(() => app.request('/api/factories/..%2Fmill/words'), 422);
    await refused(() => send('PUT', '/api/factories/Not%20One/words', { rules: 'x' }), 422);
  });
});
