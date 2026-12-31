/**
 * The command harness, against the REAL worker: a task's `config.command` run in its folder, its stdout and its stderr each read
 * back whole through `output`, its exit code on the attempt, its `env` and its `niceness` as the process sees them.
 *
 * What the tests below rest on:
 * - The engine is given the command harness alone, so no tick observes this machine's `claude` registry.
 * - One attempt per start: a task's end is its only attempt's, and `output` reads that attempt's streams.
 * - The story files its tasks together on one engine and ticks them to their ends at once: each command's worker is its own
 *   process, so one task's streams are never another's.
 * - `ionice -c3` runs on some machines and not others: a test asks `nice -n 10 ionice -c3 true`, as the harness does, and holds
 *   the harness to the answer either way.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Engine as EngineService } from '../src/index.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { codex } from '../src/harness/codex/codex.ts';
import { TERMINATION_MESSAGE_BYTES } from '../src/harness/detached/run-file.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from './engine.ts';
import { story } from 'test-kit/checkpoints';
import { until, WAITED } from '../src/waits/index.ts';

/**
 * This process's own niceness, which a worker it spawns inherits: a test runs at whatever niceness and IO class its parent gave it, so
 * a niceness is read relative to this one, and an argv the IO class would hide is proven by calling the harness's `command`.
 */
const ownNiceness = () => Number(spawnSync('ps', ['-o', 'ni=', '-p', String(process.pid)], { encoding: 'utf8' }).stdout.trim());

/** Whether this machine runs the idle IO class under a niceness, as the harness's `prepare` asks it. */
const idleRuns = () => spawnSync('nice', ['-n', '10', 'ionice', '-c3', 'true'], { stdio: 'ignore' }).status === 0;

describe(
  'command tasks run on one engine: their streams read back whole and apart, their exit code the verdict, in their folder, env and niceness; a stop leaves no code',
  WAITED,
  () => {
    let root!: string;
    let cwd!: string;
    let engine!: import('../src/index.ts').EngineShape;
    let started!: string;
    let ids!: Record<string, Awaited<ReturnType<typeof file>>>;
    beforeAll(async () => {
      const t = teardowns();
      root = scratch('ae-command-');
      cwd = scratch('ae-command-cwd-');
      engine = builtEngine(EngineService.layer({ root, harnesses: { command: commandHarness } }));
      started = path.join(cwd, 'started');
      ids = {
        seq: await file(['seq', '1', '200000']),
        split: await file(['sh', '-c', 'echo out; echo err >&2; echo more; exit 5']),
        env: await file(['sh', '-c', 'printf "%s|%s|%s" "$NEMIA_A" "$PWD" "${PATH:+path}"'], { env: { NEMIA_A: 'a b' } }),
        nice: await file(['sh', '-c', 'ps -o ni= -p $$; ionice -p $$ 2>/dev/null || echo none'], { niceness: 10 }),
        plain: await file(['sh', '-c', 'ps -o ni= -p $$'], { niceness: 0 }),
        held: await file(['sh', '-c', 'echo first; sleep 30 & echo last']),
        stopped: await file(['sh', '-c', `trap 'exit 7' TERM; : > ${started}; while :; do sleep 0.1; done`]),
        printed: await file(['sh', '-c', 'echo out; echo err >&2']),
        said: await file(['sh', '-c', `printf 'route: web\\n' > ${term('said')}; echo stdout never answers; exit 3`], {
          terminationMessagePath: term('said'),
        }),
        unsaid: await file(['true'], { terminationMessagePath: term('unsaid') }),
        long: await file(['sh', '-c', `head -c 5000 /dev/zero | tr '\\0' x > ${term('long')}`], { terminationMessagePath: term('long') }),
        folder: await file(['mkdir', term('folder')], { terminationMessagePath: term('folder') }),
      };
      return t.end;
    });
    const s = story(test);
    const term = (name: string) => path.join(cwd, name);
    const file = (command: string[], config: { env?: Record<string, string>; niceness?: number; terminationMessagePath?: string } = {}) =>
      Effect.runPromise(engine.file({ brief: 'run it', cwd, harness: 'command', config: { command, ...config } }));
    const stdout = async (id: string) => Effect.runPromise(engine.output(id, 'stdout'));
    const attempt = async (id: string) => (await Effect.runPromise(engine.view(id))).state;
    const ae = (...args: string[]) => {
      const r = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/ae.ts', import.meta.url)), 'output', ...args], {
        env: { ...process.env, AE_ROOT: root },
        encoding: 'utf8',
      });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    };
    s.test('`ae output` says on stderr, and exits 0, when no stream is kept: no attempt has run yet', () => {
      const before = ae(ids.printed);
      assert.deepEqual([before.status, before.stdout], [0, '']);
      assert.ok(before.stderr.startsWith(`${ids.printed}: no stdout kept`), before.stderr);
    });
    s.test('every command runs to its end, the one asked to stop once it has started', async (sub) => {
      let asked = false;
      await until(
        sub,
        async () => {
          await Effect.runPromise(engine.tick());
          if (!asked && fs.existsSync(started)) {
            await Effect.runPromise(engine.stop(ids.stopped));
            asked = true;
          }
          for (const id of Object.values(ids)) if ((await attempt(id)).settled === null) return false;
          return true;
        },
        'every task settled',
        { everyMs: 50 },
      );
    });
    s.test('a command runs to its end: its stdout read back whole, 200,000 lines, and its last bytes alone', async () => {
      const lines = Array.from({ length: 200_000 }, (_, i) => `${i + 1}\n`).join('');
      assert.equal((await attempt(ids.seq)).attempts[0].exitCode, 0);
      const whole = await stdout(ids.seq);
      assert.equal(whole?.length, lines.length);
      assert.ok(whole === lines, 'every byte, in order');
      assert.equal(await Effect.runPromise(engine.output(ids.seq, 'stdout', 14)), '199999\n200000\n');
      assert.equal(await Effect.runPromise(engine.output(ids.seq, 'stderr')), '', 'a stream it wrote nothing on is empty, not absent');
    });
    s.test('a page of its last lines reads no more of the file than the window asked', async () => {
      const before = Effect.runSync(engine.io()).bytesRead;
      const page = await Effect.runPromise(engine.outputPage(ids.seq, 'stdout', { lines: 2, bytes: 4096 }));
      const read = Effect.runSync(engine.io()).bytesRead - before;
      const journal = Effect.runSync(engine.io()).bytesRead;
      await Effect.runPromise(engine.output(ids.seq, 'stdout', 1));
      const alone = Effect.runSync(engine.io()).bytesRead - journal - 1;
      assert.equal(page?.text, '199999\n200000\n');
      assert.equal(page?.to, page?.size, 'the end of the stream');
      assert.equal(read - alone, 4096, 'the window, beside the journal every read of a task opens');
    });
    s.test('stderr is kept apart from stdout, and the exit code is the verdict', async () => {
      const state = await attempt(ids.split);
      assert.deepEqual([state.attempts[0].exitCode, state.settled], [5, 'failed']);
      assert.equal(await stdout(ids.split), 'out\nmore\n');
      assert.equal(await Effect.runPromise(engine.output(ids.split, 'stderr')), 'err\n');
    });
    s.test('what an ended command printed is kept once: its log, which holds both streams, and their order there', () => {
      const runs = path.join(root, 'runs', 'command');
      const run = `ae_${ids.split.replace(/[^a-zA-Z0-9]+/g, '_')}_1`;
      const isThere = (end: string) => fs.existsSync(path.join(runs, `${run}.${end}`));
      assert.deepEqual(['log', 'order', 'stdout', 'stderr'].filter(isThere), ['log', 'order']);
    });
    s.test("the command runs in the task's folder, with its env laid over the worker's own", async () => {
      assert.equal(await stdout(ids.env), `a b|${fs.realpathSync(cwd)}|path`);
    });
    s.test(
      "a niceness lowers the priority the command runs at from the worker's own, and gives it the idle IO class where the machine has one",
      async () => {
        const [ni, io] = (await stdout(ids.nice))!.trim().split('\n');
        assert.equal(ni.trim(), String(Math.min(19, ownNiceness() + 10)), 'ten below its own, as low as the kernel goes');
        if (idleRuns()) assert.equal(io, 'idle');
        else assert.notEqual(io, 'idle');
        assert.equal((await stdout(ids.plain))!.trim(), String(ownNiceness()), "niceness 0 is the worker's own");
      },
    );
    s.test(
      'a command given a terminationMessagePath keeps what it wrote there on its attempt, read once at its exit: none for a file it left missing or a folder, at most 4096 bytes',
      async () => {
        const said = (await attempt(ids.said)).attempts[0];
        assert.deepEqual([said.exitCode, said.terminationMessage], [3, 'route: web\n'], 'the file, never its stdout');
        assert.equal((await attempt(ids.unsaid)).attempts[0].terminationMessage, undefined, 'a missing file keeps nothing');
        assert.equal((await attempt(ids.folder)).attempts[0].terminationMessage, undefined, 'a folder is no regular file');
        assert.equal((await attempt(ids.long)).attempts[0].terminationMessage, 'x'.repeat(TERMINATION_MESSAGE_BYTES));
        assert.equal(TERMINATION_MESSAGE_BYTES, 4096);
      },
    );
    s.test('a command a stop ended has no exit code, whatever it exited with', async () => {
      const state = await attempt(ids.stopped);
      assert.deepEqual([state.settled, state.attempts[0].exitCode], ['stopped', null]);
    });
    s.test(
      'a child the command left holding its stdout ends neither the run nor the streams late: what it wrote first is kept',
      async () => {
        assert.equal((await attempt(ids.held)).attempts[0].exitCode, 0);
        assert.equal(await stdout(ids.held), 'first\nlast\n');
      },
    );
    s.test('`ae output` prints a stream whole, stdout unless told stderr, and refuses another stream with exit 2', () => {
      assert.deepEqual(ae(ids.printed), { status: 0, stdout: 'out\n', stderr: '' });
      assert.deepEqual(ae(ids.printed, 'stderr'), { status: 0, stdout: 'err\n', stderr: '' });
      const other = ae(ids.printed, 'both');
      assert.deepEqual([other.status, other.stdout], [2, '']);
      assert.match(other.stderr, /`both` is not a stream/);
    });
  },
);

test('a niceness puts `nice -n` before the command, and `ionice -c3` after it only where prepare found the idle class runs', () => {
  const beside = (end: string) => `/runs/n.${end}`;
  const asked = (niceness: number) => ({ name: 'ae/n/1', brief: 'b', cwd: '/', config: { command: ['npm', 'test'], niceness } });
  assert.deepEqual(commandHarness.prepare!(asked(10), beside, process.env), idleRuns() ? { idleIo: true } : {});
  assert.deepEqual(commandHarness.prepare!(asked(0), beside, process.env), {}, "a command at the worker's own priority keeps its IO class");
  assert.deepEqual(commandHarness.command(asked(10), { idleIo: true }), {
    cmd: 'nice',
    args: ['-n', '10', 'ionice', '-c3', 'npm', 'test'],
  });
  assert.deepEqual(commandHarness.command(asked(10), {}), { cmd: 'nice', args: ['-n', '10', 'npm', 'test'] });
  assert.deepEqual(commandHarness.command(asked(0), { idleIo: true }), { cmd: 'npm', args: ['test'] });
});

test('a run spawned again under its name starts with empty streams, and a cut inside a character starts after it', WAITED, async (t) => {
  const root = scratch('ae-command-');
  const cwd = scratch('ae-command-cwd-');
  const ops = detachedOps(commandHarness, root);
  const name = 'ae/again/1';
  const said = path.join(cwd, 'said');
  const done = (message?: string) =>
    until(
      t,
      async () => {
        const seen = (await Effect.runPromise(ops.observe)).get(name);
        return seen?.state === 'completed' && seen.terminationMessage === message;
      },
      message === undefined ? 'the run completed' : `the run that says ${message} completed`,
      { everyMs: 50 },
    );
  await Effect.runPromise(ops.spawn({ name, brief: 'x', cwd, config: { command: ['sh', '-c', 'printf "aé"; echo old >&2'] } }));
  await done();
  assert.equal(await Effect.runPromise(ops.output!(name, 'stdout', 1)), '', 'the one byte left of `é` is no character');
  assert.equal(await Effect.runPromise(ops.output!(name, 'stdout', 2)), 'é');
  assert.equal(await Effect.runPromise(ops.output!(name, 'stderr')), 'old\n');
  const order = path.join(root, 'runs', 'command', 'ae_again_1.order');
  assert.ok(fs.existsSync(order), 'kept once at its end');
  await Effect.runPromise(
    ops.spawn({
      name,
      brief: 'x',
      cwd,
      config: {
        command: ['sh', '-c', `until [ -e ${said}.go ]; do sleep 0.05; done; printf again > ${said}`],
        terminationMessagePath: said,
      },
    }),
  );
  assert.equal(fs.existsSync(order), false, 'nor is the order of its streams left to read this one by');
  fs.writeFileSync(`${said}.go`, '');
  assert.ok(
    [undefined, ''].includes(await Effect.runPromise(ops.output!(name, 'stderr'))),
    'the run before is gone before its worker has started',
  );
  await done('again');
  assert.deepEqual([await Effect.runPromise(ops.output!(name, 'stdout')), await Effect.runPromise(ops.output!(name, 'stderr'))], ['', '']);
  assert.equal(await Effect.runPromise(ops.output!('ae/never/1', 'stdout')), undefined, 'a run that never was has no stream');
});

test(
  "a command filed `restartPolicy: 'Always'` is not settled by its process's end, and a stop settles it `stopped`",
  WAITED,
  async (t) => {
    const root = scratch('ae-command-');
    const cwd = scratch('ae-command-cwd-');
    const engine = builtEngine(EngineService.layer({ root, harnesses: { command: commandHarness } }));
    const id = await Effect.runPromise(
      engine.file({ brief: 'keep it', cwd, harness: 'command', restartPolicy: 'Always', config: { command: ['sh', '-c', 'exit 3'] } }),
    );
    const state = async () => (await Effect.runPromise(engine.view(id))).state;
    await until(
      t,
      async () => {
        await Effect.runPromise(engine.tick());
        return (await state()).attempts[0]?.exitCode === 3;
      },
      'the process ended',
      { everyMs: 50 },
    );
    assert.equal((await state()).settled, null, 'its end is not the task’s: it waits to be started again');
    await Effect.runPromise(engine.stop(id));
    await until(
      t,
      async () => {
        await Effect.runPromise(engine.tick());
        return (await state()).settled !== null;
      },
      'the stop settled it',
      { everyMs: 50 },
    );
    const stopped = await state();
    assert.deepEqual([stopped.settled, stopped.attempts.length], ['stopped', 1], 'no second process was started after the stop');
  },
);

/** Asserts `got` is a `FileRefused` for an argument the harness cannot take. */
const refusedAs = (got: { tag?: string; reason: string }) => {
  assert.deepEqual([got.tag, got.reason], ['FileRefused', 'BadArgument']);
};

describe('file(): command, niceness and env go to the harnesses that take them, and are refused by name where the session would start without them', () => {
  let root!: string;
  let engine!: import('../src/index.ts').EngineShape;
  beforeAll(() => {
    root = scratch('ae-command-');
    engine = builtEngine(EngineService.layer({ root, harnesses }));
  });
  const harnesses = {
    codex,
    claude: 'claude',
    remote: { url: 'https://agent.example' },
    command: commandHarness,
  } as const;
  const filed = (harness: string, config: object, more: object = {}) =>
    Effect.runPromise(engine.file({ brief: 'b', cwd: root, harness, config, ...more })).then(
      () => ({ tag: 'filed', reason: '' }),
      (err: Error & { _tag?: string; reason?: string }) => ({ tag: err._tag, reason: err.reason ?? '' }),
    );
  test('a spawn of a run that names no command is refused before anything runs, naming the field to give', async () => {
    const ops = detachedOps(commandHarness, root);
    for (const config of [{}, { command: [] }]) {
      const err = await Effect.runPromise(Effect.flip(ops.spawn({ name: 'ae/bare/1', brief: 'x', cwd: root, config })));
      assert.deepEqual([err._tag, err.refused], ['RunnerError', true]);
      assert.equal((await Effect.runPromise(ops.observe)).get('ae/bare/1'), undefined, 'no worker was started');
    }
  });
  test('the command harness refuses, at file(), a task without a command, one carrying an argument of an agent, a statement or a session to resume', async () => {
    refusedAs(await filed('command', {}));
    refusedAs(await filed('command', { command: ['true'], model: 'opus' }));
    refusedAs(await filed('command', { command: ['true'], permissionMode: 'auto' }));
    const schema = await filed('command', { command: ['true'] }, { closeoutSchema: { type: 'object' } });
    refusedAs(schema);
    const resumed = await filed('command', { command: ['true'] }, { resumeFrom: 'ae/x/1' });
    refusedAs(resumed);
  });
  for (const harness of ['codex', 'claude', 'remote'])
    test(`command and niceness are refused on ${harness}, a harness that runs no command, naming the one that does`, async () => {
      for (const config of [{ command: ['true'] }, { niceness: 5 }]) {
        refusedAs(await filed(harness, config));
      }
    });
  for (const harness of ['codex', 'claude', 'remote'])
    test(`terminationMessagePath is refused on ${harness}, a harness that runs no command`, async () => {
      assert.equal((await filed(harness, { terminationMessagePath: '/tmp/said' })).tag, 'FileRefused');
    });
  test('terminationMessagePath is filed on the command harness as an absolute path, and refused relative or with a NUL', async () => {
    const at = (p: string) => filed('command', { command: ['true'], terminationMessagePath: p });
    assert.equal((await at('/tmp/said')).tag, 'filed');
    for (const bad of ['said', './said', '', `/tmp/a${String.fromCharCode(0)}b`]) assert.equal((await at(bad)).tag, 'FileRefused', bad);
  });
  test("env is filed on every harness that spawns the session's process", async () => {
    const env = { CI: '1' };
    assert.equal((await filed('codex', { env })).tag, 'filed');
    assert.equal((await filed('claude', { env })).tag, 'filed');
    assert.equal((await filed('claude', { env }, { restartPolicy: 'Always' })).tag, 'filed', 'a long-lived Claude Code session too');
    assert.equal((await filed('command', { command: ['true'], env })).tag, 'filed');
  });
  test("secretEnv is filed on every harness that spawns the session's process, and refused where one is named in env too or is no variable", async () => {
    const secretEnv = { TOKEN: 'a-secret' };
    assert.equal((await filed('codex', { secretEnv })).tag, 'filed');
    assert.equal((await filed('claude', { secretEnv })).tag, 'filed');
    assert.equal((await filed('claude', { secretEnv }, { restartPolicy: 'Always' })).tag, 'filed', 'a long-lived Claude Code session too');
    assert.equal((await filed('command', { command: ['true'], secretEnv })).tag, 'filed');
    refusedAs(await filed('command', { command: ['true'], env: { TOKEN: '1' }, secretEnv }));
    refusedAs(await filed('command', { command: ['true'], secretEnv: { 'A-B': 'a-secret' } }));
  });
  test('secretEnv is refused on a remote agent, which spawns no process, naming the harnesses that take it', async () => {
    refusedAs(await filed('remote', { secretEnv: { TOKEN: 'a-secret' } }));
  });
  test('env is refused on a remote agent, which spawns no process, naming the harnesses that take it', async () => {
    refusedAs(await filed('remote', { env: { CI: '1' } }));
  });
  test("a Codex task's env reaches the command that runs its session", () => {
    const r = { name: 'ae/t/1', brief: 'b', cwd: '/r' };
    assert.deepEqual(codex.command({ ...r, config: { env: { CI: '1' } } }).env, { CI: '1' });
    assert.equal(codex.command(r).env, undefined, 'none given, none laid');
    const homed = codex.command({ ...r, sessionFolder: '/run.own/codex', config: { env: { CI: '1' } } });
    assert.deepEqual(homed.env, { CI: '1', CODEX_HOME: '/run.own/codex' }, 'a home of its own is laid beside it');
  });
});
