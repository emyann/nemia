/**
 * What a factory adds from the store's library (`/api/namespaces/<factory>/libraryadds/<kind>.<name>`, factory/parts/library-adds.ts): an
 * agent of the library added, listed, shown `missing` once the library loses it, and taken off, and a local MCP server added as a copy —
 * in a scratch store whose factory is filed with the package's own verb. A skill is no add: it is a row of the factory's skill list
 * (`skill-uses.test.ts`).
 */
import { PERSON_TOKEN, root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { askedOver } from '../../../test/general-call.ts';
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

describe('a local server of the library is added as a copy: what the person was shown, kept until it is added again', () => {
  const s = story(test);
  const at = (version: string) => ({
    type: 'stdio',
    package: { registryType: 'npm', identifier: '@acme/files-server', version },
    args: ['--read-only'],
  });
  const held = (version: string) => answered(send('PUT', '/api/mcpservers/files', at(version)));
  const adds = (body: object) => send('PUT', `${ADDS}/McpServer.files`, body);
  s.test('added with the server shown, the add holds it', async () => {
    await held('1.1.0');
    const add = await answered<LibraryAdd>(adds({ server: at('1.1.0') }));
    assert.deepEqual([add.spec.server, add.status.state], [at('1.1.0'), 'resolved']);
  });
  s.test('the library moved, the add is behind and still holds what it ran', async () => {
    await held('1.2.3');
    const add = await answered<LibraryAdd>(app.request(`${ADDS}/McpServer.files`));
    assert.deepEqual([add.spec.server, add.status.state], [at('1.1.0'), 'behind']);
  });
  s.test('REFUSED: an add that shows what the library no longer holds, and nothing is written', async () => {
    assert.equal((await adds({ server: at('1.1.0') })).status, 409);
    const add = await answered<LibraryAdd>(app.request(`${ADDS}/McpServer.files`));
    assert.equal(add.status.state, 'behind');
  });
  s.test('REFUSED: an add that shows a remote server where the library holds a local one now', async () => {
    assert.equal((await adds({ server: { type: 'http', url: 'https://files.example/mcp' } })).status, 409);
    const add = await answered<LibraryAdd>(app.request(`${ADDS}/McpServer.files`));
    assert.deepEqual([add.spec.server, add.status.state], [at('1.1.0'), 'behind']);
  });
  s.test('added again with no server shown, it copies what the library holds now', async () => {
    const add = await answered<LibraryAdd>(adds({}));
    assert.deepEqual([add.spec.server, add.status.state], [at('1.2.3'), 'resolved']);
  });
});

test("the same agent is added through the port's apply and taken off through its delete", async () => {
  fs.mkdirSync(path.dirname(AGENT), { recursive: true });
  fs.writeFileSync(AGENT, '---\nrole: Writer\ndescription: Writes.\n---\nWrite.\n');
  const asked = askedOver(() => app, PERSON_TOKEN);
  const metadata = { name: 'Agent.scribe', namespace: 'shop' };
  const made = await asked('apply', {
    object: { apiVersion: 'nemia/v1', kind: 'LibraryAdd', metadata, spec: { kind: 'Agent', name: 'scribe' } },
  });
  assert.notEqual(made.result.isError, true, JSON.stringify(made.result.content));
  assert.equal((await app.request(`${ADDS}/Agent.scribe`)).status, 200);
  const gone = await asked('delete', { resource: 'libraryadds', ...metadata });
  assert.notEqual(gone.result.isError, true, JSON.stringify(gone.result.content));
  assert.equal((await app.request(`${ADDS}/Agent.scribe`)).status, 404);
});

test('REFUSED: an add of a name the library does not hold, and of a name that is no add', async () => {
  assert.equal((await send('PUT', `${ADDS}/Agent.nowhere`)).status, 404);
  assert.equal((await send('PUT', `${ADDS}/Gadget.x`)).status, 404);
});
