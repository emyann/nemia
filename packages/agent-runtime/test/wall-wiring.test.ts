/**
 * The wiring the wall's proof does not see: a detached run's harness command is the backend's `wrap` of it, written into the run file's
 * plan so the worker, which stays outside the wall, spawns the wrapped command; the harness's own folders, and what a task has it read,
 * reach `place`; and a backend that wraps with no scope leaves the run unscoped.
 */
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { commandHarness } from '../src/harness/command/command.ts';
import { detachedOps, type HarnessSpec } from '../src/harness/detached/detached.ts';
import type { Backend, Placed } from '../src/harness/backend.ts';
import { hostBackend } from '../src/harness/host.ts';
import { until } from '../src/waits/index.ts';
import { filesOf } from '../src/harness/claude/attached-file.ts';
import { holder, kept, NAME, run } from './attached-held.ts';

/** What a backend was asked to give back beside the session's folder. */
type Given = { own: readonly string[] | undefined; reads: readonly string[] | undefined };

/** A backend that records the folders it was given and wraps every command in a shell that writes `marker` first. */
const marking = (marker: string, seen: Given[]) =>
  ({
    declared: hostBackend().declared,
    place: (_r, own, reads) => {
      seen.push({ own, reads });
      return {
        argv: [],
        wrap: ({ cmd, args }) => ({ cmd: 'sh', args: ['-c', `echo walled > '${marker}'; exec "$@"`, 'sh', cmd, ...args] }),
      } satisfies Placed;
    },
  }) satisfies Backend;

test('a detached run starts the wrapped command, with its harness folders, and no scope', async (t: TestContext) => {
  const root = scratch('ae-wall-wiring-');
  const cwd = scratch('ae-wall-wiring-cwd-');
  const marker = path.join(cwd, 'walled');
  const seen: Given[] = [];
  const spec: HarnessSpec = { ...commandHarness, own: () => ['/an/own/folder'], reads: () => ['/a/prompt.md'] };
  const ops = detachedOps(spec, root, { backend: marking(marker, seen) });
  await Effect.runPromise(ops.spawn({ name: 'ae/wall/1', brief: '', cwd, harness: 'command', config: { command: ['true'] } }));
  await until(t, () => fs.existsSync(marker), 'the wrapped command to run', { everyMs: 50 });
  assert.deepEqual(seen, [{ own: ['/an/own/folder'], reads: ['/a/prompt.md'] }]);
  const run = JSON.parse(fs.readFileSync(path.join(root, 'runs', 'command', 'ae_wall_1.json'), 'utf8')) as { cmd: string; scoped?: true };
  assert.equal(run.cmd, 'sh');
  assert.equal(run.scoped, undefined);
});

test("a held session starts Claude Code's command wrapped, with the config folder of its own and no other", async (t: TestContext) => {
  const { root, dir, request } = kept({});
  const plugin = path.join(dir, 'plugin');
  fs.mkdirSync(plugin);
  request.config = { ...request.config, claude: { ...request.config?.claude, pluginDir: [plugin] } };
  const sessionFolder = path.join(filesOf(root, NAME).own, 'claude');
  const marker = path.join(dir, 'walled');
  const seen: Given[] = [];
  const h = await holder(root, undefined, undefined, { backend: marking(marker, seen) });
  t.onTestFinished(async () => {
    fs.writeFileSync(path.join(dir, 'end'), '');
    await h.close();
  });
  await Effect.runPromise(h.attached.ops.spawn({ ...request, sessionFolder }));
  await until(t, () => run(root)?.state === 'idle', 'the wrapped session idle after its first turn', { everyMs: 50 });
  assert.equal(fs.existsSync(marker), true);
  assert.deepEqual(seen, [{ own: [sessionFolder], reads: [plugin] }], 'its config folder to write, and the plugin its task names to read');
});
