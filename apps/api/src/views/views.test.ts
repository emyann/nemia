/**
 * The views' routes. The view catalog's (`GET /api/view-catalog`) answers the catalog to a user no role was given to, so by
 * `system:discovery` alone, and it takes nothing: its endpoint declares no input, and a schema sent to it changes nothing of the answer.
 * A view's preview (`POST /api/view-previews`) answers a view filled and a view refused alike, leaves every table of the store and every
 * file beside it as they were, and is for whoever may write definitions. What it answers is the package's, tested there.
 */
import { root, userToken } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { viewCatalog } from 'agent-orchestrator';
import { Api, type ViewPreview } from 'objects';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const app = eachTest(() => appOver(engine(), stand()));

const NOBODY = userToken('views-nobody', 'nobody');

const read = (query = '') => app().request(`/api/view-catalog${query}`, { headers: { authorization: `Bearer ${NOBODY}` } });

test('a user with no role reads the catalog', async () => {
  const res = await read();
  assert.equal(res.status, 200, await res.clone().text());
  assert.deepEqual(await res.json(), JSON.parse(JSON.stringify(viewCatalog())));
});

test('the catalog takes no input: its endpoint declares none, and a schema sent to it is not read', async () => {
  const { method, params, query, payload } = Api.groups.views.endpoints.catalog;
  assert.deepEqual({ method, params, query, payload: [...payload] }, { method: 'GET', params: undefined, query: undefined, payload: [] });
  assert.equal(viewCatalog.length, 0);
  const sent = await read(`?schema=${encodeURIComponent('{"type":"object","properties":{"f":{"type":"no such type"}}}')}`);
  assert.equal(sent.status, 200);
  assert.equal(await sent.text(), await (await read()).text());
});

const EDITOR = userToken('views-editor', 'views-editor', 'edit');
const VIEWER = userToken('views-viewer', 'views-viewer', 'view');

const preview = (bearer: string, body: unknown) =>
  app().request('/api/view-previews', {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

/** Every row of the store's two databases, by its table, and every other file of the store. */
const held = () => {
  const dbs = ['state.db', 'audit.db'].filter((name) => fs.existsSync(path.join(root, 'db', name)));
  const rows = dbs.flatMap((name) => {
    const db = new DatabaseSync(path.join(root, 'db', name), { readOnly: true });
    try {
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
      return tables.map((table) => [name, table.name, db.prepare(`SELECT * FROM "${String(table.name)}"`).all()]);
    } finally {
      db.close();
    }
  });
  const files = fs.readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => !file.startsWith('db'));
  return { rows, files: files.sort() };
};

const SCHEMA = { type: 'object', properties: { found: { type: 'string' } }, required: ['found'], additionalProperties: false };

test('a preview filled and one refused are both answers, and neither leaves anything in the store', async () => {
  await (await preview(EDITOR, { schema: SCHEMA, use: 'gate' })).text();
  const before = held();
  const good = await preview(EDITOR, { schema: SCHEMA, use: 'closeout', output: { found: 'It holds.' } });
  const filled = (await good.json()) as ViewPreview;
  assert.deepEqual([good.status, filled.refusals, filled.drawn?.sample], [200, [], 'given']);
  const bad = await preview(EDITOR, { schema: SCHEMA, use: 'closeout', output: { found: 1 } });
  const refused = (await bad.json()) as ViewPreview;
  assert.deepEqual([bad.status, refused.refusals.map(({ of, node }) => [of, node]), refused.drawn], [200, [['output', '/found']], null]);
  assert.deepEqual(held(), before);
});

test('REFUSED: a preview with no schema is 400, and one asked by who may write no definition is 403', async () => {
  assert.equal((await preview(EDITOR, { use: 'closeout' })).status, 400);
  for (const bearer of [VIEWER, NOBODY]) assert.equal((await preview(bearer, { schema: SCHEMA, use: 'closeout' })).status, 403);
});
