/**
 * What a walled Claude Code session is handed of Claude Code's own sign-ins (`withClaudeHanded`, `claudeSynced`, `claudeHandedOn`): what is
 * written in each copy, taken back and laid on the request. When each copy is refreshed, written or removed is `handedStepOf`'s, proved by
 * `contracts/claude-handed.contract.ts`; that the bundled Claude Code refreshes is `test/claude-handed.boundary.test.ts`'s, and that a wall
 * keeps the rest, `test/wall.boundary.test.ts`'s. How Claude Code is asked is a parameter each test gives.
 */
import { afterEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until } from '../../waits/index.ts';
import { hostBackend } from '../host.ts';
import { readHanded } from '../mcp-handed.ts';
import type { RemoteMcpServer, SpawnRequest } from '../seam.ts';
import { claudeCodeOps } from './code.ts';
import { claudeHandedOn, claudeSynced, claudeWatch, withClaudeHanded, type ClaudeAsks } from './handed.ts';
import { mcpKeyOf } from './store.ts';

afterEach(() => void vi.unstubAllEnvs());

/** When a planted sign-in lapses: in 2100, or already, and so due a refresh. */
const [FRESH, LAPSED] = [4_102_444_800_000, 1];
const A: RemoteMcpServer = { type: 'http', url: 'https://a.example/mcp', headers: { team: 'x' } };
const B: RemoteMcpServer = { type: 'http', url: 'https://b.example/mcp' };

type Entry = { accessToken: string; refreshToken?: string; expiresAt: number };
const entry = (accessToken: string, expiresAt = FRESH) => ({ accessToken, refreshToken: 'planted-refresh', expiresAt }) satisfies Entry;

/** An engine's root and Claude Code's credentials file, planted by `plant`; a request of a task that names A; and the asks counted. */
const machine = (asked: Partial<ClaudeAsks> = {}) => {
  const root = scratch('ae-handed-root-');
  const store = scratch('ae-handed-store-');
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', store);
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  const plant = (login: object | undefined, servers: Record<string, Entry> = {}) =>
    fs.writeFileSync(path.join(store, '.credentials.json'), JSON.stringify({ claudeAiOauth: login, mcpOAuth: servers }));
  const never = () => Promise.reject(new Error('Claude Code was asked for a refresh that is not due'));
  const at = { root, asks: { server: asked.server ?? never, login: asked.login ?? never }, renewMs: 5_000 };
  const request: SpawnRequest = { name: 'ae/t/1', brief: 'work', cwd: root, config: { mcp: { a: A } } };
  const login = () => fs.readFileSync(path.join(root, 'claude-login', '.credentials.json'), 'utf8');
  return { root, plant, at, request, login };
};

/** Every file under `folder`, read. */
const everything = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .flatMap((f) => (f.isFile() ? [fs.readFileSync(path.join(f.parentPath, f.name), 'utf8')] : []))
    .join('\n');

describe('withClaudeHanded: a walled session is handed copies of its own sign-ins', () => {
  test('the login and the token of the server it names, with no refresh token, no unknown field and no other server', async () => {
    const { root, plant, at, request, login } = machine();
    const plan = { scopes: ['user:inference'], subscriptionType: 'max', rateLimitTier: 't' };
    const { refreshToken, ...held } = entry('login-1');
    plant({ ...held, refreshToken, ...plan, odd: 'unknown-field' }, { [mcpKeyOf('a', A)]: entry('a-1'), [mcpKeyOf('b', B)]: entry('b-1') });
    const filed = JSON.stringify(request.config);
    const given = await withClaudeHanded(at, request);
    assert.deepEqual(JSON.parse(login()), { claudeAiOauth: { ...held, ...plan } });
    assert.equal(given.credentialsFolder, path.join(root, 'claude-login'));
    assert.deepEqual(Object.keys(given.mcpTokenFiles ?? {}), ['a']);
    assert.equal(readHanded(given.mcpTokenFiles?.a ?? '')?.accessToken, 'a-1');
    for (const word of ['planted-refresh', 'unknown-field', 'b-1']) assert.equal(everything(root).includes(word), false, word);
    assert.equal(given.config?.harnessFolder, path.join(root, 'claude-folder'), 'a task with no folder is given one');
    assert.equal(JSON.stringify(request.config), filed, 'and its filed config is as it was');
    const file = given.mcpTokenFiles?.a ?? '';
    assert.deepEqual([fs.statSync(file).mode & 0o777, fs.statSync(path.dirname(file)).mode & 0o777], [0o600, 0o700]);
  });

  test('a token the runtime holds itself wins, a server with a helper of its own keeps it, and a named folder stays', async () => {
    const { root, plant, at, request } = machine();
    const own = { ...B, headersHelper: 'mine' };
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-1'), [mcpKeyOf('own', own)]: entry('own-1') });
    const mcpTokenFiles = { a: '/held/token.json' };
    const config = { mcp: { a: A, own }, harnessFolder: '/factory/claude' };
    const given = await withClaudeHanded(at, { ...request, config, mcpTokenFiles });
    assert.deepEqual(given.mcpTokenFiles, mcpTokenFiles);
    assert.equal(given.config?.harnessFolder, '/factory/claude');
    assert.equal(fs.existsSync(path.join(root, 'claude-tokens')), false);
  });

  test('a token in the environment signs the session in: no login is handed, and none refreshed', async () => {
    const { root, plant, at, request } = machine();
    plant(entry('login-1', LAPSED));
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'kept');
    await withClaudeHanded(at, request);
    assert.deepEqual(fs.readdirSync(path.join(root, 'claude-login')), []);
  });

  test('where macOS keeps the sign-ins in its Keychain, no copy is made', async () => {
    const { root, at, request } = machine();
    const given = await withClaudeHanded({ ...at, platform: 'darwin' }, request);
    assert.deepEqual([given.credentialsFolder, given.mcpTokenFiles], [undefined, undefined]);
    assert.deepEqual(fs.readdirSync(root), ['claude-folder']);
  });
});

/** The engine's own config folder for a test, holding `trusts` by folder; how it is written again; and what `file` trusts. */
const engineTrusting = (trusts: Record<string, boolean>) => {
  const engine = scratch('ae-handed-engine-');
  vi.stubEnv('CLAUDE_CONFIG_DIR', engine);
  const trust = (given: Record<string, boolean>) => {
    const projects = Object.fromEntries(
      Object.entries(given).map(([dir, yes]) => [dir, { hasTrustDialogAccepted: yes, odd: 'kept-there' }]),
    );
    fs.writeFileSync(path.join(engine, '.claude.json'), JSON.stringify({ projects }));
  };
  trust(trusts);
  const projectsOf = (folder: string) =>
    (JSON.parse(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8')) as { projects: Record<string, object> }).projects;
  return { engine, trust, projectsOf };
};

const TRUSTED = { hasTrustDialogAccepted: true };

describe('the config folder of a walled session is made ready on the host, where the engine’s own can be read', () => {
  test('the runtime’s own trusts what the engine’s file trusts at each hand-out, and no more once it is taken back', async () => {
    const { root, at, request } = machine();
    const { trust, projectsOf } = engineTrusting({ '/srv/a': true, '/srv/b': true, '/srv/no': false });
    const folder = path.join(root, 'claude-folder');
    const kept = await withClaudeHanded(at, request);
    assert.deepEqual(projectsOf(folder), { '/srv/a': TRUSTED, '/srv/b': TRUSTED });
    const sessions = { userID: 'u', projects: { '/srv/a': { ...TRUSTED, lastCost: 1 }, '/srv/b': TRUSTED, '/srv/planted': TRUSTED } };
    fs.writeFileSync(path.join(folder, '.claude.json'), JSON.stringify(sessions));
    trust({ '/srv/a': true });
    await withClaudeHanded(at, request);
    assert.deepEqual(projectsOf(folder), { '/srv/a': { ...TRUSTED, lastCost: 1 } });
    assert.match(fs.readFileSync(path.join(folder, '.claude.json'), 'utf8'), /"userID": "u"/);
    trust({ '/srv/b': true });
    await withClaudeHanded(at, { ...request, config: kept.config });
    assert.deepEqual(projectsOf(folder), { '/srv/b': TRUSTED }, 'a request kept as it was handed, taken up, names the folder itself');
  });

  test('a link a session left in place of its file is replaced, and what it names is neither read nor written', async () => {
    const { root, at, request } = machine();
    const { projectsOf } = engineTrusting({ '/srv/a': true });
    const outside = path.join(scratch('ae-handed-outside-'), 'secret.json');
    fs.writeFileSync(outside, '{"secret":"s"}');
    const file = path.join(root, 'claude-folder', '.claude.json');
    fs.mkdirSync(path.dirname(file));
    fs.symlinkSync(outside, file);
    await withClaudeHanded(at, request);
    assert.equal(fs.readFileSync(outside, 'utf8'), '{"secret":"s"}');
    assert.deepEqual(projectsOf(path.dirname(file)), { '/srv/a': TRUSTED });
    assert.equal(fs.readFileSync(file, 'utf8').includes('secret'), false);
  });

  test('a folder the task names is given the trust too, and keeps what it holds of its own', async () => {
    const { at, request } = machine();
    const { projectsOf } = engineTrusting({ '/srv/a': true });
    const harnessFolder = scratch('ae-handed-factory-');
    fs.writeFileSync(path.join(harnessFolder, '.claude.json'), JSON.stringify({ projects: { '/srv/own': TRUSTED } }));
    await withClaudeHanded(at, { ...request, config: { harnessFolder } });
    assert.deepEqual(projectsOf(harnessFolder), { '/srv/own': TRUSTED, '/srv/a': TRUSTED });
  });

  test('each session runs under a folder of its own, in its run’s, where Claude Code keeps no credentials file too', async () => {
    const { root, at, request } = machine();
    const long = { ...request, restartPolicy: 'Always' as const };
    for (const platform of ['linux', 'darwin'] as const) {
      const [job, held] = [await withClaudeHanded({ ...at, platform }, request), await withClaudeHanded({ ...at, platform }, long)];
      assert.equal(job.sessionFolder, path.join(root, 'runs', 'claude', 'ae_t_1.own', 'claude'), platform);
      assert.equal(held.sessionFolder, path.join(root, 'runs', 'attached', 'ae_t_1.own', 'claude'), platform);
      assert.equal(job.config?.harnessFolder, path.join(root, 'claude-folder'), platform);
    }
  });

  test('a session taken up is given its folder again, and never the one its kept request names', async () => {
    const { root, at, request } = machine();
    const host = hostBackend();
    const walled = { ...host, declared: { ...host.declared, walls: true } };
    const given = await claudeHandedOn(walled, at)({ ...request, sessionFolder: '/old' });
    assert.equal(given.sessionFolder, path.join(root, 'runs', 'claude', 'ae_t_1.own', 'claude'));
  });

  for (const from of ['env', 'secretEnv'] as const) {
    test(`a task whose ${from} names its config folder keeps it: no other is laid beside it, and no login handed`, async () => {
      const { root, plant, at, request } = machine();
      plant(entry('login-1'), { [mcpKeyOf('a', A)]: entry('a-1') });
      const config = { ...request.config, [from]: { CLAUDE_CONFIG_DIR: '/x' } };
      const given = await withClaudeHanded(at, { ...request, config });
      assert.deepEqual([given.config, given.credentialsFolder, given.sessionFolder], [config, undefined, undefined]);
      assert.equal(readHanded(given.mcpTokenFiles?.a ?? '')?.accessToken, 'a-1', 'its server’s token is handed as to any');
      assert.deepEqual(fs.readdirSync(root), ['claude-tokens']);
    });
  }

  test('a task whose env names where it signs in from is handed no login, under the runtime’s folder', async () => {
    const { root, at, request } = machine();
    const given = await withClaudeHanded(at, { ...request, config: { env: { CLAUDE_SECURESTORAGE_CONFIG_DIR: '/x' } } });
    assert.deepEqual([given.credentialsFolder, given.config?.harnessFolder], [undefined, path.join(root, 'claude-folder')]);
  });
});

describe('a copy that cannot be written refuses the spawn alone', () => {
  test('a file where the login’s folder goes is a RunnerError that vouches nothing started', async () => {
    const { root, request } = machine();
    fs.writeFileSync(path.join(root, 'claude-login'), 'in the way');
    const host = hostBackend();
    const backend = { ...host, declared: { ...host.declared, walls: true } };
    const failed = await Effect.runPromise(Effect.flip(claudeCodeOps({ root, backend }).spawn(request)));
    assert.deepEqual([failed._tag, failed.verb, failed.refused], ['RunnerError', 'spawn', true]);
  });
});

describe('a sign-in due a refresh is refreshed by Claude Code, and the copy follows the file', () => {
  test('two spawns at once ask once, the copy is marked meanwhile, and both read the new token', async () => {
    const marks: unknown[] = [];
    const asked: string[] = [];
    const m = machine({
      server: async (at, name) => {
        asked.push(name);
        const file = path.join(at.root, 'claude-tokens', mcpKeyOf('a', A).replace('|', '-'), 'token.json');
        marks.push(readHanded(file)?.refreshingUntil);
        claudeSynced(at.root);
        marks.push(readHanded(file)?.refreshingUntil);
        m.plant(undefined, { [mcpKeyOf('a', A)]: entry('a-2') });
      },
    });
    m.plant(undefined, { [mcpKeyOf('a', A)]: entry('a-1', LAPSED) });
    const given = await Promise.all([withClaudeHanded(m.at, m.request), withClaudeHanded(m.at, m.request)]);
    assert.deepEqual(asked, ['a']);
    assert.equal(typeof marks[0], 'number');
    assert.equal(marks[1], marks[0], 'a sync meanwhile leaves the mark');
    for (const g of given) assert.equal(readHanded(g.mcpTokenFiles?.a ?? '')?.accessToken, 'a-2');
    assert.equal(readHanded(given[0].mcpTokenFiles?.a ?? '')?.refreshingUntil, undefined);
  });

  test('one that fails, and one that never answers, leave the copy as the file says, with no mark', async () => {
    const hangs = () => new Promise<never>(() => {});
    for (const server of [() => Promise.reject(new Error('down')), hangs]) {
      const m = machine({ server });
      m.plant(undefined, { [mcpKeyOf('a', A)]: entry('a-1', LAPSED) });
      const given = await withClaudeHanded({ ...m.at, renewMs: 20 }, m.request);
      const read = readHanded(given.mcpTokenFiles?.a ?? '');
      assert.deepEqual([read?.accessToken, read?.refreshingUntil], ['a-1', undefined]);
    }
  });

  test('a login due is asked for, and copied as it was refreshed', async () => {
    const m = machine({ login: async () => m.plant(entry('login-2')) });
    m.plant(entry('login-1', LAPSED));
    await withClaudeHanded(m.at, m.request);
    assert.match(m.login(), /login-2/);
  });
});

describe('claudeSynced: each copy ever handed follows the file', () => {
  test('a new sign-in is copied, a signed-out one is taken back, and its folder stays for the sessions bound to it', async () => {
    const { root, plant, at, request } = machine();
    plant(entry('login-1'), { [mcpKeyOf('a', A)]: entry('a-1') });
    const file = (await withClaudeHanded(at, request)).mcpTokenFiles?.a ?? '';
    plant(undefined);
    claudeSynced(root);
    assert.deepEqual([fs.readdirSync(path.dirname(file)), fs.readdirSync(path.join(root, 'claude-login'))], [[], []]);
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-2'), [mcpKeyOf('b', B)]: entry('b-1') });
    claudeSynced(root);
    assert.equal(readHanded(file)?.accessToken, 'a-2');
    assert.equal(everything(root).includes('b-1'), false, 'one never handed is not copied');
  });
});

describe('claudeWatch: a file Claude Code replaced by itself reaches the copies with no tick', () => {
  test('it watches from the first copy handed, and no longer than its scope', async (t) => {
    const { root, plant, at, request } = machine();
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-1') });
    const scope = Scope.makeUnsafe();
    const watched = await Effect.runPromise(Scope.provide(claudeWatch(root), scope));
    await Effect.runPromise(watched);
    const file = (await withClaudeHanded(at, request)).mcpTokenFiles?.a ?? '';
    await Effect.runPromise(watched);
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-2') });
    await until(t, () => readHanded(file)?.accessToken === 'a-2', 'the copy to follow the file', { everyMs: 20 });
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });

  test('a watch that failed is started again at the next tick', async (t) => {
    const { root, plant, at, request } = machine();
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-1') });
    const file = (await withClaudeHanded(at, request)).mcpTokenFiles?.a ?? '';
    const watches = vi.spyOn(fs, 'watch');
    t.onTestFinished(() => watches.mockRestore());
    const scope = Scope.makeUnsafe();
    const watched = await Effect.runPromise(Scope.provide(claudeWatch(root), scope));
    await Effect.runPromise(watched);
    const [first] = watches.mock.results;
    assert.ok(first?.type === 'return');
    first.value.emit('error', new Error('the watch was lost'));
    await Effect.runPromise(watched);
    plant(undefined, { [mcpKeyOf('a', A)]: entry('a-2') });
    await until(t, () => readHanded(file)?.accessToken === 'a-2', 'the copy to follow the file', { everyMs: 20 });
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });
});

describe('claudeHandedOn: the copies are for a walled session alone', () => {
  test('an unwalled spawn loses a folder its kept request named, and makes no copy', async () => {
    const { root, plant, at, request } = machine();
    plant(entry('login-1'));
    const given = await claudeHandedOn(hostBackend(), at)({ ...request, credentialsFolder: '/old', sessionFolder: '/old' });
    assert.deepEqual(given, request);
    assert.deepEqual(fs.readdirSync(root), []);
  });
});
