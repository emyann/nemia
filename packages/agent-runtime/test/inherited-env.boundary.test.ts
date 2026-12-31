/**
 * What each process an engine starts for a task inherits of the engine's environment: a command, a privileged command, a Claude Code job, a
 * Codex session, a held session, the same session taken up again, the ask of whether the machine is signed in, a server's state read and a
 * server's sign-out. Which variables pass is proved (`contracts/inherited-env.contract.ts`); this holds that every road asks that one
 * function, on real processes: each road's program is a stand-in that writes down the environment it was started with, and the values are
 * made up.
 */
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { commandHarness, Engine as EngineService, type EngineOptions } from '../src/index.ts';
import { claudeJobSpec } from '../src/harness/claude/code.ts';
import { claudeTelemetryEnv } from '../src/harness/claude/telemetry.ts';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { hostBackend } from '../src/harness/host.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { holder, kept, NAME, STAND_IN } from './attached-held.ts';
import { builtEngine } from './engine.ts';

/** What the process that runs the engine holds, each value made up. */
const PLANTED = {
  DEPLOY_TOKEN: 'planted-deploy',
  JAVA_HOME: '/planted/java',
  SSH_AUTH_SOCK: '/planted/agent.sock',
  CLAUDE_CODE_OAUTH_TOKEN: 'planted-claude',
  CODEX_API_KEY: 'planted-codex',
  OTEL_SERVICE_NAME: 'the-engine',
};

/** The variables a road is asked about: the planted ones, and two every program needs. */
const ASKED = [...Object.keys(PLANTED), 'PATH', 'HOME'];

beforeAll(() => {
  for (const [name, value] of Object.entries(PLANTED)) vi.stubEnv(name, value);
});
afterAll(() => void vi.unstubAllEnvs());

type Seen = Readonly<Record<string, string>>;

/** The environment `env` printed. */
const parsed = (text: string) =>
  Object.fromEntries(
    text.split('\n').flatMap((line) => (/^\w+=/.test(line) ? [[line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]] : [])),
  );

/** Which of the variables asked about `seen` holds, in the order they are asked. */
const heldIn = (seen: Seen) => ASKED.filter((name) => name in seen);

/**
 * A program that writes the environment it was started with down under its folder, by the first word of its argv (`auth`, `mcp`, and
 * `session` for any other), then does `then`, a line of shell. `saw` answers the last one written under a word.
 */
const noting = (name: string, then: string) => {
  const dir = scratch('ae-inherited-');
  const program = path.join(dir, name);
  const lines = [
    '#!/bin/sh',
    'case "$1" in auth|login) as=auth;; mcp) as=mcp;; *) as=session;; esac',
    `env > '${dir}/'"$as.$$" && mv '${dir}/'"$as.$$" '${dir}/'"$as"`,
    then,
  ];
  fs.writeFileSync(program, `${lines.join('\n')}\n`, { mode: 0o755 });
  const saw = (as: 'auth' | 'mcp' | 'session') => {
    const at = path.join(dir, as);
    return fs.existsSync(at) ? parsed(fs.readFileSync(at, 'utf8')) : undefined;
  };
  return { dir, program, saw, forget: () => fs.rmSync(path.join(dir, 'session'), { force: true }) };
};

/** The stand-in Claude Code, its environment written down first. */
const notingClaude = () => noting('claude', `exec '${process.execPath}' '${STAND_IN}' "$@"`);

/** An engine of the harnesses a layer above has, over a store of its own, with `options`. */
const engineWith = (options: Partial<EngineOptions> = {}) =>
  builtEngine(
    EngineService.layer({
      root: scratch('ae-inherited-store-'),
      harnesses: { claude: 'claude', command: commandHarness, host: { ...commandHarness, name: 'host', privileged: true } },
      ...options,
    }),
  );

/** Files `spec` on `engine` and ticks until the task has settled, under a bound of passes. */
const ran = async (engine: ReturnType<typeof engineWith>, spec: { harness: string; config?: object }) => {
  const id = await Effect.runPromise(engine.file({ brief: 'b', cwd: scratch('ae-inherited-cwd-'), ...spec }));
  await until(
    { signal: AbortSignal.timeout(60_000) },
    async () => {
      await Effect.runPromise(engine.tick());
      return (await Effect.runPromise(engine.view(id))).state.settled !== null;
    },
    'the task settled',
    { everyMs: 50 },
  );
  return id;
};

/** What a command on `harness` sees of the engine's environment. */
const seenByCommand = async (engine: ReturnType<typeof engineWith>, harness: 'command' | 'host', config: object = {}) => {
  const id = await ran(engine, { harness, config: { command: ['env'], ...config } });
  return parsed((await Effect.runPromise(engine.output(id, 'stdout'))) ?? '');
};

/** The task's own config that has the stand-in do nothing and end. */
const standing = () => ({ env: { STANDIN_DIR: scratch('ae-inherited-standin-'), STANDIN_PLAN: '{}' } });

describe('what a process started for a task inherits of the engine', WAITED, () => {
  test('a command sees what any program needs, and no token of the engine; a privileged one the ssh agent besides', async () => {
    const engine = engineWith();
    assert.deepEqual(heldIn(await seenByCommand(engine, 'command')), ['PATH', 'HOME']);
    assert.deepEqual(heldIn(await seenByCommand(engine, 'host')), ['SSH_AUTH_SOCK', 'PATH', 'HOME']);
  });

  test('a name let through reaches a command on either; what the task gives wins over it, and the telemetry never passes', async () => {
    const engine = engineWith({
      inherits: ['JAVA_HOME', 'DEPLOY_TOKEN', 'OTEL_SERVICE_NAME', 'NOT_SET_HERE'],
      secrets: () => 'given',
    });
    const config = { env: { JAVA_HOME: '/of/the/task' }, secretEnv: { DEPLOY_TOKEN: 'deploy' } };
    const seen = await seenByCommand(engine, 'command', config);
    assert.deepEqual(heldIn(seen), ['DEPLOY_TOKEN', 'JAVA_HOME', 'PATH', 'HOME']);
    assert.deepEqual([seen.JAVA_HOME, seen.DEPLOY_TOKEN], ['/of/the/task', 'given']);
    assert.equal((await seenByCommand(engine, 'host')).JAVA_HOME, PLANTED.JAVA_HOME);
  });

  test("a Claude Code job sees its own harness's sign-in, the names let through and its own telemetry; its sign-in is asked in the same", async () => {
    const claude = notingClaude();
    const endpoint = 'http://127.0.0.1:9';
    const engine = engineWith({ claudeExecutable: claude.program, inherits: ['JAVA_HOME'], telemetry: { endpoint } });
    await ran(engine, { harness: 'claude', config: standing() });
    const session = claude.saw('session') ?? {};
    assert.deepEqual(heldIn(session), ['JAVA_HOME', 'CLAUDE_CODE_OAUTH_TOKEN', 'PATH', 'HOME']);
    assert.deepEqual(heldIn(claude.saw('auth') ?? {}), heldIn(session));
    const told = Object.keys(claudeTelemetryEnv({ name: NAME, brief: 'b', cwd: '/', telemetry: { endpoint } }));
    assert.deepEqual(
      told.filter((name) => !(name in session)),
      [],
      'what a session exports by is handed to it by its runner, whatever the engine holds',
    );
    assert.equal(session.OTEL_EXPORTER_OTLP_ENDPOINT, endpoint);
  });

  test("what the wall lays on a job reaches its session: the job's own process cuts its environment no second time", async (t) => {
    const claude = notingClaude();
    const host = hostBackend();
    const laid = {
      ...host,
      place: () => ({ argv: [], wrap: (p: { cmd: string; args: string[] }) => ({ ...p, env: { LAID_BY_WALL: '1' } }) }),
    };
    const jobs = detachedOps(claudeJobSpec(claude.program), scratch('ae-inherited-store-'), { backend: laid });
    await Effect.runPromise(jobs.spawn({ name: NAME, brief: 'b', cwd: claude.dir, config: standing() }));
    const session = await until(t, () => claude.saw('session'), 'the session started', { everyMs: 50 });
    assert.equal(session.LAID_BY_WALL, '1');
  });

  test("a Codex session sees Codex's sign-in and none of Claude Code's; its sign-in is asked in the same", async () => {
    const codex = noting('codex', 'exit 0');
    const { codexHarness } = await import('../src/harness/codex/codex.ts');
    const engine = engineWith({ harnesses: { codex: codexHarness() }, harnessBin: codex.dir, inherits: ['JAVA_HOME'] });
    await ran(engine, { harness: 'codex' });
    assert.deepEqual(heldIn(codex.saw('session') ?? {}), ['JAVA_HOME', 'CODEX_API_KEY', 'PATH', 'HOME']);
    assert.deepEqual(heldIn(codex.saw('auth') ?? {}), heldIn(codex.saw('session') ?? {}));
  });

  test('a held session sees what a job does, and so does the same session taken up by the next holder', async (t) => {
    const claude = notingClaude();
    const { root, dir, request } = kept({ hold: true });
    const at = { executable: claude.program, inherits: ['JAVA_HOME'] };
    const first = await holder(root, undefined, undefined, at);
    await Effect.runPromise(first.attached.ops.spawn(request));
    const seen = await until(t, () => claude.saw('session'), 'the session started', { everyMs: 50 });
    assert.deepEqual(heldIn(seen), ['JAVA_HOME', 'CLAUDE_CODE_OAUTH_TOKEN', 'PATH', 'HOME']);
    await until(t, () => fs.existsSync(path.join(dir, 'said.jsonl')), 'the session heard its brief', { everyMs: 50 });
    await first.close();
    claude.forget();
    const second = await holder(root, undefined, undefined, at);
    t.onTestFinished(second.close);
    await Effect.runPromise(second.attached.ops.observe);
    const again = await until(t, () => claude.saw('session'), 'the session was taken up', { everyMs: 50 });
    assert.deepEqual(heldIn(again), heldIn(seen));
  });

  test("a server's state is read, and its sign-in cleared, in what a session inherits", async () => {
    const claude = noting('claude', 'exit 1');
    const engine = engineWith({ claudeExecutable: claude.program, inherits: ['JAVA_HOME'] });
    const server = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'c', callbackPort: 9 } };
    await Effect.runPromise(Effect.exit(engine.mcpState({ docs: server })));
    await Effect.runPromise(Effect.exit(engine.mcpSignOut('docs', server)));
    const inherited = ['JAVA_HOME', 'CLAUDE_CODE_OAUTH_TOKEN', 'PATH', 'HOME'];
    assert.deepEqual(heldIn(claude.saw('session') ?? {}), inherited);
    assert.deepEqual(heldIn(claude.saw('mcp') ?? {}), inherited);
  });
});

test('REFUSED: an `inherits` that is no list of text, before the engine is built', () => {
  for (const inherits of ['JAVA_HOME', [1], { JAVA_HOME: true }])
    assert.throws(
      () => engineWith({ inherits: inherits as never }),
      (err: Error & { _tag?: string; reason?: string }) => err._tag === 'EngineRefused' && err.reason === 'BadArgument',
    );
});
