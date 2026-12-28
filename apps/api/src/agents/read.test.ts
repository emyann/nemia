/**
 * `POST /api/agents/read`: an agent's file and the files beside it, read into its spec by the package's own reader (`agentDraftOf`),
 * writing nothing, in no namespace. Its answer is the spec a GET of the same files written to yours answers; a schema or a view one of
 * its lines names and that was not sent is refused naming it, and a file that does not read is refused naming the file.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Agent, AgentDrafted, Status } from 'objects';
import { app } from '../app.ts';

const AGENTS = path.join(root, 'workflows', 'agents');
const SCRIBE =
  '---\ndescription: Use this when a change needs its notes written.\noverridable: output, fence\nmodel: sonnet\nskills: [tidy]\noutput: scribe.schema.json\nview: scribe.view.json\ngateView: scribe.gate-view.json\n---\nWrite the notes.\n';
const SCHEMA = `${JSON.stringify({ type: 'object', additionalProperties: false, required: ['notes'], properties: { notes: { type: 'string' } } })}\n`;

const VIEW = '{"root":"all","elements":{"all":{"type":"Stack","props":{},"children":["field:notes"]}}}';
const FILES = { 'scribe.md': SCRIBE, 'scribe.schema.json': SCHEMA, 'scribe.view.json': VIEW, 'scribe.gate-view.json': `${VIEW}\n` };
const sending = (names: readonly (keyof typeof FILES)[]) => names.map((name) => ({ path: name, text: FILES[name] }));

const read = (body: unknown) =>
  app.request('/api/agents/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Every file under the store, by its path there: what a read must leave as it was. */
const storeNow = () => (fs.existsSync(root) ? (fs.readdirSync(root, { recursive: true }) as string[]).sort() : []);

test("an agent's file, and the schema and views beside it, read as the spec a GET of the same files in yours answers, and write nothing", async () => {
  fs.mkdirSync(AGENTS, { recursive: true });
  for (const [name, text] of Object.entries(FILES)) fs.writeFileSync(path.join(AGENTS, name), text);
  const got = await app.request('/api/namespaces/default/agents/scribe?origin=user');
  const agent = (await got.json()) as Agent;
  assert.equal(got.status, 200, JSON.stringify(agent));
  assert.equal(agent.status.error, null, 'the file written to yours reads');
  assert.equal(agent.spec.overridable, 'output, fence', 'its `overridable:` line is served in its spec');
  assert.deepEqual(agent.spec.view, { file: 'scribe.view.json', text: VIEW }, 'and its view');
  for (const name of Object.keys(FILES)) fs.rmSync(path.join(AGENTS, name));

  const before = storeNow();
  const files = sending(['scribe.md', 'scribe.schema.json', 'scribe.view.json', 'scribe.gate-view.json']);
  const res = await read({ files });
  const answer = (await res.json()) as AgentDrafted;
  assert.equal(res.status, 200, JSON.stringify(answer));
  assert.deepEqual(answer, { metadata: { name: 'scribe' }, spec: agent.spec });
  const renamed = (await (await read({ name: 'notary', files })).json()) as AgentDrafted;
  assert.equal(renamed.metadata.name, 'notary', 'read under the name sent, where one is');
  assert.deepEqual(storeNow(), before, 'a read writes nothing');
});

test('REFUSED: a schema or a view a line names and not sent, naming it; a file that does not read, naming the file; no file at all', async () => {
  for (const [what, body, names] of [
    ['a schema named and not sent', { files: sending(['scribe.md', 'scribe.view.json', 'scribe.gate-view.json']) }, 'payload.files'],
    ['a view named and not sent', { files: sending(['scribe.md', 'scribe.schema.json', 'scribe.gate-view.json']) }, 'payload.files'],
    ['a gate view named and not sent', { files: sending(['scribe.md', 'scribe.schema.json', 'scribe.view.json']) }, 'payload.files'],
    ['a file that does not read', { files: [{ path: 'broken.md', text: '---\ndescription: [Use this\n---\nBroken.\n' }] }, 'payload.files'],
    ['no file', { files: [] }, 'payload.files'],
  ] as const) {
    const before = storeNow();
    const res = await read(body);
    const refused = (await res.json()) as Status;
    assert.ok([400, 422].includes(res.status), what);
    assert.equal(refused.details?.causes?.[0]?.field, names, what);
    assert.deepEqual(storeNow(), before, `${what}: a refused read writes nothing`);
  }
});
