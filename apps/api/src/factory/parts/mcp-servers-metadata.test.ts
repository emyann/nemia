/**
 * A factory's MCP server read for its metadata alone (`GET /api/namespaces/<factory>/mcpservers/<name>`, asked for `METADATA_ACCEPT`):
 * what a need's check reads, `nemia get mcpservers/<name> -o name`, once for the workflow and once for each run waiting to start in a
 * sweep. Over the runtime's stand-in engine, which counts the state reads asked of it (`mcpReads`): the metadata read asks none, so no
 * harness session opens for it, and the full read asks one.
 */
import '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { METADATA_ACCEPT, type McpServer, type PartialObjectMetadata } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, testPlace } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../../test/placed.ts';

addFactory({ name: 'metamill', volumes: [scratch('nemia-api-metadata-folder-')].map((r) => `${r}:rw`) });

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const app = eachTest(() => appOver(engine(), stand()));

const URL = '/api/namespaces/metamill/mcpservers';
const ASKED = { accept: `${METADATA_ACCEPT}, application/json;q=0.9` };

describe('A need check that reads one server for its name asks the engine for no state', () => {
  test('a sweep of five checks opens no session, a plain read opens one, and a missing server is refused', async () => {
    const put = await app().request(`${URL}/github`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'http', url: 'https://mcp.example/github', oauth: { clientId: 'abc' } }),
    });
    assert.equal(put.status, 200, await put.text());
    const before = engine().mcpReads.length;
    engine().plantMcpState('github', { status: 'connected', tools: 3 });
    const partials: PartialObjectMetadata[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await app().request(`${URL}/github`, { headers: ASKED });
      assert.equal(res.status, 200);
      const body = (await res.json()) as PartialObjectMetadata;
      assert.equal(body.kind, 'PartialObjectMetadata');
      assert.equal(body.apiVersion, 'meta.k8s.io/v1');
      assert.equal('spec' in body || 'status' in body, false);
      partials.push(body);
    }
    assert.equal(engine().mcpReads.length, before, 'no state was asked of the engine');
    const full = (await (await app().request(`${URL}/github`)).json()) as McpServer;
    assert.equal(full.kind, 'McpServer');
    assert.equal(full.status?.state, 'connected');
    assert.equal(engine().mcpReads.length, before + 1, 'a plain read asks the engine once');
    for (const p of partials) assert.deepEqual(p.metadata, full.metadata);
    const missing = await app().request(`${URL}/none`, { headers: ASKED });
    assert.equal(missing.status, 404);
    assert.equal(engine().mcpReads.length, before + 1, 'a refusal asks nothing either');
  });
});
