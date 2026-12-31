/**
 * The detached runner, against the REAL worker — using `sh` as the harness, so it costs nothing. The worker needs a command and
 * an exit code, so anything that runs and exits is a harness to it.
 *
 * Told as stories where a walk shares one store and spawns its workers together (a real worker per test is where this file's time
 * goes), as tables where each row builds its own runs, and kept focused where a race, a crash window or the lease would hide
 * behind a skip.
 *
 * What the tests below rest on:
 * - A worker frozen by an `--import` hook, `SIGSTOP` around its first rename, stands for a stop that lands in a narrow window:
 *   the engine re-issues its stop every pass, and under load one can land the moment the worker has published its pid, or
 *   before. A worker that heard SIGTERM only later would die of it, and its harness run on under a run file that says
 *   `working` until the lease calls it dead. A worker continued before it has frozen freezes for good, so each test sees it
 *   stopped (`ps -o stat=`) first.
 * - A stop that finds no pid leaves its marker on disk, and the worker reads it before it starts the harness; a stop whose
 *   marker lands after the worker looked for it reads the pid again after it. That test holds the marker's write until the
 *   worker has gone on and started its harness, by which time the stop has read `pid: 0`.
 * - `stop` finds a worker by its run file, so a worker whose run file or store is taken away ends its harness itself. A harness
 *   that dies on SIGTERM can leave a child that ignores it holding its stdout past the worker's two-second drain: the worker
 *   kills it too, on a stop as on a run file taken away, within a heartbeat and five seconds of SIGTERM. A run file taken away
 *   while the worker writes its status is not made again: a hook freezes the worker in its temp write to hold the removal there.
 *   A removal between the worker's look and its rename is undone (`docs/open-issues.md` #32), so a test that takes a session away
 *   at a moment of its own does it while the worker is frozen outside that instant (`takenAwayOutsideItsRename`).
 * - A second stop while one is under way is sent by the harness itself, half its grace into the first, off `/proc/uptime` with
 *   the shell's builtins alone, so the test process's scheduling is not in its chain.
 * - A test finds a worker by the pid its run file publishes (`workerOf`), never by a scan of its store's processes: where the host
 *   makes scopes, the process the spawn launched lingers beside the worker it started, and a scan can find it first.
 * - Half a line, as a writer caught mid-append leaves it, is never written on as a line of its own; a wait longer than the
 *   worker's look at the inbox can only let that test pass wrongly under load, never fail it.
 * - A test that ticks the engine puts a fake `claude` on PATH: the `claude` harness is observed on every tick, and must not
 *   read this machine's registry.
 * - A resumed `claude -p` prints a `usage` of its own process, a cache rebuilt from nothing, beside a `modelUsage` that carries
 *   its parent's counts on.
 * - Specs that share a story's store are named apart (`runs/<name>`): a look reads every run of its spec's folder with its own
 *   `readOutput`.
 * - A filesystem's clock may keep time to the second, so a time read off a file is compared with a second's slack either side.
 * - A process a test kills in its `finally` may be gone already, and a file it polls may be mid-write or not there yet: the
 *   kill or the read that fails is passed over.
 */
import { afterAll, beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  detachedFind,
  detachedOps,
  STALE_MS,
  WORKER_BEAT_MS,
  WORKER_STOP_GRACE_MS,
  type HarnessIO,
  type HarnessOutput,
  type HarnessSpec,
} from '../src/harness/detached/detached.ts';
import { claudeResultOutput, claudeStreamKept, claudeStreamOutput, deniedCommandOf } from '../src/harness/detached/output.ts';
import { carriedOf } from '../src/harness/detached/carried.ts';
import { ownFolderMade } from '../src/harness/detached/own-folder.ts';
import { claudeTranscriptSpent } from '../src/harness/claude/transcript.ts';
import { H4SJ_IMPLEMENT, H4SJ_IMPLEMENT_TRY2, UV7V_IMPLEMENT } from './session-results.ts';
import { codex, trustedProjects } from '../src/harness/codex/codex.ts';
import { claudeCodeOps, claudeJob } from '../src/harness/claude/code.ts';
import { Engine } from '../src/index.ts';
import { execFileSync, spawnSync } from 'node:child_process';
import { composite } from '../src/harness/seam.ts';
import { RunnerError, testOps, type Observation } from '../src/harness/seam.ts';
import type { SessionState } from '../src/core/session.ts';
import type { Sighting } from '../src/core/domain.ts';
import { runningIn, scratch } from 'test-kit/scratch';
import { warned } from './warned.ts';
import { stepClock } from './clock.ts';
import { story } from 'test-kit/checkpoints';
import {
  CLAUDE_CODE_VERSIONS,
  FILES_STREAM,
  MODEL,
  resultLine,
  SESSION,
  SKILLS_STREAM,
  stream,
  MODE_STREAM,
  SETTLED_STREAM,
  UNCHECKED_STREAM,
  VERSIONED_STREAM,
} from './reader-streams.ts';
import { IMAGE } from '../src/harness/image.ts';
import { diskBytesOf } from '../src/core/engine/kept.ts';
import { ioCounts } from '../src/core/engine/tally.ts';
import { monoNow } from '../src/core/engine/now.ts';
import { builtEngine } from './engine.ts';
import { until, WAITED, type Waiter } from '../src/waits/index.ts';

const root = () => scratch('ae-detached-');
const sh = (script: string) => ({ name: 'sh', can: [], command: () => ({ cmd: 'sh', args: ['-c', script] }) }) satisfies HarnessSpec;
const req = (name: string, cwd: string) => ({ name, brief: 'x', cwd });
/** The file a run `name` of the spec `spec` keeps under `dir`. */
const runFileOf = (dir: string, spec: string, name: string) => path.join(dir, 'runs', spec, `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`);
/**
 * The worker's stop grace and heartbeat, short: a test of a stop or a beat waits these, never the shipped `WORKER_STOP_GRACE_MS`
 * and `WORKER_BEAT_MS` (asserted below them in the test of the plan).
 */
const QUICK = { stopGraceMs: 300, beatMs: 200 } as const;
/** A worker let `NODE_OPTIONS` through, by which a test loads a hook into it. */
const HOOKED = { inherits: ['NODE_OPTIONS'] } as const;
/** A timer fires up to a millisecond before a clock read around it says its delay is gone: a floor at a timer's bound sits under it. */
const TIMER_SLACK_MS = 50;

test('every plan carries its worker’s stop grace and heartbeat: the options given, else the shipped bounds; a beat the lease would call dead is refused', () => {
  const dir = root();
  const planOf = (ops: ReturnType<typeof detachedOps>, name: string) => {
    Effect.runSync(ops.spawn(req(name, dir)));
    return JSON.parse(fs.readFileSync(path.join(dir, 'runs', 'sh', `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`), 'utf8')) as {
      stopGraceMs?: number;
      beatMs?: number;
    };
  };
  const given = planOf(detachedOps(sh('true'), dir, QUICK), 'ae/b1/1');
  assert.deepEqual([given.stopGraceMs, given.beatMs], [QUICK.stopGraceMs, QUICK.beatMs]);
  const shipped = planOf(detachedOps(sh('true'), dir), 'ae/b1/2');
  assert.deepEqual([shipped.stopGraceMs, shipped.beatMs], [WORKER_STOP_GRACE_MS, WORKER_BEAT_MS]);
  assert.ok(QUICK.stopGraceMs < WORKER_STOP_GRACE_MS && QUICK.beatMs < WORKER_BEAT_MS, 'the tests wait less than shipped');
  assert.throws(() => detachedOps(sh('true'), dir, { beatMs: STALE_MS }), RangeError);
});

/** Looks at `name` in test `t`, every 150ms, until it is `want`; answers its sighting then. */
const settle = (t: Waiter, ops: ReturnType<typeof detachedOps>, name: string, want: SessionState) => {
  let last: Sighting | undefined;
  return until(
    t,
    async () => {
      last = (await Effect.runPromise(ops.observe)).get(name);
      return last?.state === want && last;
    },
    () => `${name} ${want}; last was ${last?.state ?? 'nothing'}`,
    { everyMs: 150 },
  );
};

/** Ticks `engine` in test `t`, every 100ms, until task `id` has settled. */
const ticked = (t: Waiter, engine: ReturnType<typeof builtEngine>, id: string) =>
  until(
    t,
    async () => {
      if ((await Effect.runPromise(engine.view(id))).state.settled) return true;
      await Effect.runPromise(engine.tick());
      return false;
    },
    `${id} settled`,
    { everyMs: 100 },
  );

describe(
  'sessions run on real workers of one store: seen at work, alive past their spawn, judged by their exit code, their logs back',
  WAITED,
  () => {
    let dir!: string;
    let ok!: import('../src/index.ts').RunnerOps;
    let three!: import('../src/index.ts').RunnerOps;
    let says!: import('../src/index.ts').RunnerOps;
    beforeAll(() => {
      const t = teardowns();
      dir = root();
      ok = detachedOps(sh('sleep 1; echo done > out.txt; exit 0'), dir);
      three = detachedOps(sh('exit 3'), dir);
      says = detachedOps(sh('echo hello-from-the-harness; exit 0'), dir);
      return t.end;
    });
    const s = story(test);
    s.test('a detached session is observable the moment its spawn returns, before it finishes', async () => {
      await Effect.runPromise(ok.spawn(req('ae/t1/1', dir)));
      const running = (await Effect.runPromise(ok.observe)).get('ae/t1/1');
      assert.equal(running?.state, 'working', 'visible immediately, before it finishes');
      await Effect.runPromise(three.spawn(req('ae/t2/1', dir)));
      await Effect.runPromise(says.spawn(req('ae/t6/1', dir)));
    });
    s.test('the worker outlives the process that spawned it', async () => {
      await new Promise((r) => setTimeout(r, 250));
      assert.equal(
        (await Effect.runPromise(ok.observe)).get('ae/t1/1')?.state,
        'working',
        "`spawn` returns as soon as the child is unref'd: a worker tied to this process could not still be working",
      );
    });
    s.test('an exit of 0 completes it, its harness having done its work', async (sub) => {
      await settle(sub, ok, 'ae/t1/1', 'completed');
      assert.equal(fs.readFileSync(path.join(dir, 'out.txt'), 'utf8').trim(), 'done');
    });
    s.test('a non-zero exit is a failure, its code on the sighting, and no usage is invented beside it', async (sub) => {
      const seen = await settle(sub, three, 'ae/t2/1', 'failed');
      assert.equal(seen?.exitCode, 3);
      assert.equal(seen?.usage, undefined, 'a generic harness measures no usage, and reports none rather than 0');
    });
    s.test('logs come back from the worker capture', async (sub) => {
      await settle(sub, says, 'ae/t6/1', 'completed');
      assert.match(await Effect.runPromise(says.logs('ae/t6/1')), /hello-from-the-harness/);
    });
  },
);

test('...and a child that holds a pipe open for good does not keep the run working', WAITED, async (t) => {
  const dir = root();
  const ops = detachedOps(sh('(sleep 30) & exit 0'), dir);
  const started = performance.now();
  await Effect.runPromise(ops.spawn(req('ae/t22/1', dir)));
  await settle(t, ops, 'ae/t22/1', 'completed');
  assert.ok(performance.now() - started < 10_000, 'ended within the drain bound, not when the child let go');
});

test('a stop that lands while the pipes of a harness that ended drain leaves the run completed: it cut nothing', WAITED, async (t) => {
  const dir = root();
  const ops = detachedOps(sh('(sleep 30) & echo done > out.txt; exit 0'), dir);
  await Effect.runPromise(ops.spawn(req('ae/t23/1', dir)));
  await until(t, () => fs.existsSync(path.join(dir, 'out.txt')), 'the harness wrote its work, its last act before it exits', {
    everyMs: 20,
  });
  await new Promise((r) => setTimeout(r, 300));
  await Effect.runPromise(ops.stop('ae/t23/1'));
  const seen = await settle(t, ops, 'ae/t23/1', 'completed');
  assert.equal(seen?.exitCode, 0, 'the exit its harness ended on');
});

test('a stop that lands the moment the worker has published its pid is heard, not taken for a kill', WAITED, async (t) => {
  const dir = root();
  const hook = path.join(dir, 'freeze-after-publish.mjs');
  fs.writeFileSync(
    hook,
    [
      "import fs from 'node:fs';",
      "if (process.argv[1]?.endsWith('ae-worker.ts')) {",
      '  const rename = fs.renameSync;',
      "  fs.renameSync = (...a) => { fs.renameSync = rename; rename(...a); process.kill(process.pid, 'SIGSTOP'); };",
      '}',
    ].join('\n'),
  );
  const ops = detachedOps(sh('sleep 30'), dir, HOOKED);
  const was = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `${was ?? ''} --import=${pathToFileURL(hook).href}`.trim();
  try {
    await Effect.runPromise(ops.spawn(req('ae/t4/2', dir)));
  } finally {
    if (was === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = was;
  }

  const runFile = path.join(dir, 'runs', 'sh', 'ae_t4_2.json');
  const pidOf = () => {
    try {
      return (JSON.parse(fs.readFileSync(runFile, 'utf8')) as { pid: number }).pid;
    } catch {
      return 0;
    }
  };
  const frozen = (pid: number) => {
    try {
      return execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' })
        .trim()
        .startsWith('T');
    } catch {
      return false;
    }
  };
  let pid = 0;
  let heard = false;
  try {
    await until(t, () => (pid = pidOf()) > 0, 'the worker publishes its pid', { everyMs: 20 });
    await until(t, () => frozen(pid), 'the worker freezes after its first write', { everyMs: 20 });
    await Effect.runPromise(ops.stop('ae/t4/2'));
    process.kill(pid, 'SIGCONT');
    await settle(t, ops, 'ae/t4/2', 'canceled');
    heard = true;
  } finally {
    if (pid > 0 && !heard)
      for (const sig of ['SIGCONT', 'SIGKILL'] as const)
        try {
          process.kill(pid, sig);
        } catch {}
  }
});

/** Alive: in the process table, and not a zombie waiting on its parent. */
const alive = (pid: number) => {
  try {
    return !execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' })
      .trim()
      .startsWith('Z');
  } catch {
    return false;
  }
};
/** Until `ok` holds, in test `t`, looked at every 50ms. */
const within = (t: Waiter, ok: () => boolean, what: string | (() => string)) => until(t, ok, what, { everyMs: 50 });

/**
 * The worker of run `name` of spec `spec` in store `dir`, by the pid its run file says it published: what `stop` signals. Never by a
 * scan of the processes in `dir`: where the host makes scopes, the process the spawn launched starts the worker behind `--scope-by`
 * and lingers until it has read that pid, so a scan can find it first, and a signal sent to it never reaches the worker: a test that
 * stops it waits on a harness that runs on to its timeout.
 */
const workerOf = async (t: Waiter, dir: string, name: string, spec = 'sh') => {
  let pid = 0;
  await within(
    t,
    () => {
      try {
        pid = (JSON.parse(fs.readFileSync(runFileOf(dir, spec, name), 'utf8')) as { pid: number }).pid;
      } catch {}
      return pid > 0;
    },
    `the worker of ${name} publishes its pid`,
  );
  return pid;
};

/** A worker's run of a harness that writes its pid in `cwd` and sleeps on, started, answering the worker's pid and the harness's. */
const sleeper = async (t: Waiter, name: string) => {
  const dir = root();
  const cwd = scratch('ae-harness-');
  const ops = detachedOps(sh('echo $$ > pid; exec sleep 30'), dir, QUICK);
  await Effect.runPromise(ops.spawn(req(name, cwd)));
  const file = runFileOf(dir, 'sh', name);
  let worker = 0;
  let harness = 0;
  await within(
    t,
    () => {
      try {
        worker = (JSON.parse(fs.readFileSync(file, 'utf8')) as { pid: number }).pid;
      } catch {}
      try {
        harness = Number(fs.readFileSync(path.join(cwd, 'pid'), 'utf8'));
      } catch {}
      return worker > 0 && harness > 0;
    },
    'the worker and its harness started',
  );
  return { dir, file, worker, harness };
};

/**
 * Takes the session of `worker`, whose run file is `file`, away by `takeAway`, while the worker is frozen outside the instant between
 * its look for the run file and its rename, where a removal is undone (`docs/open-issues.md` #32). Its temp copy stands on disk from its
 * write to its rename, so a worker frozen with none is before its look, which finds the run file gone, or past its rename, and its next
 * write finds it gone; a worker frozen with one is continued and frozen again.
 */
const takenAwayOutsideItsRename = (t: Waiter, worker: number, file: string, takeAway: () => void) =>
  until(
    t,
    async () => {
      process.kill(worker, 'SIGSTOP');
      try {
        await within(t, () => isFrozen(worker), 'the worker freezes');
        const writing = fs.existsSync(`${file}.tmp`);
        if (!writing) takeAway();
        return !writing;
      } finally {
        process.kill(worker, 'SIGCONT');
      }
    },
    'the session taken away while its worker is outside its rename',
    { everyMs: 50 },
  );

/** A worker's run of a harness whose child ignores SIGTERM, started: its store, its cwd, its ops and the worker's pid. */
const stubborn = async (t: Waiter, name: string) => {
  const dir = root();
  const cwd = scratch('ae-harness-');
  const ops = detachedOps(sh("(trap '' TERM; : > started; while :; do sleep 1; done) & wait"), dir, QUICK);
  await Effect.runPromise(ops.spawn(req(name, cwd)));
  await within(t, () => fs.existsSync(path.join(cwd, 'started')), 'the harness started');
  const worker = await workerOf(t, dir, name);
  return { dir, cwd, ops, worker };
};

describe('a worker ends all of its harness however its session ends: stopped, or its run file or store taken away', WAITED, () => {
  test('stop reaches the detached worker, which kills the harness and says so, re-issued every pass', async (sub) => {
    const dir = root();
    const ops = detachedOps(sh('sleep 30'), dir);
    await Effect.runPromise(ops.spawn(req('ae/t4/1', dir)));
    await settle(sub, ops, 'ae/t4/1', 'working');
    await until(
      sub,
      async () => {
        await Effect.runPromise(ops.stop('ae/t4/1'));
        return (await Effect.runPromise(ops.observe)).get('ae/t4/1')?.state === 'canceled';
      },
      'ae/t4/1 canceled, its stop re-issued',
      { everyMs: 200 },
    );
    assert.equal(
      (await Effect.runPromise(ops.observe)).get('ae/t4/1')?.state,
      'canceled',
      'a stop re-issued every pass, as the engine issues it, is heard',
    );
  });
  test('a stop kills what of its harness ignored SIGTERM before the worker exits, holding its output or not', async (sub) => {
    const { cwd, ops, worker } = await stubborn(sub, 'ae/g3/2');
    const asked = performance.now();
    await Effect.runPromise(ops.stop('ae/g3/2'));
    await within(sub, () => !alive(worker) && runningIn([cwd]).length === 0, 'the worker and all of its harness ended');
    const ms = performance.now() - asked;
    assert.ok(ms >= QUICK.stopGraceMs - TIMER_SLACK_MS, `${ms} ms: what ignored SIGTERM was given the plan's grace before the kill`);
    await settle(sub, ops, 'ae/g3/2', 'canceled');
  });
  for (const [what, takeAway] of [
    ['its run file', (_dir: string, file: string) => fs.rmSync(file)],
    ['the whole store', (dir: string) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })],
  ] as const)
    test(`a worker whose session is taken away — ${what} removed — ends its harness and exits, and makes no run file again`, async (sub) => {
      const { dir, file, worker, harness } = await sleeper(sub, 'ae/g1/1');
      await takenAwayOutsideItsRename(sub, worker, file, () => takeAway(dir, file));
      await within(sub, () => !alive(worker) && !alive(harness), 'the worker and its harness ended');
      assert.equal(fs.existsSync(file), false, 'the run file is not made again');
    });
  test('a worker whose run file is taken away while it writes its status ends its harness, and makes no run file again', async (sub) => {
    const dir = root();
    const cwd = scratch('ae-harness-');
    const hook = path.join(dir, 'freeze-in-write.mjs');
    fs.writeFileSync(
      hook,
      [
        "import fs from 'node:fs';",
        "if (process.argv[1]?.endsWith('ae-worker.ts')) {",
        '  const write = fs.writeFileSync;',
        '  fs.writeFileSync = (...a) => {',
        "    if (String(a[0]).endsWith('.json.tmp') && String(a[1]).includes('\"harness\"')) {",
        "      fs.writeFileSync = write; process.kill(process.pid, 'SIGSTOP');",
        '    }',
        '    return write(...a);',
        '  };',
        '}',
      ].join('\n'),
    );
    const ops = detachedOps(sh('echo $$ > pid; exec sleep 30'), dir, { ...QUICK, ...HOOKED });
    const was = process.env.NODE_OPTIONS;
    process.env.NODE_OPTIONS = `${was ?? ''} --import=${pathToFileURL(hook).href}`.trim();
    try {
      await Effect.runPromise(ops.spawn(req('ae/g1/2', cwd)));
    } finally {
      if (was === undefined) delete process.env.NODE_OPTIONS;
      else process.env.NODE_OPTIONS = was;
    }
    const file = runFileOf(dir, 'sh', 'ae/g1/2');
    let worker = 0;
    let harness = 0;
    try {
      worker = await workerOf(sub, dir, 'ae/g1/2');
      await within(sub, () => isFrozen(worker), 'the worker freezes in its write of the harness it started');
      await within(
        sub,
        () => {
          try {
            harness = Number(fs.readFileSync(path.join(cwd, 'pid'), 'utf8'));
          } catch {}
          return harness > 0;
        },
        'the harness started',
      );
      fs.rmSync(file);
      process.kill(worker, 'SIGCONT');
      await within(sub, () => !alive(worker) && !alive(harness), 'the worker and its harness ended');
      assert.equal(fs.existsSync(file), false, 'the run file is not made again');
    } finally {
      for (const pid of [worker, harness].filter((p) => p > 0))
        for (const sig of ['SIGCONT', 'SIGKILL'] as const)
          try {
            process.kill(pid, sig);
          } catch {}
    }
  });
  test('a worker whose run file is taken away kills what of its harness ignored SIGTERM before it exits', async (sub) => {
    const { dir, cwd, worker } = await stubborn(sub, 'ae/g3/1');
    fs.rmSync(path.join(dir, 'runs', 'sh', 'ae_g3_1.json'));
    await within(sub, () => !alive(worker) && runningIn([cwd]).length === 0, 'the worker and all of its harness ended');
  });
});

/**
 * A worker spawned under a hook that freezes it just BEFORE its first rename: its status, pid and all, is in the run
 * file's `.tmp`, and the run file still says `pid: 0`. Answers the worker's pid, read off that `.tmp`, once it is seen frozen:
 * continued before it has frozen, it would freeze for good.
 */
const spawnFrozenBeforePublish = async (t: Waiter, ops: ReturnType<typeof detachedOps>, dir: string, name: string) => {
  const hook = path.join(dir, 'freeze-before-publish.mjs');
  fs.writeFileSync(
    hook,
    [
      "import fs from 'node:fs';",
      "if (process.argv[1]?.endsWith('ae-worker.ts')) {",
      '  const rename = fs.renameSync;',
      "  fs.renameSync = (...a) => { fs.renameSync = rename; process.kill(process.pid, 'SIGSTOP'); rename(...a); };",
      '}',
    ].join('\n'),
  );
  const was = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `${was ?? ''} --import=${pathToFileURL(hook).href}`.trim();
  try {
    await Effect.runPromise(ops.spawn(req(name, dir)));
  } finally {
    if (was === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = was;
  }
  const runFile = path.join(dir, 'runs', 'sh', `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`);
  const read = (f: string) => {
    try {
      return (JSON.parse(fs.readFileSync(f, 'utf8')) as { pid: number }).pid;
    } catch {
      return 0;
    }
  };
  let pid = 0;
  await until(t, () => (pid = read(`${runFile}.tmp`)) > 0, 'the worker writes its status', { everyMs: 25 });
  await until(t, () => isFrozen(pid), 'the worker freezes before it publishes its pid', { everyMs: 25 });
  assert.equal(read(runFile), 0, 'the run file has no pid while the worker is frozen');
  return pid;
};
const isFrozen = (pid: number) => {
  try {
    return execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' })
      .trim()
      .startsWith('T');
  } catch {
    return false;
  }
};
const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('a worker started with no run file says how to start it and exits 2, starting nothing', () => {
  const worker = path.join(import.meta.dirname, '..', 'bin', 'ae-worker.ts');
  const ran = spawnSync(process.execPath, [worker], { encoding: 'utf8' });
  assert.equal(ran.status, 2, ran.stderr);
});

test('a stop that lands before the worker has published its pid is heard: the harness never starts', WAITED, async (t) => {
  const dir = root();
  const ran = path.join(dir, 'ran');
  const ops = detachedOps(sh(`touch ${ran}; sleep 30`), dir, HOOKED);
  const pid = await spawnFrozenBeforePublish(t, ops, dir, 'ae/t4/3');
  let heard = false;
  try {
    await Effect.runPromise(ops.stop('ae/t4/3'));
    process.kill(pid, 'SIGCONT');
    await settle(t, ops, 'ae/t4/3', 'canceled');
    await until(t, () => !isAlive(pid), 'the worker exits', { everyMs: 25 });
    heard = true;
  } finally {
    if (!heard) {
      for (const sig of ['SIGCONT', 'SIGKILL'] as const)
        try {
          process.kill(pid, sig);
        } catch {}
      await Effect.runPromise(ops.stop('ae/t4/3'));
    }
  }
  assert.equal(fs.existsSync(ran), false, 'the harness never ran');
  const seen = (await Effect.runPromise(ops.observe)).get('ae/t4/3')!;
  assert.equal(seen.exitCode, undefined, 'a harness never started has no exit code');
  const again = detachedOps(sh(`touch ${ran}; exit 0`), dir);
  await Effect.runPromise(again.spawn(req('ae/t4/3', dir)));
  await settle(t, again, 'ae/t4/3', 'completed');
  assert.equal(fs.existsSync(ran), true, 'a run spawned again after a stop starts its harness');
});

test('a stop whose marker lands after the worker looked for it finds the pid it published, and is heard', WAITED, async (t) => {
  const dir = root();
  const ran = path.join(dir, 'ran');
  const ops = detachedOps(sh(`touch ${ran}; sleep 30`), dir, HOOKED);
  const pid = await spawnFrozenBeforePublish(t, ops, dir, 'ae/t4/4');
  const write = fs.writeFileSync;
  let held = false;
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- the child ends as the stop is written: a race
  (fs as { writeFileSync: typeof fs.writeFileSync }).writeFileSync = (f: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
    if (typeof f === 'string' && f.endsWith('.stop') && !held) {
      held = true;
      process.kill(pid, 'SIGCONT');
      const wait = new Int32Array(new SharedArrayBuffer(4));
      for (const bound = performance.now() + 10_000; !fs.existsSync(ran);) {
        if (performance.now() > bound) break;
        Atomics.wait(wait, 0, 0, 20);
      }
    }
    return (write as (...a: unknown[]) => void)(f, ...rest);
  };
  let heard = false;
  try {
    try {
      await Effect.runPromise(ops.stop('ae/t4/4'));
    } finally {
      fs.writeFileSync = write;
    }
    assert.equal(held, true, 'the stop wrote its marker');
    assert.equal(fs.existsSync(ran), true, 'the harness started before the marker was written');
    await settle(t, ops, 'ae/t4/4', 'canceled');
    heard = true;
  } finally {
    if (!heard) {
      for (const sig of ['SIGCONT', 'SIGKILL'] as const)
        try {
          process.kill(pid, sig);
        } catch {}
      await Effect.runPromise(ops.stop('ae/t4/4'));
    }
  }
});

test('THE LEASE: a run file whose heartbeat stopped is reported dead, not running', async () => {
  const dir = root();
  const ops = detachedOps(sh('true'), dir);
  const runs = path.join(dir, 'runs', 'sh');
  fs.mkdirSync(runs, { recursive: true });

  const write = (heartbeatAgoMs: number) =>
    fs.writeFileSync(
      path.join(runs, 'ae_t5_1.json'),
      JSON.stringify({
        name: 'ae/t5/1',
        state: 'working',
        pid: 999999,
        logFile: '/dev/null',
        heartbeatAt: new Date(Date.now() - heartbeatAgoMs).toISOString(),
      }),
    );

  write(1_000);
  assert.equal((await Effect.runPromise(ops.observe)).get('ae/t5/1')?.state, 'working', 'a fresh beat is alive');

  write(STALE_MS + 10 * 60_000);
  assert.equal((await Effect.runPromise(ops.observe)).get('ae/t5/1')?.state, 'failed', 'a stopped beat is dead');
});

test('THE LEASE runs on the monotonic clock: a live worker is working whatever the wall clock stepped', WAITED, async (t) => {
  const dir = root();
  const ops = detachedOps(sh('sleep 30'), dir);
  await Effect.runPromise(ops.spawn(req('ae/m1/1', dir)));
  await settle(t, ops, 'ae/m1/1', 'working');
  stepClock(t, STALE_MS + 30_000);
  assert.equal((await Effect.runPromise(ops.observe)).get('ae/m1/1')?.state, 'working', 'a wall clock stepped forward ends no lease');
  await Effect.runPromise(ops.stop('ae/m1/1'));
  await settle(t, ops, 'ae/m1/1', 'canceled');
});

test('THE LEASE refused on the monotonic clock: a beat 31s old in this boot is dead under a fresh heartbeatAt; one of another boot is read off heartbeatAt', async () => {
  const dir = root();
  const ops = detachedOps(sh('true'), dir);
  const runs = path.join(dir, 'runs', 'sh');
  fs.mkdirSync(runs, { recursive: true });
  const here = monoNow();
  assert.ok(here, 'this machine says its boot id');
  const write = (heartbeatAgoMs: number, beat: { boot: string; ms: number }) =>
    fs.writeFileSync(
      path.join(runs, 'ae_m2_1.json'),
      JSON.stringify({
        name: 'ae/m2/1',
        state: 'working',
        pid: 999999,
        logFile: '/dev/null',
        heartbeatAt: new Date(Date.now() - heartbeatAgoMs).toISOString(),
        beat,
      }),
    );
  const seen = async () => (await Effect.runPromise(ops.observe)).get('ae/m2/1')?.state;

  write(0, { boot: here.boot, ms: monoNow()!.ms - STALE_MS - 1_000 });
  assert.equal(await seen(), 'failed', 'a beat past the lease in this boot is dead, however fresh its heartbeatAt');
  write(0, { boot: here.boot, ms: monoNow()!.ms });
  assert.equal(await seen(), 'working', 'a fresh beat in this boot is alive');
  write(STALE_MS + 10 * 60_000, { boot: `${here.boot}-another`, ms: monoNow()!.ms });
  assert.equal(await seen(), 'failed', 'a beat of another boot is not compared: its heartbeatAt answers, and it is stale');
  write(0, { boot: `${here.boot}-another`, ms: 0 });
  assert.equal(await seen(), 'working', 'a beat of another boot is not compared: its heartbeatAt answers, and it is fresh');
});

test(
  'the spawn and the worker each beat on the monotonic clock of this boot, and every write of the worker beats again',
  WAITED,
  async (t) => {
    const dir = root();
    const ops = detachedOps(sh('sleep 30'), dir, QUICK);
    await Effect.runPromise(ops.spawn(req('ae/m3/1', dir)));
    const file = path.join(dir, 'runs', 'sh', 'ae_m3_1.json');
    const read = () =>
      JSON.parse(fs.readFileSync(file, 'utf8')) as { pid: number; heartbeatAt: string; beat?: { boot: string; ms: number } };
    const spawned = read();
    assert.equal(spawned.pid, 0, 'read as the spawn wrote it, before the worker');
    assert.equal(spawned.beat?.boot, monoNow()?.boot, 'the spawn beats in this boot');
    await settle(t, ops, 'ae/m3/1', 'working');
    let worker = read();
    await until(
      t,
      () => {
        try {
          worker = read();
        } catch {}
        return worker.pid !== 0;
      },
      'the worker publishes its pid',
      { everyMs: 50 },
    );
    assert.equal(worker.beat?.boot, monoNow()?.boot, 'the worker beats in this boot');
    assert.ok(worker.beat!.ms > spawned.beat!.ms, 'the worker writes a beat of its own, not the one the spawn left');
    let later = worker;
    await until(
      t,
      () => {
        try {
          later = read();
        } catch {}
        return later.heartbeatAt !== worker.heartbeatAt;
      },
      'the worker writes its run file again',
      { everyMs: 100 },
    );
    assert.ok(later.beat!.ms > worker.beat!.ms, 'a later write beats again, not only the first');
    await Effect.runPromise(ops.stop('ae/m3/1'));
    await settle(t, ops, 'ae/m3/1', 'canceled');
  },
);

/**
 * A harness that reads its messages on its stdin: each line it reads is appended to `heard` in its cwd; `end` makes it
 * print its closing line, and `end and linger` the same, after which it runs on for a minute once its stdin ends; its
 * stdin ended, it writes `EOF` and exits. Nothing ending its stdin, it exits after two minutes all the same: a test killed
 * before its hooks run leaves nobody to stop it.
 */
const listener = (dir: string) => {
  const script = path.join(dir, 'listener.cjs');
  fs.writeFileSync(
    script,
    `
const fs = require('node:fs');
setTimeout(() => process.exit(0), 120_000).unref();
let got = '', linger = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  got += d;
  for (let nl = got.indexOf('\\n'); nl !== -1; nl = got.indexOf('\\n')) {
    const line = got.slice(0, nl);
    got = got.slice(nl + 1);
    fs.appendFileSync('heard', line + '\\n');
    const said = JSON.parse(line).said;
    if (said === 'end' || said === 'end and linger') {
      linger = said === 'end and linger';
      process.stdout.write(JSON.stringify({ n: 1, kind: 'end' }) + '\\n');
    }
  }
});
process.stdin.on('end', () => { fs.appendFileSync('heard', 'EOF\\n'); setTimeout(() => process.exit(0), linger ? 60_000 : 0); });
`,
  );
  return {
    name: 'in',
    can: [],
    command: () => ({ cmd: process.execPath, args: [script] }),
    input: { line: (text) => JSON.stringify({ said: text }), closesOn: { key: 'kind', value: 'end' } },
  } satisfies HarnessSpec;
};

const heardIn = (cwd: string) => {
  try {
    return fs
      .readFileSync(path.join(cwd, 'heard'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => (l === 'EOF' ? l : (JSON.parse(l).said as string)));
  } catch {
    return [];
  }
};
/** Until `ok` holds, in test `t`, looked at every 25ms. */
const listened = (t: Waiter, ok: () => boolean, what: string) => until(t, ok, what, { everyMs: 25 });
const runOf = (dir: string, name: string) =>
  JSON.parse(fs.readFileSync(path.join(dir, 'runs', 'in', `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`), 'utf8')) as {
    state: string;
    inputAt?: number;
    inputClosed?: true;
    input?: { from: number };
  };
const inboxOf = (dir: string, name: string) => path.join(dir, 'runs', 'in', `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.inbox.jsonl`);
const say = (ops: ReturnType<typeof detachedOps>, name: string, text: string) =>
  Effect.runPromise(ops.say!({ name, sessionId: name }, text));
/** Says `text` to `name`, and asserts it is refused by the runner's `say` with a message that matches `pattern`, for the reason `why`. */
const sayRefused = async (ops: ReturnType<typeof detachedOps>, name: string, text: string, why?: string) => {
  const e = await Effect.runPromise(Effect.flip(ops.say!({ name, sessionId: name }, text)));
  assert.deepEqual([e._tag, e.verb], ['RunnerError', 'say'], why);
};
const stopped = async (t: Waiter, ops: ReturnType<typeof detachedOps>, name: string) => {
  await Effect.runPromise(ops.stop(name));
  await settle(t, ops, name, 'canceled');
};

/**
 * How long a test waits for the worker to have looked at the inbox: over two of the worker's `INBOX_MS` (500, a bound with no seam), so
 * a timer that fires late still leaves one look inside the wait. Shortened only through a seam for `INBOX_MS`, never by a thinner margin.
 */
const INBOX_LOOKED_MS = 1_200;

describe('a harness that reads its stdin hears its brief, then each word said, until its closing line closes its input', WAITED, () => {
  let dir!: string;
  let one!: string;
  let own!: string;
  let ops!: import('../src/index.ts').RunnerOps;
  beforeAll(() => {
    const t = teardowns();
    dir = root();
    one = path.join(dir, 'one');
    own = path.join(dir, 'own');
    fs.mkdirSync(one);
    fs.mkdirSync(own);
    ops = detachedOps(listener(dir), dir);
    return t.end;
  });
  const s = story(test);
  s.test("a harness that reads its stdin is given its brief's line first, then each word said, in order", async (sub) => {
    await Effect.runPromise(ops.spawn({ name: 'ae/i1/1', brief: 'the brief', cwd: one }));
    await Effect.runPromise(ops.spawn({ name: 'ae/i3/1', brief: 'end', cwd: own }));
    await listened(sub, () => heardIn(one).length === 1, 'the brief read');
    await say(ops, 'ae/i1/1', 'first');
    await say(ops, 'ae/i1/1', 'second');
    await listened(sub, () => heardIn(one).length === 3, 'the words read');
    assert.deepEqual(heardIn(one), ['the brief', 'first', 'second']);
    assert.equal(runOf(dir, 'ae/i1/1').inputAt, fs.statSync(inboxOf(dir, 'ae/i1/1')).size, 'how far it has written on, on the run file');
  });
  s.test('a line half appended waits for its end, and is written on whole, once', async (sub) => {
    fs.appendFileSync(inboxOf(dir, 'ae/i1/1'), '{"said":"par');
    await new Promise((r) => setTimeout(r, INBOX_LOOKED_MS));
    fs.appendFileSync(inboxOf(dir, 'ae/i1/1'), 'ted"}\n');
    await listened(sub, () => heardIn(one).length === 4, 'the line once whole');
    assert.equal(heardIn(one)[3], 'parted', 'written on whole, once');
  });
  s.test('the closing line closes its input: said on the run file, its stdin ended, the harness still running', async (sub) => {
    await say(ops, 'ae/i1/1', 'end and linger');
    await listened(sub, () => heardIn(one).includes('EOF'), 'its stdin ended at its closing line');
    const run = runOf(dir, 'ae/i1/1');
    assert.equal(run.inputClosed, true);
    assert.equal(run.state, 'working', 'still running: it ends when it likes');
  });
  s.test('a word said after the close is refused, and one appended behind its back is neither written on nor counted', async () => {
    await sayRefused(ops, 'ae/i1/1', 'more');
    const size = fs.statSync(inboxOf(dir, 'ae/i1/1')).size;
    fs.appendFileSync(inboxOf(dir, 'ae/i1/1'), '{"said":"behind its back"}\n');
    await new Promise((r) => setTimeout(r, INBOX_LOOKED_MS));
    assert.deepEqual(
      heardIn(one),
      ['the brief', 'first', 'second', 'parted', 'end and linger', 'EOF'],
      'nothing written on after the close',
    );
    assert.equal(runOf(dir, 'ae/i1/1').inputAt, size, 'nor counted as written');
  });
  s.test('a harness closing its input on its own words ends its run: done, its stdin ended by the worker', async (sub) => {
    await settle(sub, ops, 'ae/i3/1', 'completed');
    assert.deepEqual(heardIn(own), ['end', 'EOF']);
    await sayRefused(ops, 'ae/i3/1', 'late');
  });
  s.test('a stop ends the one that lingers', async (sub) => {
    await stopped(sub, ops, 'ae/i1/1');
  });
});

test(
  'a worker started again on its run file writes no word twice: it goes on from where the one before had written on',
  WAITED,
  async (t) => {
    const dir = root();
    const first = path.join(dir, 'first');
    const again = path.join(dir, 'again');
    fs.mkdirSync(first);
    fs.mkdirSync(again);
    const ops = detachedOps(listener(dir), dir);
    await Effect.runPromise(ops.spawn({ name: 'ae/i4/1', brief: 'b', cwd: first }));
    await listened(t, () => heardIn(first).length === 1, 'the brief read');
    await say(ops, 'ae/i4/1', 'one');
    await listened(t, () => heardIn(first).length === 2, 'one read');
    await stopped(t, ops, 'ae/i4/1');

    const file = path.join(dir, 'runs', 'in', 'ae_i4_1.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), cwd: again }));
    const worker = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'bin', 'ae-worker.ts');
    execFileSync(process.execPath, [
      '-e',
      `require('node:child_process').spawn(process.execPath, [${JSON.stringify(worker)}, ${JSON.stringify(file)}], { detached: true, stdio: 'ignore' }).unref()`,
    ]);
    await listened(t, () => heardIn(again).length === 1, 'the brief read again');
    assert.equal(runOf(dir, 'ae/i4/1').inputClosed, undefined, 'its worker started again by hand on the same run file: its input open');
    await say(ops, 'ae/i4/1', 'two');
    await listened(t, () => heardIn(again).length === 2, 'two read');
    assert.deepEqual(heardIn(again), ['b', 'two'], 'the words the one before wrote on are not written again');
    await stopped(t, ops, 'ae/i4/1');
  },
);

test('a run spawned again under the name starts past what was said to the one before it', WAITED, async (t) => {
  const dir = root();
  const first = path.join(dir, 'first');
  const again = path.join(dir, 'again');
  fs.mkdirSync(first);
  fs.mkdirSync(again);
  const ops = detachedOps(listener(dir), dir);
  await Effect.runPromise(ops.spawn({ name: 'ae/i5/1', brief: 'b', cwd: first }));
  await listened(t, () => heardIn(first).length === 1, 'the brief read');
  await say(ops, 'ae/i5/1', 'one');
  await listened(t, () => heardIn(first).length === 2, 'one read');
  await stopped(t, ops, 'ae/i5/1');
  await sayRefused(ops, 'ae/i5/1', 'between', 'said while nothing ran: nothing appended for the next run to read');

  await Effect.runPromise(ops.spawn({ name: 'ae/i5/1', brief: 'b2', cwd: again }));
  assert.equal(runOf(dir, 'ae/i5/1').input?.from, fs.statSync(inboxOf(dir, 'ae/i5/1')).size, 'from the end of the inbox as it was');
  await listened(t, () => heardIn(again).length === 1, 'the brief read');
  await say(ops, 'ae/i5/1', 'two');
  await listened(t, () => heardIn(again).length === 2, 'two read');
  assert.deepEqual(heardIn(again), ['b2', 'two']);
  await stopped(t, ops, 'ae/i5/1');
});

/** A run file of the listener's spec under `dir`, as a worker that beats leaves it, with `patch` laid over; answers its folder. */
const listenerRun = (dir: string, name: string, patch: object = {}) => {
  const runs = path.join(dir, 'runs', 'in');
  fs.mkdirSync(runs, { recursive: true });
  fs.writeFileSync(
    path.join(runs, `${name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`),
    JSON.stringify({ name, state: 'working', pid: 999999, logFile: '/dev/null', heartbeatAt: new Date().toISOString(), ...patch }),
  );
  return runs;
};
/** The way in a worker writes on its run file. */
const WAY_IN = { first: '', inbox: '', from: 0, closesOn: { key: 'kind', value: 'end' } };

describe('say: refused, with nothing appended, where no worker would write the words on — and a run file in no shape a worker writes is no session', () => {
  test('a harness that reads nothing on its stdin has no say', () => {
    assert.equal(detachedOps(sh('true'), root()).say, undefined);
  });
  test('a name with no run of it', async () => {
    const dir = root();
    await sayRefused(detachedOps(listener(dir), dir), 'ae/i6/1', 'hello');
  });
  test('a run started before its harness took words: working, beating, and nothing on it to write words on with', async () => {
    const dir = root();
    listenerRun(dir, 'ae/i6/1');
    await sayRefused(detachedOps(listener(dir), dir), 'ae/i6/1', 'hello');
  });
  test('a run file another name folds onto is not the run asked for', async () => {
    const dir = root();
    listenerRun(dir, 'ae/i6/1');
    await sayRefused(detachedOps(listener(dir), dir), 'ae-i6/1', 'hello');
  });
  test('a run whose worker stopped beating is not working', async () => {
    const dir = root();
    listenerRun(dir, 'ae/i6/1', { heartbeatAt: new Date(Date.now() - STALE_MS - 10 * 60_000).toISOString(), input: WAY_IN });
    await sayRefused(detachedOps(listener(dir), dir), 'ae/i6/1', 'hello');
  });
  test("a line break the harness's line keeps would reach it as two lines; one line is appended alone", async () => {
    const dir = root();
    listenerRun(dir, 'ae/i6/1', { input: WAY_IN });
    const raw = detachedOps({ ...listener(dir), input: { line: (text) => text, closesOn: { key: 'kind', value: 'end' } } }, dir);
    const e = await Effect.runPromise(Effect.flip(raw.say!({ name: 'ae/i6/1', sessionId: 'ae/i6/1' }, 'one\ntwo')));
    assert.deepEqual([e._tag, e.verb], ['RunnerError', 'say']);
    await Effect.runPromise(raw.say!({ name: 'ae/i6/1', sessionId: 'ae/i6/1' }, 'one line'));
    assert.equal(fs.readFileSync(inboxOf(dir, 'ae/i6/1'), 'utf8'), 'one line\n', 'only the words that make one line were appended');
  });
  test('a whole run file is a session: seen and found', async () => {
    const dir = root();
    listenerRun(dir, 'ae/i7/1', { input: WAY_IN });
    assert.equal((await Effect.runPromise(detachedOps(listener(dir), dir).observe)).get('ae/i7/1')?.state, 'working');
    assert.deepEqual(await Effect.runPromise(detachedFind(listener(dir), dir)('ae/i7/1')), { sessionId: 'ae/i7/1' });
  });
  for (const [patch, field] of [
    [{ pid: 'x' }, 'pid'],
    [{ heartbeatAt: undefined }, 'heartbeatAt'],
    [{ input: { ...WAY_IN, from: '0' } }, 'input.from'],
  ] as const)
    test(`a run file whose ${field} is wrong is not seen, not found, and told nothing, naming the field`, async () => {
      const dir = root();
      listenerRun(dir, 'ae/i7/1', { input: WAY_IN, ...patch });
      const ops = detachedOps(listener(dir), dir);
      assert.equal((await Effect.runPromise(ops.observe)).get('ae/i7/1'), undefined, 'not seen');
      assert.equal(await Effect.runPromise(detachedFind(listener(dir), dir)('ae/i7/1')), undefined, 'nor found');
      await sayRefused(ops, 'ae/i7/1', 'hello');
    });
  test('a run file not JSON yet: say it again in a moment, and nothing was appended', async () => {
    const dir = root();
    const runs = listenerRun(dir, 'ae/i7/1');
    fs.writeFileSync(path.join(runs, 'ae_i7_1.json'), '{"name": "ae/i7/1", "sta');
    await sayRefused(detachedOps(listener(dir), dir), 'ae/i7/1', 'hello');
    assert.equal(fs.existsSync(inboxOf(dir, 'ae/i7/1')), false, 'and nothing was appended');
  });
});

describe('a composite of harnesses routes every verb to the harness that owns the session, and one that fails blinds no other', () => {
  let a!: Map<string, Sighting>;
  let b!: Map<string, Sighting>;
  let c!: Map<string, Sighting>;
  let alpha!: ReturnType<typeof telling>;
  let ops!: import('../src/index.ts').RunnerOps;
  beforeAll(() => {
    const t = teardowns();
    a = new Map<string, Sighting>([['ae/x/1', { sessionId: 's-a', state: 'working' }]]);
    b = new Map<string, Sighting>([['ae/y/1', { sessionId: 's-b', state: 'completed' }]]);
    c = new Map<string, Sighting>([['ae/z/1', { sessionId: 's-c', state: 'working' }]]);
    alpha = {
      ...telling('alpha', a),
      release: (seen: Sighting) =>
        Effect.sync(() => {
          released.push(seen.sessionId);
        }),
    };
    ops = composite({ alpha, beta: telling('beta', b), gamma: testOps({ sessions: c }) }, 'alpha');
    return t.end;
  });
  const s = story(test);
  const told: Record<string, string[]> = {};
  const released: string[] = [];
  const telling = (name: string, sessions: Map<string, Sighting>) => ({
    ...testOps({ sessions }),
    observeFor: (expected: readonly { name: string }[]) =>
      Effect.sync(() => {
        told[name] = expected.map((e) => e.name);
        return { seen: new Map(sessions), unread: new Set<string>() };
      }),
  });
  s.test('before a pass has said whose a session is, a release is sent to nobody, the fallback least of all', async () => {
    await Effect.runPromise(ops.release!({ sessionId: 's-b', state: 'completed' }, {}));
    assert.deepEqual(released, []);
  });
  s.test('the composite sends each task to the harness it asked for, and one that names none to the fallback', async () => {
    await Effect.runPromise(ops.spawn({ name: 'ae/p/1', brief: '', cwd: '/', harness: 'beta' }));
    await Effect.runPromise(ops.spawn({ name: 'ae/q/1', brief: '', cwd: '/' }));
    assert.deepEqual([...a.keys()], ['ae/x/1', 'ae/q/1'], 'a task that names no harness goes to the fallback');
    assert.deepEqual([...b.keys()], ['ae/y/1', 'ae/p/1']);
    assert.deepEqual([...c.keys()], ['ae/z/1']);
  });
  s.test('the composite tells each harness only the sessions routed to it, and lists one that cannot be told in full', async () => {
    const merged = await Effect.runPromise(
      ops.observeFor!([
        { name: 'ae/x/1', harness: 'alpha' },
        { name: 'ae/y/1', harness: 'beta' },
        { name: 'ae/w/1' },
        { name: 'ae/v/1', harness: 'gone' },
      ]),
    );
    assert.deepEqual(told, { alpha: ['ae/x/1', 'ae/w/1'], beta: ['ae/y/1'] }, 'no harness is the fallback, where its spawn went');
    assert.deepEqual(
      [...merged.seen.keys()].sort(),
      ['ae/p/1', 'ae/q/1', 'ae/x/1', 'ae/y/1', 'ae/z/1'],
      'a harness without the verb is observed all the same',
    );
    assert.deepEqual(merged.unread, new Set(['ae/v/1']), 'a harness not here is read by nobody: its name is neither there nor gone');
    await Effect.runPromise(ops.stop('s-b'));
    assert.equal(b.get('ae/y/1')?.state, 'canceled', 'and who owns what is learned from it, as from observe');
    assert.equal(a.get('ae/x/1')?.state, 'working', 'alpha was not told');
  });
  s.test('the composite merges what every harness sees into one map, and routes stop to whichever harness owns that session', async () => {
    c.set('ae/u/1', { sessionId: 's-u', state: 'working' });
    const merged = await Effect.runPromise(ops.observe);
    assert.deepEqual([...merged.keys()].sort(), ['ae/p/1', 'ae/q/1', 'ae/u/1', 'ae/x/1', 'ae/y/1', 'ae/z/1']);
    assert.equal(merged.get('ae/y/1')?.state, 'canceled', "beta's own sighting");
    await Effect.runPromise(ops.stop('s-u'));
    assert.equal(c.get('ae/u/1')?.state, 'canceled', 'gamma was told, learned from observe');
    assert.equal(a.get('ae/x/1')?.state, 'working', 'alpha was not');
  });
  s.test('the composite sends a release only to the harness that reported the session — never to the fallback', async () => {
    await Effect.runPromise(ops.release!({ sessionId: 's-b', state: 'completed' }, {}));
    assert.deepEqual(released, [], 'beta has no release, so there is nothing to do');
    await Effect.runPromise(ops.release!({ sessionId: 's-a', state: 'completed' }, {}));
    assert.deepEqual(released, ['s-a']);
  });
  s.test('a task on a harness the composite does not have is spawned nowhere: refused, and never on the fallback', async () => {
    const e = await Effect.runPromise(Effect.flip(ops.spawn({ name: 'ae/v/1', brief: '', cwd: '/', harness: 'a2a:reviewer' })));
    assert.equal(e.refused, true, 'nothing started, so the attempt ends `unstartable`');
    assert.deepEqual([...a.keys()], ['ae/x/1', 'ae/q/1'], 'the fallback was not handed it');
    assert.equal(
      ops.refuses?.({ brief: '', cwd: '/', harness: 'a2a:reviewer' }),
      undefined,
      "and no other harness's vocabulary is asked of it",
    );
  });
  s.test('a harness the composite cannot read leaves the names routed to it unread, and the others are read as ever', async () => {
    const failing = (verb: string) => Effect.fail(new RunnerError({ verb, message: 'claude agents: timed out' }));
    const broken = { ...testOps({ sessions: new Map() }), observe: failing('observe'), observeFor: () => failing('observeFor') };
    const plain = { ...testOps({ sessions: new Map() }), observe: failing('observe') };
    const blind = composite({ alpha: testOps({ sessions: a }), beta: broken, gamma: plain }, 'alpha');
    const o = await Effect.runPromise(
      blind.observeFor([
        { name: 'ae/x/1', harness: 'alpha' },
        { name: 'ae/w/1', harness: 'alpha' },
        { name: 'ae/y/1', harness: 'beta' },
        { name: 'ae/z/1', harness: 'gamma' },
      ]),
    );
    assert.deepEqual([...o.seen.keys()], ['ae/x/1', 'ae/q/1'], 'the harnesses that answered still arrive');
    assert.deepEqual(
      o.unread,
      new Set(['ae/y/1', 'ae/z/1']),
      'each unread harness leaves its own names unread, by either verb; one that answered leaves none',
    );
    assert.equal(o.unreadWhy, undefined, 'a harness whose look failed says why on `why`, of no session alone');
    assert.deepEqual(
      [...(await Effect.runPromise(blind.observe)).keys()],
      ['ae/x/1', 'ae/q/1'],
      'a full listing reads an unread harness as nothing, as views do',
    );
  });
  s.test('one harness failing to answer does not blind the engine to the others', async () => {
    const down = { ...testOps(), observe: Effect.die(new Error('harness is down')) };
    const merged = await Effect.runPromise(composite({ alpha: testOps({ sessions: a }), beta: down }, 'alpha').observe);
    assert.deepEqual([...merged.keys()], ['ae/x/1', 'ae/q/1']);
  });
});

/** A finished Codex run `name` written into `dir` as its worker leaves it, its output `lines`. */
const codexRun = (dir: string, name: string, lines: object[]) => {
  const runs = path.join(dir, 'runs', 'codex');
  fs.mkdirSync(runs, { recursive: true });
  const base = path.join(runs, name.replace(/[^a-zA-Z0-9]+/g, '_'));
  const run = { name, state: 'done', pid: 999999, exitCode: 0, logFile: `${base}.log`, heartbeatAt: new Date().toISOString() };
  fs.writeFileSync(`${base}.json`, JSON.stringify(run));
  fs.writeFileSync(`${base}.log`, ['Reading additional input from stdin...', ...lines.map((l) => JSON.stringify(l))].join('\n'));
  return `${base}.log`;
};
const CODEX_USED = { input_tokens: 1200, cached_input_tokens: 1000, cache_write_input_tokens: 0, output_tokens: 80 };

/** `read` throws, or a failure of the test when it reads the output instead. */
const refusedWith = (read: () => HarnessOutput) => {
  try {
    assert.fail(`read as ${JSON.stringify(read())}, never refused`);
  } catch (e) {
    if (e instanceof assert.AssertionError) throw e;
    assert.ok(e instanceof Error);
  }
};

/** The refusal of a Claude Code line, as `printedLinesOf` words it: the line, its kind, its field and what is there, and the fix. */
const printedRefusal = (line: number, kind: string, field: string, found: string) =>
  `line ${line} of the session's output is ${kind} line whose \`${field}\` ${found}. An output that holds it is refused, never read` +
  " as saying nothing: run a Claude Code whose output this runtime reads — the lines a job's own" +
  " process prints from the Agent SDK's messages — or a runtime whose schema for the line in" +
  ' `PRINTED` (`harness/claude/stream.ts`) reads this one.';

/** A Claude Code job `name` written into `dir` as its worker leaves it, in `state`: its output a line of stderr, then `lines`. */
const claudeRun = (dir: string, name: string, lines: string[], state: 'working' | 'done' = 'done') => {
  const runs = path.join(dir, 'runs', 'claude');
  fs.mkdirSync(runs, { recursive: true });
  const base = path.join(runs, name.replace(/[^a-zA-Z0-9]+/g, '_'));
  const ended = state === 'done' ? { exitCode: 0 } : {};
  const run = { name, state, pid: 999999, ...ended, logFile: `${base}.log`, heartbeatAt: new Date().toISOString() };
  fs.writeFileSync(`${base}.json`, JSON.stringify(run));
  fs.writeFileSync(`${base}.log`, ['a warning on stderr', ...lines].join('\n'));
  return `${base}.log`;
};

/**
 * A Claude Code job whose output `lines` holds a line that does not decode, looked at while it works and once it has ended,
 * beside a job that reads: through the composite, unread at work and failed once ended, with no closeout; and the warning, which
 * is `outputRefusalOf`'s sentence over the refusal `words`.
 */
const refusedClaudeRun = async (lines: string[], words: string) => {
  const dir = root();
  const log = claudeRun(dir, 'ae/j1/1', lines, 'working');
  claudeRun(dir, 'ae/j0/1', [stream.init, resultLine({ structured_output: { outcome: 'done' } })]);
  const other = new Map<string, Sighting>([['ae/x/1', { sessionId: 's-a', state: 'working' }]]);
  const ops = composite({ claude: detachedOps(claudeJob, dir), alpha: testOps({ sessions: other }) }, 'alpha');
  const expected = [
    { name: 'ae/j1/1', harness: 'claude' },
    { name: 'ae/j0/1', harness: 'claude' },
    { name: 'ae/x/1', harness: 'alpha' },
  ];
  const working = await Effect.runPromise(ops.observeFor(expected));
  assert.deepEqual(working.unread, new Set(['ae/j1/1']), 'at work: neither there nor gone, never a job that said nothing');
  assert.deepEqual([...working.seen.keys()].sort(), ['ae/j0/1', 'ae/x/1']);

  claudeRun(dir, 'ae/j1/1', lines);
  const { value, warnings } = await warned(detachedOps(claudeJob, dir).observe);
  assert.deepEqual(
    value.get('ae/j1/1'),
    { sessionId: 'ae/j1/1', state: 'failed', nativeId: undefined, closeout: undefined, exitCode: 0 },
    'ended, so failed: never completed, and nothing its output says',
  );
  assert.deepEqual(value.get('ae/j0/1')?.closeout?.payload, { outcome: 'done' }, 'the harness’s other run is read');
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]?.startsWith(`claude: \`ae/j1/1\`'s output, ${log}, cannot be read: ${words}`), warnings[0]);
  assert.ok(warnings[0]?.endsWith('`ae forget` lets this session go.'), warnings[0]);
  const ended = await Effect.runPromise(ops.observeFor(expected));
  assert.deepEqual(ended.unread, new Set(), 'once ended it is read');
  assert.equal(ended.seen.get('ae/j1/1')?.state, 'failed');
};

/** A run file in `dir`'s runs of `harness` (`sh`), as a worker leaves it once its harness has exited 0, with `log` as its output. */
const doneRun = (dir: string, name: string, patch: object = {}, log = resultLine({ total_cost_usd: 0.01 }), harness = 'sh') => {
  const runs = path.join(dir, 'runs', harness);
  fs.mkdirSync(runs, { recursive: true });
  const file = name.replace(/[^a-zA-Z0-9]+/g, '_');
  const at = '2026-09-23T12:00:00Z';
  fs.writeFileSync(
    path.join(runs, `${file}.json`),
    JSON.stringify({ name, state: 'done', exitCode: 0, pid: 999999, logFile: '/dev/null', startedAt: at, heartbeatAt: at, ...patch }),
  );
  fs.writeFileSync(path.join(runs, `${file}.log`), log);
};

describe('observe: a run whose output does not decode is unread while it works and failed once it has ended, never absent, and says why', () => {
  test('REFUSED: a Codex run whose stream does not decode is read as failed alone, and why is said in words naming the session, the line, the event, the field and the fix', async () => {
    const dir = root();
    const log = codexRun(dir, 'ae/c1/1', [
      { type: 'turn.started' },
      { type: 'turn.completed', usage: { ...CODEX_USED, input_tokens: 'many' } },
    ]);
    codexRun(dir, 'ae/c0/1', [{ type: 'turn.started' }, { type: 'turn.completed', usage: CODEX_USED }]);
    const { value, warnings } = await warned(detachedOps(codex, dir).observe);
    assert.deepEqual(
      value.get('ae/c1/1'),
      { sessionId: 'ae/c1/1', state: 'failed', nativeId: undefined, closeout: undefined, exitCode: 0 },
      'ended, so failed: never completed, and nothing its output says',
    );
    assert.equal(value.get('ae/c0/1')?.state, 'completed', 'the harness’s other run is read');
    assert.deepEqual(warnings, [
      `codex: \`ae/c1/1\`'s output, ${log}, cannot be read: line 3 of the \`codex exec --json\` stream is a \`turn.completed\` event whose \`usage.input_tokens\` is "many", where Codex prints number. Run a Codex whose \`exec --json\` stream this runtime reads, or a runtime whose \`CodexEventSchema\` (\`harness/codex/stream.ts\`) reads this one. It is unread while its process runs, and read as failed once it has ended; the other sessions of codex are read. Once its task has settled, \`ae forget\` lets this session go.`,
    ]);

    codexRun(dir, 'ae/c1/1', [{ type: 'turn.started' }, { type: 'turn.completed', usage: CODEX_USED }]);
    const seen = (await Effect.runPromise(detachedOps(codex, dir).observe)).get('ae/c1/1');
    assert.deepEqual(
      seen,
      {
        sessionId: 'ae/c1/1',
        state: 'completed',
        nativeId: undefined,
        closeout: undefined,
        exitCode: 0,
        usage: { toolCalls: 0, inputTokens: 1200, uncachedTokens: 200, cacheWriteTokens: 0, cacheReadTokens: 1000, outputTokens: 80 },
      },
      'a stream that decodes is observed as ever, field for field',
    );
  });
  test('a Codex stream that does not decode, through the composite: a run at work is unread, the other harness’s read, and failed once it has ended', async () => {
    const dir = root();
    const bad = [{ type: 'turn.started' }, { type: 'item.completed', item: { id: '', type: 'agent_message' } }];
    const log = codexRun(dir, 'ae/c2/1', bad);
    const file = log.replace(/\.log$/, '.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), state: 'working', exitCode: undefined }));
    const other = new Map<string, Sighting>([['ae/x/1', { sessionId: 's-a', state: 'working' }]]);
    const ops = composite({ codex: detachedOps(codex, dir), alpha: testOps({ sessions: other }) }, 'alpha');
    const expected = [
      { name: 'ae/c2/1', harness: 'codex' },
      { name: 'ae/x/1', harness: 'alpha' },
    ];
    const working = await Effect.runPromise(ops.observeFor(expected));
    assert.deepEqual([...working.seen.keys()], ['ae/x/1']);
    assert.deepEqual(working.unread, new Set(['ae/c2/1']), 'neither there nor gone');
    assert.deepEqual([...(working.unreadWhy?.keys() ?? [])], ['ae/c2/1'], 'why, as its harness said it, through the composite');
    assert.ok(working.unreadWhy?.get('ae/c2/1')?.includes(log), working.unreadWhy?.get('ae/c2/1'));

    codexRun(dir, 'ae/c2/1', bad);
    const ended = await Effect.runPromise(ops.observeFor(expected));
    assert.deepEqual(ended.unread, new Set(), 'once ended it is read');
    assert.equal(ended.seen.get('ae/c2/1')?.state, 'failed');
    assert.equal(ended.seen.get('ae/x/1')?.state, 'working');
    assert.equal(ended.unreadWhy, undefined, 'read, so nothing said of why it is not');
  });
  test('REFUSED: a claude job whose result line says a cost that is no number, in words naming the line, the field and the fix', async () => {
    await refusedClaudeRun(
      [stream.init, resultLine({ structured_output: { outcome: 'done' }, total_cost_usd: 'a lot' })],
      printedRefusal(3, 'a `result`', 'total_cost_usd', 'is "a lot", where Claude Code prints number'),
    );
  });
  test('REFUSED: a claude job whose result line says its denials as no list, never a job denied nothing', async () => {
    await refusedClaudeRun(
      [stream.init, resultLine({ structured_output: { outcome: 'done' }, permission_denials: 'Write' })],
      printedRefusal(3, 'a `result`', 'permission_denials', 'is "Write", where Claude Code prints array'),
    );
  });
  test('REFUSED: a claude job whose permission_denied event names its call by a number', async () => {
    const denied = { ...JSON.parse(stream.denied('toolu_w', 'Write')), tool_use_id: 7 };
    await refusedClaudeRun(
      [
        stream.init,
        stream.calls(['toolu_w', 'Write', { file_path: '/tmp/outside/x.txt', content: 'hi' }]),
        JSON.stringify(denied),
        resultLine({ structured_output: { outcome: 'done' } }),
      ],
      printedRefusal(4, 'a `system` `permission_denied`', 'tool_use_id', 'is 7, where Claude Code prints string'),
    );
  });
  test('REFUSED: a run asked for whose output the spec refuses, naming the run and its output; through the composite, the names routed there are unread while they run', async () => {
    const dir = root();
    const spec: HarnessSpec = {
      ...sh('true'),
      readOutput: () => {
        throw new Error('no result line in it');
      },
    };
    doneRun(dir, 'ae/w/1', { state: 'working', heartbeatAt: new Date().toISOString() });
    doneRun(dir, 'ae/d/1');
    const ops = detachedOps(spec, dir);
    const { value, warnings } = await warned(ops.observeFor!([{ name: 'ae/w/1' }, { name: 'ae/d/1' }]));
    assert.deepEqual(value.unread, new Set(['ae/w/1']), 'at work: neither there nor gone');
    assert.equal(value.seen.get('ae/d/1')?.state, 'failed', 'ended: failed, never completed');
    assert.deepEqual(
      warnings.map((w) => w.split(' It is unread')[0]),
      ['ae_w_1', 'ae_d_1'].map(
        (f) =>
          `sh: \`${f.replace(/_/g, '/')}\`'s output, ${path.join(dir, 'runs', 'sh', `${f}.log`)}, cannot be read: no result line in it.`,
      ),
    );
    const other = new Map<string, Sighting>([['ae/o/1', { sessionId: 'o', state: 'working' }]]);
    const both = composite({ sh: ops, other: testOps({ sessions: other }) }, 'other');
    const told = await Effect.runPromise(
      both.observeFor([
        { name: 'ae/w/1', harness: 'sh' },
        { name: 'ae/o/1', harness: 'other' },
      ]),
    );
    assert.deepEqual(told.unread, new Set(['ae/w/1']));
    assert.deepEqual([...told.seen.keys()], ['ae/o/1']);
  });
});

test('a Codex stream refused is refused once per change of its output: an unchanged log is not decoded again on every pass', async () => {
  const dir = root();
  const log = codexRun(dir, 'ae/c3/1', [{ type: 'turn.started' }, { type: 'turn.completed', usage: { output_tokens: 5 } }]);
  let reads = 0;
  const counted: HarnessSpec = { ...codex, readOutput: (text) => (reads++, codex.readOutput!(text)) };
  const ops = detachedOps(counted, dir);
  for (const pass of [1, 2]) {
    const { value, warnings } = await warned(ops.observe);
    assert.equal(value.get('ae/c3/1')?.state, 'failed', `pass ${pass}`);
    assert.match(warnings[0] ?? '', /`usage\.input_tokens` is missing\./, `pass ${pass}: said on every look`);
  }
  assert.equal(reads, 1, 'read once, and the refusal kept');
  fs.appendFileSync(log, '\n');
  await Effect.runPromise(ops.observe);
  assert.equal(reads, 2, 'read again once its output changed');
});

test('a run file names the code its worker runs: the spawn writes this runtime’s IMAGE and the sighting carries it; one written before reads none', async () => {
  const dir = root();
  const ops = detachedOps(sh('sleep 5'), dir, QUICK);
  await Effect.runPromise(ops.spawn(req('ae/im1/1', dir)));
  try {
    const plan = JSON.parse(fs.readFileSync(runFileOf(dir, 'sh', 'ae/im1/1'), 'utf8')) as { image?: string };
    assert.equal(plan.image, IMAGE);
    assert.equal(IMAGE, fs.realpathSync(path.join(import.meta.dirname, '..')), 'the real folder of the runtime package');
    assert.equal((await Effect.runPromise(ops.observe)).get('ae/im1/1')?.image, IMAGE);
  } finally {
    await Effect.runPromise(ops.stop('ae/im1/1'));
  }
  claudeRun(dir, 'ae/im2/1', [stream.init, resultLine({})]);
  const before = (await Effect.runPromise(detachedOps(claudeJob, dir).observe)).get('ae/im2/1');
  assert.ok(before, 'the run written before is listed');
  assert.equal('image' in before, false);
});

test('a claude job whose output has stderr before its result and a line torn mid-write after it still says what its result says', async () => {
  const dir = root();
  const torn = stream.calls(['toolu_r', 'Read', { file_path: '/w/a.ts' }]).slice(0, -12);
  const lines = [stream.init, resultLine({ structured_output: { outcome: 'done' }, total_cost_usd: 0.2 }), torn];
  claudeRun(dir, 'ae/j2/1', lines);
  assert.deepEqual(claudeStreamOutput(['a warning on stderr', ...lines].join('\n')), {
    closeout: { payload: { outcome: 'done' } },
    usage: { costUsd: 0.2 },
    denials: [],
    skills: [],
    ranOn: MODEL,
    ranIn: 'default',
  });
  const { value, warnings } = await warned(detachedOps(claudeJob, dir).observe);
  assert.deepEqual(warnings, [], 'nothing refused: stderr and a torn line are no lines Claude Code printed whole');
  assert.equal(value.get('ae/j2/1')?.state, 'completed');
  assert.deepEqual(value.get('ae/j2/1')?.closeout?.payload, { outcome: 'done' });
  assert.deepEqual(value.get('ae/j2/1')?.usage, { costUsd: 0.2 });
});

describe('the detached argv, whole, per harness: at shipped defaults, with every option, and where an option moves the prompt', () => {
  const golden = [
    {
      name: 'codex at shipped defaults: workspace-write, no effort, no schema, the prompt last',
      argv: () => codex.command({ name: 'ae/t/1', brief: 'the prompt', cwd: '/r' }),
      cmd: 'codex',
      args: ['exec', '--json', '--skip-git-repo-check', '-C', '/r', '-s', 'workspace-write', 'the prompt'],
    },
    {
      name: "codex's worktree flag takes no value, so the prompt still follows it safely",
      argv: () => codex.command({ name: 'ae/t-abc/1', brief: 'the prompt', cwd: '/r', config: { worktree: true } }),
      cmd: 'codex',
      args: ['exec', '--json', '--skip-git-repo-check', '-C', '/r', '-s', 'workspace-write', '--worktree', 'the prompt'],
    },
    {
      name: 'codex is given the schema and an output file, and the prompt still comes last',
      argv: () =>
        codex.command(
          { name: 'ae/t/1', brief: 'the prompt', cwd: '/r', closeoutSchema: {} },
          { closeoutSchemaFile: '/board/s.schema.json', closeoutFile: '/board/s.closeout.json' },
        ),
      cmd: 'codex',
      args: [
        'exec',
        '--json',
        '--skip-git-repo-check',
        '-C',
        '/r',
        '-s',
        'workspace-write',
        '--output-schema',
        '/board/s.schema.json',
        '-o',
        '/board/s.closeout.json',
        'the prompt',
      ],
    },
    {
      name: 'a resumed codex task with every option puts every flag and override before `resume`, then the id, then the prompt — and no flag codex does not have',
      argv: () =>
        codex.command(
          {
            name: 'ae/t/2',
            brief: 'answer the review',
            cwd: '/wt',
            resumeFrom: 'abc-123',
            closeoutSchema: {},
            config: {
              worktree: true,
              effort: 'high',
              budgetUsd: 0.25,
              contextTokens: 200000,
              disallowedTools: ['SendMessage'],
              allowedTools: ['Write(**)'],
            },
          },
          { closeoutSchemaFile: '/b/s.json', closeoutFile: '/b/o.json', trustedDirs: ['/repo', '/wt'] },
        ),
      cmd: 'codex',
      args: [
        'exec',
        '--json',
        '--skip-git-repo-check',
        '-C',
        '/wt',
        '-s',
        'workspace-write',
        '--worktree',
        '--output-schema',
        '/b/s.json',
        '-o',
        '/b/o.json',
        '-c',
        'model_reasoning_effort="high"',
        '-c',
        'projects."/repo".trust_level="trusted"',
        '-c',
        'projects."/wt".trust_level="trusted"',
        'resume',
        'abc-123',
        'answer the review',
      ],
    },
    {
      name: 'a resumed codex session with a home of its own is told to read its sign-in from the file there, before `resume`',
      argv: () => codex.command({ name: 'ae/t/2', brief: 'the prompt', cwd: '/r', resumeFrom: 'abc-123', sessionFolder: '/run.own/codex' }),
      cmd: 'codex',
      args: [
        'exec',
        '--json',
        '--skip-git-repo-check',
        '-C',
        '/r',
        '-s',
        'workspace-write',
        '-c',
        'cli_auth_credentials_store="file"',
        'resume',
        'abc-123',
        'the prompt',
      ],
    },
  ];
  for (const row of golden)
    test(row.name, () => {
      const { cmd, args } = row.argv();
      assert.deepEqual({ cmd, args }, { cmd: row.cmd, args: row.args });
    });
});

describe('codex: the sandbox a task runs in, from its mode and its tools — never widened past what the task said', () => {
  const rows: { name: string; config: { tools?: string[]; permissionMode?: string }; sandbox: string }[] = [
    { name: 'read-only when the task says read-only', config: { permissionMode: 'read-only' }, sandbox: 'read-only' },
    { name: 'the shipped default is unchanged', config: {}, sandbox: 'workspace-write' },
    { name: 'bypassPermissions is the full access', config: { permissionMode: 'bypassPermissions' }, sandbox: 'danger-full-access' },
    { name: "Codex's own words are its own sandboxes", config: { permissionMode: 'danger-full-access' }, sandbox: 'danger-full-access' },
    { name: 'workspace-write named', config: { permissionMode: 'workspace-write' }, sandbox: 'workspace-write' },
    { name: 'tools with none of Bash, Write or Edit', config: { tools: ['Read', 'Grep', 'Glob'] }, sandbox: 'read-only' },
    {
      name: 'the narrower fence wins over the sandbox it named',
      config: { tools: ['Read', 'Grep', 'Glob'], permissionMode: 'danger-full-access' },
      sandbox: 'read-only',
    },
    { name: 'no tools at all', config: { tools: [] }, sandbox: 'read-only' },
    { name: 'a list with a shell does not narrow codex', config: { tools: ['Read', 'Bash'] }, sandbox: 'workspace-write' },
    { name: 'and the mode it named still holds', config: { tools: ['Read', 'Bash'], permissionMode: 'read-only' }, sandbox: 'read-only' },
  ];
  for (const row of rows)
    test(row.name, () => {
      const { args, ranIn } = codex.command({ name: 'ae/t/1', brief: 'b', cwd: '/r', config: row.config });
      assert.equal(args[args.indexOf('-s') + 1], row.sandbox);
      assert.equal(ranIn, row.sandbox, 'the command says the sandbox it gave, as the mode the session runs in');
    });
});

describe("refuses: each detached harness refuses what it does not have, naming what it has; Claude's and Codex's words apart", () => {
  const task = (config: object) => ({ brief: 'b', cwd: '/r', config });
  test("codex refuses a permission mode that is not one of its sandboxes; Claude's harnesses refuse Codex's", () => {
    assert.match(codex.refuses!(task({ permissionMode: 'acceptEdits' })) ?? '', /not a sandbox Codex has.*read-only, workspace-write/);
    assert.match(claudeJob.refuses!(task({ permissionMode: 'read-only' })) ?? '', /not a mode Claude Code has/);
    assert.equal(codex.refuses!(task({ permissionMode: 'read-only' })), undefined);
    assert.equal(claudeJob.refuses!(task({ permissionMode: 'auto' })), undefined);
  });
  test('an effort a harness does not have is refused by that harness, in its own words', () => {
    assert.match(codex.refuses!(task({ effort: 'extreme' })) ?? '', /not a reasoning effort Codex has.*none, minimal, low/);
    assert.match(
      claudeJob.refuses!(task({ effort: 'minimal' })) ?? '',
      /not an effort Claude Code has.*low, medium, high/,
      'the engine refuses what the CLI ignores',
    );
    assert.equal(codex.refuses!(task({ effort: 'minimal' })), undefined);
    assert.equal(claudeJob.refuses!(task({ effort: 'xhigh' })), undefined);
  });
  test("REFUSED: a budget on codex, which has no spend cap, naming the harness that has one; Claude Code's job keeps one", () => {
    assert.equal(claudeJob.refuses!(task({ budgetUsd: 0.25 })), undefined, 'a job keeps one');
    assert.match(codex.refuses!(task({ budgetUsd: 0.25 })) ?? '', /`budgetUsd: 0\.25` is a spend cap in dollars.*`claude`/);
    assert.equal(codex.refuses!({ brief: 'b', cwd: '/r' }), undefined, 'no budget, nothing refused');
  });
  test("a context window: Claude Code's job declares the range it keeps, and codex declares none, so file() refuses one there", () => {
    assert.deepEqual(claudeJob.contextTokens, { least: 100_000, most: 1_000_000 });
    assert.equal(codex.contextTokens, undefined, 'codex exec has no such knob');
  });
  test('REFUSED: a deny list on codex, which has no tool list to take from, naming the sandbox', () => {
    assert.match(codex.refuses!(task({ disallowedTools: ['Bash(git push)'] })) ?? '', /is a deny list.*`permissionMode`/);
    assert.equal(codex.refuses!(task({ disallowedTools: [] })), undefined, 'an empty list denies nothing');
  });
  test('REFUSED: an allow list on codex, for the same reason and in the same shape — one shell, fenced by its sandbox', () => {
    assert.match(codex.refuses!(task({ allowedTools: ['Write(**)'] })) ?? '', /is an allow list.*`permissionMode`/);
    assert.equal(codex.refuses!(task({ allowedTools: [] })), undefined, 'an empty list allows nothing extra');
  });
});

/** A repository with one linked worktree, and a Codex home that does or does not trust it. */
const repoWithWorktree = (trust: boolean) => {
  const repo = scratch('ae-trust-repo-');
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'root'], { cwd: repo });
  const wt = path.join(scratch('ae-trust-wt-'), 'step');
  execFileSync('git', ['worktree', 'add', '-q', wt], { cwd: repo, stdio: 'ignore' });
  const home = scratch('ae-codex-home-');
  if (trust) fs.writeFileSync(path.join(home, 'config.toml'), `[projects."${repo}"]\ntrust_level = "trusted"\n`);
  return { repo, wt, home };
};

/**
 * `f` run under the Codex home `home`, with a `codex` first on PATH that answers `login status` signed in, as `prepare` asks before
 * it reads the home: a Codex installed on the machine, asked under a home with no sign-in, would refuse every spawn.
 */
const inCodexHome = <T>(home: string, f: () => T) => {
  const prev = { CODEX_HOME: process.env.CODEX_HOME, PATH: process.env.PATH };
  const bin = scratch('ae-codex-signed-in-');
  fs.writeFileSync(path.join(bin, 'codex'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  process.env.CODEX_HOME = home;
  process.env.PATH = `${bin}:${prev.PATH}`;
  try {
    return f() satisfies T;
  } finally {
    process.env.PATH = prev.PATH;
    if (prev.CODEX_HOME === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = prev.CODEX_HOME;
  }
};

/** A directory the task names as the one to extend trust from, and a Codex home that does or does not trust it. */
const namedDir = (trust: boolean) => {
  const dir = scratch('ae-trust-from-');
  const home = scratch('ae-codex-home-');
  if (trust) fs.writeFileSync(path.join(home, 'config.toml'), `[projects."${dir}"]\ntrust_level = "trusted"\n`);
  else fs.writeFileSync(path.join(home, 'config.toml'), '');
  return { dir, home };
};

/** Where a spec names a file of its run's own folder: what `prepare` is handed, which Codex names none by. */
const own = (file: string) => `/runs/codex/ae_t_1.own/${file}`;

describe('codex.prepare: the trust a run is given is the trust you gave in Codex, from the directory the task names alone', () => {
  test('trusted projects are read the way Codex writes them, and only those', () => {
    const toml = [
      '[projects."/home/u/repo"]',
      'trust_level = "trusted"',
      '',
      '[projects."/home/u/other"]',
      'trust_level = "untrusted"',
      '',
      '[model_providers.x]',
      'trust_level = "trusted"',
    ].join('\n');
    assert.deepEqual([...trustedProjects(toml)], ['/home/u/repo']);
  });
  test('a worktree of a repository you trust in Codex, which the task names, is trusted for the run, repository included', () => {
    const { repo, wt, home } = repoWithWorktree(true);
    const io = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd: wt, config: { codex: { trustFrom: repo } } }, own, process.env),
    );
    assert.deepEqual(io.trustedDirs, [repo, wt]);
  });
  test('a repository you never trusted gets no trust from the engine', () => {
    const { repo, wt, home } = repoWithWorktree(false);
    const io = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd: wt, config: { codex: { trustFrom: repo } } }, own, process.env),
    );
    assert.equal(io.trustedDirs, undefined, "trusting it would also load whatever Codex settings it ships: not the engine's call");
  });
  test('a worktree of a repository you trust in Codex gets no trust unless the task names the directory, and no git is spawned', () => {
    const { wt, home } = repoWithWorktree(true);
    const before = ioCounts().spawned;
    const io = inCodexHome(home, () => codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd: wt }, own, process.env));
    assert.equal(io.trustedDirs, undefined);
    assert.equal(ioCounts().spawned, before, 'the repository behind the cwd is never asked of git');
  });
  test('a directory the task names, which you trust in Codex, extends its trust to the cwd, with no repository and no git', () => {
    const { dir, home } = namedDir(true);
    const cwd = scratch('ae-trust-cwd-');
    const before = ioCounts().spawned;
    const io = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd, config: { codex: { trustFrom: dir } } }, own, process.env),
    );
    assert.deepEqual(io.trustedDirs, [dir, cwd]);
    assert.equal(ioCounts().spawned, before, 'no git is spawned for a directory the task names');
  });
  test('a directory the task names, which you never trusted, gets no trust from the engine', () => {
    const { dir, home } = namedDir(false);
    const cwd = scratch('ae-trust-cwd-');
    const io = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd, config: { codex: { trustFrom: dir } } }, own, process.env),
    );
    assert.equal(io.trustedDirs, undefined);
  });
  test('a directory the task names decides alone: a worktree of a trusted repository is not trusted from an untrusted one, and no git is asked', () => {
    const { wt, home } = repoWithWorktree(true);
    const untrusted = scratch('ae-trust-from-');
    const before = ioCounts().spawned;
    const io = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd: wt, config: { codex: { trustFrom: untrusted } } }, own, process.env),
    );
    assert.equal(io.trustedDirs, undefined, 'the repository behind the cwd is not asked for');
    assert.equal(ioCounts().spawned, before);
  });
  test('a directory the task names is resolved before it is looked up, and named once when it is the cwd', () => {
    const { dir, home } = namedDir(true);
    const cwd = scratch('ae-trust-cwd-');
    const slashed = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd, config: { codex: { trustFrom: `${dir}/` } } }, own, process.env),
    );
    assert.deepEqual(slashed.trustedDirs, [dir, cwd]);
    const itself = inCodexHome(home, () =>
      codex.prepare!({ name: 'ae/t/1', brief: 'b', cwd: dir, config: { codex: { trustFrom: dir } } }, own, process.env),
    );
    assert.deepEqual(itself.trustedDirs, [dir]);
  });
});

describe(
  "a detached run's answer is its own: read off its closeout file or its output, with no time, never the last run's, nothing in the workspace",
  WAITED,
  () => {
    let dir!: string;
    let workspace!: string;
    let answers!: import('../src/index.ts').RunnerOps;
    let prints!: import('../src/index.ts').RunnerOps;
    let denied!: import('../src/index.ts').RunnerOps;
    let none!: import('../src/index.ts').RunnerOps;
    let unsaid!: import('../src/index.ts').RunnerOps;
    let spawnSaid!: import('../src/index.ts').RunnerOps;
    let outputSaid!: import('../src/index.ts').RunnerOps;
    let quiet!: import('../src/index.ts').RunnerOps;
    let quietPrints!: import('../src/index.ts').RunnerOps;
    beforeAll(() => {
      const t = teardowns();
      dir = root();
      workspace = scratch('ae-ws-');
      answers = detachedOps(
        {
          name: 'answers',
          can: [],
          command: (_r, io) => ({ cmd: 'sh', args: ['-c', `printf '%s' '{"outcome":"done"}' > '${io?.closeoutFile}'`] }),
        },
        dir,
      );
      prints = detachedOps(
        {
          name: 'prints',
          can: [],
          readOutput: claudeResultOutput,
          command: () => ({
            cmd: 'sh',
            args: ['-c', `echo noise >&2; printf '%s\\n' '${resultLine({ structured_output: { outcome: 'done' } })}'`],
          }),
        },
        dir,
      );
      denied = says('denied', { denials });
      none = says('nodenial', { denials: [] });
      unsaid = says('unsaid', {});
      spawnSaid = sandboxed('spawnsaid', {});
      outputSaid = sandboxed('outputsaid', { ranIn: 'plan' });
      quiet = detachedOps({ name: 'quiet', can: [], command: () => ({ cmd: 'sh', args: ['-c', 'sleep 2'] }) }, dir);
      quietPrints = detachedOps(
        { name: 'quietp', can: [], readOutput: claudeResultOutput, command: () => ({ cmd: 'sh', args: ['-c', 'sleep 2'] }) },
        dir,
      );
      return t.end;
    });
    const s = story(test);
    const denials = [{ tool: 'Bash', what: 'pytest' }, { tool: 'WebFetch' }];
    const says = (name: string, read: HarnessOutput) =>
      detachedOps({ name, can: [], readOutput: () => read, command: () => ({ cmd: 'sh', args: ['-c', 'echo out'] }) }, dir);
    const sandboxed = (name: string, read: HarnessOutput) =>
      detachedOps(
        { name, can: [], readOutput: () => read, command: () => ({ cmd: 'sh', args: ['-c', 'echo out'], ranIn: 'read-only' }) },
        dir,
      );
    s.test('a re-spawn of the same attempt does not find the last answer waiting for it, in its closeout file or its output', async () => {
      const run = path.join(dir, 'runs', 'quiet', 'ae_t10_1');
      const leftovers = ['closeout.json', 'hold', 'bridge'].map((file) => `${run}.own/${file}`);
      fs.mkdirSync(`${run}.own`, { recursive: true });
      for (const leftover of leftovers) fs.writeFileSync(leftover, '{"outcome":"done"}');
      const leftLog = path.join(dir, 'runs', 'quietp', 'ae_t25_1.log');
      fs.mkdirSync(path.dirname(leftLog), { recursive: true });
      fs.writeFileSync(leftLog, `${resultLine({ structured_output: { outcome: 'done' } })}\n`);

      await Effect.runPromise(quiet.spawn({ name: 'ae/t10/1', brief: 'x', cwd: dir, closeoutSchema: {} }));
      await Effect.runPromise(quietPrints.spawn({ name: 'ae/t25/1', brief: 'x', cwd: dir, closeoutSchema: {} }));
      assert.equal((await Effect.runPromise(quiet.observe)).get('ae/t10/1')?.closeout, undefined, 'its closeout file');
      assert.deepEqual(
        leftovers.filter((leftover) => fs.existsSync(leftover)),
        [],
        'nor any file the attempt before wrote',
      );
      assert.equal((await Effect.runPromise(quietPrints.observe)).get('ae/t25/1')?.closeout, undefined, 'its output');
    });
    s.test("a detached harness's final answer is its closing statement — with no time: its own process wrote the file", async (sub) => {
      await Effect.runPromise(answers.spawn({ name: 'ae/t9/1', brief: 'x', cwd: workspace, closeoutSchema: { type: 'object' } }));
      await Effect.runPromise(prints.spawn({ name: 'ae/t20/1', brief: 'x', cwd: workspace, closeoutSchema: { type: 'object' } }));
      await Effect.runPromise(denied.spawn(req('ae/t23/1', dir)));
      await Effect.runPromise(none.spawn(req('ae/t24/1', dir)));
      await Effect.runPromise(unsaid.spawn(req('ae/t26/1', dir)));
      await Effect.runPromise(spawnSaid.spawn(req('ae/t27/1', dir)));
      await Effect.runPromise(outputSaid.spawn(req('ae/t28/1', dir)));
      const seen = await settle(sub, answers, 'ae/t9/1', 'completed');
      assert.deepEqual(seen.closeout?.payload, { outcome: 'done' });
      assert.equal(
        seen.closeout && 'at' in seen.closeout,
        false,
        'no time: its own process wrote the file, after the spawn cleared the last one, whatever the clock says',
      );
    });
    s.test("a spec that reads its harness's output reports the answer found there, with no time", async (sub) => {
      const seen = await settle(sub, prints, 'ae/t20/1', 'completed');
      assert.deepEqual(seen.closeout?.payload, { outcome: 'done' });
      assert.equal(
        'at' in seen.closeout,
        false,
        'no time: its own process wrote the log, after the spawn cleared the last one, whatever the clock says',
      );
    });
    s.test('nothing lands in the workspace, from either', () => {
      assert.deepEqual(fs.readdirSync(workspace), [], 'the workspace is the one place it must not be');
    });
    s.test(
      "what a harness's output says it denied the session is on the session's sighting, as the spec read it — `[]` when it denied nothing",
      async (sub) => {
        assert.deepEqual((await settle(sub, denied, 'ae/t23/1', 'completed')).denials, denials);
        assert.deepEqual((await settle(sub, none, 'ae/t24/1', 'completed')).denials, [], 'an empty list is kept: measured, none denied');
        assert.equal('denials' in (await settle(sub, unsaid, 'ae/t26/1', 'completed')), false, 'an output that cannot say: no key');
      },
    );
    s.test(
      "the mode a session ran in is on its sighting: the one its spec's command gave at the spawn, else none — and its output's, where it says one",
      async (sub) => {
        const plan = JSON.parse(fs.readFileSync(runFileOf(dir, 'spawnsaid', 'ae/t27/1'), 'utf8')) as { ranIn?: string };
        assert.equal(plan.ranIn, 'read-only', 'written into the run file at the spawn, as its image is');
        assert.equal((await settle(sub, spawnSaid, 'ae/t27/1', 'completed')).ranIn, 'read-only');
        assert.equal((await settle(sub, outputSaid, 'ae/t28/1', 'completed')).ranIn, 'plan', 'what the harness said wins');
        assert.equal('ranIn' in (await settle(sub, unsaid, 'ae/t26/1', 'completed')), false, 'neither said one: none');
      },
    );
  },
);

test(
  "a run is not called over before the harness's last output is in its log — the answer read from it would be lost",
  WAITED,
  async (t) => {
    const dir = root();
    const late: HarnessSpec = {
      name: 'sh',
      can: [],
      readOutput: claudeResultOutput,
      command: () => ({
        cmd: 'sh',
        args: ['-c', `(sleep 0.4; printf '%s\\n' '${resultLine({ structured_output: { outcome: 'done' } })}') & exit 0`],
      }),
    };
    const ops = detachedOps(late, dir);
    await Effect.runPromise(ops.spawn({ name: 'ae/t21/1', brief: 'x', cwd: dir, closeoutSchema: {} }));

    let seen: Sighting | undefined;
    await until(
      t,
      async () => {
        seen = (await Effect.runPromise(ops.observe)).get('ae/t21/1');
        return seen && seen.state !== 'working';
      },
      () => `ae/t21/1 past working; last was ${seen?.state ?? 'nothing'}`,
      { everyMs: 20 },
    );
    assert.equal(
      seen?.state,
      'completed',
      'a child still prints when the harness exits: `exit` comes before the pipes drain, and the engine records the end on the first pass that sees done',
    );
    assert.deepEqual(seen?.closeout?.payload, { outcome: 'done' }, 'the first sighting that says done already has the answer');
  },
);

/** File a task on `spec` through an engine, tick it until it settles, and give back its state. */
const settledOn = async (t: Waiter, spec: HarnessSpec, task: { resumeFrom?: string } = {}) => {
  const engine = builtEngine(Engine.layer({ root: root(), harnesses: { sh: spec } }));
  const id = await Effect.runPromise(engine.file({ brief: 'x', cwd: root(), harness: 'sh', closeoutSchema: { type: 'object' }, ...task }));
  await ticked(t, engine, id);
  return (await Effect.runPromise(engine.view(id))).state;
};

/** This process's clock 10 s ahead of the files': the attempt is journalled after the moment its statement's file was written. */
const AHEAD_MS = 10_000;

describe(
  "engine: a detached statement on the record is the run's own — whatever this process's clock, and never its parent's",
  WAITED,
  () => {
    test("a detached statement it printed is on the record when this process's clock runs ahead of its files'", async (sub) => {
      stepClock(sub, AHEAD_MS);
      const prints: HarnessSpec = {
        name: 'sh',
        can: [],
        readOutput: claudeResultOutput,
        command: () => ({ cmd: 'sh', args: ['-c', `printf '%s\\n' '${resultLine({ structured_output: { outcome: 'done' } })}'`] }),
      };
      const state = await settledOn(sub, prints);
      assert.equal(state.settled, 'succeeded');
      assert.deepEqual(state.attempts[0]?.closeout, { outcome: 'done' }, 'the answer it printed, on the record');
      assert.notEqual(state.attempts[0]?.closedOut, false);
    });
    test("a detached statement written to its closeout file is on the record when this process's clock runs ahead of its files'", async (sub) => {
      stepClock(sub, AHEAD_MS);
      const answers: HarnessSpec = {
        name: 'sh',
        can: [],
        command: (_r, io) => ({ cmd: 'sh', args: ['-c', `printf '%s' '{"outcome":"done"}' > '${io?.closeoutFile}'`] }),
      };
      const state = await settledOn(sub, answers);
      assert.equal(state.settled, 'succeeded');
      assert.deepEqual(state.attempts[0]?.closeout, { outcome: 'done' }, 'the answer it wrote, on the record');
      assert.notEqual(state.attempts[0]?.closedOut, false);
    });
    test("a resumed detached run that says nothing is not handed its parent's statement, from its file or its output", async (sub) => {
      const line = (o: object) => `printf '%s\\n' '${resultLine(o)}'`;
      const spec: HarnessSpec = {
        name: 'sh',
        can: [],
        readOutput: claudeResultOutput,
        command: (r, io) => ({
          cmd: 'sh',
          args: [
            '-c',
            r.resumeFrom
              ? line({ result: 'nothing to say' })
              : `printf '%s' '{"outcome":"parent"}' > '${io?.closeoutFile}'; ${line({ structured_output: { outcome: 'parent' } })}`,
          ],
        }),
      };
      const parent = await settledOn(sub, spec);
      assert.deepEqual(parent.attempts[0]?.closeout, { outcome: 'parent' }, 'the parent stated');
      const child = await settledOn(sub, spec, { resumeFrom: SESSION });
      assert.equal(child.attempts[0]?.closeout, undefined, "the parent's statement is not the child's");
      assert.equal(child.attempts[0]?.closedOut, false, 'and the child is on the record as not having stated');
    });
  },
);

describe('codex filed through the engine at shipped defaults, against a fake binary: what it prints is on the record', WAITED, () => {
  let bin!: string;
  let engine!: import('../src/index.ts').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    bin = scratch('ae-fake-bin-');
    fs.writeFileSync(
      path.join(bin, 'codex'),
      [
        '#!/bin/sh',
        'echo "Reading additional input from stdin..." >&2',
        ...codexStream.map((e) => `printf '%s\\n' '${JSON.stringify(e)}'`),
      ].join('\n'),
      { mode: 0o755 },
    );
    process.env.PATH = `${bin}:${prev.PATH}`;
    process.env.CODEX_HOME = root();
    engine = builtEngine(Engine.layer({ root: root() }));
    return t.end;
  });
  const s = story(test);
  const codexStream = [
    { type: 'thread.started', thread_id: '01a09996-d343-7932-8971-b2f209ba315b' },
    { type: 'turn.started' },
    { type: 'item.started', item: { id: 'item_1', type: 'command_execution', command: 'ls', status: 'in_progress' } },
    { type: 'item.completed', item: { id: 'item_1', type: 'command_execution', exit_code: 0, status: 'completed' } },
    {
      type: 'turn.completed',
      usage: {
        input_tokens: 1200,
        cached_input_tokens: 1000,
        cache_write_input_tokens: 0,
        output_tokens: 80,
        reasoning_output_tokens: 8,
      },
    },
  ];
  const prev = { PATH: process.env.PATH, CODEX_HOME: process.env.CODEX_HOME };
  s.test('codex at shipped defaults: what the attempt consumed is read from its exec --json stream and recorded on it', async (sub) => {
    const id = await Effect.runPromise(engine.file({ brief: 'the prompt', cwd: root(), harness: 'codex' }));
    await ticked(sub, engine, id);
    const { state } = await Effect.runPromise(engine.view(id));
    assert.equal(state.settled, 'succeeded');
    assert.deepEqual(
      state.attempts[0]?.usage,
      { toolCalls: 1, inputTokens: 1200, uncachedTokens: 200, cacheWriteTokens: 0, cacheReadTokens: 1000, outputTokens: 80 },
      'measured, and nothing it did not measure',
    );
    assert.equal(state.attempts[0]?.exitCode, 0);
    assert.equal(state.attempts[0]?.nativeId, '01a09996-d343-7932-8971-b2f209ba315b');
  });
  afterAll(() => {
    process.env.PATH = prev.PATH;
    if (prev.CODEX_HOME === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = prev.CODEX_HOME;
  });
});

describe(
  "a spec's spawn: what it prepares merged into its command's io, and a spawn request written whole, owner-only, never stale, forgotten with the rest",
  WAITED,
  () => {
    let dir!: string;
    let ops!: import('../src/index.ts').RunnerOps;
    let at!: string;
    beforeAll(() => {
      const t = teardowns();
      dir = root();
      return t.end;
    });
    const s = story(test);
    s.test('the runner merges what a spec prepares into what its command is given', async () => {
      let given: HarnessIO | undefined;
      const spy: HarnessSpec = {
        name: 'sh',
        can: [],
        prepare: () => ({ trustedDirs: ['/somewhere'] }),
        command: (_r, io) => {
          given = io;
          return { cmd: 'sh', args: ['-c', 'exit 0'] };
        },
      };
      await Effect.runPromise(detachedOps(spy, root()).spawn({ name: 'ae/t13/1', brief: 'x', cwd: root(), closeoutSchema: {} }));
      assert.deepEqual(given?.trustedDirs, ['/somewhere']);
      assert.ok(given?.closeoutFile, 'alongside what the runner chose itself');
    });
    s.test('a spec that needs the spawn request is written one, and a spec that does not is written none', async () => {
      const given: (HarnessIO | undefined)[] = [];
      const spy = (needsRequest?: true) =>
        ({
          name: 'sh',
          can: [],
          ...(needsRequest ? { needsRequest } : {}),
          prepare: () => ({ trustedDirs: ['/somewhere'] }),
          command: (_r, io) => {
            given.push(io);
            return { cmd: 'sh', args: ['-c', 'exit 0'] };
          },
        }) satisfies HarnessSpec;
      const request = { name: 'ae/t-req/1', brief: 'the brief', cwd: dir, closeoutSchema: { type: 'object' } };
      await Effect.runPromise(detachedOps(spy(true), dir).spawn(request));
      const at = given[0]?.requestFile;
      assert.equal(at, path.join(dir, 'runs', 'sh', 'ae_t_req_1.request.json'), 'the path it was given is the run’s own file');
      const wrote = JSON.parse(fs.readFileSync(at, 'utf8')) as { request: typeof request; io: HarnessIO };
      assert.deepEqual(
        wrote.request,
        { ...request, cwd: path.resolve(dir) },
        'the spawn request whole, its cwd resolved as the runner resolved it',
      );
      assert.equal(wrote.io.trustedDirs?.[0], '/somewhere', 'and the io the runner computed, the spec’s own `prepare` in it');
      assert.ok(wrote.io.closeoutFile, 'and what the runner chose itself');
      assert.equal(wrote.io.requestFile, undefined, 'the file does not name itself');

      await Effect.runPromise(detachedOps(spy(), dir).spawn({ ...request, name: 'ae/t-req/2' }));
      assert.equal(given[1]?.requestFile, undefined, 'a spec that does not ask is given no path');
      assert.equal(fs.existsSync(path.join(dir, 'runs', 'sh', 'ae_t_req_2.request.json')), false, 'and no file is written for it');
    });
    s.test('a spec that reads its own spawn request is given its servers in it, and no MCP config file is written for it', async () => {
      const given: (HarnessIO | undefined)[] = [];
      const spec = (needsRequest?: true) =>
        ({
          name: 'sh',
          can: [],
          ...(needsRequest ? { needsRequest } : {}),
          command: (_r, io) => {
            given.push(io);
            return { cmd: 'sh', args: ['-c', 'exit 0'] };
          },
        }) satisfies HarnessSpec;
      const config = { mcp: { a: { command: 'a-server' } } };
      await Effect.runPromise(detachedOps(spec(true), dir).spawn({ name: 'ae/t-mcp/1', brief: 'x', cwd: dir, config }));
      assert.equal(given[0]?.mcpConfigFile, undefined, 'no config file is named for it');
      assert.equal(fs.existsSync(path.join(dir, 'runs', 'sh', 'ae_t_mcp_1.mcp.json')), false, 'and none is written');
      const wrote = JSON.parse(fs.readFileSync(given[0]!.requestFile!, 'utf8')) as { request: { config?: typeof config } };
      assert.deepEqual(wrote.request.config, config, 'the servers are in the request the harness reads');
      assert.equal(fs.statSync(given[0]!.requestFile!).mode & 0o077, 0, 'owner-only: a server’s env or header may be a secret');

      await Effect.runPromise(detachedOps(spec(), dir).spawn({ name: 'ae/t-mcp/2', brief: 'x', cwd: dir, config }));
      assert.ok(given[1]?.mcpConfigFile, 'a spec that reads no request is still handed a file, as it always was');
    });
    const again: HarnessSpec = { name: 'req', can: [], needsRequest: true, command: () => ({ cmd: 'sh', args: ['-c', 'exit 0'] }) };
    s.test('a respawn under the same name finds no stale spawn request', async (sub) => {
      ops = detachedOps(again, dir);
      at = path.join(dir, 'runs', 'req', 'ae_t_again_1.request.json');
      await Effect.runPromise(ops.spawn({ name: 'ae/t-again/1', brief: 'the first', cwd: dir }));
      await settle(sub, ops, 'ae/t-again/1', 'completed');
      await Effect.runPromise(ops.spawn({ name: 'ae/t-again/1', brief: 'the second', cwd: dir }));
      assert.equal(
        (JSON.parse(fs.readFileSync(at, 'utf8')) as { request: { brief: string } }).request.brief,
        'the second',
        'the second spawn’s request, never the first’s left behind',
      );
      await settle(sub, ops, 'ae/t-again/1', 'completed');
    });
    s.test('a spawn request beside a run file is no run of its own', async () => {
      assert.deepEqual([...(await Effect.runPromise(ops.observe)).keys()], ['ae/t-again/1'], 'one run listed, not two');
    });
    s.test('a forget takes the request file with the rest', async () => {
      const forgotten = await Effect.runPromise(ops.forget!({ name: 'ae/t-again/1' }, { dry: false }));
      assert.ok(forgotten.files.includes(at), `the request file is forgotten with the rest: ${forgotten.files.join(', ')}`);
      assert.equal(fs.existsSync(at), false);
    });
  },
);

/** A store with the run file of the job `ae/f1/1`, ended. */
const jobIn = () => {
  const dir = root();
  const run = path.join(dir, 'runs', 'claude', 'ae_f1_1');
  fs.mkdirSync(path.dirname(run), { recursive: true });
  const at = new Date().toISOString();
  fs.writeFileSync(
    `${run}.json`,
    JSON.stringify({ name: 'ae/f1/1', state: 'done', pid: 999_999, logFile: '/dev/null', heartbeatAt: at, startedAt: at, exitCode: 0 }),
  );
  const ops = claudeCodeOps({ root: dir });
  const seen = async () => (await Effect.runPromise(ops.observeFor!([{ name: 'ae/f1/1' }]))).seen.get('ae/f1/1');
  return { run, ops, seen };
};
describe("a run's own folder, which its session writes", () => {
  test('REFUSED: a link its session left there is not followed, the folder itself or a file in it', async () => {
    const elsewhere = root();
    fs.writeFileSync(path.join(elsewhere, 'closeout.json'), '{"outcome":"not its own"}');
    const linked = jobIn();
    fs.symlinkSync(elsewhere, `${linked.run}.own`);
    assert.equal((await linked.seen())?.closeout, undefined);
    const inside = jobIn();
    fs.mkdirSync(`${inside.run}.own`);
    fs.symlinkSync(path.join(elsewhere, 'closeout.json'), `${inside.run}.own/closeout.json`);
    assert.equal((await inside.seen())?.closeout, undefined);
  });

  test('a forget and a re-spawn remove one whose session took its own modes away, and a measure of it answers', async () => {
    for (const mode of [0o500, 0o400, 0o000]) {
      const closed = (run: string) => {
        fs.mkdirSync(`${run}.own/deep/deeper`, { recursive: true });
        fs.writeFileSync(`${run}.own/deep/deeper/file`, 'its own');
        for (const dir of ['/deep/deeper', '/deep', '']) fs.chmodSync(`${run}.own${dir}`, mode);
      };
      const { run, ops } = jobIn();
      closed(run);
      assert.ok(diskBytesOf(`${run}.own`) !== undefined, 'measured by what of it reads');
      await Effect.runPromise(ops.forget({ name: 'ae/f1/1' }, { dry: false }));
      assert.deepEqual(fs.readdirSync(path.dirname(run)), [], mode.toString(8));
      closed(run);
      assert.deepEqual(fs.readdirSync(ownFolderMade(run)), [], mode.toString(8));
    }
  });

  test('a forget takes it with all in it, a link removed and what it leads to kept', async () => {
    const { run, ops } = jobIn();
    const kept = path.join(root(), 'kept');
    fs.mkdirSync(kept);
    fs.writeFileSync(path.join(kept, 'file'), 'kept');
    fs.chmodSync(kept, 0o500);
    fs.mkdirSync(`${run}.own/deep`, { recursive: true });
    fs.writeFileSync(`${run}.own/deep/file`, 'its own');
    fs.symlinkSync(kept, `${run}.own/link`);
    fs.symlinkSync(path.join(kept, 'gone'), `${run}.dangling`);
    const forgotten = await Effect.runPromise(ops.forget({ name: 'ae/f1/1' }, { dry: false }));
    assert.deepEqual(
      [...forgotten.files].sort(),
      ['.dangling', '.json', '.own'].map((end) => `${run}${end}`),
    );
    assert.deepEqual(fs.readdirSync(path.dirname(run)), []);
    assert.equal(fs.readFileSync(path.join(kept, 'file'), 'utf8'), 'kept');
    assert.equal(fs.statSync(kept).mode & 0o777, 0o500, 'its modes as they were');
    fs.chmodSync(kept, 0o700);
  });
});

describe('spawn: refused before the worker launches, saying nothing started, where the run could never start', () => {
  test('a detached spawn that throws says nothing started — the worker is never launched', async () => {
    const broken: HarnessSpec = {
      name: 'sh',
      can: [],
      command: () => {
        throw new Error('no command for this');
      },
    };
    const e = await Effect.runPromise(
      detachedOps(broken, root())
        .spawn(req('ae/t17/1', root()))
        .pipe(
          Effect.as(undefined),
          Effect.catchTag('RunnerError', (err) => Effect.succeed(err)),
        ),
    );
    assert.equal(e?.refused, true);
  });
  test('a detached worker aimed at a directory that is not there is refused, and cannot take the engine down', async () => {
    const e = await Effect.runPromise(
      detachedOps(sh('true'), root())
        .spawn(req('ae/t18/1', path.join(root(), 'gone')))
        .pipe(
          Effect.as(undefined),
          Effect.catchTag('RunnerError', (err) => Effect.succeed(err)),
        ),
    );
    assert.equal(e?.refused, true, 'refused before the worker is launched');
    await new Promise((r) => setTimeout(r, 300));
  });
});

test('a relative cwd is resolved where the worker is launched — the harness runs in repo, not repo/repo', WAITED, async (t) => {
  const was = process.cwd();
  const parent = root();
  fs.mkdirSync(path.join(parent, 'repo'));
  let given: string | undefined;
  const where: HarnessSpec = {
    name: 'sh',
    can: [],
    command: (r) => {
      given = r.cwd;
      return { cmd: 'sh', args: ['-c', 'pwd > where.txt'] };
    },
  };
  const ops = detachedOps(where, root());
  process.chdir(parent);
  try {
    await Effect.runPromise(ops.spawn(req('ae/t19/1', 'repo')));
  } finally {
    process.chdir(was);
  }

  await settle(t, ops, 'ae/t19/1', 'completed');
  const repo = fs.realpathSync(path.join(parent, 'repo'));
  assert.equal(given && fs.realpathSync(given), repo, 'the spec is handed the resolved directory, so a `-C` names it too');
  assert.equal(
    fs.realpathSync(fs.readFileSync(path.join(repo, 'where.txt'), 'utf8').trim()),
    repo,
    '`file()` refuses a relative cwd; a caller of the runner itself has it resolved once, as `claude --bg` resolves one',
  );
});

describe("claudeResultOutput: what claude -p's result line says — its answer, its limit, its tokens, its cost and what it was denied", () => {
  test("claude -p's answer is its result object's structured_output, and nothing else in its output is one", () => {
    assert.deepEqual(
      claudeResultOutput(['a warning on stderr', resultLine({ structured_output: { outcome: 'done' } }), ''].join('\n')),
      {
        closeout: { payload: { outcome: 'done' } },
        denials: [],
      },
      '`-p --output-format json --json-schema` prints one line, a result whose structured_output holds the answer',
    );
    assert.deepEqual(claudeResultOutput(resultLine({})), { denials: [] }, 'a result without it: no schema was given, or none was answered');
    assert.deepEqual(claudeResultOutput(resultLine({ structured_output: null })), { denials: [] }, 'null is no answer');
    assert.deepEqual(
      claudeResultOutput(JSON.stringify({ type: 'assistant', result: 'x', structured_output: { outcome: 'done' } })),
      {},
      'only a result answers',
    );
    assert.deepEqual(claudeResultOutput(resultLine({ structured_output: { outcome: 'done' } }).slice(0, -8)), {}, 'half a line is not one');
    assert.deepEqual(claudeResultOutput('The result: {"outcome":"done"}'), {}, 'prose is not one');
    assert.deepEqual(claudeResultOutput(''), {});
  });
  test('claude -p that stopped at its budget says so in its result — the limit `budget`, a fact — and one that failed another way does not', () => {
    const spent = resultLine({
      subtype: 'error_max_budget_usd',
      is_error: true,
      terminal_reason: 'budget_exhausted',
      errors: ['Reached maximum budget ($0.01)'],
      total_cost_usd: 0.01804,
      duration_api_ms: 718,
    });
    assert.deepEqual(
      claudeResultOutput(spent),
      { usage: { costUsd: 0.01804, apiMs: 718 }, limit: 'budget', denials: [] },
      '`claude -p` at its `--max-budget-usd` exits 1 with this result (keys trimmed)',
    );
    assert.equal(
      claudeResultOutput(resultLine({ subtype: 'error_max_turns', is_error: true })).limit,
      undefined,
      'another error is not a spent budget',
    );
    assert.equal(
      claudeResultOutput(resultLine({ terminal_reason: 'budget_exhausted' })).limit,
      undefined,
      'the subtype says it, as the SDK documents it',
    );
  });
  test("claude -p's tokens are every model's of its session, subagents included, and its usage's where modelUsage is missing or partial", () => {
    const read = claudeResultOutput(UV7V_IMPLEMENT);
    assert.deepEqual(
      read.usage,
      {
        inputTokens: 92614492,
        uncachedTokens: 23989,
        cacheWriteTokens: 1469794,
        cacheReadTokens: 91120709,
        outputTokens: 518341,
        costUsd: 36.826279499999984,
        apiMs: 4764556,
      },
      "uv7v's implement: its four subagents' reads counted, where its usage counts the main thread's 22.3M",
    );
    assert.equal(read.ownTokens?.cacheReadTokens, 22286449, "the process's own usage kept beside, for a resume's fallback");
    const { modelUsage, ...main } = JSON.parse(UV7V_IMPLEMENT);
    const partial = { ...modelUsage, 'claude-haiku-5-5': { inputTokens: 20922, outputTokens: 29 } };
    for (const line of [main, { ...main, modelUsage: partial }, { ...main, modelUsage: {} }])
      assert.deepEqual(
        [claudeResultOutput(JSON.stringify(line)).usage?.cacheReadTokens, 'ownTokens' in claudeResultOutput(JSON.stringify(line))],
        [22286449, false],
        'no modelUsage, or a model missing a class: the usage, as before, and nothing beside it',
      );
    assert.equal(
      'usage' in
        claudeResultOutput(
          resultLine({ usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 } }),
        ),
      false,
      'a usage whose input is 0 counted nothing: every response reads its prompt',
    );
    assert.equal(
      'usage' in claudeResultOutput(resultLine({ usage: { input_tokens: 10, output_tokens: 5 } })),
      false,
      'a class it left out: none of them, not a 0',
    );
  });
  test("what claude -p cost is its result's total_cost_usd, and its API time duration_api_ms — measured or absent, never 0", () => {
    assert.deepEqual(
      claudeResultOutput(resultLine({ total_cost_usd: 0.01804, duration_api_ms: 718, usage: { input_tokens: 0, output_tokens: 0 } })),
      { usage: { costUsd: 0.01804, apiMs: 718 }, denials: [] },
      'a result carries both, beside a usage whose token counts can read 0 where modelUsage counts thousands',
    );
    assert.deepEqual(
      claudeResultOutput(resultLine({ structured_output: { outcome: 'done' }, total_cost_usd: 0.2 })),
      { closeout: { payload: { outcome: 'done' } }, usage: { costUsd: 0.2 }, denials: [] },
      'beside the answer, and a count it does not give is not given',
    );
    assert.deepEqual(claudeResultOutput(JSON.stringify({ type: 'assistant', total_cost_usd: 1 })), {}, 'only a result says it');
  });
  test("what claude -p was denied is its result's permission_denials, each by what a rule would name — and nothing when it was denied nothing", () => {
    const denials = [
      { tool_name: 'Write', tool_use_id: 'toolu_1', tool_input: { file_path: '/tmp/outside/x.txt', content: 'hi' } },
      { tool_name: 'WebFetch', tool_use_id: 'toolu_2', tool_input: { url: 'https://example.com', prompt: 'the title?' } },
      {
        tool_name: 'Bash',
        tool_use_id: 'toolu_3',
        tool_input: { command: "  python3 -c 'import os; print(42)'", description: 'make it' },
      },
      { tool_name: 'Skill', tool_use_id: 'toolu_4', tool_input: { skill: 'look' } },
      { tool_name: 'NotebookEdit', tool_use_id: 'toolu_5', tool_input: { notebook_path: '/r/n.ipynb' } },
      { tool_name: 'Bash', tool_use_id: 'toolu_6', tool_input: { command: '' } },
      { tool_name: 'WebFetch', tool_use_id: 'toolu_2', tool_input: { url: 'https://example.com' } },
    ];
    assert.deepEqual(
      claudeResultOutput(resultLine({ permission_denials: denials })).denials,
      [
        { tool: 'Write', what: '/tmp/outside/x.txt' },
        { tool: 'WebFetch' },
        { tool: 'Bash', what: 'python3', command: "python3 -c 'import os; print(42)'" },
        { tool: 'Skill', what: 'look' },
        { tool: 'NotebookEdit', what: '/r/n.ipynb' },
        { tool: 'Bash' },
      ],
      'one per call, in order: a URL is not guessed at, an empty command is the tool alone',
    );
    assert.deepEqual(
      claudeResultOutput(
        resultLine({ permission_denials: [...denials.slice(0, 1), { tool_name: 'Read', tool_input: { file_path: '/r/a' } }] }),
      ).denials,
      [
        { tool: 'Write', what: '/tmp/outside/x.txt' },
        { tool: 'Read', what: '/r/a' },
      ],
      'a denial with no id is a call of its own',
    );
    assert.deepEqual(claudeResultOutput(resultLine({ permission_denials: [] })).denials, [], 'a result measured: none denied is `[]`');
    assert.deepEqual(claudeResultOutput(resultLine({})).denials, [], 'a result with no `permission_denials` denied nothing');
    refusedWith(() =>
      claudeResultOutput(
        resultLine({
          permission_denials: [...denials.slice(0, 6), { tool_use_id: 'toolu_7', tool_input: { command: 'ls' } }, ...denials.slice(6)],
        }),
      ),
    );
    refusedWith(() => claudeResultOutput(resultLine({ permission_denials: 'Write' })));
    assert.deepEqual(
      claudeStreamOutput(resultLine({ permission_denials: denials.slice(0, 1) })).denials,
      [{ tool: 'Write', what: '/tmp/outside/x.txt' }],
      'the stream reads the same result',
    );
  });
});

describe('REFUSED: a line a reader reads that does not decode refuses the output, naming its line, its field and the fix; a line of a kind it does not read passes', () => {
  test('a cost or an API time that is not a number of 0 or more is no absence', () => {
    refusedWith(() => claudeResultOutput(resultLine({ total_cost_usd: 'a lot', duration_api_ms: null })));
    refusedWith(() => claudeResultOutput(resultLine({ total_cost_usd: -1 })));
    refusedWith(() => claudeStreamOutput(['a warning on stderr', resultLine({ duration_api_ms: null })].join('\n')));
  });
  test('a call or an init line a stream reads that does not decode refuses the stream; a line of a kind it does not read passes', () => {
    const block = (o: object) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'so' }, o] } });
    refusedWith(() => claudeStreamOutput([stream.init, block({ type: 'tool_use', id: 5, name: 'Bash', input: {} })].join('\n')));
    refusedWith(() => claudeStreamOutput([stream.init, block({ type: 'tool_use', id: 'toolu_n', input: {} })].join('\n')));
    assert.doesNotThrow(
      () =>
        claudeStreamOutput([stream.init, block({ type: 'tool_use', id: 'toolu_s', name: 'Bash', input: 'ls' }), resultLine({})].join('\n')),
      'a call whose input is no record decodes, as the SDK types it `unknown`',
    );
    const badInit = JSON.stringify({ ...JSON.parse(stream.init), cwd: 5 });
    refusedWith(() => claudeStreamOutput([badInit, resultLine({})].join('\n')));
    assert.deepEqual(
      claudeResultOutput([badInit, resultLine({ total_cost_usd: 0.2 })].join('\n')),
      { usage: { costUsd: 0.2 }, denials: [] },
      'json reads results alone',
    );
    const passing = [
      stream.init,
      JSON.stringify({ type: 'system', subtype: 'compact_boundary', cwd: 5, tool_use_id: 7, compact_metadata: { pre_tokens: 'x' } }),
      JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_use', id: 5 }] }, total_cost_usd: 'a lot' }),
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'no call' }] } }),
      resultLine({}),
    ];
    assert.deepEqual(
      claudeStreamOutput(passing.join('\n')),
      { denials: [], skills: [], ranOn: MODEL, ranIn: 'default' },
      'another subtype, another type, and a line with no call',
    );
  });
});

describe("claudeStreamOutput: what claude -p's stream says as it happens — its denials, its skills, its model and its files", () => {
  test("claude -p's stream says what it was denied as it happens, the input off the call of the same id — once each beside its result", () => {
    const log = [
      stream.init,
      stream.calls(['toolu_w', 'Write', { file_path: '/tmp/outside/x.txt', content: 'hi' }]),
      stream.denied('toolu_w', 'Write', {
        decision_reason_type: 'workingDir',
        decision_reason: 'Path is outside allowed working directories',
      }),
      stream.toolResult('toolu_w'),
      stream.calls(['toolu_u', 'Bash', { command: 'uname -a' }]),
      stream.toolResult('toolu_u'),
      stream.calls(['toolu_s', 'Skill', { skill: 'look' }], ['toolu_f', 'WebFetch', { url: 'https://example.com' }]),
      stream.denied('toolu_f', 'WebFetch', {}),
      stream.toolResult('toolu_f'),
      resultLine({
        total_cost_usd: 0.02,
        structured_output: { outcome: 'done' },
        permission_denials: [
          { tool_name: 'Write', tool_use_id: 'toolu_w', tool_input: { file_path: '/tmp/outside/x.txt', content: 'hi' } },
          { tool_name: 'WebFetch', tool_use_id: 'toolu_f', tool_input: { url: 'https://example.com' } },
        ],
      }),
    ].join('\n');
    assert.deepEqual(
      claudeStreamOutput(log),
      {
        closeout: { payload: { outcome: 'done' } },
        usage: { costUsd: 0.02 },
        denials: [{ tool: 'Write', what: '/tmp/outside/x.txt' }, { tool: 'WebFetch' }],
        skills: ['look'],
        ranOn: MODEL,
        ranIn: 'default',
      },
      'a call allowed (uname, the skill) is not a denial, and each denied one is named once, not once per line that names it',
    );

    const killed = log.split('\n').slice(0, -1).join('\n');
    assert.deepEqual(
      claudeStreamOutput(killed),
      {
        denials: [{ tool: 'Write', what: '/tmp/outside/x.txt' }, { tool: 'WebFetch' }],
        skills: ['look'],
        ranOn: MODEL,
        ranIn: 'default',
      },
      'killed before its result, by a stop or a signal, the events are all it says: every denial is still read',
    );
    assert.equal('denials' in claudeResultOutput(killed), false, '--output-format json has no events: it says nothing until its result');
  });
  test('a denied command is kept redacted and capped: secrets in assignments, flags, URLs and headers never reach the journal', () => {
    const table: Array<[string, string, string]> = [
      ['a plain command is kept as given', '  git -C /r status ', 'git -C /r status'],
      ['an assignment loses its value', 'TOKEN=abc curl x', 'TOKEN=… curl x'],
      [
        'the first parameter of a query string loses its value too',
        'curl "https://api/x?api_key=SECRET&token=T"',
        'curl "https://api/x?api_key=…&token=…"',
      ],
      ['a flag with a secret name loses its value after a space', 'tool --token abc run', 'tool --token … run'],
      ['a flag with a secret name loses its value after =', 'tool --password=abc run', 'tool --password=… run'],
      ['URL credentials go', 'git clone https://me:pw@host/r.git', 'git clone https://…@host/r.git'],
      ['a Bearer header goes', 'curl -H "Authorization: Bearer abc.def" x', 'curl -H "Authorization: …" x'],
    ];
    for (const [why, given, kept] of table) assert.equal(deniedCommandOf(given), kept, why);
    assert.deepEqual(
      claudeResultOutput(
        resultLine({ permission_denials: [{ tool_name: 'Bash', tool_use_id: 'toolu_a', tool_input: { command: 'TOKEN=abc curl x' } }] }),
      ).denials,
      [{ tool: 'Bash', what: 'TOKEN=…', command: 'TOKEN=… curl x' }],
      'the call is named by the redacted text, so the secret is in neither the name nor the command',
    );
    const long = deniedCommandOf(`echo ${'a'.repeat(400)}`);
    assert.equal(long.length, 300, 'cut at 300 characters');
    assert.ok(long.endsWith('…'), 'and says so');
  });
  test('a denial event whose call is not in the stream is the tool alone — and takes what its result says of it', () => {
    const lone = [stream.init, stream.denied('toolu_b', 'Bash')].join('\n');
    assert.deepEqual(claudeStreamOutput(lone), { denials: [{ tool: 'Bash' }], skills: [], ranOn: MODEL, ranIn: 'default' });
    assert.deepEqual(
      claudeStreamOutput([lone, stream.denied('toolu_b', 'Bash'), 'not json "permission_denied"'].join('\n')),
      { denials: [{ tool: 'Bash' }], skills: [], ranOn: MODEL, ranIn: 'default' },
      'named twice, once; a line that is not an event is skipped',
    );
    const withResult = [
      lone,
      stream.calls(['toolu_x', 'Read', { file_path: '/r/a' }]),
      resultLine({
        permission_denials: [
          { tool_name: 'Bash', tool_use_id: 'toolu_b', tool_input: { command: 'pytest -q' } },
          { tool_name: 'Read', tool_use_id: 'toolu_x', tool_input: { file_path: '/r/a' } },
        ],
      }),
    ].join('\n');
    assert.deepEqual(
      claudeStreamOutput(withResult).denials,
      [
        { tool: 'Bash', what: 'pytest', command: 'pytest -q' },
        { tool: 'Read', what: '/r/a' },
      ],
      "its place is the event's, its input the result's; what only the result names comes after",
    );
    assert.deepEqual(
      claudeStreamOutput(
        [stream.init, stream.calls(['toolu_q', 'Bash', { command: 'ls' }]), stream.toolResult('toolu_q'), resultLine({})].join('\n'),
      ),
      { denials: [], skills: [], ranOn: MODEL, ranIn: 'default' },
      'a stream that denied nothing says so: `[]`',
    );
  });
  test('a refusal its result says no check judged carries why, one a rule refused no such key, and a result with no id its own word', () => {
    const apart = [{ tool: 'Bash', what: 'make', command: 'make test', unchecked: 'NoVerdict' }, { tool: 'WebFetch' }];
    assert.deepEqual(claudeStreamOutput(UNCHECKED_STREAM).denials, apart);
    const result = UNCHECKED_STREAM.split('\n').at(-1) ?? '';
    assert.deepEqual(claudeResultOutput(result).denials, apart, 'the result read alone says the same');
    const unnamed = resultLine({
      permission_denials: [{ tool_name: 'Glob', auto_mode_unchecked: 'nobody_to_ask' }, { tool_name: 'Glob' }],
    });
    assert.deepEqual(claudeStreamOutput(unnamed).denials, [{ tool: 'Glob', unchecked: 'NobodyToAsk' }, { tool: 'Glob' }]);
  });
  test('over several results the last that names a call says whether it was judged, and one that does not name it changes nothing', () => {
    const judged = resultLine({
      permission_denials: [{ tool_name: 'Bash', tool_use_id: 'toolu_u1', tool_input: { command: 'make test' } }],
    });
    const [bash] = claudeStreamOutput([UNCHECKED_STREAM, judged].join('\n')).denials ?? [];
    assert.deepEqual(bash, { tool: 'Bash', what: 'make', command: 'make test' });
    const [still] = claudeStreamOutput([UNCHECKED_STREAM, resultLine({})].join('\n')).denials ?? [];
    assert.equal(still?.unchecked, 'NoVerdict');
  });
  test("claude -p's stream says each skill its session loaded, once per call, by its name without the plugin's, beside what it was denied", () => {
    const read = claudeStreamOutput(SKILLS_STREAM);
    assert.deepEqual(read.skills, ['write-a-spec', 'look'], 'a call named again is one load; a load denied, or naming no skill, is none');
    assert.deepEqual(read.denials, [{ tool: 'Skill', what: 'grill-me' }], 'the denied load is a denial');
    assert.deepEqual(read.closeout?.payload, { outcome: 'done' });
  });
  test('a skill denied only in the result is no load', () => {
    const log = [
      stream.init,
      stream.calls(['toolu_k1', 'Skill', { skill: 'look' }], ['toolu_k2', 'Skill', { skill: 'grill-me' }]),
      resultLine({ permission_denials: [{ tool_name: 'Skill', tool_use_id: 'toolu_k2', tool_input: { skill: 'grill-me' } }] }),
    ].join('\n');
    assert.deepEqual(claudeStreamOutput(log).skills, ['look']);
  });
  test("claude -p's stream says the model its session really started on, off the `init` line; an init line naming none says none", () => {
    const started = [stream.init, stream.calls(['toolu_q', 'Bash', { command: 'ls' }]), resultLine({})].join('\n');
    assert.equal(
      claudeStreamOutput(started).ranOn,
      MODEL,
      "the `init` line carries the model the harness resolved the task's alias to, which is the only place a session says it",
    );
    const asked = JSON.stringify({ ...(JSON.parse(stream.init) as object), model: 'claude-opus-5-5' });
    assert.equal(claudeStreamOutput([asked, resultLine({})].join('\n')).ranOn, 'claude-opus-5-5', 'read as written, never matched');

    const nameless = JSON.parse(stream.init) as Record<string, unknown>;
    delete nameless.model;
    assert.equal(
      'ranOn' in claudeStreamOutput([JSON.stringify(nameless), resultLine({})].join('\n')),
      false,
      'an `init` line with no model: a Claude Code that does not say, and the runtime says nothing in its place',
    );
    assert.equal(
      'ranOn' in claudeStreamOutput([stream.calls(['toolu_q', 'Bash', { command: 'ls' }]), resultLine({})].join('\n')),
      false,
      'no init line: no session known to have started, nothing measured',
    );
    assert.equal('ranOn' in claudeResultOutput(resultLine({})), false, '--output-format json has no events: it cannot say');
  });
  test("claude -p's stream says the Claude Code it runs off its last `init` line; a line naming none, or none at all, says none", () => {
    assert.equal(
      claudeStreamOutput(VERSIONED_STREAM).harnessVersion,
      CLAUDE_CODE_VERSIONS[1],
      'the last init line: the process that runs now',
    );
    const first = VERSIONED_STREAM.split('\n').slice(0, 1);
    assert.equal(claudeStreamOutput([...first, resultLine({})].join('\n')).harnessVersion, CLAUDE_CODE_VERSIONS[0]);
    assert.equal('harnessVersion' in claudeStreamOutput([stream.init, resultLine({})].join('\n')), false, 'an init line naming none');
    assert.equal('harnessVersion' in claudeResultOutput(VERSIONED_STREAM.split('\n').at(-1) ?? ''), false, 'json output has no events');
    assert.equal(
      claudeStreamOutput(claudeStreamKept(VERSIONED_STREAM)).harnessVersion,
      CLAUDE_CODE_VERSIONS[1],
      'a kept capture reads the same',
    );
  });
  test("claude -p's stream says the mode its session ran in off its last `init` line's `permissionMode`; a line naming none, or none at all, says none", () => {
    assert.equal(
      claudeStreamOutput(MODE_STREAM).ranIn,
      'default',
      'the last init line: a model that dropped `auto` ran its turn in `default`',
    );
    assert.equal(claudeStreamOutput([MODE_STREAM.split('\n')[0], resultLine({})].join('\n')).ranIn, 'auto', 'one turn, as it began');
    const nameless = JSON.parse(stream.init) as Record<string, unknown>;
    delete nameless.permissionMode;
    assert.equal('ranIn' in claudeStreamOutput([JSON.stringify(nameless), resultLine({})].join('\n')), false, 'an init line naming none');
    assert.equal(
      claudeStreamOutput([MODE_STREAM.split('\n')[0], JSON.stringify(nameless), resultLine({})].join('\n')).ranIn,
      'auto',
      'a later line naming none takes nothing away',
    );
    assert.equal('ranIn' in claudeStreamOutput(resultLine({})), false, 'no init line: nothing said');
    assert.equal('ranIn' in claudeResultOutput(MODE_STREAM), false, 'json output has no events');
    assert.equal(claudeStreamOutput(claudeStreamKept(MODE_STREAM)).ranIn, 'default', 'a kept capture reads the same');
  });
  test("claude -p's stream says the mode a `status` line settles after its `init` line named another, and a kept capture keeps it once", () => {
    assert.equal(claudeStreamOutput(SETTLED_STREAM).ranIn, 'default', 'the init line said `auto`; the status line, the mode it ran in');
    const lines = SETTLED_STREAM.split('\n');
    assert.equal(claudeStreamOutput([lines[0], lines[1], lines.at(-1)].join('\n')).ranIn, 'auto', 'a status line naming no mode');
    const kept = claudeStreamKept(SETTLED_STREAM);
    assert.equal(claudeStreamOutput(kept).ranIn, 'default', 'a kept capture reads the same');
    assert.deepEqual(
      kept.split('\n').filter((l) => l.includes('"status"')),
      [JSON.stringify({ type: 'system', subtype: 'status', permissionMode: 'default' })],
      'the one status line that changes the mode, cut to it',
    );
  });
  test('a stream that started, or ended in its result, says what it was denied even when that is nothing; one with neither cannot say', () => {
    const ls = stream.calls(['toolu_q', 'Bash', { command: 'ls' }]);
    assert.deepEqual(claudeStreamOutput([stream.init, ls].join('\n')).denials, [], 'an init line: measured, none denied');
    assert.deepEqual(claudeStreamOutput([ls, resultLine({})].join('\n')).denials, [], 'a result: measured, none denied');
    assert.equal('denials' in claudeStreamOutput(ls), false, 'neither: no session known to have started, nothing measured');
    assert.equal('denials' in claudeStreamOutput(''), false, 'an empty capture says nothing');
  });
  test('a stream that started says the skills its session loaded even when it loaded none; one with no init line cannot say', () => {
    const none = [stream.init, stream.calls(['toolu_q', 'Bash', { command: 'ls' }]), resultLine({})].join('\n');
    assert.deepEqual(claudeStreamOutput(none), { denials: [], skills: [], ranOn: MODEL, ranIn: 'default' }, 'measured: none loaded');
    const unstarted = SKILLS_STREAM.split('\n').slice(1).join('\n');
    assert.equal('skills' in claudeStreamOutput(unstarted), false, 'no init line: no session known to have started, nothing measured');
    assert.equal('skills' in claudeResultOutput(SKILLS_STREAM), false, '--output-format json has no events: it cannot say');
  });
  test("claude -p's stream says each file its session read or wrote through its file tools, once, relative to its folder", () => {
    assert.deepEqual(
      claudeStreamOutput(FILES_STREAM).files,
      ['apps/web/a.tsx', 'b.ts', '/elsewhere/c.ts', 'n.ipynb'],
      'a file read again is one; one outside its folder is kept by its absolute path; one denied and a call naming no file are none',
    );
  });
  test('a stream says the files its session touched only when its init line names its folder', () => {
    const none = [JSON.parse(FILES_STREAM.split('\n')[0]), { type: 'result', subtype: 'success' }].map((l) => JSON.stringify(l)).join('\n');
    assert.deepEqual(claudeStreamOutput(none).files, [], 'measured: none touched');
    assert.equal('files' in claudeStreamOutput(FILES_STREAM.split('\n').slice(1).join('\n')), false, 'no init line: nothing measured');
    assert.equal('files' in claudeStreamOutput(SKILLS_STREAM), false, 'an init line with no folder: no path can be made relative to it');
    assert.equal('files' in claudeResultOutput(FILES_STREAM), false, '--output-format json has no events: it cannot say');
  });
});

/** How many files `f` reads through the runtime's readers. */
const readsOf = async (f: () => Promise<unknown>) => {
  const before = ioCounts().reads;
  await f();
  return ioCounts().reads - before;
};

/** h4sj's try 2's own share: 4.2M cache reads where its `modelUsage` carries try 1's 85.4M on. */
const H4SJ_TRY2_OWN = { inputTokens: 4240114, uncachedTokens: 28, cacheWriteTokens: 30746, cacheReadTokens: 4209340, outputTokens: 11961 };

/** The tokens of a usage, its cost and API time left out. */
const tokensOf = <U extends { costUsd?: number; apiMs?: number }>(usage: U | undefined) => {
  const { costUsd: _, apiMs: __, ...rest } = usage ?? ({} as U);
  return rest;
};

describe("observe: a resumed run is charged its own share — its parent's totals taken off, never its parent's too", () => {
  test("a resumed run of a spec whose totals carry the parent's reports its own cost and API time — the parent's taken off, the last run before it under that id", async () => {
    const dir = root();
    const spec: HarnessSpec = { ...sh('true'), readOutput: claudeResultOutput, resumeCostCarried: true };
    const ops = detachedOps(spec, dir);
    const runs = path.join(dir, 'runs', 'sh');
    fs.mkdirSync(runs, { recursive: true });
    const t0 = Date.parse('2026-09-23T12:00:00Z');
    const write = (name: string, at: number, patch: object, result: object) => {
      const file = name.replace(/\//g, '_');
      fs.writeFileSync(
        path.join(runs, `${file}.json`),
        JSON.stringify({
          name,
          state: 'done',
          exitCode: 0,
          pid: 999999,
          logFile: '/dev/null',
          nativeId: SESSION,
          startedAt: new Date(at).toISOString(),
          heartbeatAt: new Date(at).toISOString(),
          ...patch,
        }),
      );
      fs.writeFileSync(path.join(runs, `${file}.log`), resultLine(result));
    };
    const tokens = { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 5 };
    write('ae/r/3', t0 + 2_000, { resumeFrom: SESSION }, { total_cost_usd: 0.0284121, duration_api_ms: 8132, usage: tokens });
    write('ae/r/2', t0 + 1_000, { resumeFrom: SESSION }, { total_cost_usd: 0.0257381, duration_api_ms: 7142, usage: tokens });
    write('ae/r/1', t0, {}, { total_cost_usd: 0.0209649, duration_api_ms: 6069, usage: tokens });
    const seen = await Effect.runPromise(ops.observe);
    const near = (got: number | undefined, want: number) =>
      assert.ok(got !== undefined && Math.abs(got - want) < 1e-9, `${got} is not ${want}`);
    const told = await Effect.runPromise(detachedOps(spec, dir).observeFor!([{ name: 'ae/r/3' }, { name: 'ae/r/2' }]));
    assert.deepEqual(
      [told.seen.get('ae/r/3')?.usage, told.seen.get('ae/r/2')?.usage],
      [seen.get('ae/r/3')?.usage, seen.get('ae/r/2')?.usage],
      "a run file spawned before its parent's totals were carried on it has them found among the run files, asked for by name too",
    );
    assert.equal(seen.get('ae/r/1')?.usage?.costUsd, 0.0209649, 'a run that resumed nothing is its own total');
    near(seen.get('ae/r/2')?.usage?.costUsd, 0.0047732);
    near(seen.get('ae/r/3')?.usage?.costUsd, 0.002674);
    assert.equal(
      seen.get('ae/r/2')?.usage?.apiMs,
      1073,
      "a session, its resume and a resume of that, all under one id, as Claude Code prints their totals: the parent's taken off each",
    );
    assert.equal(
      seen.get('ae/r/3')?.usage?.apiMs,
      990,
      'written latest first: the parent taken off is the run started last before it, whatever order the directory lists',
    );
    assert.equal(seen.get('ae/r/2')?.usage?.inputTokens, 10, "tokens are the process's own already, and kept as printed");
  });
  test("a resume whose parent is not a run of this spec, or printed no total, carries no cost — never its parent's too", async () => {
    const dir = root();
    const spec: HarnessSpec = { ...sh('true'), readOutput: claudeResultOutput, resumeCostCarried: true };
    const ops = detachedOps(spec, dir);
    const runs = path.join(dir, 'runs', 'sh');
    fs.mkdirSync(runs, { recursive: true });
    const write = (name: string, patch: object, result: object) => {
      const file = name.replace(/\//g, '_');
      fs.writeFileSync(
        path.join(runs, `${file}.json`),
        JSON.stringify({
          name,
          state: 'done',
          exitCode: 0,
          pid: 999999,
          logFile: '/dev/null',
          startedAt: '2026-09-23T12:00:01Z',
          heartbeatAt: '2026-09-23T12:00:01Z',
          ...patch,
        }),
      );
      fs.writeFileSync(path.join(runs, `${file}.log`), resultLine(result));
    };
    const OTHER = '11111111-2222-3333-4444-555555555555';
    write(
      'ae/u/2',
      { nativeId: OTHER, resumeFrom: OTHER },
      {
        total_cost_usd: 0.03,
        duration_api_ms: 7000,
        usage: { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 5 },
      },
    );
    write('ae/v/1', { nativeId: SESSION, startedAt: '2026-09-23T12:00:00Z' }, { usage: { input_tokens: 1, output_tokens: 1 } });
    write('ae/v/2', { nativeId: SESSION, resumeFrom: SESSION }, { total_cost_usd: 0.03, duration_api_ms: 7000 });
    const seen = await Effect.runPromise(ops.observe);
    assert.deepEqual(
      seen.get('ae/u/2')?.usage,
      { inputTokens: 10, uncachedTokens: 10, cacheWriteTokens: 0, cacheReadTokens: 0, outputTokens: 5 },
      'no parent: no cost and no API time, the tokens kept',
    );
    assert.equal(seen.get('ae/v/2')?.usage, undefined, 'a parent with no total: nothing left to say');

    const plain = detachedOps({ ...spec, resumeCostCarried: undefined }, dir);
    assert.equal(
      (await Effect.runPromise(plain.observe)).get('ae/u/2')?.usage?.costUsd,
      0.03,
      'a spec whose harness prints its own totals keeps them, resumed or not',
    );
  });
  test("a resumed try's tokens are its own share: its parent's whole session taken off, never its parent's too", async () => {
    const dir = root();
    const spec: HarnessSpec = { ...sh('true'), readOutput: claudeResultOutput, resumeCostCarried: true };
    const at = (s: number) => ({ nativeId: SESSION, startedAt: `2026-10-22T09:00:0${s}Z` });
    const zeroed = { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 };
    const uncounted = JSON.stringify({ ...JSON.parse(H4SJ_IMPLEMENT_TRY2), usage: zeroed });
    const carried = carriedOf(claudeResultOutput(H4SJ_IMPLEMENT));
    doneRun(dir, 'ae/h/1', at(0), H4SJ_IMPLEMENT);
    doneRun(dir, 'ae/h/2', { ...at(1), resumeFrom: SESSION }, H4SJ_IMPLEMENT_TRY2);
    doneRun(dir, 'ae/h/3', { ...at(2), nativeId: 'other', resumeFrom: SESSION, carried }, uncounted);
    const { costUsd, apiMs } = carried;
    doneRun(dir, 'ae/h/4', { ...at(3), nativeId: 'other', resumeFrom: SESSION, carried: { costUsd, apiMs } }, uncounted);
    const seen = await Effect.runPromise(detachedOps(spec, dir).observe);
    const tokens = (name: string) => tokensOf(seen.get(name)?.usage);
    assert.equal(tokens('ae/h/1').cacheReadTokens, 85418088, 'try 1 is its whole session');
    assert.deepEqual(tokens('ae/h/2'), H4SJ_TRY2_OWN, "h4sj's try 2: its 4.2M, not the 89.6M its modelUsage carries");
    assert.equal(seen.get('ae/h/2')?.usage?.apiMs, 130082, 'its cost and API time taken off as before');
    assert.deepEqual(tokens('ae/h/3'), H4SJ_TRY2_OWN, "the parent's whole session, kept on its run file, taken off each class");
    assert.deepEqual(
      [tokens('ae/h/4'), seen.get('ae/h/4')?.usage?.apiMs],
      [{}, 130082],
      "a run file that kept no tokens of its parent's: the process's own usage, which here counted none",
    );
  });
  test("Claude Code's job's resumed try counts its own tokens, cost and API time, its parent's taken off", async () => {
    const dir = root();
    const at = (s: number) => ({ nativeId: SESSION, startedAt: `2026-10-22T09:00:0${s}Z` });
    doneRun(dir, 'ae/h/1', at(0), H4SJ_IMPLEMENT, claudeJob.name);
    doneRun(dir, 'ae/h/2', { ...at(1), resumeFrom: SESSION }, H4SJ_IMPLEMENT_TRY2, claudeJob.name);
    const seen = await Effect.runPromise(detachedOps(claudeJob, dir).observe);
    assert.equal(tokensOf(seen.get('ae/h/1')?.usage).cacheReadTokens, 85418088, 'try 1 is its whole session');
    const told = await Effect.runPromise(detachedOps(claudeJob, dir).observeFor!([{ name: 'ae/h/2' }]));
    for (const usage of [seen.get('ae/h/2')?.usage, told.seen.get('ae/h/2')?.usage]) {
      assert.deepEqual(tokensOf(usage), H4SJ_TRY2_OWN, "h4sj's try 2: its 4.2M cache reads, not the 89.6M its modelUsage carries");
      assert.ok(usage?.costUsd !== undefined && Math.abs(usage.costUsd - 1.327168) < 1e-9, `cost ${usage?.costUsd}`);
      assert.equal(usage?.apiMs, 130082);
    }
  });
});

describe(
  "a resumed spawn carries its parent's totals on its run file, and a look by name takes them off, reading no parent",
  WAITED,
  () => {
    let dir!: string;
    let spec!: HarnessSpec;
    beforeAll(() => {
      const t = teardowns();
      dir = root();
      spec = printing({ total_cost_usd: 0.031, duration_api_ms: 9000 });
      return t.end;
    });
    const s = story(test);
    const OTHER = '11111111-2222-3333-4444-555555555555';
    const printing = (result: object) =>
      ({
        ...sh(`echo '${resultLine(result)}'`),
        readOutput: claudeResultOutput,
        resumeCostCarried: true,
      }) satisfies HarnessSpec;
    const runOn = (name: string) => JSON.parse(fs.readFileSync(runFileOf(dir, 'sh', name), 'utf8'));
    s.test("the id a run resumed is kept on its run file, its parent's totals only by a spec whose totals carry them", async () => {
      const own = root();
      const read = (carrying: HarnessSpec, name: string) =>
        Effect.runPromise(detachedOps(carrying, own).spawn({ ...req(name, own), resumeFrom: SESSION })).then(() =>
          JSON.parse(fs.readFileSync(runFileOf(own, carrying.name, name), 'utf8')),
        );
      const kept = [
        await read({ ...sh('true'), resumeCostCarried: true }, 'ae/w/1'),
        await read({ ...sh('true'), name: 'other' }, 'ae/w/2'),
      ];
      assert.deepEqual(
        kept.map((run) => [run.resumeFrom, 'carried' in run]),
        [
          [SESSION, true],
          [SESSION, false],
        ],
      );
    });
    s.test('a resumed spawn carries the totals of the latest run before it under the id, kept by its worker', async (sub) => {
      const t0 = Date.parse('2026-09-23T12:00:00Z');
      const parent = (name: string, at: number, result: object, nativeId = SESSION) =>
        doneRun(dir, name, { nativeId, startedAt: new Date(at).toISOString() }, resultLine(result));
      parent('ae/r/1', t0, { total_cost_usd: 0.0209649, duration_api_ms: 6069 });
      parent('ae/r/3', t0 + 2_000, { total_cost_usd: 0.0284121, duration_api_ms: 8132 });
      parent('ae/r/2', t0 + 1_000, { total_cost_usd: 0.0257381, duration_api_ms: 7142 });
      parent('ae/v/1', t0, { usage: { input_tokens: 1, output_tokens: 1 } }, OTHER);
      await Effect.runPromise(detachedOps(spec, dir).spawn({ ...req('ae/r/4', dir), resumeFrom: SESSION }));
      assert.deepEqual(runOn('ae/r/4').carried, { costUsd: 0.0284121, apiMs: 8132 }, 'the latest run before it under the id');
      await settle(sub, detachedOps(spec, dir), 'ae/r/4', 'completed');
      assert.deepEqual(runOn('ae/r/4').carried, { costUsd: 0.0284121, apiMs: 8132 }, 'kept by its worker');
    });
    s.test("a look by name takes the parent's totals off reading no parent, its parent gone from the folder", async () => {
      for (const n of [1, 2, 3]) fs.rmSync(path.join(dir, 'runs', 'sh', `ae_r_${n}.json`));
      const ops = detachedOps(spec, dir);
      let told: Observation | undefined;
      const reads = await readsOf(async () => {
        told = await Effect.runPromise(ops.observeFor!([{ name: 'ae/r/4' }]));
      });
      assert.ok(reads <= 3, `read ${reads} files, none of its parent's`);
      const usage = told!.seen.get('ae/r/4')?.usage;
      assert.ok(usage?.costUsd !== undefined && Math.abs(usage.costUsd - 0.0025879) < 1e-9, `cost ${usage?.costUsd}`);
      assert.equal(usage?.apiMs, 868, 'its own API time, its parent gone from the folder');
    });
    s.test(
      'no parent, or a parent that printed no total, carries nothing; a spec whose harness prints its own totals carries none',
      async (sub) => {
        await Effect.runPromise(
          detachedOps(spec, dir).spawn({ ...req('ae/u/1', dir), resumeFrom: '00000000-0000-4000-8000-000000000000' }),
        );
        assert.deepEqual(runOn('ae/u/1').carried, {}, 'no parent: nothing carried');
        await Effect.runPromise(detachedOps(spec, dir).spawn({ ...req('ae/v/2', dir), resumeFrom: OTHER }));
        assert.deepEqual(runOn('ae/v/2').carried, {}, 'a parent that printed no total: nothing carried');
        await Effect.runPromise(
          detachedOps({ ...spec, resumeCostCarried: undefined }, dir).spawn({ ...req('ae/n/1', dir), resumeFrom: SESSION }),
        );
        assert.equal('carried' in runOn('ae/n/1'), false, 'a spec whose harness prints its own totals carries none');
        for (const name of ['ae/u/1', 'ae/v/2', 'ae/n/1']) await settle(sub, detachedOps(spec, dir), name, 'completed');
      },
    );
  },
);

describe('a detached look, find and stop read the run files of the sessions they are given, and what a run file says of its end', () => {
  test('a detached look reads the run file and output of each session it is asked about and no other', async () => {
    const dir = root();
    const spec: HarnessSpec = { ...sh('true'), readOutput: claudeResultOutput };
    for (let i = 0; i < 200; i++) doneRun(dir, `ae/s${i}/1`, { nativeId: SESSION });
    doneRun(dir, 'ae/asked/1', { nativeId: SESSION }, resultLine({ total_cost_usd: 0.25, duration_api_ms: 900 }));
    const full = await Effect.runPromise(detachedOps(spec, dir).observe);
    assert.equal(full.size, 201, 'listed in full, and what each output said kept beside it');

    const ops = detachedOps(spec, dir);
    let told: Observation | undefined;
    const reads = await readsOf(async () => {
      told = await Effect.runPromise(ops.observeFor!([{ name: 'ae/asked/1' }]));
    });
    assert.ok(reads <= 3, `read ${reads} files: its run file, what its output said and its closeout, and no other run's`);
    assert.deepEqual([...told!.seen.keys()], ['ae/asked/1']);
    assert.deepEqual(told!.unread, new Set());
    assert.deepEqual(told!.seen.get('ae/asked/1'), full.get('ae/asked/1'), 'the sighting the full listing gives');
  });
  test("a name asked for with no run file is absent, one whose run file is there and unreadable is unread, and a name whose path holds another name's run is absent", async () => {
    const dir = root();
    const ops = detachedOps(sh('true'), dir);
    doneRun(dir, 'ae/a/b/1');
    const runs = path.join(dir, 'runs', 'sh');
    fs.writeFileSync(path.join(runs, 'ae_h_1.json'), '{"name":');
    fs.writeFileSync(
      path.join(runs, 'ae_p_1.json'),
      JSON.stringify({ name: 'ae/p/1', state: 'done', logFile: '/dev/null', heartbeatAt: new Date().toISOString() }),
    );
    const told = await Effect.runPromise(
      ops.observeFor!([{ name: 'ae/none/1' }, { name: 'ae/h/1' }, { name: 'ae/p/1' }, { name: 'ae/a_b/1' }, { name: 'ae/a/b/1' }]),
    );
    assert.deepEqual([...told.seen.keys()], ['ae/a/b/1'], 'a run file is the run under its own name alone');
    assert.deepEqual(told.unread, new Set(['ae/h/1', 'ae/p/1']), 'half written, or with no pid: neither there nor gone');
  });
  test('find and stop read the one run file of the session they are given, among many', async () => {
    const dir = root();
    const spec = sh('true');
    for (let i = 0; i < 50; i++) doneRun(dir, `ae/s${i}/1`);
    const ops = detachedOps(spec, dir);
    assert.equal(await readsOf(() => Effect.runPromise(detachedFind(spec, dir)('ae/s7/1'))), 1, 'found off its run file');
    assert.equal(await readsOf(() => Effect.runPromise(ops.stop('ae/s7/1'))), 1, 'a run over is not stopped, read off its run file');
    assert.equal(await readsOf(() => Effect.runPromise(ops.stop('ae/none/1'))), 0, 'no run file: nothing read, nothing stopped');
  });
  test("no exit code yet, or the worker's -1 for none, is reported as no code at all", async () => {
    const dir = root();
    const ops = detachedOps(sh('true'), dir);
    const runs = path.join(dir, 'runs', 'sh');
    fs.mkdirSync(runs, { recursive: true });
    const write = (name: string, patch: object) =>
      fs.writeFileSync(
        path.join(runs, `${name.replace(/\//g, '_')}.json`),
        JSON.stringify({
          name,
          pid: 999999,
          logFile: '/dev/null',
          heartbeatAt: new Date().toISOString(),
          ...patch,
        }),
      );
    write('ae/t15/1', { state: 'working' });
    write('ae/t16/1', { state: 'stopped', exitCode: -1 });
    const seen = await Effect.runPromise(ops.observe);
    assert.equal('exitCode' in seen.get('ae/t15/1')!, false, 'still running: no code');
    assert.equal('exitCode' in seen.get('ae/t16/1')!, false, 'killed by a signal: no code, not -1');
  });
});

/**
 * The grace the test below gives its harness: what it waits out, once. Wide enough that the second stop, sent at half of it, has a
 * second of the worker's event loop to land in, and the kill a second to be late in, on a loaded runner.
 */
const SECOND_STOP_GRACE_MS = 4000;

/**
 * How far into the first stop's grace the harness itself sends the second, on its own clock: half of it, far over a tick's 0.1 s.
 * The harness sends it, not the test, so the test process's own scheduling is not in the chain.
 */
const SECOND_STOP_INTO_MS = SECOND_STOP_GRACE_MS / 2;

/**
 * The test below's harness: it notes each SIGTERM it hears in `terms` and, once one has come, each tick in `ticks`, and sends the
 * worker the second stop itself, once, `SECOND_STOP_INTO_MS` past the first, in centiseconds. Every instant is read off
 * `/proc/uptime`, a clock that only goes forward (the wall clock can be stepped under a test: WSL2 steps it to the host's), with
 * the shell's builtins alone, so no fork stands between a signal and its line. `$PPID` is the worker, which spawns the harness
 * itself.
 */
const SECOND_STOP_SH = [
  `trap 'read up _ < /proc/uptime; echo "$up" >> terms' TERM`,
  ': > started',
  'sent=',
  'while :; do sleep 0.1; read now _ < /proc/uptime; if [ -s terms ]; then echo "$now" >> ticks;',
  'if [ -z "$sent" ]; then read first < terms;',
  `if [ $(( \${now%.*}\${now#*.} - \${first%.*}\${first#*.} )) -ge ${SECOND_STOP_INTO_MS / 10} ]; then sent=1; kill -TERM $PPID; fi; fi; fi; done`,
].join('\n');

test('a second stop while one is under way signals the harness again, and leaves the grace counted from the first', WAITED, async (t) => {
  const grace = SECOND_STOP_GRACE_MS;
  const into = SECOND_STOP_INTO_MS;
  const dir = root();
  const cwd = scratch('ae-harness-');
  const ops = detachedOps(sh(SECOND_STOP_SH), dir, { stopGraceMs: grace, beatMs: 200 });
  await Effect.runPromise(ops.spawn(req('ae/g5/1', cwd)));
  await within(
    t,
    () => fs.existsSync(path.join(cwd, 'started')),
    () =>
      `the harness started — run file: ${fs.existsSync(runFileOf(dir, 'sh', 'ae/g5/1')) ? fs.readFileSync(runFileOf(dir, 'sh', 'ae/g5/1'), 'utf8') : 'none'}`,
  );
  const worker = await workerOf(t, dir, 'ae/g5/1');
  const lines = (name: string) => {
    const file = path.join(cwd, name);
    return fs.existsSync(file)
      ? fs
          .readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => Math.round(Number(l) * 1000))
      : [];
  };
  process.kill(worker, 'SIGTERM');
  const left = () => {
    const read = (name: string) => (fs.existsSync(path.join(cwd, name)) ? fs.readFileSync(path.join(cwd, name), 'utf8').trim() : '');
    const procs = runningIn([cwd]).map((p) => `${p.pid}/${p.pgid} ${p.state} ${p.args}`);
    const status = fs.existsSync(runFileOf(dir, 'sh', 'ae/g5/1')) ? fs.readFileSync(runFileOf(dir, 'sh', 'ae/g5/1'), 'utf8') : 'none';
    return `the worker and its harness ended — worker ${worker} alive: ${alive(worker)}; left in the harness's folder: ${procs.join('; ') || 'nothing'}; terms: ${read('terms').split('\n').join(' ')}; last tick: ${read('ticks').split('\n').at(-1)}; run file: ${status}`;
  };
  await within(t, () => !alive(worker) && runningIn([cwd]).length === 0, left);
  const [first, second] = lines('terms');
  assert.equal(lines('terms').length, 2, 'the second stop reached the harness before the grace killed it');
  assert.ok(second - first >= into, `the second stop came ${second - first} ms into the first's grace, not ${into}`);
  const last = lines('ticks').at(-1)!;
  assert.ok(
    last - second < grace - into / 2,
    `the harness was killed ${last - second} ms after the second stop: the grace runs from the first, not again from the second`,
  );
});

describe('observe: a Claude Code run at work says what it has spent so far, by the latest budget line of its transcript written since it began', () => {
  const BEGAN = '2026-11-18T23:00:00.000Z';
  const budgetLine = (at: string, used: number, total: number) =>
    JSON.stringify({ type: 'attachment', timestamp: at, attachment: { type: 'budget_usd', used, total, remaining: total - used } });
  const observing = (state: 'working' | 'done', lines: string[], log = '', capped = true, spent = claudeTranscriptSpent) => {
    const dir = root();
    const transcript = path.join(dir, `${SESSION}.jsonl`);
    fs.writeFileSync(transcript, lines.map((l) => `${l}\n`).join(''));
    const spec: HarnessSpec = {
      ...sh('true'),
      readOutput: claudeResultOutput,
      transcript: { file: () => transcript, events: () => [], spent },
    };
    const runs = path.join(dir, 'runs', 'sh');
    fs.mkdirSync(runs, { recursive: true });
    const now = new Date().toISOString();
    fs.writeFileSync(
      path.join(runs, 'ae_live_1.json'),
      JSON.stringify({
        name: 'ae/live/1',
        state,
        ...(state === 'done' ? { exitCode: 0 } : {}),
        pid: 999999,
        logFile: '/dev/null',
        nativeId: SESSION,
        startedAt: BEGAN,
        heartbeatAt: now,
        ...(capped ? { capUsd: 23.94 } : {}),
      }),
    );
    fs.writeFileSync(path.join(runs, 'ae_live_1.log'), log);
    return detachedOps(spec, dir).observe.pipe(Effect.map((all) => all.get('ae/live/1')));
  };
  const seen = (state: 'working' | 'done', lines: string[], log = '') => Effect.runPromise(observing(state, lines, log));

  test('the latest budget line written since the run began is its spend so far; one its parent wrote before it is not', async () => {
    const parent = budgetLine('2026-11-18T22:00:00.000Z', 16.06, 40);
    const lines = [parent, budgetLine('2026-11-18T23:01:00.000Z', 0.2, 23.94), budgetLine('2026-11-18T23:16:38.018Z', 16.26, 23.94)];
    const working = await seen('working', lines);
    assert.equal(working?.state, 'working');
    assert.deepEqual(working?.spent, { usd: 16.26, capUsd: 23.94, at: '2026-11-18T23:16:38.018Z' });
    assert.equal((await seen('working', [parent]))?.spent, undefined, "a resumed transcript's parent line is not the run's spend");
  });

  test("a budget line far from the transcript's end, behind a long tool result, is still read", async () => {
    const long = JSON.stringify({ type: 'user', timestamp: '2026-11-18T23:17:00.000Z', message: { content: 'x'.repeat(600_000) } });
    const working = await seen('working', [budgetLine('2026-11-18T23:16:38.018Z', 3.5, 20), long]);
    assert.equal(working?.spent?.usd, 3.5);
  });

  test("the spawn writes the request's spend cap on the run file, and none where it asked none", async () => {
    const dir = root();
    const ops = detachedOps(sh('true'), dir);
    await Effect.runPromise(ops.spawn({ ...req('ae/cap/1', dir), config: { budgetUsd: 2.5 } }));
    await Effect.runPromise(ops.spawn(req('ae/cap/2', dir)));
    const capOf = (name: string) => (JSON.parse(fs.readFileSync(runFileOf(dir, 'sh', name), 'utf8')) as { capUsd?: number }).capUsd;
    assert.deepEqual([capOf('ae/cap/1'), capOf('ae/cap/2')], [2.5, undefined]);
  });

  test('a run spawned with no spend cap has its record left unread: its harness writes no budget line, so a look reads nothing', async () => {
    let read = 0;
    const counted: typeof claudeTranscriptSpent = (file, since) => {
      read += 1;
      return claudeTranscriptSpent(file, since);
    };
    const working = await Effect.runPromise(observing('working', [budgetLine('2026-11-18T23:16:38.018Z', 1, 20)], '', false, counted));
    assert.deepEqual([working?.state, working?.spent, read], ['working', undefined, 0]);
    await Effect.runPromise(observing('working', [budgetLine('2026-11-18T23:16:38.018Z', 1, 20)], '', true, counted));
    assert.equal(read, 1, 'the same run with a cap reads its record');
  });

  test('a run whose transcript has no budget line, a session with no cap, has no spend so far', async () => {
    const line = JSON.stringify({ type: 'user', timestamp: '2026-11-18T23:01:00.000Z', message: { content: 'go' } });
    assert.equal((await seen('working', [line]))?.spent, undefined);
  });

  test('a run that has ended carries its measured cost, never a spend so far', async () => {
    const ended = await seen('done', [budgetLine('2026-11-18T23:16:38.018Z', 16.26, 23.94)], resultLine({ total_cost_usd: 16.4 }));
    assert.equal(ended?.usage?.costUsd, 16.4);
    assert.equal(ended?.spent, undefined);
  });

  test('REFUSED: a budget line that does not decode leaves the spend unread and says why, never read as none spent', async () => {
    const wrong = JSON.stringify({ type: 'attachment', timestamp: BEGAN, attachment: { type: 'budget_usd', used: 'a lot', total: 20 } });
    const said = await warned(observing('working', [wrong]));
    assert.equal(said.value?.spent, undefined);
    assert.ok(
      said.warnings.some((w) => w.includes('attachment.used')),
      said.warnings.join('\n'),
    );
  });
});

test('a long-lived command keeps the end of what it prints within its bounds, a lost place read as gone, and a job keeps it all', async (t) => {
  const dir = root();
  const spec: HarnessSpec = { ...sh(''), streams: true, command: (r) => ({ cmd: 'sh', args: ['-c', r.brief] }) };
  const keep = { stream: { least: 2_000, most: 3_000 }, log: { least: 500, most: 1_000 } };
  const ops = detachedOps(spec, dir, { ...QUICK, keep });
  const run = async (name: string, brief: string, more: { restartPolicy?: 'Always' } = {}) => {
    await Effect.runPromise(ops.spawn({ ...req(name, dir), brief, ...more }));
    await settle(t, ops, name, 'completed');
  };
  const filesOf = (name: string) => fs.readdirSync(path.join(dir, 'runs', 'sh')).filter((f) => f.startsWith(`${name}.std`));
  const printed = Array.from({ length: 3_000 }, (_, i) => `${i + 1}\n`).join('');
  const page = (ask: { from?: number; before?: number }) =>
    Effect.runPromise(ops.outputPage!('ae/long/1', 'stdout', { lines: 2, bytes: 100, ...ask }));

  await run('ae/long/1', 'seq 1 3000', { restartPolicy: 'Always' });
  assert.deepEqual(await page({}), { text: '2999\n3000\n', from: printed.length - 10, to: printed.length, size: printed.length });
  const lost = await page({ from: 0 });
  assert.deepEqual([lost?.gone, lost?.text], [true, printed.slice(lost?.from, lost?.to)], 'the first lines kept, at their own place');
  assert.ok((lost?.from ?? 0) >= printed.length - 2 * keep.stream.most, 'no more than two parts are kept');
  assert.equal(await Effect.runPromise(ops.output!('ae/long/1', 'stdout')), printed.slice(lost?.from));
  const logged = await Effect.runPromise(ops.logs('ae/long/1'));
  assert.ok(printed.endsWith(logged) && logged.length <= 2 * keep.log.most, 'the log ends as the stream does, within its own bounds');
  const kept = (await Effect.runPromise(ops.kept!([{ name: 'ae/long/1' }])))['ae/long/1'];
  assert.equal(kept?.output?.length, 5, 'two parts of the log, two of stdout and the empty stderr, each counted as output');

  await run('ae/long/1', 'echo again', { restartPolicy: 'Always' });
  assert.deepEqual([(await page({}))?.text, filesOf('ae_long_1')], ['again\n', ['ae_long_1.stderr', 'ae_long_1.stdout']]);

  await run('ae/job/1', 'seq 1 3000');
  assert.equal(await Effect.runPromise(ops.output!('ae/job/1', 'stdout')), printed);
});
