/**
 * Every route the api serves is read off `objects`' `Api`, and every other is named here, both ways. Each endpoint of the `Api` is served
 * by the mount (`mount`, src/objects/serve.ts): asked with its names filled in, it answers something other than the api's 404 for a path no
 * route serves (`noRoute`) and other than a 500 with no words — a stream it opens (`text/event-stream`) is served, and let go unread — so
 * an endpoint the `Api` gains with no handler, or one a Hono route before the mount shadows, is refused here with nothing to list. The
 * routes Hono serves itself are exactly the three of the OpenAPI document (`META`, kept outside the `Api` as Kubernetes keeps
 * `/openapi/v3` out of its own), the MCP port (`/mcp`, a protocol host whose tools call the `Api`'s own endpoints) and the board's
 * pages (`GET /*`, src/board/board.ts: host content, no object kind). Every read the `Api` serves is bounded (`objects`' `readsUnbounded`),
 * and a retired read (`/api/listing`) is no route. Every page answers a `Table` where it is asked one (`TABLE_ACCEPT`), each row the
 * item's metadata alone.
 */
import { root } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { type Status, Api, type ApiGetName, READS, readsUnbounded, TABLE_ACCEPT } from 'objects';
import { app } from '../src/app.ts';
import { BOARD_ROUTE } from '../src/board/board.ts';
import { MOUNT } from '../src/objects/index.ts';
import { plantAppliedFactory } from './applied-factory.ts';

plantAppliedFactory(root, 'sdlc');

/**
 * The OpenAPI document, its page and the page's script, the MCP port, which takes every method and answers a POST alone (`mcpPort`,
 * src/mcp/port.ts), and the board's built pages (`BOARD_ROUTE`): served by Hono beside the mount, outside the `Api` they describe, call
 * or are served beside.
 */
const META = ['GET /openapi/v3/nemia/v1', 'GET /openapi', 'GET /openapi/scalar.js', 'ALL /mcp', `GET ${BOARD_ROUTE}`] as const;

/** Each route Hono serves as `METHOD path`, once, but the middleware (`ALL /*`) and the mount, which serve none of their own. */
const routesOf = (routes: readonly { method: string; path: string }[]) => [
  ...new Set(routes.filter((r) => !(r.method === 'ALL' && (r.path === '/*' || r.path === MOUNT))).map((r) => `${r.method} ${r.path}`)),
];

/** Where the routes Hono serves and those `listed` (`META`) disagree, a sentence each naming the fix. */
function outsideBreaks(routes: readonly { method: string; path: string }[], listed: readonly string[] = META) {
  const served = routesOf(routes);
  const named = new Set<string>(listed);
  return [
    ...served
      .filter((r) => !named.has(r))
      .map(
        (r) =>
          `${r} is served by Hono and is no route of the Api: declare it on objects' Api with its handler and take its line out of app.ts, or it is one of META.`,
      ),
    ...[...named]
      .filter((r) => !served.includes(r))
      .map((r) => `${r} is listed, and Hono serves no such route: serve it, or take it off META.`),
  ];
}

/** Every endpoint of the `Api`: its group, its name, its method and its path. */
const ENDPOINTS = Object.values(Api.groups).flatMap((group) =>
  Object.values(group.endpoints).map((e) => ({ group: group.identifier, name: e.name, method: e.method, path: e.path })),
);

/** `path` with every name filled in by one no object has, so a read finds nothing and a write refuses. */
const filled = (path: string) => path.replace(/:[A-Za-z]+/g, 'nothing-here');

/** The query an endpoint is asked with, by its path, where its default would hold the request open: a long poll's bound, cut to 1ms. */
const ASKED: Readonly<Record<string, string>> = { '/api/feed/wait': '?for=1ms' };

/** Whether `body` is the api's 404 for a path no route serves (`noRoute`), by the cause it carries: a path not found. */
const saysNoRoute = (body: unknown) => {
  const status = body as Status | null;
  const cause = status?.details?.causes?.[0];
  return status?.reason === 'NotFound' && cause?.reason === 'FieldValueNotFound' && cause.field === 'path';
};

test('every endpoint of the Api is served by the mount: neither the 404 for no route nor a 500 with no words', async () => {
  assert.ok(ENDPOINTS.length >= 100, `${ENDPOINTS.length} endpoints read off the Api`);
  const unserved: string[] = [];
  for (const { group, name, method, path } of ENDPOINTS) {
    const url = `${filled(path)}${ASKED[path] ?? ''}`;
    const res = await app.request(
      url,
      method === 'GET' ? {} : { method, headers: { 'content-type': 'application/json' }, body: method === 'DELETE' ? undefined : '{}' },
    );
    const servedOnceItsHeadIs = (res.headers.get('content-type') ?? '').startsWith('text/event-stream');
    if (servedOnceItsHeadIs) await res.body?.cancel();
    const text = servedOnceItsHeadIs ? '' : await res.text();
    const body: unknown = servedOnceItsHeadIs ? true : text === '' ? undefined : JSON.parse(text);
    if ((res.status === 404 && saysNoRoute(body)) || (res.status >= 500 && body === undefined))
      unserved.push(`${group}.${name}: ${method} ${url} answered ${res.status}`);
  }
  assert.deepEqual(unserved, []);
});

test('the routes Hono serves outside the Api are the three of the OpenAPI document, the MCP port and the board, and no other', () => {
  assert.deepEqual(outsideBreaks(app.routes), []);
});

test('REFUSED: a route Hono serves that no list names, and a listed route Hono does not serve', () => {
  const extra = new Hono().get('/api/x', (c) => c.text('x'));
  const more = new Hono().route('/', app).route('/', extra).route('/', extra);
  assert.deepEqual(
    outsideBreaks(more.routes).map((b) => b.split(' is ')[0]),
    ['GET /api/x'],
    'one break, the route no list names, however often it is mounted',
  );
  assert.deepEqual(
    outsideBreaks(app.routes, [...META, 'GET /api/gone']).map((b) => b.split(' is ')[0]),
    ['GET /api/gone'],
  );
});

test("a path no route serves is the api's own 404, the Machines page's retired routes among them, whichever side missed it", async () => {
  for (const url of ['/api/machines', '/api/machines/lifecycle', '/api/namespaces/default/nothing', '/openapi/nothing'])
    assert.ok(saysNoRoute(await (await app.request(url)).json()), url);
  assert.ok(
    saysNoRoute(await (await app.request('/nothing', { method: 'POST' })).json()),
    'a write outside the api: the board answers GET alone',
  );
});

test('every read the Api serves is bounded: a page, a cursor, a part, or one object, each in READS with the keys that narrow it', () => {
  assert.deepEqual(readsUnbounded(Api), []);
});

test("/api/listing, retired with nemia get runs's whole answer, is the api's 404 for no route, whole or by name", async () => {
  for (const url of ['/api/listing', '/api/listing/r-1']) {
    const res = await app.request(url);
    assert.equal(res.status, 404, url);
    assert.ok(saysNoRoute(await res.json()), `${url}: the 404 for no route`);
  }
});

/** The names a page's path is filled with where it lists what an object holds: the default factory, and a template Nemia builds in. */
const PAGE_NAMES: Readonly<Record<string, string>> = { namespace: 'default', name: 'sdlc' };

test('every page of the Api answers a Table where it is asked one, each row the metadata of its item alone', async () => {
  const pages = Object.values(Api.groups).flatMap((group) =>
    Object.entries(group.endpoints)
      .filter(([name, e]) => e.method === 'GET' && READS[`${group.identifier}.${name}` as ApiGetName]?.shape === 'page')
      .map(([name, e]) => ({ group: group.identifier, name, path: e.path })),
  );
  assert.ok(pages.length >= 25, `${pages.length} pages read off the Api`);
  const untabled: string[] = [];
  for (const { group, name, path } of pages) {
    const url = path.replace(/:([A-Za-z]+)/g, (_: string, key: string) => PAGE_NAMES[key] ?? 'nothing-here');
    const res = await app.request(url, { headers: { accept: TABLE_ACCEPT } });
    const body = (await res.json()) as { kind?: string; rows?: { object?: { kind?: string } }[] };
    if (res.status !== 200 || body.kind !== 'Table' || body.rows?.some((row) => row.object?.kind !== 'PartialObjectMetadata'))
      untabled.push(`${group}.${name}: GET ${url} answered ${res.status} ${String(body.kind)}`);
  }
  assert.deepEqual(untabled, []);
});
