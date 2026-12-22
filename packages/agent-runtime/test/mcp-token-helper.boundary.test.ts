/**
 * A session that outlives its MCP server's token keeps calling the server (`bin/ae-mcp-headers.ts`, `src/harness/mcp-token.ts`): a
 * job through the real engine, worker, `bin/ae-claude-job.ts` and Agent SDK, with the stand-in Claude Code acting as its MCP client
 * (`fixtures/stand-in-claude.ts`, plan `mcp`: the helper run for each call, as Claude Code's docs say), a real local MCP server that
 * answers 200 to the one token it accepts now, and a real local token endpoint that counts its refreshes.
 *
 * What it holds: once the held token is due, the engine's tick refreshes it, and a call of the running job carries the new token and is
 * answered; no token is in the task's journal, a run file, a request file or the stand-in's argv; the helper only reads, prints no header
 * for a lapsed token, and waits for one the host says it is refreshing.
 *
 * Real servers over `node:http`, because the helper is a child process, which MSW cannot reach (`remote-server.ts` is the precedent).
 *
 * A boundary test: a real store, a real detached worker, the SDK's own child process, a helper child process and two HTTP servers.
 */
import { afterEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until, WAITED } from '../src/waits/index.ts';
import { handedFileOf } from '../src/harness/mcp-handed.ts';
import { holdToken, tokenFileOf, TOKENS_FOLDER } from '../src/harness/mcp-token.ts';

const CONFIG = scratch('ae-helper-config-');
process.env.CLAUDE_CONFIG_DIR = CONFIG;

const { Engine } = await import('../src/index.ts');
const { REFRESH_RETRY_MS } = await import('../src/service/mcp-refresh.ts');
const { builtEngine } = await import('./engine.ts');
const { STAND_IN } = await import('./attached-held.ts');

const JOB_ID = '5e551011-0000-4000-8000-00000000000d';
const HELPER = path.join(import.meta.dirname, '..', 'bin', 'ae-mcp-headers.ts');
const HOUR = 3_600_000;

const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

/** A local server on a port the system picks, closed after the test. */
const listening = async (handler: http.RequestListener) => {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => new Promise<void>((resolve) => void server.close(() => resolve())));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

/** An MCP server that answers 200 to the bearer in `accepts` and 401 to any other, writing down each call's bearer and status. */
const mcpServer = async () => {
  const state = { accepts: new Set<string>(), log: [] as { bearer: string; status: number }[] };
  const url = await listening((request, response) => {
    const bearer = String(request.headers.authorization ?? '').replace('Bearer ', '');
    const status = state.accepts.has(bearer) ? 200 : 401;
    state.log.push({ bearer, status });
    response.writeHead(status).end('{}');
  });
  return { url: `${url}/mcp`, state };
};

/** A token endpoint that answers each refresh grant with `answer`, counting the refresh tokens it was shown. */
const tokenEndpoint = async (answer: { status: number; body: object }) => {
  const asked: string[] = [];
  const url = await listening((request, response) => {
    let text = '';
    request.on('data', (d) => (text += String(d)));
    request.on('end', () => {
      asked.push(new URLSearchParams(text).get('refresh_token') ?? '');
      response.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body));
    });
  });
  return { url: `${url}/token`, asked };
};

/**
 * The planted tokens: long and this test's own, so no branch, path or id the job's environment names holds one by chance (a branch named
 * `…port-2…` holds `rt-2`, and the stand-in writes its whole environment to `env.json`).
 */
const ACCESS_1 = 'mcp-token-helper-test-access-token-first-9c41';
const ACCESS_2 = 'mcp-token-helper-test-access-token-refreshed-9c41';
const REFRESH_1 = 'mcp-token-helper-test-refresh-token-first-9c41';
const REFRESH_2 = 'mcp-token-helper-test-refresh-token-refreshed-9c41';
/** Any of the planted tokens, in a file's text. */
const ANY_TOKEN = new RegExp([ACCESS_1, ACCESS_2, REFRESH_1, REFRESH_2].join('|'));

const REFRESHED = { status: 200, body: { access_token: ACCESS_2, refresh_token: REFRESH_2, expires_in: 28800 } };
const grant = { accessToken: ACCESS_1, refreshToken: REFRESH_1, expiresInSeconds: 8 * 3600, refreshExpiresInSeconds: 15_811_200 };

/** Every file under `folder` but those under `skip`, by path. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const filesUnder = (folder: string, skip: string): string[] =>
  fs.readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(folder, e.name);
    if (full === skip) return [];
    return e.isDirectory() ? filesUnder(full, skip) : [full];
  });

describe('a job whose MCP server’s token lapsed while it ran keeps calling the server', WAITED, () => {
  test('a call after the token lapsed carries the refreshed token and is answered, and no token is written anywhere', async (t) => {
    const mcp = await mcpServer();
    const provider = await tokenEndpoint(REFRESHED);
    const root = scratch('ae-helper-job-');
    const dir = path.join(root, 'work');
    fs.mkdirSync(dir, { recursive: true });
    const server = { type: 'http' as const, url: mcp.url, oauth: { clientId: 'cid' } };
    holdToken(root, 'github', server, grant, { tokenEndpoint: provider.url, clientId: 'cid' });
    mcp.state.accepts.add(ACCESS_1);

    const engine = builtEngine(Engine.layer({ root, harnesses: { claude: 'claude' }, claudeExecutable: STAND_IN }));
    const plan = { id: JOB_ID, mcp: { calls: 2 }, output: { outcome: 'done' } };
    const taskId = await Effect.runPromise(
      engine.file({
        brief: 'call it',
        cwd: dir,
        harness: 'claude',
        closeoutSchema: { type: 'object' },
        config: { mcp: { github: server }, env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify(plan) } },
      }),
    );
    t.onTestFinished(() => Effect.runPromise(Effect.ignore(engine.stop(taskId))));
    await Effect.runPromise(engine.tick());
    const calls = () =>
      fs.existsSync(path.join(dir, 'mcp.jsonl'))
        ? fs.readFileSync(path.join(dir, 'mcp.jsonl'), 'utf8').split('\n').filter(Boolean).length
        : 0;

    await until(t, () => fs.existsSync(path.join(dir, 'argv.jsonl')), 'the session started', { everyMs: 50 });
    fs.writeFileSync(path.join(dir, 'mcp-call'), '');
    await until(t, () => calls() === 1, 'the first call was made', { everyMs: 50 });

    mcp.state.accepts.clear();
    mcp.state.accepts.add(ACCESS_2);
    const before = calls();
    holdToken(root, 'github', server, grant, { tokenEndpoint: provider.url, clientId: 'cid' }, Date.now() - 9 * HOUR);
    const { dueInMs } = await Effect.runPromise(engine.tick());
    assert.ok(dueInMs !== undefined && dueInMs <= REFRESH_RETRY_MS, 'the tick says when it looks at the token again');
    const record = tokenFileOf(root, 'github', server);
    const holds = () => JSON.parse(fs.readFileSync(record, 'utf8')).accessToken === ACCESS_2;
    await until(t, holds, 'the tick refreshed the token', { everyMs: 50 });
    fs.writeFileSync(path.join(dir, 'mcp-call'), '');
    await until(t, () => calls() === before + 2, 'the call after the token lapsed was refused, then retried', { everyMs: 50 });

    assert.deepEqual(mcp.state.log, [
      { bearer: ACCESS_1, status: 200 },
      { bearer: ACCESS_1, status: 401 },
      { bearer: ACCESS_2, status: 200 },
    ]);
    assert.deepEqual(provider.asked, [REFRESH_1], 'one refresh, with the refresh token held');

    const argv = fs.readFileSync(path.join(dir, 'argv.jsonl'), 'utf8');
    const initialize = fs.readFileSync(path.join(dir, 'initialize.jsonl'), 'utf8');
    assert.ok(
      initialize.includes('headersHelper') && initialize.includes(path.basename(HELPER)),
      'the initialize request carries the helper command',
    );
    assert.ok(initialize.includes(handedFileOf(record)), 'and the path of the file it reads the token from');
    assert.ok(!argv.includes('headersHelper'), 'and no command line does');
    const written = filesUnder(root, path.join(root, TOKENS_FOLDER)).filter((f) => ANY_TOKEN.test(fs.readFileSync(f, 'utf8')));
    assert.deepEqual(written, [], 'no token, access or refresh, is in the journal, a run file, a request file or the stand-in’s argv');
    assert.ok(!ANY_TOKEN.test(initialize), 'nor on the initialize request');
  });
});

describe('a job filed with a harness folder runs under it', WAITED, () => {
  test("the session is given the folder as its config folder and the engine's own as its credentials' store, and its cache loses the name whose token is held", async (t) => {
    const root = scratch('ae-helper-folder-');
    const dir = path.join(root, 'work');
    const folder = path.join(root, 'factories', 'f', 'harness', 'claude');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'mcp-needs-auth-cache.json'), JSON.stringify({ github: { timestamp: 1 }, other: { timestamp: 1 } }));
    const server = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'cid' } };
    holdToken(root, 'github', server, grant, { tokenEndpoint: 'http://127.0.0.1:9/token', clientId: 'cid' });
    const engine = builtEngine(Engine.layer({ root, harnesses: { claude: 'claude' }, claudeExecutable: STAND_IN }));
    const plan = { id: JOB_ID, output: { outcome: 'done' } };
    const taskId = await Effect.runPromise(
      engine.file({
        brief: 'start',
        cwd: dir,
        harness: 'claude',
        closeoutSchema: { type: 'object' },
        config: { harnessFolder: folder, mcp: { github: server }, env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify(plan) } },
      }),
    );
    t.onTestFinished(() => Effect.runPromise(Effect.ignore(engine.stop(taskId))));
    await Effect.runPromise(engine.tick());
    await until(t, () => fs.existsSync(path.join(dir, 'env.json')), 'the session started', { everyMs: 50 });
    const env = JSON.parse(fs.readFileSync(path.join(dir, 'env.json'), 'utf8')) as Record<string, string>;
    assert.equal(env.CLAUDE_CONFIG_DIR, folder);
    assert.equal(env.CLAUDE_SECURESTORAGE_CONFIG_DIR, CONFIG);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(folder, 'mcp-needs-auth-cache.json'), 'utf8'))), ['other']);
  });
});

describe('the helper, run by Claude Code as a child process', () => {
  const run = async (file: string) => {
    const { stdout } = await promisify(execFile)(process.execPath, [HELPER, file]);
    return JSON.parse(stdout) as Record<string, string>;
  };

  test('it prints no header for a lapsed token, asks the provider nothing and leaves the sign-in', async () => {
    const provider = await tokenEndpoint(REFRESHED);
    const root = scratch('ae-helper-lapsed-');
    const server = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'cid' } };
    holdToken(root, 'github', server, grant, { tokenEndpoint: provider.url, clientId: 'cid' }, Date.now() - 9 * HOUR);
    const record = tokenFileOf(root, 'github', server);
    assert.deepEqual(await run(handedFileOf(record)), {});
    assert.deepEqual(await run(path.join(root, 'none.json')), {});
    assert.deepEqual(provider.asked, []);
    assert.equal(JSON.parse(fs.readFileSync(record, 'utf8')).refreshToken, REFRESH_1);
  });

  test('started while the host refreshes the token, it prints the new one once it is written, and asks the provider nothing', async () => {
    const provider = await tokenEndpoint(REFRESHED);
    const root = scratch('ae-helper-waits-');
    const server = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'cid' } };
    const from = { tokenEndpoint: provider.url, clientId: 'cid' };
    holdToken(root, 'github', server, grant, from);
    const handed = handedFileOf(tokenFileOf(root, 'github', server));
    const marked = { accessToken: ACCESS_1, expiresAt: Date.now() + HOUR, refreshingUntil: Date.now() + HOUR };
    fs.writeFileSync(handed, JSON.stringify(marked));
    const helper = spawn(process.execPath, [HELPER, handed], { stdio: ['ignore', 'pipe', 'inherit'] });
    const printed = text(helper.stdout);
    await once(helper, 'spawn');
    holdToken(root, 'github', server, { ...grant, accessToken: ACCESS_2 }, from);
    assert.deepEqual(JSON.parse(await printed), { Authorization: `Bearer ${ACCESS_2}` });
    assert.deepEqual(provider.asked, []);
  });
});
