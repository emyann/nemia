/**
 * What a factory adds from the store's library (`/api/namespaces/<factory>/libraryadds/<kind>.<name>`, factory/parts/library-adds.ts): an
 * agent of the library added, listed, shown `missing` once the library loses it, and taken off — in a scratch store whose factory is filed
 * with the package's own verb. A skill is no add: it is a row of the factory's skill list (`skill-uses.test.ts`).
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../../app.ts';

type LibraryAdd = import('objects').LibraryAdd;
type LibraryAddList = import('objects').LibraryAddList;

addFactory({ name: 'shop', volumes: [scratch('nemia-api-adds-repo-')].map((r) => `${r}:rw`) });

const ADDS = '/api/namespaces/shop/libraryadds';
const RECORD = path.join(root, 'factories', 'shop', 'library.json');
const AGENT = path.join(root, 'workflows', 'agents', 'scribe.md');
const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body?: unknown) => app.request(url, { method, headers: json, body: JSON.stringify(body ?? {}) });

/** The body `res` answered, which must be `status`. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

describe('a person adds an agent of the library to a factory: recorded and resolved, missing once the library loses it, and taken off', () => {
  const s = story(test);
  s.test('an agent made in the library is added, the add is recorded and resolved', async () => {
    fs.mkdirSync(path.dirname(AGENT), { recursive: true });
    fs.writeFileSync(AGENT, '---\nrole: Writer\ndescription: Writes.\n---\nWrite.\n');
    const add = await answered<LibraryAdd>(send('PUT', `${ADDS}/Agent.scribe`));
    assert.deepEqual([add.spec, add.status.state, add.status.recorded], [{ kind: 'Agent', name: 'scribe' }, 'resolved', true]);
    assert.ok(fs.existsSync(RECORD), 'the adds are recorded in the factory own file');
    const list = await answered<LibraryAddList>(app.request(ADDS));
    assert.ok(list.items.some((one) => one.metadata.name === 'Agent.scribe'));
  });
  s.test('the agent gone from the library by hand, its add shows missing, with the fix', async () => {
    const kept = path.join(scratch('nemia-api-adds-kept-'), 'scribe.md');
    fs.renameSync(AGENT, kept);
    const add = await answered<LibraryAdd>(app.request(`${ADDS}/Agent.scribe`));
    assert.equal(add.status.state, 'missing');
    assert.ok(add.status.message, 'a missing add says what to do');
    fs.renameSync(kept, AGENT);
  });
  s.test('the add taken off, no add of that name is served', async () => {
    await answered<LibraryAdd>(send('DELETE', `${ADDS}/Agent.scribe`));
    assert.equal((await app.request(`${ADDS}/Agent.scribe`)).status, 404, 'no add of that name now');
  });
});

test('REFUSED: an add of a name the library does not hold, and of a name that is no add', async () => {
  assert.equal((await send('PUT', `${ADDS}/Agent.nowhere`)).status, 404);
  assert.equal((await send('PUT', `${ADDS}/Gadget.x`)).status, 404);
});
