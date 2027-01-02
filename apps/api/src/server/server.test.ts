/**
 * The server group over HTTP: `GET /api/feed/wait`, `nemia wait` as a long poll — the feed read from a cursor until a line a selector
 * takes, answered as Events with the cursor to wait again from, or refused before anything is read; and the store's pause timeout, read
 * (`GET /api/pause?include=timeout`) and set (`PUT`) as `nemia pause-timeout` reads and sets it, a timeout out of its form refused
 * unwritten. And the daemon's log (`GET /api/daemon/log`), on a host that sees a file of the test's, under the caller's roles; what a page
 * holds is the package's (`log.verb.boundary.test.ts`).
 *
 * The store is the harness's scratch one (`root`, test/harness.ts); its feed is written by the package's own writer (`emitFeed`) on the
 * app's runtime, as the daemon in the api's process writes it, so a wait open on the app is handed the line from the app's hub.
 */
import '../../test/harness.ts';
import { until, WAITED } from '../../test/waits.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Effect, Layer, Logger, Metric, Schema } from 'effect';
import { DaemonLogHost, emitFeed, FEED_FOLLOWERS, feedCursorText, RoleDoor, StoreRoot } from 'agent-orchestrator';
import { addFactory, feedEnd, freshMemo } from 'agent-orchestrator/testing';
import { type AuditEvent, DaemonLog, type FeedWait, type PauseTimeoutAnswer, type StorageScan } from 'objects';
import { app, appOf, liveOf, runtime } from '../app.ts';
import { PERSON_TOKEN, root, userToken } from '../../test/harness.ts';

/** The feed's live readers in this process, as the package counts them: a wait is counted once it holds its cursor. */
const followers = () => Effect.runSync(Metric.value(FEED_FOLLOWERS)).value;

/** A pass of the tick written on the app's runtime: each run of `runs` at its word, every other run of the store said removed. */
const memo = freshMemo();
const written = (runs: Record<string, string>) =>
  runtime.runPromise(
    emitFeed(new Map(Object.entries(runs).map(([id, word]) => [id, { run: { word }, steps: [] }])), { memo }).pipe(
      Effect.provide(Logger.layer([])),
    ),
  );

test(
  'GET /api/feed/wait answers the first line a selector takes once it is written, as an Event, with the cursor after it',
  WAITED,
  async (t) => {
    await written({ 'wait-before': 'started' });
    const from = feedEnd(root);
    const was = followers();
    const asked = app.request('/api/feed/wait?labelSelector=run%3Dwait-1&labelSelector=run%3Dwait-2&for=60s');
    await until(t, () => followers() === was + 1, 'the wait holds its cursor', { everyMs: 5 });
    await written({ 'wait-before': 'started', 'wait-2': 'running' });
    const res = await asked;
    assert.equal(res.status, 200, await res.clone().text());
    const got = (await res.json()) as FeedWait;
    assert.equal(got.ended, 'matched');
    assert.equal(got.lines.length, 1, 'the line the second selector takes');
    assert.equal(got.lines[0]?.metadata.name, feedCursorText(from + 1), "the Event is named by its row, the one after the wait's start");
    assert.equal(got.cursor, feedCursorText(feedEnd(root)), 'the cursor after the line');
  },
);

test(
  "GET /api/feed/wait answers a factory's line as an Event about the factory, its label query taking the factory's label",
  WAITED,
  async (t) => {
    const was = followers();
    const asked = app.request('/api/feed/wait?labelSelector=factory%3Dwait-f&for=60s');
    await until(t, () => followers() === was + 1, 'the wait holds its cursor', { everyMs: 5 });
    await runtime.runPromise(
      emitFeed(new Map(), { memo, conflicts: [{ factory: 'wait-f', pending: true, message: 'one conflict waits' }] }).pipe(
        Effect.provide(Logger.layer([])),
      ),
    );
    const res = await asked;
    assert.equal(res.status, 200, await res.clone().text());
    const got = (await res.json()) as FeedWait;
    assert.equal(got.ended, 'matched');
    assert.deepEqual(
      got.lines.map((e) => [e.involved.kind, e.involved.name, e.reason]),
      [['Factory', 'wait-f', 'ConflictsPending']],
    );
  },
);

test('REFUSED: GET /api/feed/wait refuses a bound out of its form, none to wait or longer than a call lives, and a bad selector, 422', async () => {
  for (const query of ['for=soon', 'for=0s', 'for=5m', 'labelSelector=run%3D%3D', 'from=start']) {
    const res = await app.request(`/api/feed/wait?${query}`);
    assert.equal(res.status, 422, `${query}: ${await res.text()}`);
  }
});

/** A `PUT /api/pause/timeout` of `body`, as the board would send it. */
const putTimeout = (body: unknown) =>
  app.request('/api/pause/timeout', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify(body),
  });

describe("GET /api/pause?include=timeout and PUT /api/pause/timeout read and set the store's pause timeout as nemia pause-timeout does; a timeout out of its form is refused, nothing written", () => {
  let file!: string;
  beforeAll(() => {
    const t = teardowns();
    file = path.join(root, 'pause-timeout.json');
    t.onTestFinished(() => fs.rmSync(file, { force: true }));
    return t.end;
  });
  test('read with none set: ten minutes, the default, written by no call', async () => {
    const res = await app.request('/api/pause?include=timeout');
    assert.equal(res.status, 200, await res.clone().text());
    assert.deepEqual(((await res.json()) as { timeout: PauseTimeoutAnswer }).timeout, {
      timeout: { ms: 600_000, set: false },
      wrote: false,
    });
  });
  test('set to 15m: written, and a read then answers it with when it was set', async () => {
    const res = await putTimeout({ timeout: '15m' });
    assert.equal(res.status, 200, await res.clone().text());
    const wrote = (await res.json()) as PauseTimeoutAnswer;
    assert.deepEqual([wrote.wrote, wrote.timeout.ms, wrote.timeout.set], [true, 900_000, true]);
    const read = ((await (await app.request('/api/pause?include=timeout')).json()) as { timeout: PauseTimeoutAnswer }).timeout;
    assert.deepEqual(read, { timeout: { ms: 900_000, set: true, at: wrote.timeout.at }, wrote: false });
  });
  test('REFUSED: a timeout out of its form is a 422, one that is no text a 400, and the timeout set stays as it was', async () => {
    const before = fs.readFileSync(file, 'utf8');
    for (const timeout of ['0s', '24h', 'ten']) assert.equal((await putTimeout({ timeout })).status, 422, timeout);
    assert.equal((await putTimeout({ timeout: 15 })).status, 400);
    assert.equal((await putTimeout({})).status, 400);
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'nothing written');
  });
});

describe('the fuller reads of the server answer each part asked, and refuse a part they do not have as a 400 naming it', () => {
  for (const [path, parts] of [
    ['/api/server', ['version', 'upgrades', 'store', 'milestones', 'storage', 'scan']],
    ['/api/daemon', ['daemon', 'ceilings', 'passes']],
    ['/api/pause', ['paused', 'timeout', 'now']],
  ] as const) {
    test(`GET ${path}: each part alone is a body of that part, and an unknown part is refused`, async (t) => {
      const kept = { runs: process.env.WF_MAX_RUNS, sessions: process.env.WF_MAX_CONCURRENT };
      t.onTestFinished(() => {
        for (const [name, value] of [
          ['WF_MAX_RUNS', kept.runs],
          ['WF_MAX_CONCURRENT', kept.sessions],
        ] as const) {
          if (value === undefined) delete process.env[name];
          else process.env[name] = value;
        }
      });
      process.env.WF_MAX_RUNS = '0';
      process.env.WF_MAX_CONCURRENT = '4';
      for (const part of parts) {
        const res = await app.request(`${path}?include=${part}`);
        assert.equal(res.status, 200, `${part}: ${await res.clone().text()}`);
        assert.deepEqual(Object.keys((await res.json()) as object), [part], `${part} alone`);
      }
      const refused = await app.request(`${path}?include=${parts[0]},nonesuch`);
      assert.equal(refused.status, 400);
      assert.deepEqual(((await refused.json()) as { details?: unknown }).details, {
        causes: [{ reason: 'FieldValueNotSupported', field: 'query.include' }],
      });
    });
  }
});

describe("the daemon's log, by its route and by the port's daemon_log, under the caller's roles", () => {
  const log = path.join(root, 'printed.log');
  fs.writeFileSync(log, 'one\ntwo\nthree\n');
  const id = 'the-log';
  const seen = () => ({ stdout: id, stderr: id, journal: null, unit: null, files: [{ path: log, id }] });
  const { app: logged } = appOf(Layer.merge(liveOf(), Layer.succeed(DaemonLogHost, { seen, journalctl: 'journalctl' })));

  const granted = (() => {
    const at = { namespace: null, name: 'log-reader', since: '2026-12-01T00:00:00.000Z' };
    Effect.runSync(
      Effect.gen(function* () {
        const door = yield* RoleDoor;
        yield* door.clusterRoles.write({ ...at, spec: { rules: [{ resources: ['daemon/log'], resourceNames: [], verbs: ['get'] }] } });
        const roleRef = { kind: 'ClusterRole', name: at.name } as const;
        yield* door.clusterBindings.write({ ...at, spec: { roleRef, subjects: [{ kind: 'User', name: at.name }] } });
      }).pipe(Effect.provideService(StoreRoot, root)),
    );
    return userToken('token-log-reader', at.name);
  })();

  const factoryViewer = (() => {
    addFactory({ name: 'mill', volumes: [] });
    const at = { namespace: 'mill', name: 'mill-viewer', since: '2026-12-01T00:00:00.000Z' };
    const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: at.name }] } as const;
    Effect.runSync(Effect.flatMap(RoleDoor, (door) => door.bindings.write({ ...at, spec })).pipe(Effect.provideService(StoreRoot, root)));
    return userToken('token-mill-viewer', at.name);
  })();
  const viewer = userToken('token-viewer', 'viewer', 'view');

  const routed = (token: string, query = '') =>
    logged.request(`/api/daemon/log${query}`, { headers: { authorization: `Bearer ${token}` } });

  const tool = async (token: string) => {
    const client = new Client({ name: 'daemon-log-test', version: '0.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
        fetch: async (to, init) => logged.request(to, init),
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      }),
    );
    const answer = await client.callTool({ name: 'daemon_log', arguments: { limit: '2' } });
    await client.close();
    const [first] = answer.content as { text?: string }[];
    return { refused: answer.isError === true, text: first?.text ?? '' };
  };

  test('the owner reads its last lines, and those before them by the position the page gave', async () => {
    const last = Schema.decodeUnknownSync(DaemonLog)(await (await routed(PERSON_TOKEN, '?limit=2')).json());
    assert.deepEqual(last.lines, ['two', 'three']);
    const earlier = await routed(PERSON_TOKEN, `?before=${last.before}`);
    assert.deepEqual(Schema.decodeUnknownSync(DaemonLog)(await earlier.json()).lines, ['one']);
  });

  test('on the port, a user a ClusterRole grants the log is told its last lines', async () => {
    const { refused, text } = await tool(granted);
    assert.equal(refused, false, text);
    assert.deepEqual(Schema.decodeUnknownSync(DaemonLog)(JSON.parse(text)).lines, ['two', 'three']);
  });

  test('REFUSED: a viewer of one factory and a viewer of the whole store, by the route and on the port', async () => {
    for (const token of [factoryViewer, viewer]) {
      assert.equal((await routed(token)).status, 403);
      assert.equal((await tool(token)).refused, true);
    }
  });
});

test('a scan is started and stopped by an edit role, read by a view one, and both writes are recorded', async (t) => {
  const sent = (method: string, url: string, bearer: string) =>
    app.request(url, {
      method,
      headers: { authorization: `Bearer ${bearer}`, 'x-wf-client': 'board', 'content-type': 'application/json' },
    });
  const editor = userToken('token-scan-editor', 'scan-editor', 'edit');
  const viewer = userToken('token-scan-viewer', 'scan-viewer', 'view');
  const scanOf = async (bearer: string) => {
    const res = await sent('GET', '/api/server?include=scan', bearer);
    assert.equal(res.status, 200);
    return ((await res.json()) as { scan: StorageScan }).scan;
  };

  assert.equal((await scanOf(viewer)).phase, 'None');
  const none = await sent('DELETE', '/api/server/scan', editor);
  assert.equal(none.status, 404);
  assert.equal(((await none.json()) as { details: { causes: { reason: string }[] } }).details.causes[0]?.reason, 'NotScanning');
  for (const method of ['POST', 'DELETE']) assert.equal((await sent(method, '/api/server/scan', viewer)).status, 403);
  assert.equal((await scanOf(viewer)).phase, 'None');

  const started = await sent('POST', '/api/server/scan', editor);
  assert.equal(started.status, 200, await started.clone().text());
  assert.equal(((await started.json()) as StorageScan).phase, 'Running');
  await until(t, async () => (await scanOf(viewer)).phase === 'Succeeded', 'the scan to end', { everyMs: 20 });

  const kept = await sent('GET', '/api/auditevents?user=scan-editor', PERSON_TOKEN);
  const writes = ((await kept.json()) as { items: AuditEvent[] }).items.map((entry) => [entry.endpoint, entry.responseStatus.code]);
  assert.deepEqual(writes, [
    ['server.startScan', 200],
    ['server.stopScan', 404],
  ]);
});
