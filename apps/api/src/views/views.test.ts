/**
 * The view catalog's route (`GET /api/view-catalog`): it answers the catalog to a user no role was given to, so by `system:discovery`
 * alone, and it takes nothing: its endpoint declares no input, and a schema sent to it changes nothing of the answer.
 */
import { userToken } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { viewCatalog } from 'agent-orchestrator';
import { Api } from 'objects';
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
