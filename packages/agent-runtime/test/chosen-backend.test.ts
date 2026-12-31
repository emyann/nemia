/**
 * Where a session starts is chosen at each start (`chosenBackend`; the choice itself is proved, `contracts/wall-start.contract.ts`): an
 * engine built where the machine cannot wall, and given a wall while it runs, walls its next session; and the leave to run bare is
 * asked at every start. The program a session is walled by is the one the probe ran. A walled start is refused the folder Claude Code
 * keeps its sign-ins in, and a walled Claude Code reads a copy of its login. On Linux the wall's program is a stand-in on PATH, which
 * refuses, then notes that it was run and runs its command.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { commandHarness, Engine, type EngineShape } from '../src/index.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { stepMono } from './clock.ts';
import { STAND_IN } from './attached-held.ts';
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

/** Claude Code's credentials folder planted with a login, the engine's own for the step `sub`, whose PATH finds the wall in `bin`. */
const signedIn = (sub: TestContext, bin: string) => {
  const store = scratch('ae-chosen-store-');
  const login = { accessToken: 'login-1', refreshToken: 'planted-refresh', expiresAt: 4_102_444_800_000 };
  fs.writeFileSync(path.join(store, '.credentials.json'), JSON.stringify({ claudeAiOauth: login }));
  vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH ?? ''}`);
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', store);
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  sub.onTestFinished(() => void vi.unstubAllEnvs());
  return store;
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
  let asked = 0;
  const leave = { given: true };
  const LEAVE_WORDS = 'ask-the-layer-above';
  const engine = builtEngine(
    Engine.layer({
      root,
      harnesses: { command: commandHarness },
      wall: {
        bare: {
          allowed: () => {
            asked += 1;
            return leave.given;
          },
          words: LEAVE_WORDS,
        },
      },
    }),
  );

  s.test('starts a session bare on leave, asked at its start', async (sub) => {
    assert.equal((await ran(sub, engine, cwd)).settled, 'succeeded');
    assert.ok(asked > 0);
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

  s.test('runs the program the probe ran, though another of its name now comes first on PATH', async (sub) => {
    const earlier = scratch('ae-chosen-earlier-');
    const [other, before] = [path.join(earlier, 'noted'), fs.existsSync(noted) ? fs.readFileSync(noted, 'utf8') : ''];
    planted(earlier, other);
    vi.stubEnv('PATH', [earlier, bin, process.env.PATH ?? ''].join(path.delimiter));
    sub.onTestFinished(() => void vi.unstubAllEnvs());
    assert.equal((await ran(sub, engine, cwd)).settled, 'succeeded');
    assert.equal(fs.existsSync(other), false, 'the one the probe never ran walls nothing');
    if (process.platform !== 'darwin') assert.equal(fs.readFileSync(noted, 'utf8'), `${before}walled\n`);
  });

  s.test('refuses, walled, a session of any harness the folder Claude Code keeps its sign-ins in', async (sub) => {
    const state = await ran(sub, engine, signedIn(sub, bin));
    assert.deepEqual([state.settled, state.attempts[0]?.reason], ['failed', 'unstartable']);
  });

  s.test('starts a walled Claude Code on the copy of the login, under a config folder of its own', async (sub) => {
    signedIn(sub, bin);
    const [own, dir] = [scratch('ae-chosen-claude-'), scratch('ae-chosen-claude-cwd-')];
    const claude = builtEngine(Engine.layer({ root: own, harnesses: { claude: 'claude' }, claudeExecutable: STAND_IN }));
    const env = { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify({ output: { done: 1 } }) };
    const id = await Effect.runPromise(claude.file({ brief: 'run it', cwd: dir, harness: 'claude', config: { env } }));
    sub.onTestFinished(() => Effect.runPromise(Effect.ignore(claude.stop(id))));
    await Effect.runPromise(claude.tick());
    const seen = path.join(dir, 'env.json');
    await until(sub, () => fs.existsSync(seen) && fs.readFileSync(seen, 'utf8').endsWith('}'), 'the session started', { everyMs: 50 });
    const given = JSON.parse(fs.readFileSync(seen, 'utf8')) as NodeJS.ProcessEnv;
    assert.equal(given.CLAUDE_SECURESTORAGE_CONFIG_DIR, path.join(own, 'claude-login'));
    assert.equal(given.CLAUDE_CONFIG_DIR, path.join(own, 'runs', 'claude', `ae_${id.replaceAll('-', '_')}_1.own`, 'claude'));
    const copy = fs.readFileSync(path.join(own, 'claude-login', '.credentials.json'), 'utf8');
    assert.deepEqual([copy.includes('login-1'), copy.includes('planted-refresh')], [true, false]);
  });
});
