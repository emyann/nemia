/**
 * An agent's session token is refused 403 on every write of the catalogs, on the stand-ins (the runtime's test
 * engine, the test place): add, trust label, read again, plugin install, plugin update and remove, so no agent labels a catalog
 * official, and nothing is written. Statuses and fields are asserted, never a sentence.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { appOf, liveOf } from '../app.ts';
import { Engine } from '../store.ts';
import { eachTest, engineFor } from '../../test/placed.ts';
import { root } from '../../test/harness.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const app = eachTest(() => appOf(Layer.mergeAll(liveOf({ ...process.env }), Engine.over(engine().layer), stand().layer)).app);

test("REFUSED: a session's token is refused 403 on each write of a catalog, and the list stays empty", async () => {
  const task = 't-catalogs-session';
  const token = Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'nemia',
        holds: 'agent',
        factory: null,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
  Effect.runSync(engineFor(engine()).file({ id: task, brief: 'Be on.', cwd: root, harness: 'claude' }));
  engine().settle(task, 'working');
  const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, body: unknown) =>
    app().request(url, {
      method,
      headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const refused = [
    await send('POST', '/api/catalogs', { source: '/nowhere', trust: 'official' }),
    await send('PUT', '/api/catalogs/any', { metadata: {}, spec: { source: '/nowhere', trust: 'official' } }),
    await send('POST', '/api/catalogs/any/update', {}),
    await send('POST', '/api/catalogs/any/install', { plugin: 'kit' }),
    await send('POST', '/api/catalogs/any/plugins/kit/update', {}),
    await send('DELETE', '/api/catalogs/any', {}),
  ];
  assert.deepEqual(
    refused.map((r) => r.status),
    [403, 403, 403, 403, 403, 403],
  );
  const reasons = await Promise.all(
    refused.map(
      async (r) =>
        ((await r.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
          ?.causes?.[0]?.reason,
    ),
  );
  assert.deepEqual(
    reasons,
    Array.from({ length: 6 }, () => 'Ungranted'),
  );
  const listed = await app().request('/api/catalogs', { headers: { 'content-type': 'application/json' } });
  assert.equal(((await listed.json()) as { items: unknown[] }).items.length, 0);
});
