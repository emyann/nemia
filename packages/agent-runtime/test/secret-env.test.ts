/**
 * A task's `secretEnv`, against the REAL worker and the files store: the value the engine's `secrets` gives at each spawn reaches the
 * process, and is in no file the engine wrote (not the journal, the feed, the run file, the streams or the log), though the process prints
 * it on both streams and leaves it as its termination message; nor where a harness says it as it fails to start, or in the closing
 * statement it writes itself. What is recorded says `***`. A task naming a secret the engine does not give ends `unstartable` before
 * anything runs, naming the variable.
 *
 * A held session's too, on the stand-in Claude Code: no file under the root holds the value while it runs, parked, or taken up again,
 * when it is asked for anew, the value an MCP server of its names with it, which reaches that server alone; one that says the value in its
 * answer and in a question it asks a person leaves it in no file, and hears the person's answer in its own words; and what becomes of a
 * value a run file was written with before `writeRun` left it out.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { beforeAll, describe, test } from 'vitest';
import { story, teardowns } from 'test-kit/checkpoints';
import { scratch } from 'test-kit/scratch';
import { Engine as EngineService } from '../src/index.ts';
import type { HarnessIO, HarnessSpec } from '../src/harness/detached/detached.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { attachedSessions } from '../src/harness/claude/attached.ts';
import { everyRun, filesOf, openAsks, type AttachedRun } from '../src/harness/claude/attached-file.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { holder, lines, NAME, plantRun, run, STAND_IN } from './attached-held.ts';
import { builtEngine } from './engine.ts';

/** Every file under `dir`, by its path. */
const filesUnder = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));

/** Every file under `dir` that holds one of `values`, by its path. */
const holdingAny = (dir: string, values: readonly string[]) =>
  filesUnder(dir).filter((f) => {
    const text = fs.readFileSync(f, 'utf8');
    return values.some((v) => text.includes(v));
  });

/** The variable `S` in the environment the stand-in whose folder is `dir` was last started with, or undefined before it starts. */
const seenIn = (dir: string) => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(dir, 'env.json'), 'utf8')) as { S?: string }).S;
  } catch {
    return undefined;
  }
};

describe("a task's secretEnv: the value reaches its process alone, and a secret the engine does not give refuses the spawn", WAITED, () => {
  let root!: string;
  let cwd!: string;
  let engine!: import('../src/index.ts').EngineShape;
  let given!: string;
  let missing!: string;
  const valueOf = (task: string) => `v-${task}-the-secret`;
  beforeAll(async () => {
    const t = teardowns();
    root = scratch('ae-secret-env-');
    cwd = scratch('ae-secret-env-cwd-');
    engine = builtEngine(
      EngineService.layer({
        root,
        harnesses: { command: commandHarness },
        secrets: (name, task) => (name === 'one' ? valueOf(task) : undefined),
      }),
    );
    given = await file({ S: 'one' });
    missing = await file({ T: 'other', S: 'one' });
    return t.end;
  });
  const s = story(test);
  const file = (secretEnv: Record<string, string>) =>
    Effect.runPromise(
      engine.file({
        brief: 'run it',
        cwd,
        harness: 'command',
        config: {
          command: ['sh', '-c', 'printf "out %s." "$S"; printf "err %s." "$S" >&2; printf "left %s." "$S" > left'],
          terminationMessagePath: path.join(cwd, 'left'),
          secretEnv,
        },
      }),
    );
  const attempt = async (id: string) => (await Effect.runPromise(engine.view(id))).state;
  s.test('both tasks end', async (sub) => {
    await until(
      sub,
      async () => {
        await Effect.runPromise(engine.tick());
        return (await attempt(given)).settled !== null && (await attempt(missing)).settled !== null;
      },
      'both tasks settled',
      { everyMs: 50 },
    );
  });
  s.test("the process sees the value the engine's secrets gave for its task, and what it said of it is read masked", async () => {
    assert.equal(fs.readFileSync(path.join(cwd, 'left'), 'utf8'), `left ${valueOf(given)}.`);
    assert.equal(await Effect.runPromise(engine.output(given, 'stdout')), 'out ***.');
    assert.equal(await Effect.runPromise(engine.output(given, 'stderr')), 'err ***.');
    assert.equal((await attempt(given)).attempts[0]?.terminationMessage, 'left ***.');
  });
  s.test('its output is kept once, each stream read out of the log: its bytes were counted as they were written, masked', () => {
    const kept = filesUnder(path.join(root, 'runs', 'command')).map((f) => path.extname(f));
    assert.ok(kept.includes('.order') && !kept.includes('.stdout') && !kept.includes('.stderr'), kept.join(' '));
  });
  s.test("no file under the engine's root holds the value", () => {
    const value = valueOf(given);
    assert.deepEqual(holdingAny(root, [value]), []);
    const journal = fs.readFileSync(path.join(root, 'tasks', `${given}.jsonl`), 'utf8');
    assert.ok(journal.includes('secretEnv') && journal.includes('"one"'), "the task's journal names the secret, and the scan covers it");
    assert.ok(
      fs.readFileSync(path.join(root, 'feed.jsonl'), 'utf8').includes('secretEnv'),
      'the feed holds the filing, and the scan covers it',
    );
    assert.ok(filesUnder(path.join(root, 'runs')).length > 0, 'the run file is under the root');
  });
  s.test('a task naming a secret the engine does not give is unstartable, naming the variable, and the process never ran', async () => {
    const state = await attempt(missing);
    assert.equal(state.attempts[0]?.reason, 'unstartable');
    assert.ok(JSON.stringify(state.attempts[0]).includes('`T`'), 'names the variable');
  });
});

test('a value a harness says as it fails to start, or in the closing statement it writes itself, is kept masked', WAITED, async (t) => {
  const root = scratch('ae-secret-said-');
  const cwd = scratch('ae-secret-said-cwd-');
  const spec = (name: string, line: (io: HarnessIO | undefined) => string) =>
    ({
      name,
      can: ['env'],
      start: { event: { type: 'init' }, id: 'id' },
      command: (_r: unknown, io?: HarnessIO) => ({ cmd: 'sh', args: ['-c', line(io)] }),
    }) satisfies HarnessSpec;
  const engine = builtEngine(
    EngineService.layer({
      root,
      harnesses: {
        fails: spec('fails', () => 'echo "no such token: $S" >&2; exit 3'),
        misstarts: spec('misstarts', () => 'printf \'{"type":"init","id":"%s"}\\n\' "$S"'),
        answers: spec('answers', (io) => `printf '{"said":"%s"}' "$S" > '${io?.closeoutFile}'`),
      },
      secrets: () => 'the-value-said',
    }),
  );
  const ids = await Promise.all(
    ['fails', 'misstarts', 'answers'].map((harness) =>
      Effect.runPromise(engine.file({ brief: 'b', cwd, harness, closeoutSchema: { type: 'object' }, config: { secretEnv: { S: 'one' } } })),
    ),
  );
  const states = () => Promise.all(ids.map(async (id) => (await Effect.runPromise(engine.view(id))).state));
  await until(
    t,
    async () => {
      await Effect.runPromise(engine.tick());
      return (await states()).every(({ settled }) => settled !== null);
    },
    'each settled',
    { everyMs: 50 },
  );
  const [fails, , answers] = await states();
  assert.equal(fails?.attempts[0]?.error, 'no such token: ***');
  const runFile = (harness: string) => filesUnder(path.join(root, 'runs', harness)).find((f) => f.endsWith('_1.json')) ?? '';
  const misstarted = JSON.parse(fs.readFileSync(runFile('misstarts'), 'utf8')) as { startRefused?: { found: string } };
  assert.equal(misstarted.startRefused?.found, '"***"');
  assert.deepEqual(answers?.attempts[0]?.closeout, { said: '***' });
  assert.deepEqual(holdingAny(root, ['the-value-said']), []);
});

describe('a held session given a secret: no file keeps its value, and a session taken up again is given it anew', WAITED, () => {
  let root!: string;
  let dir!: string;
  let id!: string;
  let engine!: import('../src/index.ts').EngineShape;
  let scope!: Scope.Closeable;
  let asks = 0;
  const values = ['held-value-1', 'held-value-2', 'server-value-1', 'server-value-2'];
  const serverSeen = (name = 'notes') => {
    const asked = lines(dir, 'initialize.jsonl').at(-1) as { mcpServers?: Record<string, unknown> } | undefined;
    return asked?.mcpServers?.[name];
  };
  const apiWith = (value: string) => ({ type: 'http', url: 'http://127.0.0.1:9/mcp', headers: { Authorization: value, team: 'x' } });
  const built = () =>
    builtEngine(
      EngineService.layer({
        root,
        harnesses: { claude: 'claude' },
        claudeExecutable: STAND_IN,
        secrets: (name) => (name === 'one' ? `held-value-${++asks}` : `server-value-${asks}`),
      }),
    );
  const held = async () => {
    engine = built();
    scope = Scope.makeUnsafe();
    await Effect.runPromise(Scope.provide(engine.hold(), scope));
  };
  const runNow = () => [...everyRun(root).values()][0];
  beforeAll(async () => {
    const t = teardowns();
    root = scratch('ae-secret-held-');
    dir = scratch('ae-secret-held-stand-in-');
    await held();
    t.onTestFinished(() => Effect.runPromise(Scope.close(scope, Exit.void)));
    id = await Effect.runPromise(
      engine.file({
        brief: 'work',
        cwd: dir,
        harness: 'claude',
        restartPolicy: 'Always',
        config: {
          env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify({ turns: 'many' }) },
          secretEnv: { S: 'one' },
          mcp: {
            notes: { command: 'true', env: { LEVEL: 'info' }, secretEnv: { TOKEN: 'two' } },
            api: { type: 'http', url: 'http://127.0.0.1:9/mcp', headers: { team: 'x' }, secretHeaders: { Authorization: 'three' } },
          },
        },
      }),
    );
    return t.end;
  });
  const s = story(test);
  const idleOn = (sub: import('../src/waits/index.ts').Waiter, value: string) =>
    until(
      sub,
      async () => {
        await Effect.runPromise(engine.tick());
        return seenIn(dir) === value && runNow()?.state === 'idle';
      },
      () => `idle on ${value}: ${JSON.stringify(runNow())}, ${seenIn(dir)}`,
      { everyMs: 50 },
    );
  s.test('its Claude Code has the value, and no file under the root holds it while it runs', async (sub) => {
    await idleOn(sub, 'held-value-1');
    assert.deepEqual(holdingAny(root, values), []);
    const [file] = filesUnder(path.join(root, 'runs', 'attached')).filter((f) => f.endsWith('_1.json'));
    assert.ok(file !== undefined && fs.readFileSync(file, 'utf8').includes('"secretEnv":{"S":"one"}'), 'the scan covers its run file');
  });
  s.test("a value its MCP server names is on that server alone, not in the session's own environment", () => {
    assert.deepEqual(serverSeen(), { command: 'true', env: { LEVEL: 'info', TOKEN: 'server-value-1' } });
    assert.deepEqual(serverSeen('api'), apiWith('server-value-1'), 'a header, whole, among the plain ones');
    assert.ok(!fs.readFileSync(path.join(dir, 'env.json'), 'utf8').includes('server-value-1'));
    assert.ok(!fs.readFileSync(path.join(dir, 'argv.jsonl'), 'utf8').includes('server-value-1'));
  });
  s.test('let go, it is parked with no value in any file', async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    assert.equal(runNow()?.state, 'parked');
    assert.deepEqual(holdingAny(root, values), []);
  });
  s.test('taken up by the next holder, the same session is given the value of now, which no file holds either', async (sub) => {
    const before = runNow()?.sessionId;
    await held();
    await idleOn(sub, 'held-value-2');
    assert.equal(runNow()?.sessionId, before);
    assert.deepEqual(serverSeen(), { command: 'true', env: { LEVEL: 'info', TOKEN: 'server-value-2' } }, 'its server too');
    assert.deepEqual(serverSeen('api'), apiWith('server-value-2'));
    assert.equal((await Effect.runPromise(engine.view(id))).state.attempts.length, 1, 'the same attempt');
    assert.deepEqual(holdingAny(root, values), []);
  });
});

test(
  'a held session that says its secrets in questions and in its answer leaves them in no file, and is answered in its own words, but where two choices or two questions read the same',
  WAITED,
  async (t) => {
    const root = scratch('ae-secret-asks-');
    const dir = scratch('ae-secret-asks-stand-in-');
    const asking = (question: string, labels: string[], multiSelect = false) => ({
      question,
      header: 'Token',
      options: labels.map((label) => ({ label, description: '' })),
      multiSelect,
    });
    const questions = [
      asking('Use $S?', ['Yes, $S']),
      asking('Which one?', ['Use $S', 'Use $T']),
      asking('Which ones?', ['Use $S', 'Use $T now'], true),
      asking('Send $S?', ['No, not $S']),
      asking('Send $T?', ['No, not $T']),
    ];
    const plan = { turns: 'many', ask: 'AskUserQuestion', askInput: { questions }, output: { said: 'I used $S' } };
    const h = await holder(root);
    t.onTestFinished(h.close);
    await Effect.runPromise(
      h.attached.ops.spawn({
        name: NAME,
        brief: 'work',
        cwd: dir,
        restartPolicy: 'Always',
        config: { mayAsk: true, env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify(plan) }, secretEnv: { S: 'one', T: 'two' } },
        secretEnv: { S: 'the-value-asked', T: 'another-value-asked' },
      }),
    );
    await until(t, () => openAsks(root, NAME).length === 1, 'the question asked', { everyMs: 50 });
    const [ask] = openAsks(root, NAME);
    assert.deepEqual(ask?.questions, [
      asking('Use ***?', ['Yes, ***']),
      asking('Which one?', ['Use ***', 'Use ***']),
      asking('Which ones?', ['Use ***', 'Use *** now'], true),
      asking('Send ***?', ['No, not ***']),
      asking('Send ***?', ['No, not ***']),
    ]);
    const answers = {
      'Use ***?': 'Yes, ***',
      'Which one?': 'Use ***',
      'Which ones?': 'Use *** now, Use ***',
      'Send ***?': 'No, not ***',
    };
    await Effect.runPromise(h.attached.ops.answer!({ name: NAME, sessionId: NAME }, { id: ask?.id ?? '', answers }));
    await until(t, () => run(root)?.state === 'idle', 'its turn ended', { everyMs: 50 });
    const heard = lines(dir, 'answers.jsonl').at(-1) as { answer?: { updatedInput?: { answers?: unknown } } } | undefined;
    assert.deepEqual(heard?.answer?.updatedInput?.answers, {
      'Use the-value-asked?': 'Yes, the-value-asked',
      'Which one?': 'Use ***',
      'Which ones?': 'Use another-value-asked now, Use the-value-asked',
      'Send ***?': 'No, not ***',
    });
    assert.deepEqual((await Effect.runPromise(h.attached.ops.observe)).get(NAME)?.closeout?.payload, { said: 'I used ***' });
    assert.deepEqual(holdingAny(root, ['the-value-asked', 'another-value-asked']), []);
  },
);

/** A session's run file at `state` as a runtime wrote it before the values were left out: `stale-value` in its request. */
const leftBehind = (state: AttachedRun['state']) => {
  const root = scratch('ae-secret-left-');
  const dir = scratch('ae-secret-left-stand-in-');
  const env = { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify({ turns: 'many' }) };
  const planted: AttachedRun = {
    name: NAME,
    state,
    owner: process.pid,
    startedAt: new Date().toISOString(),
    sessionId: 'left',
    request: {
      name: NAME,
      cwd: dir,
      restartPolicy: 'Always',
      resource: { task: 't1' },
      config: { env, secretEnv: { S: 'one' } },
      secretEnv: { S: 'stale-value' },
    },
  };
  plantRun(root, planted);
  return { root, dir, planted };
};

test('a parked run file left with a value is taken up with the one given now, and then holds neither', WAITED, async (t) => {
  const { root, dir } = leftBehind('parked');
  const h = await holder(root, undefined, undefined, { secrets: (name, task) => `now-${name}-${task}` });
  t.onTestFinished(h.close);
  await Effect.runPromise(h.attached.ops.observe);
  await until(t, () => run(root)?.state === 'idle', 'the session taken up and idle', { everyMs: 50 });
  assert.equal(seenIn(dir), 'now-one-t1');
  assert.deepEqual(holdingAny(root, ['stale-value', 'now-one-t1']), []);
});

test('a take-up whose secret is not given starts nothing, and its sighting names the variable', WAITED, async (t) => {
  const { root, dir } = leftBehind('parked');
  const h = await holder(root, undefined, undefined, { secrets: () => undefined });
  t.onTestFinished(h.close);
  await Effect.runPromise(h.attached.ops.observe);
  await until(t, () => run(root)?.state === 'failed', 'the parked session ended failed', { everyMs: 50 });
  const seen = (await Effect.runPromise(h.attached.ops.observe)).get(NAME);
  assert.ok(seen?.error?.includes('`S`'), `names the variable: ${seen?.error}`);
  assert.equal(seen?.limit, undefined);
  assert.deepEqual(lines(dir, 'argv.jsonl'), [], 'no Claude Code was started');
  assert.deepEqual(holdingAny(root, ['stale-value']), []);
});

test(
  'a holder clears, as it takes the hold, the value an ended run file was left with, and writes no other ended file',
  WAITED,
  async (t) => {
    const { root, planted } = leftBehind('completed');
    const attached = attachedSessions(root, STAND_IN);
    const late = { ...planted, name: 'ae/t3/1' };
    plantRun(root, late);
    const { secretEnv: _, ...request } = planted.request;
    const other = { ...planted, name: 'ae/t2/1', request };
    plantRun(root, other);
    const otherFile = filesOf(root, other.name).run;
    const inode = fs.statSync(otherFile).ino;
    const scope = Scope.makeUnsafe();
    t.onTestFinished(() => Effect.runPromise(Scope.close(scope, Exit.void)));
    await Effect.runPromise(Scope.provide(attached.hold, scope));
    assert.deepEqual(run(root), { ...planted, request });
    assert.deepEqual(everyRun(root).get(late.name), { ...late, request }, 'left there after the holder was built');
    assert.deepEqual(holdingAny(root, ['stale-value']), []);
    assert.equal(fs.statSync(otherFile).ino, inode, 'a file with no value is not written again');
  },
);
