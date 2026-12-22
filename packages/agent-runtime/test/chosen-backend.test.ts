/**
 * Where a session starts is chosen at each start (`chosenBackend`; the choice itself is proved, `contracts/wall-start.contract.ts`): an
 * engine built where the machine cannot wall, and given a wall while it runs, walls its next session; and the leave to run bare is
 * asked at every start. On Linux the wall's program is a stand-in on PATH, which refuses, then notes that it was run and runs its command.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { commandHarness, Engine, type EngineShape } from '../src/index.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { stepMono } from './clock.ts';
import { builtEngine } from './engine.ts';

/** A stand-in bubblewrap: it notes its run in `noted`, then runs the command it was put in front of, or ends well for the probe. */
const walling = (noted: string) =>
  [
    '#!/bin/sh',
    'while [ $# -gt 0 ] && [ "$1" != -- ]; do shift; done',
    '[ $# -gt 0 ] || exit 0',
    'shift',
    `echo walled >> '${noted}'`,
    'exec "$@"',
    '',
  ].join('\n');

/** A `bin` that lets the probe find a wall: the stand-in bubblewrap on Linux; on macOS a `true` that succeeds inside the real Seatbelt. */
const planted = (bin: string, noted: string) => {
  fs.writeFileSync(path.join(bin, 'bwrap'), walling(noted), { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'true'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
};

/** A command task filed on `engine` and ticked until it settles: its state. */
const ran = async (sub: Parameters<typeof until>[0], engine: EngineShape, cwd: string) => {
  const id = await Effect.runPromise(engine.file({ brief: 'run it', cwd, harness: 'command', config: { command: ['true'] } }));
  const state = async () => (await Effect.runPromise(engine.view(id))).state;
  await until(
    sub,
    async () => {
      await Effect.runPromise(engine.tick());
      return (await state()).settled !== null;
    },
    'the task settled',
    { everyMs: 50 },
  );
  return await state();
};

describe('an engine built where the machine cannot wall', WAITED, () => {
  const s = story(test);
  const root = scratch('ae-chosen-');
  const cwd = scratch('ae-chosen-cwd-');
  const bin = scratch('ae-chosen-bin-');
  const noted = path.join(bin, 'noted');
  const asked: (string | undefined)[] = [];
  const leave = { given: true };
  const LEAVE_WORDS = 'ask-the-layer-above';
  const engine = builtEngine(
    Engine.layer({
      root,
      harnesses: { command: commandHarness },
      wall: {
        bare: {
          allowed: (harness) => {
            asked.push(harness);
            return leave.given;
          },
          words: LEAVE_WORDS,
        },
      },
    }),
  );

  s.test('starts a session bare on leave, asked with its harness', async (sub) => {
    assert.equal((await ran(sub, engine, cwd)).settled, 'succeeded');
    assert.deepEqual([...new Set(asked)], ['command']);
  });

  s.test('refuses the next once the leave is taken back, naming what mends the machine, and writes no run file', async (sub) => {
    leave.given = false;
    const before = fs.readdirSync(path.join(root, 'runs', 'command')).length;
    const state = await ran(sub, engine, cwd);
    assert.deepEqual([state.settled, state.attempts[0]?.reason], ['failed', 'unstartable']);
    assert.ok(state.attempts[0]?.error?.includes(LEAVE_WORDS));
    const read = await Effect.runPromise(engine.wall());
    assert.equal(read.kind, 'missing');
    assert.equal(fs.readdirSync(path.join(root, 'runs', 'command')).length, before);
  });

  s.test('walls the next once the machine can, with no restart', async (sub) => {
    planted(bin, noted);
    vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH ?? ''}`);
    sub.onTestFinished(() => void vi.unstubAllEnvs());
    const undo = stepMono(sub, 11_000);
    await until(sub, async () => (await Effect.runPromise(engine.wall())).kind === 'walls', 'the wall is found', { everyMs: 20 });
    undo();
    assert.equal((await ran(sub, engine, cwd)).settled, 'succeeded');
    if (process.platform !== 'darwin') assert.equal(fs.readFileSync(noted, 'utf8'), 'walled\n');
  });
});
