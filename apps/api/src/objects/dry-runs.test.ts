/**
 * A library definition write sent with `?dryRun=All`: every check the real write makes, and nothing written. Each kind answers the same
 * refusal as the real write (its status, reason and causes) for a write that is refused, and the object the write would make for one that
 * is not, with the store as it was; and the namespaced writes, which always refuse, answer their refusal under the query as without it.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OpenApi } from 'effect/http-api';
import { Api } from 'objects';
import { BUILTIN_SKILLS } from 'agent-orchestrator';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body?: unknown) =>
  app.request(url, { method, headers: json, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const dry = (url: string) => `${url}?dryRun=All`;

type Answer = { status: number; body: any };
const answered = async (method: string, url: string, body?: unknown) => {
  const res = await send(method, url, body);
  const answer: Answer = { status: res.status, body: await res.json() };
  return answer;
};

/** Every file under the store, by path and bytes. */
const snapshot = () => {
  const out = new Map<string, string>();
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.set(at, '');
        walk(at);
      } else out.set(at, fs.readFileSync(at, 'utf8'));
    }
  };
  for (const folder of ['workflows', 'factories']) if (fs.existsSync(path.join(root, folder))) walk(path.join(root, folder));
  return out;
};

/** What a refusal says that is not its words: its status, reason and causes. */
const refusalOf = ({ status, body }: Answer) => ({ status, reason: body.reason, causes: body.details?.causes });

/** The same refusal, dry and real, and the store as it was before either. */
const sameRefusal = async (method: string, url: string, body: unknown, status: number) => {
  const before = snapshot();
  const asked = await answered(method, dry(url), body);
  assert.deepEqual(snapshot(), before, 'a dry run writes nothing');
  const real = await answered(method, url, body);
  assert.equal(real.status, status, JSON.stringify(real.body));
  assert.deepEqual(refusalOf(asked), refusalOf(real));
  assert.deepEqual(snapshot(), before, 'a refused write writes nothing');
};

describe('an agent of the library written under ?dryRun=All', () => {
  const s = story(test);
  const spec = { description: 'Carries notes.', instructions: 'Carry it.' };
  s.test(
    'a write its sidecar judgement refuses is refused as the real write refuses it, and a stale version is a Conflict both ways',
    async () => {
      await sameRefusal(
        'PUT',
        '/api/agents/broken',
        { metadata: {}, spec: { ...spec, keys: { output: 'other.json' }, output: { file: 'mine.json', text: '{}' } } },
        422,
      );
      const made = await answered('PUT', '/api/agents/held', { metadata: {}, spec });
      assert.equal(made.status, 200, JSON.stringify(made.body));
      await sameRefusal('PUT', '/api/agents/held', { metadata: { resourceVersion: '0' }, spec }, 409);
    },
  );
  s.test('a view that places a field the schema sent lacks is refused on its own key, the same both ways', async () => {
    const output = {
      file: 'viewed.schema.json',
      text: '{"type":"object","properties":{"notes":{"type":"string"}},"required":["notes"],"additionalProperties":false}',
    };
    for (const key of ['view', 'gateView'] as const) {
      const text = '{"root":"all","elements":{"all":{"type":"Stack","props":{},"children":["field:added"]}}}';
      const body = {
        metadata: {},
        spec: { ...spec, keys: { output: output.file, [key]: 'viewed.view.json' }, output, [key]: { file: 'viewed.view.json', text } },
      };
      const asked = await answered('PUT', dry('/api/agents/viewed'), body);
      assert.equal(refusalOf(asked).causes?.[0]?.field, key);
      await sameRefusal('PUT', '/api/agents/viewed', body, 422);
    }
  });
  s.test('a good write to a new name answers the agent it would make, and the real write answers the same spec', async () => {
    const before = snapshot();
    const asked = await answered('PUT', dry('/api/agents/fresh'), { metadata: {}, spec });
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.equal(asked.body.metadata.name, 'fresh');
    assert.deepEqual(snapshot(), before);
    const real = await answered('PUT', '/api/agents/fresh', { metadata: {}, spec });
    assert.equal(real.status, 200, JSON.stringify(real.body));
    assert.deepEqual(asked.body.spec, real.body.spec);
  });
});

describe('a skill of the library written under ?dryRun=All', () => {
  const s = story(test);
  const spec = { description: 'Does a thing.', body: 'Do it.' };
  s.test('a file outside the folder is refused as the real write refuses it, and a stale version is a Conflict both ways', async () => {
    await sameRefusal('PUT', '/api/skills/broken', { metadata: {}, spec: { ...spec, files: [{ path: '../out.md', text: 'x' }] } }, 422);
    const made = await answered('PUT', '/api/skills/held', { metadata: {}, spec });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    await sameRefusal('PUT', '/api/skills/held', { metadata: { resourceVersion: '0' }, spec }, 409);
  });
  s.test('a good new skill answers its object, and the real write answers the same spec', async () => {
    const before = snapshot();
    const asked = await answered('PUT', dry('/api/skills/fresh'), { metadata: {}, spec });
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.deepEqual(snapshot(), before);
    const real = await answered('PUT', '/api/skills/fresh', { metadata: {}, spec });
    assert.deepEqual(asked.body.spec, real.body.spec);
  });
  s.test('a builtin replaced at its served version answers the skill, copies nothing and records no lock entry', async () => {
    const name = fs.readdirSync(BUILTIN_SKILLS).sort()[0] ?? '';
    const served = await answered('GET', `/api/skills/${name}`);
    assert.equal(served.body.status.origin, 'builtin', JSON.stringify(served.body));
    const write = { metadata: { resourceVersion: served.body.metadata.resourceVersion }, spec: { ...served.body.spec, body: 'Changed.' } };
    const before = snapshot();
    const asked = await answered('PUT', dry(`/api/skills/${name}`), write);
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.equal(asked.body.status.origin, 'user');
    assert.equal(asked.body.spec.body, 'Changed.');
    assert.deepEqual(snapshot(), before);
    assert.equal(fs.existsSync(path.join(root, 'workflows', 'skills', name)), false);
    const stale = { ...write, metadata: { resourceVersion: '0' } };
    await sameRefusal('PUT', `/api/skills/${name}`, stale, 409);
    const real = await answered('PUT', `/api/skills/${name}`, write);
    assert.equal(real.status, 200, JSON.stringify(real.body));
    assert.equal(asked.body.status.builtinChanged, false);
    assert.equal(asked.body.status.builtinChanged, real.body.status.builtinChanged);
  });
});

describe('an MCP server of the library recorded under ?dryRun=All', () => {
  const s = story(test);
  s.test('a server the write refuses is the same refusal, and a good one answers the server it would record', async () => {
    await sameRefusal('PUT', '/api/mcpservers/broken', { type: 'http', url: 'ftp://nowhere' }, 422);
    const before = snapshot();
    const server = { type: 'http', url: 'https://example.com/mcp' };
    const asked = await answered('PUT', dry('/api/mcpservers/fresh'), server);
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.deepEqual(snapshot(), before);
    const real = await answered('PUT', '/api/mcpservers/fresh', server);
    assert.deepEqual(asked.body.spec, real.body.spec);
  });
});

describe('a library add and a skill use put under ?dryRun=All', () => {
  const s = story(test);
  s.test('an add of what the library lacks is the same NotFound; a good add answers the add and writes no record', async () => {
    await sameRefusal('PUT', '/api/namespaces/default/libraryadds/Agent.nobody', undefined, 404);
    const made = await answered('PUT', '/api/agents/adder', { metadata: {}, spec: { description: 'Adds.', instructions: 'Add.' } });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const before = snapshot();
    const asked = await answered('PUT', dry('/api/namespaces/default/libraryadds/Agent.adder'));
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.deepEqual(snapshot(), before);
    const real = await answered('PUT', '/api/namespaces/default/libraryadds/Agent.adder');
    const { creationTimestamp: _a, resourceVersion: _b, ...askedMeta } = asked.body.metadata;
    const { creationTimestamp: _c, resourceVersion: _d, ...realMeta } = real.body.metadata;
    assert.deepEqual({ ...asked.body, metadata: askedMeta }, { ...real.body, metadata: realMeta });
  });
  s.test('a skill use of a skill found nowhere, or given to a repository the factory lacks, is refused as the real put is', async () => {
    await sameRefusal('PUT', '/api/namespaces/default/skilluses/nowhere', { gets: 'named' }, 404);
    const made = await answered('PUT', '/api/skills/usable', { metadata: {}, spec: { description: 'Is used.', body: 'Use it.' } });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    await sameRefusal('PUT', '/api/namespaces/default/skilluses/usable', { gets: 'one-repository', repository: 'nowhere' }, 422);
  });
  s.test('a good put answers the row it would leave, and the list is unchanged until the real put', async () => {
    const before = snapshot();
    const asked = await answered('PUT', dry('/api/namespaces/default/skilluses/usable'), { gets: 'every-run' });
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.deepEqual(snapshot(), before);
    const real = await answered('PUT', '/api/namespaces/default/skilluses/usable', { gets: 'every-run' });
    assert.deepEqual(asked.body.spec, real.body.spec);
    assert.deepEqual(asked.body.status.gets, real.body.status.gets);
  });
});

describe('the namespaced writes, which always refuse, under ?dryRun=All', () => {
  const s = story(test);
  const spec = { description: 'Carries notes.', instructions: 'Carry it.' };
  s.test('each answers the refusal it answers without the query', async () => {
    const writes: [string, string, unknown][] = [
      ['POST', '/api/namespaces/default/workflows', { metadata: { name: 'ns' }, spec: { steps: [] } }],
      ['POST', '/api/namespaces/default/agents', { metadata: { name: 'ns' }, spec }],
      ['PUT', '/api/namespaces/default/agents/ns', { metadata: {}, spec }],
      ['POST', '/api/namespaces/default/skills', { metadata: { name: 'ns' }, spec: { description: 'x', body: 'y' } }],
      ['PUT', '/api/namespaces/default/skills/ns', { metadata: {}, spec: { description: 'x', body: 'y' } }],
    ];
    for (const [method, url, body] of writes) {
      const plain = await answered(method, url, body);
      const asked = await answered(method, dry(url), body);
      assert.notEqual(plain.status, 200, `${method} ${url}`);
      assert.deepEqual(refusalOf(asked), refusalOf(plain), `${method} ${url}`);
    }
  });
  s.test('the OpenAPI document lists a dryRun query on each write that takes one', () => {
    const document = OpenApi.fromApi(Api);
    const takes = (method: 'put' | 'post', route: string) =>
      (document.paths[route]?.[method]?.parameters ?? []).some(
        (p: { name: string; in: string }) => p.name === 'dryRun' && p.in === 'query',
      );
    for (const [method, route] of [
      ['put', '/api/agents/{name}'],
      ['put', '/api/skills/{name}'],
      ['put', '/api/mcpservers/{name}'],
      ['put', '/api/namespaces/{namespace}/libraryadds/{name}'],
      ['put', '/api/namespaces/{namespace}/skilluses/{name}'],
      ['put', '/api/namespaces/{namespace}/secrets/{name}/keys/{key}'],
      ['post', '/api/namespaces/{namespace}/workflows'],
      ['post', '/api/namespaces/{namespace}/agents'],
      ['put', '/api/namespaces/{namespace}/agents/{name}'],
      ['post', '/api/namespaces/{namespace}/skills'],
      ['put', '/api/namespaces/{namespace}/skills/{name}'],
    ] as const)
      assert.equal(takes(method, route), true, `${method} ${route}`);
  });
});

test('a new library workflow answers the workflow it would make, and writes nothing', async () => {
  const before = snapshot();
  const spec = { description: 'Tidy it.', nodes: [{ name: 'build', keys: { kind: 'step', place: 'folder' }, body: 'Build it.' }] };
  const asked = await answered('PUT', dry('/api/workflows/dry-new'), { metadata: {}, spec });
  assert.equal(asked.status, 200, JSON.stringify(asked.body));
  assert.deepEqual(asked.body.spec, spec);
  assert.deepEqual(snapshot(), before, 'a dry run writes nothing');
});
