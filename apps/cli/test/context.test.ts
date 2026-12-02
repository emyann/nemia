/**
 * Which daemon `nemia` asks, kubectl's way: the client's config file (`${XDG_CONFIG_HOME:-~/.config}/nemia/config.yaml`), written by
 * `nemia config set-context` and `use-context` with mode 0600, the token read from a file and never from the command line, and printed
 * by no verb; `NEMIA_CONTEXT` names one for a single command, and a name the file does not hold is refused, exit 2, naming `nemia config
 * get-contexts`. Under a remote context a moved read asks that daemon with the context's token, and nothing reads this machine's store
 * or starts a daemon: the client's own store root is never made. The laws of `contextOf` are its contract's (`context.contract.ts`).
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scratch } from 'test-kit/scratch';
import { ambient } from './ambient.ts';
import { servedStore, type Said } from './served.ts';
import { factoryText } from 'agent-orchestrator/testing';
import { chosenOf, configFileOf, configWritten, contextOf } from '../src/context.ts';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');

/** A laptop of its own: a config folder, a home, and a store root never made, so whatever reads or starts on it is seen. */
function aLaptop(prefix: string) {
  const folder = scratch(`${prefix}laptop-`);
  const root = path.join(folder, 'store');
  const env = {
    ...ambient(),
    HOME: path.join(folder, 'home'),
    XDG_CONFIG_HOME: path.join(folder, 'config'),
    WF_ROOT: root,
    AE_ROOT: path.join(folder, 'engine'),
  };
  return { env, root, folder } satisfies { env: NodeJS.ProcessEnv; root: string; folder: string };
}

/** `nemia <argv>` on `env`, waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, [CLI, ...argv], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** A port nothing listens on: taken and given back. */
const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address !== null ? address.port : 0));
    });
  }) satisfies Promise<number>;

/** A token file under `folder`, holding `token` and a line break, as a person's editor or `nemia token add | tail` leaves it. */
const tokenFile = (folder: string, token: string) => {
  const file = path.join(folder, 'token');
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return file;
};

test('`contextOf`: none named is this machine, `local` too, the variable wins over the file, and an unheld name is refused', () => {
  const vps = { name: 'vps', server: 'http://vps:7777', token: 't1' };
  const config = { contexts: [vps], current: 'vps' };
  assert.deepEqual(contextOf({ contexts: [vps], current: undefined }, undefined), { kind: 'local' });
  assert.deepEqual(contextOf(config, undefined), { kind: 'remote', ...vps });
  assert.deepEqual(contextOf(config, 'local'), { kind: 'local' });
  assert.deepEqual(contextOf(config, ''), { kind: 'remote', ...vps });
  assert.deepEqual(contextOf(config, 'gone'), { kind: 'refused', name: 'gone' });
});

test('`chosenOf`: the file read, and NEMIA_CONTEXT trimmed over it, blank being none', () => {
  const { env } = aLaptop('nemia-context-chosen-');
  configWritten({ contexts: [{ name: 'vps', server: 'http://vps:7777', token: 't1' }], current: undefined }, env);
  assert.equal(chosenOf(env).kind, 'local');
  assert.equal(chosenOf({ ...env, NEMIA_CONTEXT: ' vps\n' }).kind, 'remote');
  assert.equal(chosenOf({ ...env, NEMIA_CONTEXT: '  ' }).kind, 'local');
});

test('set-context and use-context write the config file 0600, the token read from its file and printed by no verb', async () => {
  const { env, folder } = aLaptop('nemia-context-file-');
  const token = 'person-token-never-printed';
  const set = await nemia(
    ['config', 'set-context', 'vps', '--server', 'http://127.0.0.1:1', '--token-file', tokenFile(folder, token)],
    env,
  );
  assert.equal(set.code, 0, set.err);
  const used = await nemia(['config', 'use-context', 'vps'], env);
  assert.equal(used.code, 0, used.err);
  const file = configFileOf(env);
  assert.equal(file, path.join(folder, 'config', 'nemia', 'config.yaml'));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.ok(fs.readFileSync(file, 'utf8').includes(token), 'the file keeps the token');
  const current = await nemia(['config', 'current-context'], env);
  assert.equal(current.code, 0, current.err);
  assert.equal(current.out.trim(), 'vps');
  const listed = await nemia(['config', 'get-contexts'], env);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /vps/);
  for (const said of [set, used, current, listed]) assert.ok(!`${said.out}${said.err}`.includes(token), 'no verb prints the token');
  const local = await nemia(['config', 'use-context', 'local'], env);
  assert.equal(local.code, 0, local.err);
  assert.equal((await nemia(['config', 'current-context'], env)).out.trim(), 'local');
});

test('set-context refuses a token on the command line, and use-context a name the file does not hold, exit 2', async () => {
  const { env } = aLaptop('nemia-context-argv-');
  const argv = await nemia(['config', 'set-context', 'vps', '--server', 'http://127.0.0.1:1', '--token', 'secret'], env);
  assert.equal(argv.code, 2, argv.err);
  assert.match(argv.err, /--token-file/);
  assert.equal(fs.existsSync(configFileOf(env)), false, 'nothing written');
  const unheld = await nemia(['config', 'use-context', 'gone'], env);
  assert.equal(unheld.code, 2, unheld.err);
  assert.match(unheld.err, /nemia config get-contexts/);
});

test('NEMIA_CONTEXT naming a context the file does not hold refuses the command, exit 2, naming `nemia config get-contexts`', async () => {
  const { env, root } = aLaptop('nemia-context-gone-');
  const said = await nemia(['get', 'runs'], { ...env, NEMIA_CONTEXT: 'gone' });
  assert.equal(said.code, 2, said.err);
  assert.match(said.err, /nemia config get-contexts/);
  assert.equal(fs.existsSync(root), false, 'no store read or made on this machine');
});

test('under a remote context `nemia get runs` asks that daemon with its token, reading no store here and starting no daemon', async (t) => {
  const vps = await servedStore('nemia-context-vps-', () => {}, { WF_EXPOSED: '1' });
  t.onTestFinished(vps.stop);
  const minted = await nemia(['token', 'add', 'laptop'], vps.env);
  assert.equal(minted.code, 0, minted.err);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1];
  assert.ok(token, minted.out);
  const { url } = vps;
  const { env, root, folder } = aLaptop('nemia-context-remote-');
  const set = await nemia(['config', 'set-context', 'vps', '--server', url, '--token-file', tokenFile(folder, token)], env);
  assert.equal(set.code, 0, set.err);
  assert.equal((await nemia(['config', 'use-context', 'vps'], env)).code, 0);
  const listed = await nemia(['get', 'runs'], env);
  assert.equal(listed.code, 0, listed.err);
  assert.equal(fs.existsSync(root), false, 'no store read or made on this machine');
  const once = await nemia(['get', 'cards'], { ...env, NEMIA_CONTEXT: 'vps' });
  assert.equal(once.code, 0, once.err);
  const wrong = await nemia(['config', 'set-context', 'bad', '--server', url, '--token-file', tokenFile(folder, 'not-minted')], env);
  assert.equal(wrong.code, 0, wrong.err);
  const refused = await nemia(['get', 'runs'], { ...env, NEMIA_CONTEXT: 'bad' });
  assert.equal(refused.code, 2, `a token the daemon never minted is its 401, exit 2: ${refused.err}`);
  assert.equal(fs.existsSync(root), false, 'no daemon started here');
});

/** A git repository of one commit in a scratch folder of its own, made with git itself, and its `file://` URL. */
function anOrigin() {
  const dir = path.join(scratch('nemia-context-origin-'), 'o', 'r');
  fs.mkdirSync(dir, { recursive: true });
  const git = (...args: string[]) => {
    const done = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(done.status, 0, done.stderr);
  };
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  git('add', 'a.txt');
  git('commit', '-qm', 'one');
  return { dir, url: pathToFileURL(dir).href } satisfies { dir: string; url: string };
}

test('under a remote context `nemia factory add --volume <url>:rw` files the factory on the server, cloned there; a URL with a password is refused, exit 2, nothing filed', async (t) => {
  const vps = await servedStore('nemia-context-clone-', () => {}, { WF_EXPOSED: '1' });
  t.onTestFinished(vps.stop);
  const minted = await nemia(['token', 'add', 'laptop'], vps.env);
  assert.equal(minted.code, 0, minted.err);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1];
  assert.ok(token, minted.out);
  const { env, root, folder } = aLaptop('nemia-context-clone-');
  assert.equal((await nemia(['config', 'set-context', 'vps', '--server', vps.url, '--token-file', tokenFile(folder, token)], env)).code, 0);
  assert.equal((await nemia(['config', 'use-context', 'vps'], env)).code, 0);
  const { dir, url } = anOrigin();
  const added = await nemia(['factory', 'add', 'mill', '--volume', `${url}:rw`, '--no-trust'], env);
  assert.equal(added.code, 0, added.err);
  const into = path.join(vps.root, 'clones', 'localhost', ...dir.split(path.sep).filter(Boolean));
  const mill = JSON.parse(factoryText(vps.root, 'mill') ?? '{}');
  assert.deepEqual(mill.volumes, [{ path: into, readOnly: false, origin: url, name: 'r' }]);
  assert.ok(fs.existsSync(path.join(into, '.git')), 'the clone is made on the server');
  const secret = await nemia(['factory', 'add', 'secret', '--volume', 'https://u:p@host/o/r:rw', '--no-trust'], env);
  assert.equal(secret.code, 2, secret.err);
  assert.equal(factoryText(vps.root, 'secret') !== undefined, false, 'nothing filed');
  assert.equal(fs.existsSync(root), false, 'no store read or made on this machine');
});

describe('`nemia factory add --template` is refused naming `nemia factory apply`, exit 2, under a remote context and on this machine alike', () => {
  let env!: NodeJS.ProcessEnv;
  let root!: string;
  let folder!: string;
  let server!: string;
  let set!: Said;
  beforeAll(async () => {
    ({ env, root, folder } = aLaptop('nemia-context-add-template-'));
    server = `http://127.0.0.1:${await freePort()}`;
    set = await nemia(['config', 'set-context', 'vps', '--server', server, '--token-file', tokenFile(folder, 'tok')], env);
    assert.equal(set.code, 0, set.err);
  });
  const typed = ['factory', 'add', 'mill', '--template', 'mill', '--volume', 'https://github.com/o/r:rw'];
  test('under the remote context, before its server is asked', async () => {
    const said = await nemia(typed, { ...env, NEMIA_CONTEXT: 'vps' });
    assert.equal(said.code, 2, said.err);
    assert.match(said.err, /nemia factory apply <name> --template/);
    assert.equal(fs.existsSync(root), false, 'no store read or made on this machine');
  });
  test('on this machine', async () => {
    const said = await nemia(typed, env);
    assert.equal(said.code, 2, said.err);
    assert.match(said.err, /nemia factory apply <name> --template/);
    assert.equal(factoryText(root, 'mill') !== undefined, false, 'nothing filed');
  });
});

test('under a remote context that takes no connection, a read is refused naming the context and `nemia config get-contexts`', async () => {
  const { env, root, folder } = aLaptop('nemia-context-down-');
  const server = `http://127.0.0.1:${await freePort()}`;
  const set = await nemia(['config', 'set-context', 'vps', '--server', server, '--token-file', tokenFile(folder, 'tok')], env);
  assert.equal(set.code, 0, set.err);
  const said = await nemia(['get', 'runs'], { ...env, NEMIA_CONTEXT: 'vps' });
  assert.equal(said.code, 2, said.err);
  assert.match(said.err, /nemia config get-contexts/);
  assert.match(said.err, /vps/);
  assert.equal(fs.existsSync(root), false, 'no daemon started here');
});

test("on the store's own machine, the person's `nemia` presents the store's credential with nothing typed and reaches a store verb", async (t) => {
  const server = await servedStore('nemia-context-seat-', () => {});
  t.onTestFinished(server.stop);
  const env = { ...server.env, XDG_CONFIG_HOME: scratch('nemia-context-seat-config-') };
  const added = await nemia(['inbox', 'add', 'a card from this machine'], env);
  assert.equal(added.code, 0, `the credential is presented, no token typed: ${added.err}`);
  const minted = await nemia(['token', 'add', 'laptop'], env);
  assert.equal(minted.code, 0, `a person-only verb takes the credential as the person: ${minted.err}`);
  const listed = await nemia(['token', 'ls'], env);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /\blocal\b/, 'the credential is the person-held token named local');
  assert.match(listed.out, /\blaptop\b/);
  const session = await nemia(['get', 'runs'], { ...env, WF_SESSION_TOKEN: 'a-session-token-never-minted' });
  assert.equal(session.code, 2, `WF_SESSION_TOKEN wins over the credential, and one never minted is refused: ${session.err}`);
  const typed = tokenFile(scratch('nemia-context-seat-token-'), 'not-minted');
  const remote = await nemia(['config', 'set-context', 'vps', '--server', server.url, '--token-file', typed], env);
  assert.equal(remote.code, 0, remote.err);
  const elsewhere = await nemia(['get', 'runs'], { ...env, NEMIA_CONTEXT: 'vps' });
  assert.equal(elsewhere.code, 2, `a remote context presents its own token, never this machine's credential: ${elsewhere.err}`);
  fs.rmSync(path.join(server.root, 'credential'));
  const none = await nemia(['get', 'runs'], env);
  assert.equal(none.code, 2, `with no credential and no token the api refuses the read: ${none.err}`);
});

test("on the store's own machine, a token kept for `local` is presented over the store's credential, and its store verbs still run", async (t) => {
  const server = await servedStore('nemia-context-own-', () => {});
  t.onTestFinished(server.stop);
  const env = { ...server.env, XDG_CONFIG_HOME: scratch('nemia-context-own-config-') };
  const minted = await nemia(['token', 'add', 'here'], env);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1];
  assert.ok(token, minted.out);
  fs.writeFileSync(path.join(server.root, 'credential'), 'a-credential-never-minted\n');
  const asked = await nemia(['get', 'runs'], env);
  assert.equal(asked.code, 2, `a credential the store never minted is refused: ${asked.err}`);
  const set = await nemia(['config', 'set-context', 'local', '--token-file', tokenFile(scratch('nemia-context-own-token-'), token)], env);
  assert.equal(set.code, 0, set.err);
  assert.equal(fs.statSync(configFileOf(env)).mode & 0o777, 0o600);
  assert.doesNotMatch(set.out, new RegExp(token), 'the token is printed by no verb');
  const read = await nemia(['get', 'runs'], env);
  assert.equal(read.code, 0, `the token kept for local is presented, not the credential: ${read.err}`);
  const current = await nemia(['config', 'current-context'], env);
  assert.equal(current.out.trim(), 'local', 'the context stays this machine’s');
  const added = await nemia(['inbox', 'add', 'a card kept here'], env);
  assert.equal(added.code, 0, `a store verb runs in process, never refused as remote: ${added.err}`);
  assert.equal(
    (await nemia(['config', 'set-context', 'local', '--server', server.url, '--token-file', 'x'], env)).code,
    2,
    'local takes no server: it is always this machine',
  );
});

test("`nemia config headers`: NEMIA_TOKEN's header when set, else the context's (named or in use), else the local token, else {}", async () => {
  const { env } = aLaptop('nemia-headers-');
  const header = (token: string) => `${JSON.stringify({ Authorization: `Bearer ${token}` })}\n`;
  const none = await nemia(['config', 'headers'], env);
  assert.equal(none.code, 0, none.err);
  assert.equal(none.out, '{}\n');
  configWritten({ contexts: [], current: undefined, localToken: 'nm_local' }, env);
  assert.equal((await nemia(['config', 'headers'], env)).out, header('nm_local'));
  configWritten(
    {
      contexts: [
        { name: 'vps', server: 'http://vps:7777', token: 'nm_vps' },
        { name: 'box', server: 'http://box:7777', token: 'nm_box' },
      ],
      current: 'vps',
      localToken: 'nm_local',
    },
    env,
  );
  assert.equal((await nemia(['config', 'headers'], env)).out, header('nm_vps'));
  assert.equal((await nemia(['config', 'headers', '--context', 'box'], env)).out, header('nm_box'));
  assert.equal((await nemia(['config', 'headers', '--context', 'local'], env)).out, header('nm_local'));
  assert.equal((await nemia(['config', 'headers'], { ...env, NEMIA_CONTEXT: 'box' })).out, header('nm_box'));
  assert.equal((await nemia(['config', 'headers'], { ...env, NEMIA_TOKEN: 'nm_env' })).out, header('nm_env'));
  assert.equal((await nemia(['config', 'headers', '--context', 'box'], { ...env, NEMIA_TOKEN: 'nm_env' })).out, header('nm_env'));
  const unheld = await nemia(['config', 'headers', '--context', 'gone'], env);
  assert.equal(unheld.code, 2);
  assert.match(unheld.err, /nemia config get-contexts/);
});
