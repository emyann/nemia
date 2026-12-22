/**
 * A session's end is acted on soon, with a real detached worker under the run controller: a run's one step is a script condition, which
 * the runtime's command harness runs as a detached worker, and which runs two seconds so that nothing else is moving the controller when
 * it ends (a step that left the runtime moving ticks it again after the floor, and would find an end by luck). The run's record names
 * the step's route within a second of the script's last line, since the end reaches the controller on the runtime's stream, and — with
 * the message dropped, as it is where another process holds the store's socket — within five seconds, since the look at the live sessions
 * finds it. Each time is read off the clock, from the
 * script's own stamp to the poll that sees the route written.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`; the runtime's socket is `<ROOT>/engine/wake.sock`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { Effect } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { staged } from './story.ts';
import { typed } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';
import { runController } from '../src/controller/run.verb.ts';
import { engine, engineOf, runWith } from '../src/runtime-client.ts';
import { startRun } from '../src/runner.ts';
import { emptyRuns, runRecord } from '../testing.ts';

const ROOT = allowBare(scratch('wf-session-end-'));
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: '4',
  WF_VERIFY_REST: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};
const SOCKET = path.join(ROOT, 'engine', 'wake.sock');
const STAMP = path.join(ROOT, 'stamp');
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** A workflow whose first step runs a script that stamps the time of its last line, and a repository to start it on. */
const planted = () => {
  emptyRuns(ROOT);
  fs.rmSync(STAMP, { force: true });
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  const write = (name: string, lines: string[]) =>
    fs.writeFileSync(
      path.join(dir, `${name}.md`),
      `---\nkind: ${lines.some((l) => l.startsWith('routes:')) ? 'condition' : 'step'}\n${['place: git', ...lines].join('\n')}\n---\n${name} it\n`,
    );
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: a run that routes by a script\n---\n');
  write('pick', ['routes: { web: web, docs: docs }', 'route: { script: pick.ts }']);
  write('web', []);
  write('docs', []);
  fs.writeFileSync(
    path.join(dir, 'pick.ts'),
    [
      "import fs from 'node:fs';",
      'await new Promise((resolve) => setTimeout(resolve, 2000));',
      "fs.writeFileSync(process.env.WF_ANSWER ?? '', JSON.stringify({ route: 'docs', why: 'a page of docs' }));",
      `fs.writeFileSync(${JSON.stringify(STAMP)}, String(Date.now()));`,
      '',
    ].join('\n'),
  );
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return { dir, repo };
};

/**
 * The run controller on the daemon's own engine over a run of the planted workflow, until the step's route is written: how long after
 * the script's last line the poll saw the route, in milliseconds.
 * @param t The test.
 * @param held Whether another process holds the store's socket, so the end's message is lost.
 */
const actedOn = async (t: Parameters<typeof until>[0], held: boolean) => {
  const { dir, repo } = planted();
  fs.mkdirSync(path.dirname(SOCKET), { recursive: true });
  fs.rmSync(SOCKET, { force: true });
  const listener = held ? net.createServer().listen(SOCKET) : undefined;
  if (listener) await until(t, () => listener.listening, 'the other process listens', { everyMs: 10 });
  try {
    const { id } = await stage.runPlaced(startRun({ brief: 'route it', repo, workflowDir: dir }));
    let seen = 0;
    await stage.runWith(
      engine(ENV),
      Effect.gen(function* () {
        yield* Effect.forkChild(runController({ repo: ROOT }, Effect.void, () => Effect.void));
        yield* Effect.promise(() =>
          until(
            t,
            () => {
              if (runRecord(ROOT, id).steps.pick?.route === undefined) return false;
              seen = Date.now();
              return true;
            },
            'the route written',
            { everyMs: 20 },
          ),
        );
      }),
    );
    return seen - Number(fs.readFileSync(STAMP, 'utf8'));
  } finally {
    listener?.close();
  }
};

test("a session's end is acted on within a second, from the runtime's stream", WAITED, async (t) => {
  const took = await actedOn(t, false);
  assert.ok(took >= 0 && took < 1_000, `the route was written ${took} ms after the session's last line`);
});

test('with the message dropped, a session’s end is acted on within five seconds, by the look at the live sessions', WAITED, async (t) => {
  const took = await actedOn(t, true);
  assert.ok(took < 5_000, `the route was written ${took} ms after the session's last line`);
});
