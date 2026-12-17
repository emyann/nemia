/**
 * The board's built pages served beside the `Api` on one origin (`board`, src/board/board.ts): a file of the folder by its path, the
 * board's `index.html` for a path that names none (a route of the board's own), a path that climbs out of the folder refused, and with
 * no folder built a 404 that names the build. On every store, marked exposed or not, a page needs no token, while the `Api`'s routes do.
 */
import { NO_TOKEN, root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { storeConfigLayer } from 'agent-orchestrator';
import { TOKEN_COOKIE } from 'objects';
import { scratch } from 'test-kit/scratch';
import { ApiConfig } from '../layer.ts';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);

/** An install's root whose board is built: `apps/web/dist` with its index and one asset, and a file beside the folder no page may read. */
const install = scratch('nemia-api-board-');
const DIST = path.join(install, 'apps', 'web', 'dist');
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'index.html'), '<!doctype html><title>board</title>');
fs.writeFileSync(path.join(DIST, 'assets', 'a.js'), 'export const a = 1;');
fs.writeFileSync(path.join(install, 'apps', 'web', 'package.json'), '{"name":"secret"}');

/** The app over the harness's store, marked exposed where `exposed`, with `env` read as the api's (`NEMIA_BOARD_DIR` among it). */
const appWith = (env: NodeJS.ProcessEnv, exposed = false) =>
  appOver(
    standIn(),
    stand(),
    storeConfigLayer({ ...process.env, WF_ROOT: root, ...(exposed ? { WF_EXPOSED: '1' } : {}) }),
    ApiConfig.layer({ ...process.env, ...env }, { kind: 'checkout', root: install }),
  );

test("the running install's apps/web/dist where NEMIA_BOARD_DIR is unset: a file by its path, and index.html for a route of the board's", async () => {
  const app = appWith({ NEMIA_BOARD_DIR: '' });
  const asset = await app.request('/assets/a.js');
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type') ?? '', /javascript/);
  assert.equal(await asset.text(), 'export const a = 1;');
  for (const url of ['/', '/runs/x', '/factory/default/runs']) {
    const page = await app.request(url);
    assert.equal(page.status, 200, url);
    assert.match(page.headers.get('content-type') ?? '', /text\/html/, url);
    assert.match(await page.text(), /<title>board<\/title>/, url);
  }
  assert.equal((await app.request('/assets/gone.js')).status, 404, 'a missing asset is no page');
});

test('NEMIA_BOARD_DIR names the folder served', async () => {
  const other = scratch('nemia-api-board-other-');
  fs.writeFileSync(path.join(other, 'index.html'), '<title>other</title>');
  assert.match(await (await appWith({ NEMIA_BOARD_DIR: other }).request('/runs/x')).text(), /other/);
});

test('REFUSED 400: a path that climbs out of the board, encoded or not', async () => {
  const app = appWith({ NEMIA_BOARD_DIR: DIST });
  for (const url of [
    '/..%2Fpackage.json',
    '/assets/..%2F..%2Fpackage.json',
    '/%2E%2E%2Fpackage.json',
    '/assets%2F..%2F..%2Fpackage.json',
  ]) {
    const res = await app.request(url);
    assert.equal(res.status, 400, url);
    assert.doesNotMatch(await res.text(), /secret/, url);
  }
});

test('REFUSED 404: with no board built, a page answers a 404 naming npm run build', async () => {
  const res = await appWith({ NEMIA_BOARD_DIR: path.join(install, 'nothing-built') }).request('/runs/x');
  assert.equal(res.status, 404);
  assert.match(((await res.json()) as { message: string }).message, /npm run build/);
});

test('a store marked exposed or not: a page answers with no token, a stale cookie included, while /api/runs answers 401 TokenRequired', async () => {
  for (const exposed of [true, false]) {
    const app = appWith({ NEMIA_BOARD_DIR: DIST }, exposed);
    const on = exposed ? 'exposed' : 'not exposed';
    assert.equal((await app.request('/', { headers: NO_TOKEN })).status, 200, on);
    const stale = await app.request('/runs/x', { headers: { cookie: `${TOKEN_COOKIE}=never-minted` } });
    assert.equal(stale.status, 200, `a stale cookie, ${on}`);
    const api = await app.request('/api/runs', { headers: NO_TOKEN });
    assert.equal(api.status, 401, on);
    assert.equal(
      ((await api.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
      'TokenRequired',
      on,
    );
  }
});

test("the board serves no path of the api's: an unknown one under /api, /mcp or /openapi stays the api's own", async () => {
  const app = appWith({ NEMIA_BOARD_DIR: DIST });
  const res = await app.request('/api/nothing-here');
  assert.equal(res.status, 404);
  assert.doesNotMatch(await res.text(), /<title>board/);
  assert.doesNotMatch(await (await app.request('/openapi/nothing')).text(), /<title>board/);
});

test('a write outside the api is no page: the board answers GET and HEAD alone', async () => {
  const app = appWith({ NEMIA_BOARD_DIR: DIST });
  assert.equal((await app.request('/', { method: 'HEAD' })).status, 200);
  assert.equal((await app.request('/', { method: 'POST' })).status, 404);
});

/** A board whose script and index have copies; their bytes are not the files' compressed, so a body equal to one was sent as it is. */
const copied = scratch('nemia-api-board-copies-');
const SCRIPT = `export const board = "${'x'.repeat(2048)}";\n`;
const BR = brotliCompressSync('br copy of index-abc.js');
const GZ = gzipSync('gz copy of index-abc.js');
const INDEX_BR = brotliCompressSync('br copy of index.html');
fs.mkdirSync(path.join(copied, 'assets'), { recursive: true });
fs.writeFileSync(path.join(copied, 'index.html'), '<!doctype html><title>copied</title>');
fs.writeFileSync(path.join(copied, 'index.html.br'), INDEX_BR);
fs.writeFileSync(path.join(copied, 'assets', 'index-abc.js'), SCRIPT);
fs.writeFileSync(path.join(copied, 'assets', 'index-abc.js.br'), BR);
fs.writeFileSync(path.join(copied, 'assets', 'index-abc.js.gz'), GZ);
const IMMUTABLE = 'public, max-age=31536000, immutable';

const bytesOf = async (res: Response) => Buffer.from(await res.arrayBuffer());

test('a hashed file is answered its brotli copy where the request accepts br, with its own type and cache header', async () => {
  const res = await appWith({ NEMIA_BOARD_DIR: copied }).request('/assets/index-abc.js', { headers: { 'accept-encoding': 'br, gzip' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-encoding'), 'br');
  assert.match(res.headers.get('vary') ?? '', /accept-encoding/i);
  assert.match(res.headers.get('content-type') ?? '', /javascript/);
  assert.equal(res.headers.get('cache-control'), IMMUTABLE);
  assert.deepEqual(await bytesOf(res), BR);
});

test('a request that accepts gzip alone is answered the gzip copy', async () => {
  const res = await appWith({ NEMIA_BOARD_DIR: copied }).request('/assets/index-abc.js', { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(res.headers.get('content-encoding'), 'gzip');
  assert.match(res.headers.get('content-type') ?? '', /javascript/);
  assert.equal(res.headers.get('cache-control'), IMMUTABLE);
  assert.deepEqual(await bytesOf(res), GZ);
});

test("the request's q-values choose the copy: a higher gzip beats br, and * takes brotli", async () => {
  const app = appWith({ NEMIA_BOARD_DIR: copied });
  const weighed = await app.request('/assets/index-abc.js', { headers: { 'accept-encoding': 'br;q=0.5, gzip' } });
  assert.deepEqual(await bytesOf(weighed), GZ);
  const any = await app.request('/assets/index-abc.js', { headers: { 'accept-encoding': '*' } });
  assert.deepEqual(await bytesOf(any), BR);
});

test('a request that accepts neither copy, or sends no header, is answered the plain file', async () => {
  const app = appWith({ NEMIA_BOARD_DIR: copied });
  const asked: Record<string, string>[] = [{ 'accept-encoding': 'identity' }, { 'accept-encoding': 'br;q=0, gzip;q=0' }, {}];
  for (const headers of asked) {
    const res = await app.request('/assets/index-abc.js', { headers });
    assert.equal(res.headers.get('content-encoding'), null, JSON.stringify(headers));
    assert.equal(await res.text(), SCRIPT, JSON.stringify(headers));
  }
});

test("a route of the board is answered index.html's copy, kept no-cache", async () => {
  const app = appWith({ NEMIA_BOARD_DIR: copied });
  for (const url of ['/', '/runs/x']) {
    const res = await app.request(url, { headers: { 'accept-encoding': 'br' } });
    assert.equal(res.headers.get('content-encoding'), 'br', url);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/, url);
    assert.equal(res.headers.get('cache-control'), 'no-cache', url);
    assert.deepEqual(await bytesOf(res), INDEX_BR, url);
  }
});

test('a copy is no page: its own name is a 404 under assets/, and the board elsewhere', async () => {
  const app = appWith({ NEMIA_BOARD_DIR: copied });
  assert.equal((await app.request('/assets/index-abc.js.br')).status, 404);
  const page = await app.request('/index.html.gz');
  assert.match(page.headers.get('content-type') ?? '', /text\/html/);
  assert.match(await page.text(), /<title>copied<\/title>/);
});
