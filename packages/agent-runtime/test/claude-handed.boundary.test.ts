/**
 * What the copies of Claude Code's own sign-ins rest on (`src/harness/claude/handed.ts`, `docs/harness.md`, *Claude Code's credentials
 * file*), none of it documented, so a bump that moves one fails here and not as a session signed out: the bundled Claude Code finds a
 * server's browser sign-in under `mcpKeyOf`, refreshes it as it connects once it lapses within the margin, and writes the new refresh token
 * in its own file; and it finds a login in a copy that holds no refresh token. Beside them, that nothing a walled session leaves in its
 * config folder holds the host that makes it ready, asked of a child so that one held is ended and fails.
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
import { scratch } from 'test-kit/scratch';
import { withClaudeHanded } from '../src/harness/claude/handed.ts';
import { authStatusOf } from '../src/harness/claude/sign-in.ts';
import { mcpKeyOf } from '../src/harness/claude/store.ts';
import { readHanded } from '../src/harness/mcp-handed.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';
import type { RemoteMcpServer } from '../src/harness/seam.ts';

/** A JSON-RPC message, of which the server reads what it answers by. */
type Message = { id?: number; method: string; params?: { protocolVersion?: string } };

/** What the server answers `m`: that it is there, and offers no tool. */
const answerOf = (m: Message) =>
  m.method === 'initialize'
    ? { protocolVersion: m.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 's', version: '1' } }
    : { tools: [] };

/** A provider that grants `access-2` for `refresh-1`, once, and the MCP server that takes `access-2` alone; the refresh tokens shown. */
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
        const token = new URLSearchParams(text).get('refresh_token');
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
