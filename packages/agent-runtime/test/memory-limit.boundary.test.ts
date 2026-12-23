/**
 * A task's memory limit on a real cgroup: a command task limited to 256Mi runs in a scope of systemd's user manager, its worker beside
 * it, and a child it starts that allocates far past the limit is ended by the kernel inside that scope alone. The worker outlives it
 * there, reads the scope's files at the harness's exit, and the attempt says so (`memory`); a neighbour with no limit, on the same
 * engine, settles `succeeded` untouched. And a task with no limit says what its scope holds now while it is at work (`inUse`), and nothing
 * once it has ended.
 *
 * Skipped, with the probe's words, on a host that cannot make such a scope (`scopeRefusal`): no systemd user manager, cgroup v1, or a
 * systemd older than 253.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect } from 'effect';
import { Engine as EngineService } from '../src/index.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { scopeRefusal } from '../src/harness/cgroup.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from './engine.ts';
import { story } from 'test-kit/checkpoints';
import { until, WAITED } from '../src/waits/index.ts';

/**
 * A child that allocates 16 MB at a time, for ever, run by a harness that exits with how its child ended. The limit leaves room for
 * the worker's, the harness's and the child's own Node (some 40 MB each), so the child that runs away is the largest process in the
 * scope by far when the kernel picks one: at 64Mi the three start near the limit, and a CI runner's attempt ended with another
 * exit than its child's kill.
 */
const RUNAWAY = [
  process.execPath,
  '-e',
  `const r = require('node:child_process').spawnSync(process.execPath, ['-e', 'const a = []; for (;;) a.push(Buffer.alloc(16 << 20, 1));'], { stdio: 'inherit' }); process.exit(r.signal === 'SIGKILL' ? 137 : (r.status ?? 1));`,
];

const refused = scopeRefusal();

describe.skipIf(refused)(
  'a runaway child past a task’s memory limit is killed in its scope alone: the attempt carries the limit, the kill and the peak, and a neighbour runs on',
  WAITED,
  () => {
    let root!: string;
    let cwd!: string;
    let engine!: import('../src/index.ts').EngineShape;
    let ids!: { runaway: string; neighbour: string };
    beforeAll(async () => {
      const t = teardowns();
      root = scratch('ae-memory-boundary-');
      cwd = scratch('ae-memory-boundary-cwd-');
      engine = builtEngine(EngineService.layer({ root, harnesses: { command: commandHarness } }));
      ids = { runaway: await file(RUNAWAY, '256Mi'), neighbour: await file(['sh', '-c', 'sleep 1']) };
      return t.end;
    });
    const s = story(test);
    const file = (command: string[], memory?: string) =>
      Effect.runPromise(
        engine.file({
          brief: 'run it',
          cwd,
          harness: 'command',
          config: { command },
          ...(memory ? { resources: { limits: { memory } } } : {}),
        }),
      );
    const state = async (id: string) => (await Effect.runPromise(engine.view(id))).state;
    s.test('both tasks settle', async (sub) => {
      await until(
        sub,
        async () => {
          await Effect.runPromise(engine.tick());
          return (await state(ids.runaway)).settled !== null && (await state(ids.neighbour)).settled !== null;
        },
        'both settled',
        { everyMs: 100 },
      );
    });
    s.test('the runaway task ended by its worker, its attempt carrying the limit, an OOM kill and a peak', async () => {
      const [a] = (await state(ids.runaway)).attempts;
      assert.equal(a?.reason, 'harness', `ended by the worker, not lost: ${a?.reason} ${a?.error ?? ''}`);
      assert.equal(a?.exitCode, 137, `the harness said its child was killed, not itself (-1): ${a?.exitCode} ${JSON.stringify(a?.memory)}`);
      assert.equal(a?.memory?.limitBytes, 268_435_456);
      assert.ok((a?.memory?.oomKills ?? 0) >= 1, `the kernel killed in the scope: ${JSON.stringify(a?.memory)}`);
      assert.ok((a?.memory?.oom ?? 0) >= 1, `at the scope's own limit, which memory.events counts as oom: ${JSON.stringify(a?.memory)}`);
      assert.equal(typeof a?.memory?.peakBytes, 'number');
      const inUse = a?.memory?.inUsePeakBytes ?? 0;
      assert.ok(
        inUse > 0 && inUse <= (a?.memory?.peakBytes ?? 0),
        `the most it held in use, file cache left out: ${JSON.stringify(a?.memory)}`,
      );
    });
    s.test('the neighbour with no limit settles succeeded, and carries no memory', async () => {
      const neighbour = await state(ids.neighbour);
      assert.equal(neighbour.settled, 'succeeded');
      assert.equal(neighbour.attempts[0]?.memory, undefined);
    });
  },
);

/** A command that uses some CPU, says it has, and runs until the file its last argument names is there. */
const HOLDS = [
  process.execPath,
  '-e',
  `const fs = require('node:fs'); const held = Buffer.alloc(64 << 20, 1); while (process.cpuUsage().user < 200_000); setInterval(() => fs.existsSync(process.argv[1]) && process.exit(held.length ? 0 : 1), 20);`,
];

test.skipIf(refused)(
  'a session with no limit says the memory in use and the CPU time of its scope while it is at work, and nothing once it has ended',
  WAITED,
  async (t) => {
    const root = scratch('ae-in-use-boundary-');
    const end = `${scratch('ae-in-use-boundary-end-')}/end`;
    const engine = builtEngine(EngineService.layer({ root, harnesses: { command: commandHarness } }));
    t.onTestFinished(() => fs.writeFileSync(end, ''));
    const id = await Effect.runPromise(engine.file({ brief: 'hold', cwd: root, harness: 'command', config: { command: [...HOLDS, end] } }));
    const inUse = () => Effect.runPromise(engine.inUse(id));
    assert.equal(await inUse(), undefined, 'nothing before it starts');
    const pass = () => Effect.runPromise(engine.tick());
    await pass();
    const read = await until(
      t,
      async () => {
        const now = await inUse();
        return (now?.memoryBytes ?? 0) > 64 * 1024 ** 2 && (now?.cpuSeconds ?? 0) >= 0.2 ? now : undefined;
      },
      'its scope said the memory it holds and the CPU it used',
      { everyMs: 50 },
    );
    assert.ok(read && Date.parse(read.at) <= Date.now(), `read at an instant: ${JSON.stringify(read)}`);
    fs.writeFileSync(end, '');
    await until(
      t,
      async () => {
        await pass();
        return (await Effect.runPromise(engine.view(id))).state.settled !== null;
      },
      'the task settled',
      { everyMs: 50 },
    );
    assert.equal(await inUse(), undefined, 'nothing once it has ended');
  },
);
