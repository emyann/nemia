/**
 * The look finds what a lost message would have said. A listener killed with its socket file left is a second process, so it is one: a
 * child node process subscribes (`endedOf`) and is killed. The harness is `sh`.
 * The killed listener's test leaves the first task's word out of what the new subscription hears: a worker writes its run file before it
 * wakes a listener, so that word can come late.
 */
import { test } from 'vitest';
import { spawn } from 'node:child_process';
import net from 'node:net';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Stream } from 'effect';
import { Engine } from '../src/index.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from './engine.ts';
import { until, WAITED } from '../src/waits/index.ts';

const sh = (script: string) => ({ name: 'sh', can: [], command: () => ({ cmd: 'sh', args: ['-c', script] }) });

const socketOf = (root: string) => path.join(root, 'wake.sock');

const stateOf = (root: string) => {
  const runs = path.join(root, 'runs', 'sh');
  const file = fs.existsSync(runs) ? fs.readdirSync(runs).find((f) => f.endsWith('.json')) : undefined;
  return file === undefined ? undefined : (JSON.parse(fs.readFileSync(path.join(runs, file), 'utf8')) as { state: string }).state;
};

const reachable = (socket: string) =>
  new Promise<boolean>((resolve) => {
    const probe = net.createConnection(socket);
    probe.on('connect', () => {
      probe.destroy();
      resolve(true);
    });
    probe.on('error', () => resolve(false));
  });

const cwd = () => scratch('ae-look-cwd-');

test('a killed listener loses nothing the look does not find', WAITED, async (t) => {
  const root = scratch('ae-look-');
  const woken = path.resolve('src/harness/detached/woken.ts');
  const child = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { Effect, Stream } from 'effect'; import { endedOf } from ${JSON.stringify(woken)}; await Effect.runPromise(Stream.runDrain(endedOf(${JSON.stringify(root)})));`,
    ],
    { stdio: 'ignore' },
  );
  t.onTestFinished(() => void child.kill('SIGKILL'));
  await until(t, () => fs.existsSync(socketOf(root)), 'the child listens', { everyMs: 20 });
  child.kill('SIGKILL');
  const engine = builtEngine(Engine.layer({ root, harnesses: { sh: sh('exit 0') } }));
  const id = await Effect.runPromise(engine.file({ brief: 'x', cwd: cwd(), harness: 'sh' }));
  await Effect.runPromise(engine.tick());
  await until(t, () => stateOf(root) === 'done', 'the run file says done', { everyMs: 20 });
  assert.deepEqual((await Effect.runPromise(engine.look())).ended, [id]);
  await Effect.runPromise(engine.tick());
  assert.deepEqual((await Effect.runPromise(engine.look())).ended, []);
  assert.ok(fs.existsSync(socketOf(root)), 'the killed listener left its socket file');
  const heard = Effect.runPromise(
    engine.ended().pipe(
      Stream.filter((ended) => ended !== id),
      Stream.take(1),
      Stream.runCollect,
    ),
  );
  await until(t, () => reachable(socketOf(root)), 'a new subscription listens', { everyMs: 20 });
  const second = await Effect.runPromise(engine.file({ brief: 'y', cwd: cwd(), harness: 'sh' }));
  await Effect.runPromise(engine.tick());
  assert.deepEqual(await heard, [second]);
});

test('a look on an engine with no pass, or over a session still at work, names no task', WAITED, async (t) => {
  const root = scratch('ae-look-');
  const go = path.join(root, 'go');
  const engine = builtEngine(Engine.layer({ root, harnesses: { sh: sh(`while [ ! -e '${go}' ]; do sleep 0.05; done`) } }));
  t.onTestFinished(() => fs.writeFileSync(go, ''));
  assert.deepEqual((await Effect.runPromise(engine.look())).ended, []);
  await Effect.runPromise(engine.file({ brief: 'x', cwd: cwd(), harness: 'sh' }));
  await Effect.runPromise(engine.tick());
  assert.deepEqual((await Effect.runPromise(engine.look())).ended, []);
});
