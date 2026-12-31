/**
 * Telling a running session something, at shipped defaults — a job on the stand-in Claude Code the Agent SDK runs, which writes
 * down every user message it read.
 *
 * `say` is a write path into a session a step is running, and the point of it is the trace: the words a person gave a running step
 * are on its record, so a reviewer can tell a change they authorised from a step overstepping. So what is checked is that the words
 * reach the session verbatim, as the next user message on its input, and land on the journal, and that every refusal refuses — with
 * exit 2, nothing sent and nothing journalled. Words said before the session began are kept, and what is checked is that its first
 * message holds them, once, whatever the moment they were said at. Every Claude Code session runs on the SDK: a job is told on its stdin, a
 * held session on its input (`attached.boundary.test.ts`); there is no `--bg` inbox to find.
 */
import { Effect } from 'effect';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { EngineShape, TaskSpec } from '../src/index.ts';
import { Engine as EngineService, type EngineOptions } from '../src/index.ts';
import { Journal, type BodiedJournalOps } from '../src/core/engine/journal.ts';
import { TaskId } from '../src/core/model.ts';
import type { Said } from '../src/core/index.ts';
import { asyncOps, type AsyncSighting } from './promise-runner.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { builtEngine } from './engine.ts';
import { STAND_IN } from './attached-held.ts';
import { until, WAITED, type Waiter } from '../src/waits/index.ts';

const tmp = (label: string) => scratch(`ae-say-${label}-`);
const work = tmp('work');

/**
 * The stand-in Claude Code a job runs on the Agent SDK, and the folder it writes what it saw into: a job is no `claude`
 * command line, so what reached its session is read here (`said.jsonl`) rather than off the fake `claude`'s stdin. Its plan
 * holds every turn at the file `end` and works each message as a turn of its own, so a job stays at work while it is told
 * things — and goes on running after its first result, which is the state a word said too late is refused in.
 */
const STAND_IN_PLAN = { id: '5e551011-0000-4000-8000-0000000000aa', turns: 'many', hold: true };

/** What the session whose stand-in writes into `dir` was told, in order: every user message it read. */
const toldIn = (dir: string) => {
  try {
    return fs
      .readFileSync(path.join(dir, 'said.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as string);
  } catch {
    return undefined;
  }
};

const entries = async (engine: EngineShape, id: string) => (await Effect.runPromise(engine.feed(0))).entries.filter((e) => e.taskId === id);

type Refusal = Error & { _tag?: string };

/** Refused: `SayRefused` with `reason`, and nothing journalled. */
const refused = async (engine: EngineShape, id: string, text: string, reason: string) => {
  const before = (await entries(engine, id)).length;
  await assert.rejects(Effect.runPromise(engine.say(id, text)), (e: Refusal) => {
    assert.deepEqual([e._tag, (e as { reason?: string }).reason], ['SayRefused', reason]);
    return true;
  });
  assert.equal((await entries(engine, id)).length, before, 'nothing journalled');
};

const ae = fileURLToPath(new URL('../bin/ae.ts', import.meta.url));

/** `ae`, run as a child, its output read as it comes. */
const aeRun = (args: string[], env: NodeJS.ProcessEnv) =>
  new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
    const child = spawn(process.execPath, [ae, ...args], { env });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => {
      stdout += d;
    });
    child.stderr.setEncoding('utf8').on('data', (d: string) => {
      stderr += d;
    });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });

/** What `read` answers, in test `t`, once it answers anything: read again every 50ms. */
const heard = <T>(t: Waiter, read: () => T | undefined | Promise<T | undefined>, what: string) => until(t, read, what, { everyMs: 50 });

/** A job filed at shipped defaults and ticked until its harness has read its brief on its stdin, in test `t`. */
const job = async (t: Waiter, engine: EngineShape, brief: string, spec: Partial<TaskSpec> = {}) => {
  const dir = tmp(`stand-in-${brief}`);
  const id = await Effect.runPromise(
    engine.file({
      brief,
      cwd: work,
      ...spec,
      config: { ...spec.config, env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify(STAND_IN_PLAN) } },
    }),
  );
  await Effect.runPromise(engine.tick());
  await heard(t, () => (toldIn(dir)?.includes(brief) ? true : undefined), `${brief} read its brief`);
  return { id, told: () => toldIn(dir)!, letGo: () => fs.writeFileSync(path.join(dir, 'end'), '') };
};

/** Whether the worker of `runFile` has closed its session's input and written the state it ended on: nothing writes it after. */
const workerDone = (runFile: string) => {
  const run = JSON.parse(fs.readFileSync(runFile, 'utf8')) as { inputClosed?: boolean; state?: string };
  return run.inputClosed === true && run.state !== 'working' ? true : undefined;
};

/**
 * The run of `runFile` written as it stands when its worker has closed the session's input and its process has not exited yet: a
 * job on the SDK leaves its result and ends with it, so there is no window to wait for. The rule under test is the worker's —
 * that a word said after the harness's closing line is refused rather than appended for nobody — and it is read off this file.
 *
 * Written once `workerDone` says the worker has written its last state, or that write lands on top of this one and the say is
 * refused for a session that has ended, which is another rule.
 *
 * @returns the file as it was, to write back once the rule has been read
 */
const withInputClosed = (runFile: string) => {
  const was = fs.readFileSync(runFile, 'utf8');
  const run = JSON.parse(was) as Record<string, unknown>;
  fs.writeFileSync(runFile, JSON.stringify({ ...run, state: 'working', inputClosed: true, exitCode: undefined }));
  return was;
};

describe(
  'a person tells a job at shipped defaults on its stdin: verbatim, as the next user message after its brief, in order, in bypassPermissions too — and nothing more once it has given its result',
  WAITED,
  () => {
    let root!: string;
    let engine!: EngineShape;
    beforeAll(() => {
      const t = teardowns();
      root = tmp('board');
      engine = builtEngine(EngineService.layer({ root, claudeExecutable: STAND_IN }));
      return t.end;
    });
    const s = story(test);
    s.test('a job is told the words, verbatim, as the next user message after its brief — then journalled', async (sub) => {
      const { id, told } = await job(sub, engine, 'job-told');
      const text = 'Widen the scope to `apps/api` too.\nAnd answer: yes, "keep" the old route — ça va.';
      const said = await Effect.runPromise(engine.say(id, text));
      assert.equal(said.attempt, 1);
      assert.equal(said.text, text);
      assert.ok(Number.isFinite(Date.parse(said.at)), 'dated');
      assert.deepEqual((await Effect.runPromise(engine.view(id))).state.said, [said], 'journalled');
      assert.deepEqual((await entries(engine, id)).at(-1)?.event, { kind: 'said', ...said }, 'and the feed has it, last');
      const read = await heard(sub, () => (told().length > 1 ? told() : undefined), 'the words on its input');
      assert.deepEqual(read, ['job-told', text], 'one message each, a line break in the words kept inside theirs');

      await Effect.runPromise(engine.say(id, 'and the web app'));
      await heard(sub, () => (told().length === 3 ? true : undefined), 'the second words');
      assert.equal(told()[2], 'and the web app', 'in the order they were said');

      const env = { ...process.env, AE_ROOT: root };
      const ok = await aeRun(['say', id, 'widen', 'the scope to the api'], env);
      assert.equal(ok.status, 0, ok.stderr);
      assert.match(
        ok.stdout,
        new RegExp(`${id}\\s+said\\s+to attempt 1: widen the scope to the api`),
        '`ae say` prints the line it journalled',
      );
      await heard(sub, () => (told().at(-1) === 'widen the scope to the api' ? true : undefined), 'the words `ae say` gave');
      const empty = await aeRun(['say', id, ''], env);
      assert.equal(empty.status, 2, empty.stderr);
      assert.ok(empty.stderr.trimEnd().endsWith('(BadArgument)'), empty.stderr);
      assert.equal((await Effect.runPromise(engine.view(id))).state.said.length, 3, 'the empty words journalled nothing');

      await Effect.runPromise(engine.stop(id));
      await refused(engine, id, 'hello', 'WrongState');
      await Effect.runPromise(engine.tick());
    });
    s.test('a job in bypassPermissions is told: its words go on its input, which no approval holds', async (sub) => {
      const { id, told } = await job(sub, engine, 'job-bypass', { config: { permissionMode: 'bypassPermissions' } });
      await Effect.runPromise(engine.say(id, 'carry on'));
      await heard(sub, () => (told().length === 2 ? true : undefined), 'the words on its input');
      assert.equal((await Effect.runPromise(engine.view(id))).state.said.length, 1);
      await Effect.runPromise(engine.stop(id));
      await Effect.runPromise(engine.tick());
    });
    let lingering = '';
    s.test(
      'a job that has given its result reads nothing more: words said before it exits are rejected unsent, not journalled',
      async (sub) => {
        const { id, told, letGo } = await job(sub, engine, 'job-lingers');
        lingering = id;
        await Effect.runPromise(engine.say(id, 'finish and linger'));
        await heard(sub, () => (told().length === 2 ? true : undefined), 'the words on its input');
        letGo();
        const workerFile = (ext: string) => path.join(root, 'runs', 'claude', `ae/${id}/1`.replace(/[^a-zA-Z0-9]+/g, '_') + ext);
        const runFile = workerFile('.json');
        await heard(sub, () => workerDone(runFile), 'its input closed at its result, and its worker done writing');
        assert.deepEqual(
          (await Effect.runPromise(engine.view(id))).state.said.map((x) => x.text),
          ['finish and linger'],
          'the words said before its result are the only ones journalled',
        );
        assert.equal(told().length, 2, 'and the only ones its session read');

        const was = withInputClosed(runFile);
        const before = fs.readFileSync(workerFile('.inbox.jsonl'), 'utf8');
        await assert.rejects(
          Effect.runPromise(engine.say(id, 'one more thing')),
          (e: Refusal) => {
            assert.equal(e._tag, 'SayUnsent');
            return true;
          },
          "its harness lists it working, so this is the worker's word, not the engine's: unsent, no refusal",
        );
        assert.deepEqual(
          (await Effect.runPromise(engine.view(id))).state.said.map((x) => x.text),
          ['finish and linger'],
          'nothing more journalled',
        );
        assert.equal(fs.readFileSync(workerFile('.inbox.jsonl'), 'utf8'), before, 'nothing appended');
        assert.equal(before.split('\n').filter(Boolean).length, 1);
        fs.writeFileSync(runFile, was);
      },
    );
    s.test('once it has settled, refused', async () => {
      await Effect.runPromise(engine.stop(lingering));
      for (let i = 0; i < 20 && !(await Effect.runPromise(engine.view(lingering))).state.settled; i++) {
        await Effect.runPromise(engine.tick());
        await new Promise((r) => setTimeout(r, 50));
      }
      await refused(engine, lingering, 'hello', 'WrongState');
    });
  },
);

/** The task `id` of the store under `root` with its first attempt started an hour ago, and no session of it: its id. */
const startedLongAgo = async (root: string, id: string) => {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  await Effect.runPromise(
    Effect.flatMap(Journal, (j) => j.append(TaskId.read(id), { kind: 'starting', at, attempt: 1 })).pipe(
      Effect.provide(Journal.files(root)),
    ),
  );
  return id;
};

describe('words said to a job waiting to begin are kept, and its session reads them once in its first message', WAITED, () => {
  test('two are kept in order under who said them, and no later message repeats them', async (t) => {
    const engine = builtEngine(EngineService.layer({ root: tmp('kept'), claudeExecutable: STAND_IN }));
    const dir = tmp('stand-in-kept');
    const id = await Effect.runPromise(
      engine.file({
        brief: 'job-kept',
        cwd: work,
        queued: true,
        config: { env: { STANDIN_DIR: dir, STANDIN_PLAN: JSON.stringify(STAND_IN_PLAN) } },
      }),
    );
    const words = ['Widen the scope.', 'Keep ```the``` old route.'] as const;
    const kept = [
      await Effect.runPromise(engine.say(id, words[0], { by: 'owner, on laptop', actor: { kind: 'user', user: 'owner' } })),
      await Effect.runPromise(engine.say(id, words[1], { by: 'reviewer' })),
    ];
    assert.deepEqual(
      kept.map((s) => [s.attempt, s.ahead, s.by, s.actor]),
      [
        [1, true, 'owner, on laptop', { kind: 'user', user: 'owner' }],
        [1, true, 'reviewer', undefined],
      ],
    );
    await Effect.runPromise(engine.admit([id]));
    await Effect.runPromise(engine.tick());
    const [first = ''] = await heard(t, () => (toldIn(dir)?.length ? toldIn(dir) : undefined), 'its brief');
    await Effect.runPromise(engine.say(id, 'and now live'));
    const told = await heard(t, () => (toldIn(dir)?.includes('and now live') ? toldIn(dir) : undefined), 'the live words');
    assert.deepEqual(told, [first, 'and now live'], 'nothing kept is said again');
    const places = ['job-kept', 'From owner, on laptop, at', words[0], 'From reviewer, at', words[1]].map((part) => first.indexOf(part));
    assert.ok(!places.includes(-1), first);
    assert.deepEqual(
      places,
      [...places].sort((a, b) => a - b),
      'the brief, then each word under who said it, in order',
    );
    const { said } = (await Effect.runPromise(engine.view(id))).state;
    assert.deepEqual(said.slice(0, 2), kept, 'the record has each once, as answered');
    assert.deepEqual([said.length, said[2]?.ahead], [3, undefined]);
    await Effect.runPromise(engine.stop(id));
    await Effect.runPromise(engine.tick());
  });
});

/** A harness in memory: the brief each session was started with, the words each was told, and how many looks a session stays unlisted. */
const listener = (unlistedLooks = 0) => {
  const sessions = new Map<string, AsyncSighting>();
  const briefs: string[] = [];
  const told: string[] = [];
  const looks = { left: unlistedLooks };
  const runner = asyncOps({
    async spawn(r) {
      briefs.push(r.brief);
      sessions.set(r.name, { sessionId: `s-${r.name}`, state: 'working' });
    },
    async observe() {
      if (sessions.size === 0) return new Map();
      looks.left -= 1;
      return looks.left >= 0 ? new Map() : new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
    async say(_session, text) {
      told.push(text);
    },
  });
  return { briefs, told, harnesses: { listener: runner } satisfies EngineOptions['harnesses'] };
};

describe('words said as the session begins arrive exactly once', () => {
  test('a start that lands between the read and the write of a kept word sends it to the session', async () => {
    const root = tmp('raced');
    const { briefs, told, harnesses } = listener();
    const files = Journal.filesOps(root);
    const starter = builtEngine(EngineService.layer({ root, harnesses }));
    const raced: BodiedJournalOps = {
      ...files,
      append: (taskId, entry) =>
        entry.kind === 'said' && entry.ahead
          ? starter.tick().pipe(Effect.orDie, Effect.andThen(files.append(taskId, entry)))
          : files.append(taskId, entry),
    };
    const engine = builtEngine(EngineService.layer({ root, harnesses, journal: raced }));
    const id = await Effect.runPromise(engine.file({ brief: 'b', cwd: work }));
    const said: Said = await Effect.runPromise(engine.say(id, 'hello'));
    assert.deepEqual([briefs, told, said.ahead], [['b'], ['hello'], undefined]);
    assert.deepEqual((await Effect.runPromise(engine.view(id))).state.said, [said]);
  });
  test('a session its harness lists only on a later look is told, by the one call', async () => {
    const root = tmp('starting');
    const { briefs, told, harnesses } = listener(3);
    const engine = builtEngine(EngineService.layer({ root, harnesses }));
    const id = await Effect.runPromise(engine.file({ brief: 'b', cwd: work }));
    await Effect.runPromise(engine.tick());
    const said = await Effect.runPromise(engine.say(id, 'hello'));
    assert.deepEqual([briefs, told, said.ahead], [['b'], ['hello'], undefined]);
  });
});

/**
 * Each refusal of `say` at shipped defaults: SayRefused, the words matched, and nothing journalled. The rows share one engine, each on
 * a task of its own, none ticked: a pass would start it.
 */
const SAY_REFUSALS: Array<{ name: string; reason: string; text?: string; task: (engine: EngineShape, root: string) => Promise<string> }> = [
  { name: 'empty words', reason: 'BadArgument', text: '', task: (engine) => Effect.runPromise(engine.file({ brief: 'b', cwd: work })) },
  {
    name: 'words that are only whitespace',
    reason: 'BadArgument',
    text: ' \n\t ',
    task: (engine) => Effect.runPromise(engine.file({ brief: 'b', cwd: work })),
  },
  { name: 'a task the engine has no record of', reason: 'UnknownTask', task: async () => 'no-such-task' },
  {
    name: 'a Codex task that has started, in its own words — `codex exec` takes nothing while it runs',
    reason: 'Unsupported',
    task: async (engine, root) =>
      startedLongAgo(root, await Effect.runPromise(engine.file({ brief: 'review', cwd: work, harness: 'codex' }))),
  },
  {
    name: 'a command not started, which reads no brief to keep the words in',
    reason: 'Unsupported',
    task: (engine) => Effect.runPromise(engine.file({ brief: 'b', cwd: work, harness: 'command', config: { command: ['true'] } })),
  },
  {
    name: 'a task asked to stop before it started, whose session never begins',
    reason: 'WrongState',
    task: async (engine) => {
      const id = await Effect.runPromise(engine.file({ brief: 'b', cwd: work, queued: true }));
      await Effect.runPromise(engine.stop(id));
      return id;
    },
  },
  {
    name: 'a task whose session its harness still does not list, past the time it is looked for from its start',
    reason: 'WrongState',
    task: async (engine, root) => startedLongAgo(root, await Effect.runPromise(engine.file({ brief: 'b', cwd: work }))),
  },
];

describe('say: what it refuses — SayRefused, nothing journalled', () => {
  let engine!: EngineShape;
  let root!: string;
  beforeAll(() => {
    root = tmp('board');
    engine = builtEngine(EngineService.layer({ root }));
  });
  for (const row of SAY_REFUSALS)
    test(`refused: ${row.name}`, async () => refused(engine, await row.task(engine, root), row.text ?? 'hello', row.reason));
});
