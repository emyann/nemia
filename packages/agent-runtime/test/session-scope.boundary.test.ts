/**
 * A session's scope is its Pod, on a real systemd user manager: whatever a session's commands started, wherever from, is ended with
 * the session. A detached command job, unlimited and limited, whose command leaves a child that left its process group and session
 * (`setsid`) and ignores SIGTERM, ends `succeeded`; the release of its finished session is refused while the child runs, and once the
 * passes have sent it SIGTERM and then, past the runner's stop grace (shortened here), killed its scope, the child is gone and so is the
 * scope's folder. A held session on the stand-in Claude Code that leaves the same child loses it when the session is stopped.
 *
 * Skipped, with the probe's words, on a host that cannot make a scope (`scopeRefusal`). The rows of a host whose probe passed and whose
 * later `systemd-run` fails stand a program in for it (`scopeProgram`), so they run anywhere: the session runs bare, as it would with no
 * scope, and its run file says why. A stand-in that runs the worker as `systemd-run --scope` does, held at will, proves that the worker
 * started bare, which saw nothing of its scope's worker run its job to its end, runs nothing once the job is spawned again under its
 * name: it would otherwise run the first job again, on the second's streams and run file.
 */
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { Engine as EngineService } from '../src/index.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { hostBackend } from '../src/harness/host.ts';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { cgroupNow, scopeRefusal } from '../src/harness/cgroup.ts';
import { RunnerError } from '../src/harness/seam.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from './engine.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { holder, kept, NAME, plantRun, run } from './attached-held.ts';
import { filesOf } from '../src/harness/claude/attached-file.ts';
import { spawnSync } from 'node:child_process';

const refused = scopeRefusal();
/** The runner's stop grace, shortened from the shipped `WORKER_STOP_GRACE_MS`; the heartbeat with it. */
const QUICK = { stopGraceMs: 300, beatMs: 200 } as const;

/** Whether the process `pid` is still there: signal 0 reaches it. */
const there = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Kills the process `pid` when the test ends, whatever became of it: a test that fails leaves no `sleep 600` behind. */
const bounded = (t: TestContext, pid: number) =>
  t.onTestFinished(() => {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  });

/** The pid written in `file`, once it is there. */
const pidIn = async (t: TestContext, file: string, what: string) => {
  let pid = 0;
  await until(
    t,
    () => {
      pid = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8').trim()) : 0;
      return pid > 0;
    },
    what,
    { everyMs: 20 },
  );
  return pid;
};

/** A command that leaves a child out of its group and session, deaf to SIGTERM and SIGHUP, its pid in `file`, and exits 0. */
const leaving = (file: string) => ['sh', '-c', `setsid sh -c "trap '' TERM HUP; echo \\$\\$ > '${file}'; exec sleep 600" & exit 0`];

/** The run file of the detached run of the task `id` under `root`, as the worker wrote it. */
const runFileOf = (root: string, id: string, end = 'json') => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'runs', 'command', `ae_${id.replace(/[^a-zA-Z0-9]+/g, '_')}_1.${end}`), 'utf8'));
  } catch {
    return undefined;
  }
};

for (const limited of [false, true])
  test.skipIf(refused)(
    `${limited ? 'a limited' : 'an unlimited'} job's child that left its group and ignores SIGTERM is ended with its scope, and the release waits for it`,
    WAITED,
    async (t) => {
      const root = scratch('ae-scope-');
      const cwd = scratch('ae-scope-cwd-');
      const ops = detachedOps(commandHarness, root, QUICK);
      const engine = builtEngine(EngineService.layer({ root, harnesses: { command: ops } }));
      const left = path.join(cwd, 'left');
      const bus = path.join(cwd, 'bus');
      const id = await Effect.runPromise(
        engine.file({
          brief: 'leave a child',
          cwd,
          harness: 'command',
          config: { command: ['sh', '-c', `echo "\${DBUS_SESSION_BUS_ADDRESS-unset}" > '${bus}'; ${leaving(left)[2]}`] },
          ...(limited ? { resources: { limits: { memory: '256Mi' } } } : {}),
        }),
      );
      const state = async () => (await Effect.runPromise(engine.view(id))).state;
      await until(
        t,
        async () => {
          await Effect.runPromise(engine.tick());
          return (await state()).settled !== null;
        },
        'the job settled',
        { everyMs: 50 },
      );
      assert.equal((await state()).settled, 'succeeded');
      assert.equal(fs.readFileSync(bus, 'utf8'), 'unset\n', 'its scope was made with no address of the message bus');
      const child = await pidIn(t, left, 'the child wrote its pid');
      bounded(t, child);
      const sighting = (await Effect.runPromise(ops.observe)).get(`ae/${id}/1`);
      assert.ok(sighting, 'the runner still lists the finished session');
      if (there(child)) {
        const release = ops.release;
        assert.ok(release, 'the detached runner releases');
        const again = await Effect.runPromise(Effect.flip(release(sighting, {})));
        assert.ok(again instanceof RunnerError, 'a release while the child runs is refused, so the next pass asks again');
      } else assert.fail('the child was gone before any release asked: nothing was left to show the scope ends it');

      await until(
        t,
        async () => {
          await Effect.runPromise(engine.tick());
          return !there(child);
        },
        'the child is gone after the passes that release the session',
        { everyMs: 50 },
      );
      assert.equal(runFileOf(root, id, 'launched')?.pid, runFileOf(root, id)?.pid, 'the worker the spawn names is the one in the scope');
      const scope = runFileOf(root, id)?.cgroup;
      assert.match(scope ?? '', /^\/sys\/fs\/cgroup\/.+\.scope$/, `the worker recorded its scope: ${String(scope)}`);
      await until(t, () => !fs.existsSync(scope ?? ''), 'the scope is collected', { everyMs: 20 });
    },
  );

test.skipIf(refused)(
  'a held session’s child that left its group is ended with its scope when the session is stopped',
  WAITED,
  async (t) => {
    const { root, dir, request } = kept({ leave: true });
    const h = await holder(root);
    t.onTestFinished(async () => {
      fs.writeFileSync(path.join(dir, 'end'), '');
      await h.close();
    });
    await Effect.runPromise(h.attached.ops.spawn(request));
    await until(t, () => run(root)?.state === 'idle', 'the session idle after its first turn', { everyMs: 50 });
    const child = await pidIn(t, path.join(dir, 'left'), 'the stand-in’s child wrote its pid');
    bounded(t, child);
    await Effect.runPromise(h.attached.ops.stop(NAME));
    await until(t, () => run(root)?.state === 'canceled', 'the session ended canceled', { everyMs: 50 });
    await until(t, () => !there(child), 'its child is gone with its scope', { everyMs: 20 });
    const scope = run(root)?.cgroup;
    assert.match(String(scope), /^\/sys\/fs\/cgroup\/.+\.scope$/, `the holder recorded the session's scope: ${String(scope)}`);
  },
);

test.skipIf(refused)(
  'a held session that ended with its scope still holding a process is released only once the holder has killed what was left',
  WAITED,
  async (t) => {
    const { root, dir, request } = kept({});
    const left = path.join(dir, 'left');
    const leaves = `setsid sh -c "trap '' TERM HUP; echo \\$\\$ > '${left}'; exec sleep 600" </dev/null >/dev/null 2>&1 & exit 0`;
    const made = spawnSync('systemd-run', ['--user', '--scope', '--quiet', '--collect', '--', 'sh', '-c', leaves], {
      encoding: 'utf8',
      timeout: 20_000,
    });
    assert.equal(made.status, 0, `systemd-run made the scope: ${made.stderr}`);
    const child = await pidIn(t, left, 'the scoped child wrote its pid');
    bounded(t, child);
    const scope = cgroupNow(child);
    assert.match(String(scope), /^\/sys\/fs\/cgroup\/.+\.scope$/, `the child sits in its scope: ${String(scope)}`);
    if (scope === undefined) return;
    fs.mkdirSync(path.dirname(filesOf(root, NAME).run), { recursive: true });
    plantRun(root, {
      name: NAME,
      state: 'completed',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'ended',
      cgroup: scope,
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    t.onTestFinished(h.close);
    const seen = (await Effect.runPromise(h.attached.ops.observe)).get(NAME);
    assert.ok(seen, 'the holder lists the ended session');
    const release = h.attached.ops.release;
    assert.ok(release, 'the holder releases');
    const again = await Effect.runPromise(Effect.flip(release(seen, {})));
    assert.ok(again instanceof RunnerError, 'refused while its scope held a process, so the next pass asks again');
    await until(t, () => !there(child), 'what its scope held is killed', { everyMs: 20 });
    await until(
      t,
      () => !fs.existsSync(scope),
      () =>
        `the scope is collected: ${scope} still lists ${fs.existsSync(scope) ? fs.readFileSync(`${scope}/cgroup.procs`, 'utf8').trim() || 'nothing' : 'nothing'}`,
      { everyMs: 20 },
    );
    await Effect.runPromise(release(seen, {}));
  },
);

/**
 * A scope's program stood in (`scopeProgram`) for a host whose probe passed and whose later `systemd-run` fails: it answers the probe a
 * scope's `memory.max` of 256Mi, and refuses anything else, as `systemd-run` does when it cannot reach the user manager.
 */
const failingScope = () => {
  const program = path.join(scratch('ae-scope-program-'), 'scope.sh');
  fs.writeFileSync(
    program,
    [
      '#!/bin/sh',
      'while [ "$1" != "--" ]; do shift; done; shift',
      'if [ "$1" = sh ] && [ "$2" = -c ]; then echo 268435456; exit 0; fi',
      'echo "Failed to start transient scope unit: stood in" >&2',
      'exit 1',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return program;
};

describe('an unlimited session whose scope cannot be made runs bare, as with no scope, and says why', WAITED, () => {
  test('a detached job', async (sub) => {
    const root = scratch('ae-scope-');
    const cwd = scratch('ae-scope-cwd-');
    const ops = detachedOps(commandHarness, root, { ...QUICK, backend: hostBackend({ scopeProgram: failingScope() }) });
    await Effect.runPromise(ops.spawn({ name: 'ae/t1/1', brief: 'x', cwd, config: { command: ['sh', '-c', 'exit 0'] } }));
    let last: string | undefined;
    await until(
      sub,
      async () => {
        last = (await Effect.runPromise(ops.observe)).get('ae/t1/1')?.state;
        return last === 'completed';
      },
      () => `the job completed; last was ${last ?? 'nothing'}`,
      { everyMs: 50 },
    );
    const written = runFileOf(root, 't1');
    assert.equal(typeof written?.unscoped, 'string', 'its run file says why it ran bare');
    assert.equal(written?.cgroup, undefined, 'and records no scope');
  });
  test('a held session', async (sub) => {
    const { root, dir, request } = kept({});
    const h = await holder(root, undefined, undefined, { scopeProgram: failingScope() });
    sub.onTestFinished(async () => {
      fs.writeFileSync(path.join(dir, 'end'), '');
      await h.close();
    });
    await Effect.runPromise(h.attached.ops.spawn(request));
    await until(sub, () => run(root)?.state === 'idle', 'the session idle after its first turn', { everyMs: 50 });
    assert.equal(typeof run(root)?.unscoped, 'string', 'its run file says why it ran bare');
    assert.equal(run(root)?.cgroup, undefined, 'and records no scope');
  });
});

/**
 * A scope's program stood in (`scopeProgram`) that makes a scope as `systemd-run --scope` does, running the worker in its own place
 * (`exec`), but holds it while `hold` is there, having written `<hold>.asked` to say it was asked: what answers the probe a scope's
 * `memory.max` of 256Mi runs anywhere.
 */
const heldScope = (hold: string) => {
  const program = path.join(scratch('ae-scope-program-'), 'scope.sh');
  fs.writeFileSync(
    program,
    [
      '#!/bin/sh',
      'while [ "$1" != "--" ]; do shift; done; shift',
      'if [ "$1" = sh ] && [ "$2" = -c ]; then echo 268435456; exit 0; fi',
      `: > '${hold}.asked'`,
      `while [ -e '${hold}' ]; do sleep 0.02; done`,
      'exec "$@"',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return program;
};

/** The state `/proc` says the process `pid` is in (`T` stopped, `Z` exited and unreaped), or `undefined` once it is gone. */
const stateOf = (pid: number) => {
  try {
    return fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /s, '')[0];
  } catch {
    return undefined;
  }
};

test(
  'a worker that started its run behind a scope and saw nothing of it, the run spawned again under its name meanwhile, runs nothing',
  WAITED,
  async (t) => {
    const root = scratch('ae-scope-');
    const cwd = scratch('ae-scope-cwd-');
    const hold = path.join(scratch('ae-scope-hold-'), 'hold');
    const ops = detachedOps(commandHarness, root, { ...QUICK, backend: hostBackend({ scopeProgram: heldScope(hold) }) });
    const name = 'ae/again/1';
    const output = (stream: 'stdout' | 'stderr') => Effect.runPromise(ops.output!(name, stream));
    const working = () => runFileOf(root, 'again')?.pid;
    fs.writeFileSync(hold, '');
    await Effect.runPromise(ops.spawn({ name, brief: 'x', cwd, config: { command: ['sh', '-c', 'printf "aé"; echo old >&2'] } }));
    const handing = runFileOf(root, 'again', 'launched')?.pid ?? 0;
    assert.ok(handing > 0, 'the spawn names the worker it started bare, which starts the run behind the scope');
    bounded(t, handing);
    await until(t, () => fs.existsSync(`${hold}.asked`), 'the worker started bare asked the scope for the run', { everyMs: 20 });
    process.kill(handing, 'SIGSTOP');
    t.onTestFinished(() => {
      try {
        process.kill(handing, 'SIGCONT');
      } catch {}
    });
    await until(t, () => stateOf(handing) === 'T', 'the worker handing the run to its scope is stopped', { everyMs: 20 });
    fs.rmSync(hold);
    await until(
      t,
      () => (runFileOf(root, 'again') as { state?: string } | undefined)?.state === 'done',
      'the first run done in its scope',
      {
        everyMs: 20,
      },
    );
    assert.deepEqual([await output('stdout'), await output('stderr')], ['aé', 'old\n']);

    fs.writeFileSync(hold, '');
    await Effect.runPromise(ops.spawn({ name, brief: 'x', cwd, config: { command: ['true'] } }));
    assert.equal(working(), 0, 'the run spawned again has no worker of its own yet: its scope holds it');
    process.kill(handing, 'SIGCONT');
    await until(t, () => [undefined, 'Z'].includes(stateOf(handing)), 'the worker that handed the first run on has exited', {
      everyMs: 20,
    });
    assert.deepEqual(
      [await output('stdout'), await output('stderr'), working()],
      [undefined, undefined, 0],
      'it ran nothing: the first run is not run again on the streams and the run file of the second',
    );

    fs.rmSync(hold);
    await until(t, async () => (await Effect.runPromise(ops.observe)).get(name)?.state === 'completed', 'the second run completed', {
      everyMs: 50,
    });
    assert.deepEqual([await output('stdout'), await output('stderr')], ['', '']);
  },
);
