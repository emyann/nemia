/**
 * A session's end reaches the engine on its own socket, from a real worker child, before any pass takes it: the run file already
 * says the session ended when the message arrives, and the stream opens and closes its socket with it. The harness is `sh`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit, Stream } from 'effect';
import { Engine } from '../src/index.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from './engine.ts';
import { until, WAITED, type Waiter } from '../src/waits/index.ts';

const sh = (script: string) => ({ name: 'sh', can: [], command: () => ({ cmd: 'sh', args: ['-c', script] }) });

const socketOf = (root: string) => path.join(root, 'wake.sock');

/** The state each run file of the store says, as the worker wrote it. */
const statesOf = (root: string) => {
  const runs = path.join(root, 'runs', 'sh');
  return fs.existsSync(runs)
    ? fs
        .readdirSync(runs)
        .filter((f) => f.endsWith('.json'))
        .map((f) => (JSON.parse(fs.readFileSync(path.join(runs, f), 'utf8')) as { state: string }).state)
    : [];
};

const listening = (t: Waiter, root: string) => until(t, () => fs.existsSync(socketOf(root)), 'the stream listens', { everyMs: 20 });

test("a session's end arrives on the stream before any pass takes it", WAITED, async (t) => {
  const root = scratch('ae-wake-');
  const engine = builtEngine(Engine.layer({ root, harnesses: { sh: sh('exit 0') } }));
  const heard = Effect.runPromise(Stream.runCollect(Stream.take(engine.ended(), 1)));
  await listening(t, root);
  const id = await Effect.runPromise(engine.file({ brief: 'x', cwd: scratch('ae-wake-cwd-'), harness: 'sh' }));
  await Effect.runPromise(engine.tick());
  assert.deepEqual(await heard, [id]);
  assert.deepEqual(statesOf(root), ['done']);
  await until(t, () => !fs.existsSync(socketOf(root)), 'the stream closes its socket', { everyMs: 20 });
});

test('a second subscriber on the same store is refused, and the first still hears', WAITED, async (t) => {
  const root = scratch('ae-wake-');
  const engine = builtEngine(Engine.layer({ root, harnesses: { sh: sh('exit 0') } }));
  const stop = new AbortController();
  const first = Effect.runPromise(Stream.runDrain(engine.ended()), { signal: stop.signal }).catch(() => undefined);
  await listening(t, root);
  const second = await Effect.runPromiseExit(Stream.runDrain(engine.ended()));
  assert.ok(Exit.isFailure(second));
  assert.equal(Exit.isFailure(second) && (Cause.squash(second.cause) as { _tag?: string })._tag, 'EndedRefused');
  assert.ok(fs.existsSync(socketOf(root)));
  stop.abort();
  await first;
});

test('a root too long for a socket path is refused with the fix, and the look still works', async () => {
  const root = path.join(scratch('ae-wake-'), 'x'.repeat(120));
  fs.mkdirSync(root);
  const engine = builtEngine(Engine.layer({ root, harnesses: { sh: sh('exit 0') } }));
  const exit = await Effect.runPromiseExit(Stream.runDrain(engine.ended()));
  assert.equal(Exit.isFailure(exit) && (Cause.squash(exit.cause) as { _tag?: string })._tag, 'EndedRefused');
  assert.deepEqual((await Effect.runPromise(engine.look())).ended, []);
});
