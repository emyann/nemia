/**
 * The wall on real processes (`wallBackend`, `src/harness/wall-backend.ts`): a walled session's shell and a child it starts are
 * refused a write into a read-only mount, read it, write the session's folder, and find a denied folder unreadable; on Linux a walled
 * process can neither list nor signal a process outside its wall; and a child shaped as a harness's, a node process writing its config
 * folder under the home, reading a `PATH` entry that links into the system and writing its worktree, runs inside the wall. A session that
 * runs on while the host refreshes its MCP server's token, against a stub provider that takes each refresh token once, reads the new one,
 * asks the provider nothing and reaches no other token. Skipped, with
 * the probe's words, where the machine cannot wall; never skipped on CI, where the legs install what the wall needs.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { scratch } from 'test-kit/scratch';
import { handedFileOf } from '../src/harness/mcp-handed.ts';
import { heldToken, holdToken, tokenFileOf, tokensGiven } from '../src/harness/mcp-token.ts';
import type { RemoteMcpServer, SpawnRequest } from '../src/harness/seam.ts';
import { pathWithWall } from 'test-kit/unwalled';
import { Effect } from 'effect';
import { wallBackend, wallNow } from '../src/harness/wall-backend.ts';

process.env.PATH = pathWithWall();
const machine = await Effect.runPromise(wallNow);
const cannot = machine.kind === 'missing' ? machine.words : undefined;
if (cannot !== undefined && !process.env.CI) console.warn(`wall.boundary.test.ts is skipped: ${cannot}`);

/** A folder of the real home, removed with the test: the wall keeps the home from a session, so a planted secret lies in it. */
const inHome = (t: TestContext, prefix: string) => {
  const dir = fs.mkdtempSync(path.join(os.homedir(), prefix));
  t.onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

/** The places a test plants: a store, a writable worktree, a read-only mount beside it and one inside it. */
const planted = (t: TestContext) => {
  const base = fs.realpathSync(scratch('ae-wall-'));
  const dirs = { root: inHome(t, '.ae-wall-store-'), work: path.join(base, 'work'), ro: path.join(base, 'ro') };
  for (const d of [dirs.work, dirs.ro]) fs.mkdirSync(d);
  fs.mkdirSync(path.join(dirs.work, 'sub'));
  fs.writeFileSync(path.join(dirs.ro, 'planted.txt'), 'planted');
  fs.writeFileSync(path.join(dirs.work, 'sub', 'inner.txt'), 'inner');
  return { ...dirs, inner: path.join(dirs.work, 'sub'), linked: undefined as string | undefined };
};

/**
 * The command `sh -c <script>` of a session in `dirs.work` with the two mounts read-only, and `linked` where given, run behind the wall;
 * its exit and output.
 */
const walled = (dirs: ReturnType<typeof planted>, script: string, own: readonly string[] = [], cmd = 'sh', args = ['-c', script]) => {
  const backend = wallBackend({ root: dirs.root });
  const request: SpawnRequest = {
    name: 'wall',
    brief: '',
    cwd: dirs.work,
    config: {
      mounts: [
        { path: dirs.ro, readOnly: true },
        { path: dirs.inner, readOnly: true },
        ...(dirs.linked === undefined ? [] : [{ path: dirs.linked, readOnly: true, backendOnly: true as const }]),
      ],
    },
  };
  const placed = backend.place(request, own);
  assert.ok(placed !== undefined && 'wrap' in placed && placed.wrap !== undefined, 'the wall backend places a request with a wrap');
  const wrapped = placed.wrap({ cmd, args });
  const ran = spawnSync(wrapped.cmd, wrapped.args, { cwd: dirs.work, encoding: 'utf8' });
  return { status: ran.status, out: ran.stdout, said: ran.stderr };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a walled session on real processes', () => {
  test('it reads a read-only mount and writes its own folder', (t) => {
    const dirs = planted(t);
    const ran = walled(dirs, `cat ${dirs.ro}/planted.txt && echo ok > ${dirs.work}/made.txt`);
    assert.equal(ran.status, 0, ran.said);
    assert.equal(ran.out, 'planted');
    assert.equal(fs.readFileSync(path.join(dirs.work, 'made.txt'), 'utf8'), 'ok\n');
  });

  test('its shell and a child it starts are refused a write into a read-only mount', (t) => {
    const dirs = planted(t);
    const shell = walled(dirs, `echo x > ${dirs.ro}/shell.txt`);
    const child = walled(dirs, `sh -c 'echo x > ${dirs.ro}/child.txt'`);
    const rewrite = walled(dirs, `echo x > ${dirs.ro}/planted.txt`);
    assert.notEqual(shell.status, 0);
    assert.notEqual(child.status, 0);
    assert.notEqual(rewrite.status, 0);
    assert.deepEqual(fs.readdirSync(dirs.ro), ['planted.txt']);
    assert.equal(fs.readFileSync(path.join(dirs.ro, 'planted.txt'), 'utf8'), 'planted');
  });

  test('a read-only mount inside its writable folder stays read-only, and the folder around it is written', (t) => {
    const dirs = planted(t);
    const refused = walled(dirs, `sh -c 'echo x > ${dirs.inner}/new.txt'`);
    const written = walled(dirs, `sh -c 'echo x > ${dirs.work}/new.txt'`);
    assert.notEqual(refused.status, 0);
    assert.equal(written.status, 0, written.said);
    assert.equal(fs.existsSync(path.join(dirs.inner, 'new.txt')), false);
    assert.equal(fs.existsSync(path.join(dirs.work, 'new.txt')), true);
  });

  test('a folder of the home is unreadable, and the session refused a folder that holds the home', (t) => {
    const dirs = planted(t);
    const secret = inHome(t, '.ae-wall-secret-');
    fs.writeFileSync(path.join(secret, 'token'), 'secret');
    const ran = walled(dirs, `cat ${secret}/token`);
    assert.notEqual(ran.status, 0);
    assert.equal(ran.out, '');
    const placed = wallBackend({ root: dirs.root }).place({ name: 'wall', brief: '', cwd: os.homedir() });
    assert.ok(placed !== undefined && 'refused' in placed);
  });

  test('a file of the home mounted by the name of a link is read by that name, and refused a write', (t) => {
    const dirs = planted(t);
    const home = inHome(t, '.ae-wall-linked-');
    const [named, kept] = [path.join(home, 'config'), path.join(home, 'kept', 'config')];
    fs.mkdirSync(path.dirname(kept));
    fs.writeFileSync(kept, 'mine');
    fs.symlinkSync(kept, named);
    const given = { ...dirs, linked: named };
    const read = walled(given, `cat ${named}`);
    assert.equal(read.status, 0, read.said);
    assert.equal(read.out, 'mine');
    assert.notEqual(walled(given, `echo x > ${named}`).status, 0);
    assert.equal(fs.readFileSync(kept, 'utf8'), 'mine');
    assert.notEqual(walled(dirs, `cat ${named}`).status, 0, 'unmounted, the home keeps it');
  });

  test.skipIf(process.platform !== 'linux')('it can neither list nor signal a process outside its wall', (t) => {
    const dirs = planted(t);
    const outside = spawn('sleep', ['60'], { stdio: 'ignore' });
    t.onTestFinished(() => void outside.kill('SIGKILL'));
    const pid = outside.pid;
    assert.ok(pid !== undefined, 'sleep started');
    const listed = walled(dirs, "ls /proc | grep -E '^[0-9]+$'");
    const own = String(process.pid);
    assert.equal(listed.out.split('\n').includes(String(pid)), false);
    assert.equal(listed.out.split('\n').includes(own), false);
    const signalled = walled(dirs, `kill -0 ${pid}`);
    assert.notEqual(signalled.status, 0);
    assert.doesNotThrow(() => process.kill(pid, 0));
  });

  test('a child shaped as a harness runs: it writes its config folder and its worktree and reads a PATH entry linked into the system', (t) => {
    const dirs = planted(t);
    const config = inHome(t, '.ae-wall-config-');
    const link = path.join(dirs.root, 'linked-bin');
    fs.symlinkSync(path.dirname(fs.realpathSync('/bin/sh')), link);
    vi.stubEnv('PATH', `${link}${path.delimiter}${process.env.PATH ?? ''}`);
    t.onTestFinished(() => void vi.unstubAllEnvs());
    const script = [
      `fs.writeFileSync(${JSON.stringify(path.join(config, 'settings.json'))}, '{}')`,
      `fs.writeFileSync(${JSON.stringify(path.join(dirs.work, 'out.txt'))}, 'done')`,
      `if (!fs.readdirSync(${JSON.stringify(link)}).includes('sh')) throw new Error('the linked PATH entry is empty')`,
    ].join(';');
    const ran = walled(dirs, '', [config], process.execPath, ['-e', `const fs = require('node:fs'); ${script}`]);
    assert.equal(ran.status, 0, ran.said);
    assert.equal(fs.readFileSync(path.join(config, 'settings.json'), 'utf8'), '{}');
    assert.equal(fs.readFileSync(path.join(dirs.work, 'out.txt'), 'utf8'), 'done');
  });
});

/** A token endpoint that takes each refresh token once, as a provider that rotates them does, writing down those it was shown. */
const rotating = async (t: TestContext) => {
  const asked: string[] = [];
  const server = http.createServer((request, response) => {
    let text = '';
    request.on('data', (d) => (text += String(d)));
    request.on('end', () => {
      const shown = new URLSearchParams(text).get('refresh_token') ?? '';
      const spent = asked.includes(shown);
      asked.push(shown);
      const n = asked.length + 1;
      const body = spent
        ? { error: 'invalid_grant' }
        : { access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: DUE_SECONDS };
      response.writeHead(spent ? 400 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.onTestFinished(() => new Promise<void>((resolve) => void server.close(() => resolve())));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/token`, asked };
};

/** A token's life inside the margin it is refreshed in, and far from lapsed: due as soon as it is granted. */
const DUE_SECONDS = 240;

const HELPER = path.join(import.meta.dirname, '..', 'bin', 'ae-mcp-headers.ts');
const GITHUB: RemoteMcpServer = { type: 'http', url: 'https://github.example/mcp', oauth: { clientId: 'cid' } };
const OTHER: RemoteMcpServer = { type: 'http', url: 'https://other.example/mcp', oauth: { clientId: 'cid' } };

/** One walled session that stays open: each command told is run in it, and answered with its exit and what it printed. */
const running = (t: TestContext, request: SpawnRequest, root: string) => {
  const placed = wallBackend({ root }).place(request, []);
  assert.ok(placed !== undefined && 'wrap' in placed && placed.wrap !== undefined, 'the wall backend places a request with a wrap');
  const loop = 'while IFS= read -r line; do sh -c "$line" 2>/dev/null </dev/null; s=$?; echo; echo "exit $s"; done';
  const { cmd, args } = placed.wrap({ cmd: 'sh', args: ['-c', loop] });
  const child = spawn(cmd, args, { cwd: request.cwd, stdio: ['pipe', 'pipe', 'inherit'] });
  t.onTestFinished(() => void child.kill('SIGKILL'));
  const said = readline.createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return async (command: string) => {
    child.stdin.write(`${command}\n`);
    const out: string[] = [];
    for (;;) {
      const { value, done } = await said.next();
      assert.ok(done !== true, 'the walled session is still running');
      if (value.startsWith('exit ')) return { status: Number(value.slice(5)), out: out.join('\n').trim() };
      out.push(value);
    }
  };
};

/** A walled session of a task on `github` alone, its token due a refresh, beside the held token of a server the task does not name. */
const signedIn = async (t: TestContext) => {
  const dirs = planted(t);
  const provider = await rotating(t);
  const from = { tokenEndpoint: provider.url, clientId: 'cid' };
  const grant = { refreshToken: 'refresh-1', expiresInSeconds: 3600, refreshExpiresInSeconds: null };
  holdToken(dirs.root, 'other', OTHER, { ...grant, accessToken: 'other-access' }, from);
  holdToken(dirs.root, 'github', GITHUB, { ...grant, accessToken: 'access-1' }, from);
  const mcpTokenFiles = await tokensGiven(dirs.root, { github: GITHUB });
  assert.ok(mcpTokenFiles?.github !== undefined, 'the session is handed its server’s token file');
  holdToken(dirs.root, 'github', GITHUB, { ...grant, accessToken: 'access-1', expiresInSeconds: DUE_SECONDS }, from);
  const tell = running(t, { name: 'wall', brief: '', cwd: dirs.work, config: { mcp: { github: GITHUB } }, mcpTokenFiles }, dirs.root);
  const handed = mcpTokenFiles.github;
  const header = async () => JSON.parse((await tell(`'${process.execPath}' '${HELPER}' '${handed}'`)).out) as unknown;
  return { root: dirs.root, provider, tell, header, handed, record: tokenFileOf(dirs.root, 'github', GITHUB) };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a walled session and the sign-in of its MCP server, due a refresh', () => {
  test('it spends no refresh token, reads the token the host refreshed while it runs, and the sign-in survives', async (t) => {
    const { provider, header, record } = await signedIn(t);
    assert.deepEqual(await header(), { Authorization: 'Bearer access-1' });
    assert.deepEqual(provider.asked, [], 'the session asked the provider nothing');
    assert.equal(await heldToken(record), 'access-2');
    assert.deepEqual(await header(), { Authorization: 'Bearer access-2' }, 'the running session reads the new token');
    assert.deepEqual(provider.asked, ['refresh-1']);
    assert.equal(await heldToken(record), 'access-3', 'the host refreshes again, with the refresh token it was given last');
    assert.deepEqual(await header(), { Authorization: 'Bearer access-3' });
    assert.deepEqual(provider.asked, ['refresh-1', 'refresh-2'], 'each refresh token was shown once');
    assert.equal(fs.existsSync(record), true, 'the sign-in is still held');
  });

  test('it reaches its own access token alone: no refresh token, no other server’s token, and no write', async (t) => {
    const { root, tell, handed, record } = await signedIn(t);
    assert.equal((await tell(`cat '${handed}'`)).status, 0);
    const kept = [record, tokenFileOf(root, 'other', OTHER), handedFileOf(tokenFileOf(root, 'other', OTHER))];
    for (const file of kept) {
      assert.equal(fs.existsSync(file), true);
      const read = await tell(`cat '${file}'`);
      assert.notEqual(read.status, 0, file);
      assert.equal(read.out, '');
    }
    const folder = path.dirname(handed);
    assert.notEqual((await tell(`echo x > '${folder}/token.json.lock'`)).status, 0);
    assert.notEqual((await tell(`echo x > '${handed}'`)).status, 0);
    assert.deepEqual(fs.readdirSync(folder), [path.basename(handed)]);
    assert.equal((await tell(`grep -r refresh-1 '${folder}'`)).status, 1, 'the refresh token is in no file it was granted');
  });
});
