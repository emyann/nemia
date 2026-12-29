/**
 * What Nemia ships is read from the library with no factory filed: each library list (`/api/workflows`, `/api/agents`, `/api/skills`,
 * `/api/mcpservers`) holds the package's builtins at origin `builtin`, used by no factory; the default namespace opens a builtin workflow
 * and its step by `?origin=builtin`; and a factory that attaches the builtin workflow is named by it and by the agent that fills its step.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { app } from '../src/app.ts';

type Item = { metadata: { name: string }; status: { origin: string; factories?: string[] } };

const listed = async (url: string) => {
  const res = await app.request(url);
  assert.equal(res.status, 200, url);
  return ((await res.json()) as { items: Item[] }).items;
};

const named = (items: Item[], name: string) => items.find((item) => item.metadata.name === name);

describe('the library lists every builtin Nemia ships, with no factory filed', () => {
  test.each([
    ['workflows', ['instructions-review', 'stats-review']],
    ['agents', ['argus', 'themis']],
    ['skills', ['build-a-step', 'create-an-agent', 'adapt-a-skill', 'grilling', 'grill-me']],
    ['mcpservers', ['github']],
  ])('GET /api/%s holds %j at origin builtin, used by no factory', async (plural, names) => {
    const items = await listed(`/api/${plural}?origin=builtin`);
    for (const name of names) {
      const one = named(items, name);
      assert.ok(one, `${plural}: ${name} is listed`);
      assert.equal(one.status.origin, 'builtin');
      assert.deepEqual(one.status.factories ?? [], []);
    }
  });

  test('the default namespace opens a builtin workflow and its step by ?origin=builtin, and lists none', async () => {
    const page = await app.request('/api/namespaces/default/workflows/stats-review?origin=builtin');
    assert.equal(page.status, 200);
    const step = await app.request('/api/namespaces/default/workflows/stats-review/steps/argus?origin=builtin');
    assert.equal(step.status, 200);
    assert.equal(named(await listed('/api/namespaces/default/workflows'), 'stats-review'), undefined);
  });

  test('a person’s agent of a builtin’s name shadows it, and the builtin is still read at ?origin=builtin', async () => {
    const dir = path.join(root, 'workflows', 'agents');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'argus.md');
    fs.writeFileSync(file, '---\ndescription: Mine.\n---\nMine.\n');
    try {
      const served = await app.request('/api/agents/argus');
      assert.equal(served.status, 200);
      assert.equal(((await served.json()) as Item).status.origin, 'user');
      const builtin = await app.request('/api/agents/argus?origin=builtin');
      assert.equal(builtin.status, 200);
      assert.equal(((await builtin.json()) as Item).status.origin, 'builtin');
    } finally {
      fs.rmSync(file);
    }
  });

  test('a factory that attaches the builtin workflow is named by it and by the agent that fills its step', async () => {
    const repo = path.join(root, 'builtins-repo');
    fs.mkdirSync(repo, { recursive: true });
    fs.mkdirSync(path.join(root, 'factories'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'factories', 'stats.json'),
      JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows: ['stats-review'] }),
    );
    for (const [plural, name] of [
      ['workflows', 'stats-review'],
      ['agents', 'argus'],
    ] as const) {
      const one = named(await listed(`/api/${plural}?origin=builtin`), name);
      assert.deepEqual(one?.status.factories, ['stats'], `${plural}: ${name} is used by the factory`);
    }
  });

  test('a factory that records its adds and leaves the builtin agent out still lists it where it fills a step there, and not where it fills none', async () => {
    const dir = path.join(root, 'workflows', 'agents');
    fs.mkdirSync(dir, { recursive: true });
    const mine = path.join(dir, 'recorder.md');
    fs.writeFileSync(mine, '---\ndescription: Records.\n---\nRecord.\n');
    const repo = path.join(root, 'gated-repo');
    fs.mkdirSync(repo, { recursive: true });
    const factory = (name: string, workflows: string[]) =>
      fs.writeFileSync(
        path.join(root, 'factories', `${name}.json`),
        JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows }),
      );
    fs.mkdirSync(path.join(root, 'factories'), { recursive: true });
    try {
      factory('gated', ['stats-review']);
      factory('ungated', []);
      for (const name of ['gated', 'ungated']) {
        const added = await app.request(`/api/namespaces/${name}/libraryadds/Agent.recorder`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        });
        assert.equal(added.status, 200, await added.clone().text());
        const off = await app.request(`/api/namespaces/${name}/libraryadds/Agent.argus`, {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        });
        assert.ok([200, 404].includes(off.status), `${name}: argus is not among its adds (${off.status})`);
      }
      const gated = await listed('/api/namespaces/gated/agents');
      assert.equal(named(gated, 'argus')?.status.origin, 'builtin', 'it fills a step of the attached workflow, so the adds do not gate it');
      assert.equal(
        named(await listed('/api/namespaces/ungated/agents'), 'argus'),
        undefined,
        'it fills no step there, so it is not listed',
      );
    } finally {
      fs.rmSync(mine);
    }
  });
});
