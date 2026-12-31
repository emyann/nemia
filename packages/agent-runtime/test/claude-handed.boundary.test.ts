/**
 * What the copies of Claude Code's own sign-ins rest on (`src/harness/claude/handed.ts`, `docs/harness.md`, *Claude Code's credentials
 * file*), none of it documented, so a bump that moves one fails here and not as a session signed out: the bundled Claude Code finds a
 * server's browser sign-in under `mcpKeyOf`, refreshes it as it connects once it lapses within the margin, and writes the new refresh token
 * in its own file; it finds a login in a copy that holds no refresh token; and a sign-out clears a sign-in it wrote itself where a header
 * is given it by a variable's name, whose value it writes nowhere. Beside them, that nothing a walled session leaves in its
 * config folder holds the host that makes it ready, asked of a child so that one held is ended and fails; and a job's conversation
 * through the runner, on the stand-in Claude Code: read while it runs, taken back once nothing of it does, resumed by the next.
 *
 * A boundary test: the real bundled `claude` child against a provider and an MCP server on this machine, over `node:http` because a child
 * process is out of MSW's reach; no account and no outside network.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import { claudeCodeOps } from '../src/harness/claude/code.ts';
import { withClaudeHanded } from '../src/harness/claude/handed.ts';
import { authStatusOf } from '../src/harness/claude/sign-in.ts';
import { mcpKeyOf } from '../src/harness/claude/store.ts';
import { readHanded } from '../src/harness/mcp-handed.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';
import { hostBackend } from '../src/harness/host.ts';
import type { RemoteMcpServer } from '../src/harness/seam.ts';
import { mcpSignInVerbsOf } from '../src/service/mcp-sign-in.ts';
import { until, WAITED } from '../src/waits/index.ts';

/** A JSON-RPC message, of which the server reads what it answers by. */
type Message = { id?: number; method: string; params?: { protocolVersion?: string } };

/** What the server answers `m`: that it is there, and offers no tool. */
const answerOf = (m: Message) =>
  m.method === 'initialize'
    ? { protocolVersion: m.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 's', version: '1' } }
    : { tools: [] };

/**
 * A provider that grants `access-2` for a code, and for `refresh-1`, once, and the MCP server that takes `access-2` alone; the refresh
 * tokens shown.
 */
const provider = async (t: TestContext) => {
  const shown: (string | null)[] = [];
  const server = http.createServer((request, response) => {
    let text = '';
    request.on('data', (d) => (text += String(d)));
    request.on('end', () => {
      const origin = `http://localhost:${(server.address() as AddressInfo).port}`;
      const { pathname } = new URL(request.url ?? '/', origin);
      const say = (status: number, body: object, headers: Record<string, string> = {}) =>
        void response.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
      if (pathname.startsWith('/.well-known/oauth-protected-resource'))
        return say(200, { resource: `${origin}/mcp`, authorization_servers: [origin] });
      if (pathname.startsWith('/.well-known/'))
        return say(200, {
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/token`,
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none'],
        });
      if (pathname === '/token') {
        const form = new URLSearchParams(text);
        if (form.get('grant_type') === 'authorization_code')
          return say(200, { access_token: 'access-2', refresh_token: 'refresh-2', token_type: 'Bearer', expires_in: 28_800 });
        const token = form.get('refresh_token');
        shown.push(token);
        if (token !== 'refresh-1' || shown.length > 1) return say(400, { error: 'invalid_grant' });
        return say(200, { access_token: 'access-2', refresh_token: 'refresh-2', token_type: 'Bearer', expires_in: 28_800 });
      }
      if (request.headers.authorization !== 'Bearer access-2') return say(401, { error: 'unauthorized' });
      if (request.method !== 'POST') return void response.writeHead(405).end();
      const message = JSON.parse(text) as Message;
      if (message.id === undefined) return void response.writeHead(202).end();
      return say(200, { jsonrpc: '2.0', id: message.id, result: answerOf(message) });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  t.onTestFinished(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => void server.close(() => resolve()));
  });
  return { url: `http://localhost:${(server.address() as AddressInfo).port}/mcp`, shown };
};

/** A port of this machine nothing listens on now. */
const freePort = async () => {
  const taken = http.createServer();
  await new Promise<void>((resolve) => taken.listen(0, 'localhost', resolve));
  const { port } = taken.address() as AddressInfo;
  await new Promise<void>((resolve) => void taken.close(() => resolve()));
  return port;
};

/** Claude Code's credentials folder and a home of scratch, the engine's own for the test, the file holding `stored`. */
const engineOf = (t: TestContext, stored: object) => {
  const [root, store, home] = [scratch('ae-real-handed-'), scratch('ae-real-store-'), scratch('ae-real-home-')];
  const file = path.join(store, '.credentials.json');
  fs.writeFileSync(file, JSON.stringify(stored), { mode: 0o600 });
  vi.stubEnv('HOME', home);
  vi.stubEnv('CLAUDE_CONFIG_DIR', undefined);
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', store);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  return { root, file };
};

const MINUTE = 60_000;
const LOGIN = {
  accessToken: 'login-access',
  refreshToken: 'login-refresh',
  expiresAt: 4_102_444_800_000,
  scopes: ['user:inference'],
  subscriptionType: 'max',
};

describe('the copies of Claude Code’s own sign-ins, on the real Claude Code', () => {
  test('a browser sign-in about to lapse is refreshed by Claude Code on its own file, once, and the copy holds the new token alone', async (t) => {
    const { url, shown } = await provider(t);
    const github: RemoteMcpServer = { type: 'http', url, headers: { 'x-team': 'one' }, oauth: { clientId: 'cid' } };
    const key = mcpKeyOf('github', github);
    const signIn = {
      serverName: 'github',
      serverUrl: url,
      clientId: 'cid',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresAt: Date.now() + 4 * MINUTE,
      scope: '',
    };
    const { root, file } = engineOf(t, { claudeAiOauth: LOGIN, mcpOAuth: { [key]: signIn } });
    const given = await withClaudeHanded({ root }, { name: 'n', brief: '', cwd: root, config: { mcp: { github } } });
    assert.deepEqual(shown, ['refresh-1']);
    const copy = given.mcpTokenFiles?.github ?? '';
    assert.equal(readHanded(copy)?.accessToken, 'access-2');
    assert.equal(fs.readFileSync(copy, 'utf8').includes('refresh-'), false);
    const own = JSON.parse(fs.readFileSync(file, 'utf8')) as { mcpOAuth: Record<string, { refreshToken?: string }> };
    assert.equal(own.mcpOAuth[key]?.refreshToken, 'refresh-2', 'Claude Code’s file holds the new refresh token, under the same key');
  });

  test(
    'a sign-out clears the sign-in of a server whose header a secret gives, and its value is in no file of Claude Code',
    WAITED,
    async (t) => {
      const { url } = await provider(t);
      const { root, file } = engineOf(t, {});
      const folder = path.join(root, 'folder');
      fs.mkdirSync(folder);
      const secrets = () => 'a-planted-value';
      const github: RemoteMcpServer = {
        type: 'http',
        url,
        secretHeaders: { 'x-team': 'a-secret' },
        oauth: { clientId: 'cid', callbackPort: await freePort() },
      };
      const verbs = mcpSignInVerbsOf(
        { claude: 'claude' },
        root,
        undefined,
        { route: async () => ({ route: 'browser' }) },
        undefined,
        secrets,
      );
      const started = await Effect.runPromise(verbs.mcpSignIn('github', github, folder));
      const asked = new URL(started.route === 'browser' ? started.authUrl : '').searchParams;
      await fetch(`${asked.get('redirect_uri')}?code=c&state=${encodeURIComponent(asked.get('state') ?? '')}`);
      await until(
        t,
        async () => (await Effect.runPromise(verbs.mcpSignInState('github', folder))).state === 'connected',
        () => 'the sign-in never read connected',
        { everyMs: 100 },
      );
      const keys = () => Object.keys((JSON.parse(fs.readFileSync(file, 'utf8')) as { mcpOAuth?: object }).mcpOAuth ?? {});
      assert.deepEqual(keys(), [mcpKeyOf('github', { type: 'http', url, headers: { 'x-team': 'a-planted-value' } })]);
      await Effect.runPromise(verbs.mcpSignOut('github', github, folder));
      assert.deepEqual(keys(), []);
      const held = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
      assert.ok(held.length > 0);
      for (const { parentPath, name } of held)
        assert.ok(!fs.readFileSync(path.join(parentPath, name), 'utf8').includes('a-planted-value'), name);
    },
  );

  test('a login is found in a copy that holds no refresh token', async (t) => {
    const { root } = engineOf(t, { claudeAiOauth: LOGIN });
    const { credentialsFolder = '' } = await withClaudeHanded({ root }, { name: 'n', brief: '', cwd: root });
    const text = fs.readFileSync(path.join(credentialsFolder, '.credentials.json'), 'utf8');
    assert.equal(text.includes('login-refresh'), false);
    const ran = spawnSync(claudeExecutableOf(undefined) ?? '', ['auth', 'status'], {
      encoding: 'utf8',
      timeout: MINUTE,
      env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(root, 'claude-folder'), CLAUDE_SECURESTORAGE_CONFIG_DIR: credentialsFolder },
    });
    assert.equal(authStatusOf(ran.stdout)?.loggedIn, true, ran.stderr);
  });
});

describe('what a walled session left in the config folder the host makes ready', () => {
  test('a FIFO or a folder in place of its files holds no hand-out, and the trust file is made again', () => {
    const engine = scratch('ae-planted-engine-');
    fs.writeFileSync(path.join(engine, '.claude.json'), JSON.stringify({ projects: { '/srv/a': { hasTrustDialogAccepted: true } } }));
    const prepare = `const [trust, folder, dir] = process.argv.slice(1);
      (await import(trust)).claudeTrustFollowed(dir + '/.claude.json');
      (await import(folder)).claudeFolderPrepared(dir, ['a']);`;
    const modules = ['trust.ts', 'folder.ts'].map((name) => new URL(`../src/harness/claude/${name}`, import.meta.url).href);
    for (const plant of ['mkfifo', 'mkdir']) {
      const dir = scratch('ae-planted-folder-');
      for (const name of ['.claude.json', 'mcp-needs-auth-cache.json']) assert.equal(spawnSync(plant, [path.join(dir, name)]).status, 0);
      const ran = spawnSync(process.execPath, ['--input-type=module', '-e', prepare, ...modules, dir], {
        encoding: 'utf8',
        timeout: MINUTE / 3,
        env: { ...process.env, CLAUDE_CONFIG_DIR: engine },
      });
      assert.deepEqual([ran.signal, ran.status], [null, 0], `${plant}: ${ran.stderr}`);
      const { projects } = JSON.parse(fs.readFileSync(path.join(dir, '.claude.json'), 'utf8')) as { projects: object };
      assert.deepEqual(projects, { '/srv/a': { hasTrustDialogAccepted: true } }, plant);
    }
  });
});

/** The session id the stand-in answers under. */
const ID = '5e551011-0000-4000-8000-0000000000d1';

/** The stand-in Claude Code, which speaks the SDK’s protocol. */
const STAND_IN = path.join(import.meta.dirname, 'fixtures', 'stand-in-claude.ts');

/** The runner on a backend said to wall, over the stand-in started by a script that leaves a process in the session's group. */
const runner = (t: TestContext) => {
  const [root, dir, harnessFolder] = [scratch('ae-record-root-'), scratch('ae-record-dir-'), scratch('ae-record-factory-')];
  vi.stubEnv('CLAUDE_CONFIG_DIR', scratch('ae-record-engine-'));
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const program = path.join(dir, 'claude');
  const leaves = `[ "$1" = auth ] || sh -c "trap '' TERM; while [ ! -e '${dir}/over' ]; do sleep 0.1; done" >/dev/null 2>&1 </dev/null &`;
  fs.writeFileSync(program, `#!/bin/sh\n${leaves}\nexec '${process.execPath}' '${STAND_IN}' "$@"\n`, { mode: 0o755 });
  t.onTestFinished(() => fs.writeFileSync(path.join(dir, 'over'), ''));
  const host = hostBackend();
  const backend = { ...host, declared: { ...host.declared, walls: true } };
  const ops = claudeCodeOps({ root, claudeExecutable: program, backend, holdPollMs: 20 });
  const env = { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify({ id: ID, transcript: true, hold: true }) };
  const spawn = (name: string, resumeFrom?: string) =>
    Effect.runPromise(ops.spawn({ name, brief: 'x', cwd: dir, config: { harnessFolder, env }, ...(resumeFrom ? { resumeFrom } : {}) }));
  const state = async (name: string) => (await Effect.runPromise(ops.observeFor!([{ name }]))).seen.get(name)?.state;
  const read = (name: string, after?: string) => Effect.runPromise(ops.transcript!(name, after));
  const said = async (name: string) => (await read(name)).events.length;
  const release = (name: string) => Effect.runPromise(Effect.exit(ops.release!({ sessionId: name, state: 'completed' }, {})));
  const own = (name: string) => path.join(root, 'runs', 'claude', `${name.replaceAll('/', '_')}.own`, 'claude');
  const recordIn = (folder: string) => path.join(folder, 'projects', 'stand-in', `${ID}.jsonl`);
  return { root, dir, harnessFolder, ops, spawn, state, read, said, release, own, recordIn };
};

describe('the conversation of a walled job, through its runner', () => {
  test(
    'it is read as it runs and after with one cursor, taken back once no process of the job is left, and resumed by the next',
    WAITED,
    async (t) => {
      const { dir, harnessFolder, ops, spawn, state, read, said, release, own, recordIn } = runner(t);
      const [first, second] = ['ae/t/1', 'ae/t/2'];
      await spawn(first);
      await until(t, async () => (await said(first)) === 1, 'the live transcript read', { everyMs: 50 });
      const live = await read(first);
      await release(first);
      assert.deepEqual([fs.existsSync(recordIn(harnessFolder)), fs.existsSync(recordIn(own(first)))], [false, true], 'none while it works');
      fs.appendFileSync(recordIn(own(first)), fs.readFileSync(recordIn(own(first)), 'utf8').replaceAll('said-', 'more-'));
      fs.writeFileSync(path.join(dir, 'end'), '');
      await until(t, async () => (await state(first)) === 'completed', 'the job completed', { everyMs: 50 });
      assert.equal(Exit.isFailure(await release(first)), true, 'a process it left still runs');
      assert.deepEqual(
        [fs.existsSync(recordIn(harnessFolder)), fs.existsSync(own(first))],
        [false, true],
        'and its record is not taken yet',
      );
      const bytes = fs.readFileSync(recordIn(own(first)), 'utf8');
      fs.writeFileSync(path.join(dir, 'over'), '');
      await until(t, async () => Exit.isSuccess(await release(first)), 'the job released', { everyMs: 50 });
      assert.deepEqual([fs.readFileSync(recordIn(harnessFolder), 'utf8'), fs.existsSync(own(first))], [bytes, false]);
      const after = await read(first, live.cursor);
      assert.deepEqual(
        [live.events, after.events].map((events) => events.length),
        [1, 1],
        'nothing lost and nothing read again',
      );
      const byId = await Effect.runPromise(ops.transcript!(ID, live.cursor, first));
      assert.deepEqual(byId, after, 'asked by the id its end was recorded with, and its name, it is read in the same folder');
      await spawn(second, ID);
      await until(t, async () => (await said(second)) === 3, 'the resumed session wrote on', { everyMs: 50 });
      assert.equal(fs.readFileSync(recordIn(own(second)), 'utf8').startsWith(bytes), true);
      fs.writeFileSync(path.join(dir, 'end'), '');
      await until(t, async () => (await state(second)) === 'completed', 'the second job completed', { everyMs: 50 });
      await until(t, async () => Exit.isSuccess(await release(second)), 'the second job released', { everyMs: 50 });
      assert.equal((await read(first)).events.length, 3, 'the host’s record is grown');
    },
  );

  test('one that ended and was not released yet is resumed whole, and forgotten with its record kept', WAITED, async (t) => {
    const { dir, harnessFolder, ops, spawn, state, said, own, recordIn } = runner(t);
    fs.writeFileSync(path.join(dir, 'over'), '');
    fs.writeFileSync(path.join(dir, 'end'), '');
    await spawn('ae/t/1');
    await until(t, async () => (await state('ae/t/1')) === 'completed', 'the job completed', { everyMs: 50 });
    await spawn('ae/t/2', ID);
    await until(t, async () => (await said('ae/t/2')) === 2, 'the resumed session wrote on', { everyMs: 50 });
    assert.equal(fs.existsSync(own('ae/t/1')), true, 'its own folder stays for its release');
    fs.rmSync(harnessFolder, { recursive: true });
    fs.mkdirSync(harnessFolder);
    const dry = await Effect.runPromise(ops.forget({ name: 'ae/t/1' }, { dry: true }));
    assert.deepEqual([fs.existsSync(recordIn(harnessFolder)), fs.existsSync(own('ae/t/1')), dry.files.length > 0], [false, true, true]);
    await Effect.runPromise(ops.forget({ name: 'ae/t/1' }, { dry: false }));
    assert.deepEqual([fs.existsSync(recordIn(harnessFolder)), fs.existsSync(own('ae/t/1'))], [true, false]);
    fs.writeFileSync(path.join(dir, 'end'), '');
  });

  for (const verb of ['release', 'forget'] as const)
    test(`a job whose session took the modes off its folders and its transcript has it taken back at its ${verb}`, WAITED, async (t) => {
      const { dir, harnessFolder, ops, spawn, state, release, own, recordIn } = runner(t);
      for (const file of ['over', 'end']) fs.writeFileSync(path.join(dir, file), '');
      await spawn('ae/t/1');
      await until(t, async () => (await state('ae/t/1')) === 'completed', 'the job completed', { everyMs: 50 });
      const record = recordIn(own('ae/t/1'));
      const shut = [record, path.dirname(record), path.dirname(path.dirname(record)), own('ae/t/1'), path.dirname(own('ae/t/1'))];
      for (const at of shut) fs.chmodSync(at, 0);
      if (verb === 'release') await until(t, async () => Exit.isSuccess(await release('ae/t/1')), 'the job released', { everyMs: 50 });
      else await Effect.runPromise(ops.forget({ name: 'ae/t/1' }, { dry: false }));
      assert.deepEqual([fs.existsSync(recordIn(harnessFolder)), fs.existsSync(own('ae/t/1'))], [true, false]);
    });

  test('a job started before it had a folder of its own is read to its end in the host’s, and its release leaves that be', async (t) => {
    const { root, harnessFolder, said, release, recordIn } = runner(t);
    const file = path.join(root, 'runs', 'claude', 'ae_t_1.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const now = new Date().toISOString();
    const run = {
      name: 'ae/t/1',
      state: 'done',
      exitCode: 0,
      pid: 999_999,
      logFile: '/dev/null',
      nativeId: ID,
      startedAt: now,
      heartbeatAt: now,
    };
    fs.writeFileSync(file, JSON.stringify({ ...run, harnessFolder }));
    fs.mkdirSync(path.dirname(recordIn(harnessFolder)), { recursive: true });
    const message = { id: 'm', role: 'assistant', content: [{ type: 'text', text: 'before' }] };
    fs.writeFileSync(recordIn(harnessFolder), `${JSON.stringify({ type: 'assistant', uuid: 'u', timestamp: now, message })}\n`);
    assert.equal(await said('ae/t/1'), 1);
    assert.equal(Exit.isSuccess(await release('ae/t/1')), true);
    assert.equal(await said('ae/t/1'), 1);
  });
});
