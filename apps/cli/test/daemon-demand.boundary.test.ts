/**
 * The daemon started on demand, for real: on a scratch store no service serves, `nemia get runs` finds no daemon, starts one through the
 * in-process `nemia daemon` (`ensureDaemon`, which spawns the checkout's api in a session of its own), reads
 * the store from it, and the test
 * stops the daemon it started — by the pid in the store's lease, checked first to be a process of that store.
 *
 * Nothing here can reach the person's store or service: the store and the home are scratch folders, so no login service names the store
 * (`ensureDaemon` starts a unit only where its `WF_ROOT` is the store) and the daemon's engine is the store's own. The daemon a start
 * spawns is given the service's environment alone (`daemonEnv`), so it listens on the daemon's port, 8787, whatever `PORT` says: where
 * another process holds that port — the person's own daemon — the test is skipped, saying so, rather than start one that cannot listen.
 * Run it where the port is free (CI), or in a network namespace of its own: `unshare -rn sh -c 'ip link set lo up && npx vitest run
 * <file>'`.
 *
 * With the start turned off (`NEMIA_DAEMON_START=off`), on a store of its own, the same read is refused, exit 2, naming the command that
 * starts one here (`nemia up`) and the one that installs the service, and never `--local`, which is refused.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { ambient } from './ambient.ts';
import { scratch } from 'test-kit/scratch';

const BIN = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const SCRATCH = scratch('nemia-demand-');
const ROOT = path.join(SCRATCH, 'store');
const HOME = path.join(SCRATCH, 'home');
fs.mkdirSync(ROOT, { recursive: true });
fs.mkdirSync(HOME, { recursive: true });

/** The port a daemon started on demand listens on: the api's default, since the start passes no `PORT`. */
const DAEMON_PORT = 8787;

/** Whether `port` on loopback is free to listen on. */
const free = (port: number) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  }) satisfies Promise<boolean>;

/** The environment of the test's `nemia`: the store and home scratch ones, the start left on, and no collector. */
const ENV: NodeJS.ProcessEnv = (() => {
  const rest = ambient('NEMIA_DAEMON_START', 'AE_ROOT', 'XDG_CONFIG_HOME', 'PORT');
  return { ...rest, WF_ROOT: ROOT, HOME, WF_VERIFY_REST: '1' };
})();

/** `nemia <argv>` on `env`, waited on for its exit: its code, and what it printed on each stream. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv = ENV) {
  const child = spawn(process.execPath, [BIN, ...argv], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  }) satisfies Promise<{ code: number | null; stdout: string; stderr: string }>;
}

/** The store's lease, as the daemon wrote it, or undefined. */
const lease = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'daemon.json'), 'utf8')) as { pid?: unknown; url?: unknown; by?: unknown } as
      | { pid?: unknown; url?: unknown; by?: unknown }
      | undefined;
  } catch {
    return undefined satisfies { pid?: unknown; url?: unknown; by?: unknown } | undefined;
  }
};

/** Whether `pid` is a process that runs on this store: its environment names the scratch store's `WF_ROOT`. */
const ofThisStore = (pid: number) => {
  try {
    return fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(`WF_ROOT=${ROOT}`);
  } catch {
    return false;
  }
};

/** Whether `pid` is still a process. */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Stops the daemon this test started, if it did, and waits for it to be gone, a beat at a time. */
async function stopStarted() {
  const pid = lease()?.pid;
  if (typeof pid !== 'number' || !ofThisStore(pid)) return;
  process.kill(pid, 'SIGTERM');
  while (alive(pid)) await new Promise((resolve) => setTimeout(resolve, 50));
}

afterAll(async () => {
  await stopStarted();
  fs.rmSync(SCRATCH, { recursive: true, force: true });
});

const skip =
  process.platform !== 'linux'
    ? 'the started daemon is told from another process by /proc, which only Linux has'
    : !(await free(DAEMON_PORT))
      ? `127.0.0.1:${DAEMON_PORT} is held by another process (a daemon of the person's own store?): a daemon started here could not listen`
      : false;

test.skipIf(skip)(
  'nemia get runs on a store no daemon serves starts one through nemia daemon, reads from it, and the test stops it',
  async () => {
    assert.equal(lease(), undefined);
    const { code, stderr } = await nemia(['get', 'runs']);
    assert.equal(code, 0, stderr);
    const held = lease();
    assert.equal(held?.by, 'api');
    assert.equal(held?.url, `http://127.0.0.1:${DAEMON_PORT}`);
    assert.equal(typeof held?.pid, 'number');
    assert.notEqual(held?.pid, process.pid);
    assert.ok(ofThisStore(held?.pid as number), `pid ${String(held?.pid)} is not a process of ${ROOT}`);
    assert.ok(stderr.includes(`kill ${String(held?.pid)}`), stderr);
    const credential = path.join(ROOT, 'credential');
    assert.equal(fs.statSync(credential).mode & 0o777, 0o600, "the daemon's start put the person's credential in place, read by ls");
    const log = await nemia(['daemon', 'log']);
    assert.equal(log.code, 0, log.stderr);
    assert.ok(log.stdout.includes(`http://127.0.0.1:${DAEMON_PORT}`), `the daemon's lines say where it listens: ${log.stdout}`);
    assert.ok(log.stderr.includes(path.join(ROOT, 'daemon.log')), log.stderr);
    await stopStarted();
    assert.equal(alive(held?.pid as number), false);
  },
);

test('REFUSED: with NEMIA_DAEMON_START=off no daemon is started: exit 2, naming `nemia up` and `nemia service install`, never --local', async () => {
  const root = path.join(SCRATCH, 'off');
  fs.mkdirSync(root, { recursive: true });
  const { code, stdout, stderr } = await nemia(['get', 'runs'], { ...ENV, WF_ROOT: root, NEMIA_DAEMON_START: 'off' });
  assert.equal(code, 2, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, /`nemia up`/);
  assert.match(stderr, /`nemia service install`/);
  assert.doesNotMatch(stderr, /--local/);
  assert.equal(fs.existsSync(path.join(root, 'daemon.json')), false, 'no daemon was started');
});
