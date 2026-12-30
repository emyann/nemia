/**
 * The wiring the wall's proof does not see: a detached run's harness command is the backend's `wrap` of it, written into the run file's
 * plan so the worker, which stays outside the wall, spawns the wrapped command; the harness's own folders, and what a task has it read,
 * reach `place`; a backend that wraps with no scope leaves the run unscoped; and a variable the wrap adds reaches the session beside its
 * task's own, the temp folder it names gone once the session is released or forgotten; and Claude Code, a job's or a held session's, is
 * told of that folder by its own variable, whatever the daemon's environment gives it.
 */
import { test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { commandHarness } from '../src/harness/command/command.ts';
import { detachedOps, type HarnessSpec } from '../src/harness/detached/detached.ts';
import type { Backend, Placed } from '../src/harness/backend.ts';
import { hostBackend } from '../src/harness/host.ts';
import type { RunnerOps } from '../src/harness/seam.ts';
import { sessionTempMade, sessionTempOf } from '../src/harness/session-temp.ts';
import { until } from '../src/waits/index.ts';
import { filesOf } from '../src/harness/claude/attached-file.ts';
import { claudeCodeOps } from '../src/harness/claude/code.ts';
import { holder, kept, NAME, run, STAND_IN } from './attached-held.ts';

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

/** A backend whose wrap leaves the command as it is and gives each session a temp folder, as the wall does on macOS. */
const temping = (root: string) =>
  ({
    declared: hostBackend().declared,
    place: (r) => ({
      argv: [],
      wrap: ({ cmd, args }) => {
        const temp = sessionTempMade(root, r.name);
        return { cmd, args, env: { TMPDIR: temp }, temp };
      },
    }),
  }) satisfies Backend;

/** The environment the stand-in Claude Code told of `dir` was started with. */
const startedWith = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, 'env.json'), 'utf8')) as NodeJS.ProcessEnv;

/** The session `name` released by `ops`, asked again until nothing of it runs. */
const released = (t: TestContext, ops: RunnerOps, name: string) => {
  const release = ops.release;
  assert.ok(release !== undefined, 'the runner releases its sessions');
  const asked = Effect.exit(release({ sessionId: name, state: 'completed' }, {}));
  return until(t, async () => Exit.isSuccess(await Effect.runPromise(asked)), `${name} released`, { everyMs: 50 });
};

test("a detached run has the wall's variable beside its task's own, and its temp folder goes at its release and its forget", async (t) => {
  vi.stubEnv('TMPDIR', scratch('ae-wall-wiring-tmp-'));
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const root = scratch('ae-wall-wiring-');
  const cwd = scratch('ae-wall-wiring-cwd-');
  const ops = detachedOps(commandHarness, root, { backend: temping(root) });
  const command = ['sh', '-c', 'printf "%s" "$MINE $TMPDIR" > said.new && mv said.new said'];
  await Effect.runPromise(ops.spawn({ name: 'ae/wall/1', brief: '', cwd, harness: 'command', config: { command, env: { MINE: 'mine' } } }));
  await until(t, () => fs.existsSync(path.join(cwd, 'said')), 'the command to run', { everyMs: 50 });
  const temp = sessionTempOf(root, 'ae/wall/1');
  assert.equal(fs.readFileSync(path.join(cwd, 'said'), 'utf8'), `mine ${temp}`);
  const state = () =>
    (JSON.parse(fs.readFileSync(path.join(root, 'runs', 'command', 'ae_wall_1.json'), 'utf8')) as { state: string }).state;
  await until(t, () => state() !== 'working', 'the run ended', { everyMs: 50 });
  await released(t, ops, 'ae/wall/1');
  assert.equal(fs.existsSync(temp), false);
  sessionTempMade(root, 'ae/wall/1');
  const forget = ops.forget;
  assert.ok(forget !== undefined, 'the runner forgets its sessions');
  const forgotten = await Effect.runPromise(forget({ name: 'ae/wall/1' }, { dry: false }));
  assert.deepEqual([forgotten.files.includes(temp), fs.existsSync(temp)], [true, false]);
});

test("a Claude Code job is told of the wall's temp folder by Claude Code's own variable, over the daemon's", async (t) => {
  vi.stubEnv('TMPDIR', scratch('ae-wall-wiring-tmp-'));
  vi.stubEnv('CLAUDE_CODE_TMPDIR', '/the/daemons');
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const root = scratch('ae-wall-wiring-');
  const dir = scratch('ae-wall-wiring-cwd-');
  const ops = claudeCodeOps({ root, claudeExecutable: STAND_IN, backend: temping(root) });
  const plan = JSON.stringify({ id: '5e551011-0000-4000-8000-0000000000e3' });
  const env = { STANDIN_DIR: dir, STANDIN_PLAN: plan, STANDIN_NO_BRIDGE: '1' };
  await Effect.runPromise(ops.spawn({ name: 'ae/wall/1', brief: 'x', cwd: dir, config: { env } }));
  await until(t, () => fs.existsSync(path.join(dir, 'initialize.jsonl')), 'the session started', { everyMs: 50 });
  assert.equal(startedWith(dir).CLAUDE_CODE_TMPDIR, sessionTempOf(root, 'ae/wall/1'));
  await released(t, ops, 'ae/wall/1');
});

test("a held session has the wall's variable beside its task's own, and its temp folder goes at its release alone", async (t) => {
  vi.stubEnv('TMPDIR', scratch('ae-wall-wiring-tmp-'));
  vi.stubEnv('CLAUDE_CODE_TMPDIR', '/the/daemons');
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const { root, dir, request } = kept({});
  const h = await holder(root, undefined, undefined, { backend: temping(root) });
  t.onTestFinished(h.close);
  await Effect.runPromise(h.attached.ops.spawn(request));
  await until(t, () => run(root)?.state === 'idle', 'the session idle after its first turn', { everyMs: 50 });
  const env = startedWith(dir);
  const temp = sessionTempOf(root, NAME);
  assert.deepEqual([env.TMPDIR, env.CLAUDE_CODE_TMPDIR, env.STANDIN_DIR], [temp, temp, dir]);
  await released(t, h.attached.ops, NAME);
  assert.equal(fs.existsSync(temp), true, 'nothing is taken of a session at work');
  await Effect.runPromise(h.attached.ops.stop(NAME));
  await until(t, () => run(root)?.state === 'canceled', 'the session canceled', { everyMs: 50 });
  await released(t, h.attached.ops, NAME);
  assert.equal(fs.existsSync(temp), false);
});
