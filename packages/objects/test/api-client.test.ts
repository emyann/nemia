/**
 * The one typed client of the `Api` (`apiClient`), against a stand-in api that records what it is sent: every bodiless write the `Api`
 * declares sent as `{}` in JSON, as the write guard takes it; the token presented as a bearer and the caller's headers beside it; a call
 * the api takes and never answers given up at its bound, as a timeout; and a status the `Api` declares no error for decoded into
 * `Answered`, with the api's own words. The shipped bound, `READ_BOUND_MS`, is not waited out: the test shortens it at the seam the
 * constructor gives for it (`boundMs`), and floors the wait there.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import { Cause, Effect, Exit, Option } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { Answered, Api, apiClient, type ApiClientOptions, endpointKeysOf, timedOut } from 'objects';

/** What the stand-in was sent: each request's method, path, headers and body. */
type Sent = { readonly method: string; readonly path: string; readonly headers: http.IncomingHttpHeaders; readonly body: string };

const sent: Sent[] = [];

/** A refusal as the api answers it: a `Status` at 404 or 502. */
const statusBody = (message: string) => ({
  kind: 'Status',
  apiVersion: 'nemia/v1',
  status: 'Failure',
  code: 404,
  reason: 'NotFound',
  message,
});

/**
 * What the stand-in answers every request: a status and a JSON body, gzipped where `gzip` is set and the request accepts it, as the api's
 * `compress` answers; none, to take the request and never answer.
 */
let answer: { readonly status: number; readonly body: unknown; readonly gzip?: true } | 'none' = {
  status: 404,
  body: statusBody('none here'),
};

const standIn = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk: Buffer) => (body += chunk.toString()));
  req.on('end', () => {
    sent.push({ method: req.method ?? '', path: req.url ?? '', headers: req.headers, body });
    if (answer === 'none') return;
    const json = JSON.stringify(answer.body);
    if (answer.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      res.writeHead(answer.status, { 'content-type': 'application/json', 'content-encoding': 'gzip', vary: 'Accept-Encoding' });
      res.end(zlib.gzipSync(json));
      return;
    }
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    res.end(json);
  });
});
await new Promise<void>((resolve) => standIn.listen(0, '127.0.0.1', resolve));
afterAll(() => {
  standIn.closeAllConnections();
  standIn.close();
});
const base = `http://127.0.0.1:${(standIn.address() as AddressInfo).port}`;

/** The typed client, as this test calls it: each group's endpoints by name, a call taking its path and query. */
type Calls = Readonly<Record<string, Readonly<Record<string, (parts: object) => Effect.Effect<unknown, unknown>>>>>;

/** The keys that take only some values, each with one it takes; any other takes any text. */
const FILLED: Readonly<Record<string, unknown>> = { try: 1, dryRun: 'All', products: 'keep', cancelRuns: 'true' };

/** The endpoint `name` (`<group>.<endpoint>`) called with each key of its path and query filled, on a client made with `options`. */
const called = (name: string, options: Partial<ApiClientOptions> = {}) => {
  const keys = endpointKeysOf(Api, name);
  const fill = (ks: readonly string[]) => Object.fromEntries(ks.map((k) => [k, FILLED[k] ?? `a-${k}`]));
  const [group = '', endpoint = ''] = name.split('.');
  return Effect.runPromiseExit(
    apiClient({ baseUrl: base, ...options }).pipe(
      Effect.flatMap((client) => {
        const call = (client as unknown as Calls)[group]?.[endpoint];
        assert.ok(call, `${name} is a call of the typed client`);
        return call({ params: fill(keys.pathKeys), query: fill(keys.queryKeys) });
      }),
      Effect.provide(FetchHttpClient.layer),
    ),
  );
};

/** The failure `exit` ended with. */
const failureOf = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.findErrorOption(exit.cause)) : undefined;

/** Every endpoint of the `Api` by `<group>.<endpoint>` that writes (no GET, no HEAD) and whose payload takes no key and is no form. */
const BODILESS_WRITES = Object.values(Api.groups)
  .flatMap((group) => Object.values(group.endpoints).map((endpoint) => `${group.identifier}.${endpoint.identifier}`))
  .filter((name) => {
    const keys = endpointKeysOf(Api, name);
    return !['GET', 'HEAD'].includes(keys.method) && keys.payloadKeys.length === 0 && !keys.form;
  });

test("the bodiless writes hold nemia proposals approve, which the client sends, and her chat's stop, which the board sends", () => {
  assert.ok(BODILESS_WRITES.includes('proposals.approve'));
  assert.ok(BODILESS_WRITES.includes('nemia.chatStop'));
});

test('REFUSED by the write guard until mapped: every bodiless write carries `{}` as `content-type: application/json`', async () => {
  answer = { status: 404, body: statusBody('none here') };
  for (const name of BODILESS_WRITES) {
    sent.length = 0;
    await called(name);
    assert.equal(sent.length, 1, `${name} reached the stand-in once`);
    assert.match(sent[0]?.headers['content-type'] ?? '', /^application\/json\b/, `${name} sent its body as JSON`);
    assert.deepEqual(JSON.parse(sent[0]?.body || 'null'), {}, `${name} sent \`{}\``);
  }
});

test("a file's upload, the one write sent as a form, carries the form's parts as multipart/form-data, never `{}` in its place", async () => {
  assert.ok(endpointKeysOf(Api, 'files.upload').form);
  answer = {
    status: 201,
    body: {
      id: 'file_0',
      name: 'shot.png',
      mediaType: 'image/png',
      size: 3,
      digest: 'sha256:2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881',
      createdAt: '2026-11-16T00:00:00.000Z',
    },
  };
  sent.length = 0;
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), 'shot.png');
  const exit = await Effect.runPromiseExit(
    apiClient({ baseUrl: base, token: 'tok' }).pipe(
      Effect.flatMap((client) => client.files.upload({ params: { namespace: 'acme' }, query: {}, payload: form })),
      Effect.provide(FetchHttpClient.layer),
    ),
  );
  assert.ok(Exit.isSuccess(exit), String(exit));
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.path, '/api/namespaces/acme/files');
  assert.match(sent[0]?.headers['content-type'] ?? '', /^multipart\/form-data; boundary=/);
  assert.equal(sent[0]?.headers.authorization, 'Bearer tok');
  assert.match(sent[0]?.body ?? '', /name="file"; filename="shot.png"/);
});

test('the token is presented as a bearer, the caller’s headers beside it; none where there is no token', async () => {
  answer = { status: 200, body: { resources: [] } };
  sent.length = 0;
  await called('discovery.resources', { token: 'tok', headers: { accept: 'application/json;as=Table' } });
  await called('discovery.resources');
  assert.equal(sent[0]?.headers.authorization, 'Bearer tok');
  assert.equal(sent[0]?.headers.accept, 'application/json;as=Table');
  assert.equal(sent[1]?.headers.authorization, undefined);
});

test('a status the Api declares no error for is decoded into Answered: its status, its path and the api’s words', async () => {
  answer = { status: 502, body: statusBody('the api’s words') };
  const failed = failureOf(await called('discovery.resources'));
  assert.ok(failed instanceof Answered, `failed with ${String(failed)}`);
  assert.equal(failed.status, 502);
  assert.equal(failed.path, '/api');
  assert.equal(failed.said, 'the api’s words');
  answer = { status: 502, body: 'not an object' };
  const wordless = failureOf(await called('discovery.resources'));
  assert.ok(wordless instanceof Answered);
  assert.equal(wordless.said, undefined);
});

test('a list the api answers gzipped is asked for so and decoded whole, as the cli reads it', async () => {
  const counts = { notStarted: 0, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 };
  const list = { apiVersion: 'nemia/v1', kind: 'CardList', metadata: { counts, labelsInUse: [] }, items: [] as unknown[] };
  answer = { status: 200, body: list, gzip: true };
  sent.length = 0;
  const exit = await Effect.runPromiseExit(
    apiClient({ baseUrl: base }).pipe(
      Effect.flatMap((client) => client.cards.listAll({ query: {} })),
      Effect.provide(FetchHttpClient.layer),
    ),
  );
  assert.match(String(sent[0]?.headers['accept-encoding']), /\bgzip\b/, 'the client accepts gzip');
  assert.ok(Exit.isSuccess(exit), `decoded, not ${String(failureOf(exit))}`);
  assert.deepEqual(exit.value, list);
  answer = { status: 404, body: statusBody('none here') };
});

/** The bound the test gives a call, in place of the shipped one. */
const SHORT_MS = 200;

/** What a floor at `SHORT_MS` forgives: a timer fires up to a millisecond before a clock read around it says its delay is gone. */
const TIMER_SLACK_MS = 5;

test('REFUSED: a call the api takes and never answers gives up at its bound, a write as a read, as a timeout', async () => {
  answer = 'none';
  for (const name of ['discovery.resources', 'proposals.approve']) {
    const started = performance.now();
    const failed = failureOf(await called(name, { boundMs: SHORT_MS }));
    assert.ok(timedOut(failed), `${name} failed with ${String(failed)}`);
    assert.ok(performance.now() - started >= SHORT_MS - TIMER_SLACK_MS, `${name} waited its bound`);
  }
  answer = { status: 404, body: {} };
});
