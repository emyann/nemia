/**
 * Words said to a step while a pass files it are read by its session exactly once, and the answer says where they are kept: in the brief
 * the pass files, or, once it is filed, on its task. The runtime is the real one, its journal the rows of the store's database
 * (`taskStoreOps`), so the say's write, the brief's read and the filing meet in one database as the daemon's do; the harness is a
 * recorder that keeps the brief each session was spawned with.
 *
 * Three orders are told by hand, each up to the session's own brief: the step filed between the say's read of the run and its write,
 * words said between the pass's read of the run and its filing, and words said once the brief is composed, before it is filed. Then
 * `exploreEffects` runs the real say beside the real pass, each call of the Run door a place where the other can step in; a door that
 * reads the words and asks nothing at the filing shows the search finds the loss.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreEffects, NotSwept } from '@emyann/tsverify/lifecycle/effect';
import { Engine, type Sighting } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { asyncOps, plainEngine, secretsStandIn, type AsyncRunner } from './promised.ts';
import { givenPlace, runGiven, runOver } from './placed.ts';
import { testPlace } from '../place/memory/index.ts';
import { EngineService, runWith as runEngine, taskStoreOps } from '../src/runtime-client.ts';
import { advanceRun, OWNER, sayRun, startRun } from '../src/runner.ts';
import { taskDocsOf } from '../testing.ts';
import { RunId } from '../src/record/record.model.ts';
import { thawed } from '../src/runs/kept-runs.store.ts';
import { RunDoor, type RunDoorShape } from '../src/runs/runs.store.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import type { Env } from '../src/config/config.store.ts';

const WORDS = 'Use cursor pagination.';

/** A store of its own with a run of one step not filed, the real engine over it, and the briefs its harness was given. */
const stored = async () => {
  const root = scratch('wf-say-filing-');
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  const env: Env = { ...process.env, WF_ROOT: root, WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
  const made = testPlace();
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  made.world.repository(repo, {});
  const dir = path.join(root, 'wf');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  const briefs: string[] = [];
  const sessions = new Map<string, Sighting>();
  const runner: AsyncRunner = {
    async spawn(r) {
      briefs.push(r.brief);
      sessions.set(r.name, { sessionId: r.name, nativeId: r.name, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
    async say() {},
  };
  const ops = asyncOps(runner);
  const runtime = plainEngine(
    Engine.layer({
      root: path.join(root, 'engine'),
      journal: taskStoreOps(root),
      harnesses: { claude: ops, codex: ops, check: ops },
      defaultHarness: 'claude',
      secrets: secretsStandIn,
    }),
  );
  const filed: string[] = [];
  const e: typeof runtime = {
    ...runtime,
    file: (spec) => Effect.tap(runtime.file(spec), () => Effect.sync(() => filed.push(spec.brief))),
  };
  const run = await runGiven(() => made.layer, env)(startRun({ brief: 'page the reads', repo, workflowDir: dir }));
  const workingSet = freshWorkingSet();
  return {
    e,
    briefs,
    filed,
    task: `${run.id}-implement`,
    pass: Effect.flatMap(RunDoor, (door) => Effect.flatMap(door.runs.read(RunId.read(run.id)), (read) => advanceRun(thawed(read)))),
    begins: tickRun({ repo: root, workingSet, verifyRest: true }),
    said: () => taskDocsOf(root, `${run.id}-implement`).filter((doc) => (JSON.parse(doc) as { kind?: string }).kind === 'said'),
    say: sayRun(run.id, 'implement', WORDS, { caller: OWNER }),
    given: givenPlace(() => made.layer, env),
    runWith: runOver(runEngine, () => made.layer, env),
  };
};

/** How many times `text` holds the words. */
const timesIn = (text: string) => text.split(WORDS).length - 1;

describe('words said while a pass files the step are in the one brief its session is spawned with', () => {
  test('filed between the say reading the run and writing: kept on the task the pass filed', async () => {
    const s = await stored();
    const passFirst = (door: RunDoorShape) =>
      ({
        ...door,
        said: {
          ...door.said,
          put: (...words) =>
            Effect.andThen(
              Effect.promise(() => s.runWith(s.e, s.pass)),
              door.said.put(...words),
            ),
        },
      }) satisfies RunDoorShape;
    const told = await s.runWith(s.e, Effect.updateService(s.say, RunDoor, passFirst));
    assert.ok('kept' in told, 'kept for the session, which has not begun');
    assert.deepEqual([told.taskId, told.try, told.kept.text], [s.task, 1, WORDS]);
    await s.runWith(s.e, s.begins);
    assert.deepEqual(s.briefs.map(timesIn), [1]);
  });
  test('said between the pass reading the run and filing the step: kept beside the run, and in the brief filed', async () => {
    const s = await stored();
    const answers: (string | null)[] = [];
    const sayFirst = (door: RunDoorShape) =>
      ({
        ...door,
        said: {
          ...door.said,
          handed: (...filing) =>
            Effect.andThen(
              Effect.promise(async () => answers.push((await s.runWith(s.e, s.say)).taskId)),
              door.said.handed(...filing),
            ),
        },
      }) satisfies RunDoorShape;
    await s.runWith(s.e, Effect.updateService(s.pass, RunDoor, sayFirst));
    assert.deepEqual(answers, [null]);
    await s.runWith(s.e, s.begins);
    assert.deepEqual(s.briefs.map(timesIn), [1]);
  });
  test('said once the brief is composed, before it is filed: kept beside the run, and the brief is composed again with them', async () => {
    const s = await stored();
    const answers: (string | null)[] = [];
    const handed: number[] = [];
    const sayAmid = (door: RunDoorShape) =>
      ({
        ...door,
        said: {
          ...door.said,
          handed: (id, step, file) =>
            door.said.handed(id, step, (words) => {
              handed.push(words.length);
              const says = Effect.promise(async () => answers.push((await s.runWith(s.e, s.say)).taskId));
              return Effect.andThen(handed.length === 1 ? says : Effect.void, file(words));
            }),
        },
      }) satisfies RunDoorShape;
    await s.runWith(s.e, Effect.updateService(s.pass, RunDoor, sayAmid));
    assert.deepEqual([answers, handed, s.filed.length], [[null], [0, 1], 1]);
    await s.runWith(s.e, s.begins);
    assert.deepEqual(s.briefs.map(timesIn), [1]);
  });
});

/** Each method of `group` answering after a wait, as a door whose database another writer holds does. */
const waiting = <G extends object>(group: G) =>
  Object.fromEntries(
    Object.entries(group).map(([name, method]) => [
      name,
      (...args: unknown[]) =>
        Effect.andThen(
          Effect.promise(async () => {}),
          method(...args),
        ),
    ]),
  ) as G;

/** The door with the brief's words read before the filing, and nothing asked of them as it is written: the fault the search is to find. */
const readApart = (door: RunDoorShape) =>
  ({
    ...door,
    said: {
      ...door.said,
      handed: (id, step, file) => Effect.flatMap(door.runs.read(id), (run) => file(run.saidBefore?.[step] ?? [])),
    },
  }) satisfies RunDoorShape;

/** Search the orders of one say beside one pass, the door as `changed` makes it. */
const searched = (changed: (door: RunDoorShape) => RunDoorShape) =>
  exploreEffects(
    async ({ through, budgeted }) => {
      const s = await stored();
      const met = ({ runs, said, ...rest }: RunDoorShape) =>
        changed({ ...rest, runs: through('runs', waiting(runs)), said: through('said', waiting(said)) });
      const actor = <A, E>(program: Effect.Effect<A, E>) => Effect.runPromise(budgeted(program));
      const { file, view, say } = s.e;
      const layered = EngineService.layer({ ...s.e, ...through('engine', waiting({ file, view, say })) });
      return {
        actors: {
          pass: () => actor(s.given(Effect.updateService(s.pass, RunDoor, met)).pipe(Effect.provide(layered))),
          person: () => actor(s.given(Effect.updateService(s.say, RunDoor, met)).pipe(Effect.provide(layered))),
        },
        invariant: (ended) => {
          for (const name of ['pass', 'person'] as const) if (!ended(name).ok) return `${name} failed: ${String(ended(name).error)}`;
          if (s.filed.length !== 1) return `the step was filed ${s.filed.length} times`;
          const times = timesIn(s.filed.join('')) + timesIn(s.said().join(''));
          return times === 1 ? null : `the session reads the words ${times} times`;
        },
      };
    },
    { budgets: [2048] },
  );

describe('the orders of a say beside the pass that files its step', () => {
  test('in no order tried are the words lost or read twice', async () => {
    await searched((door) => door);
  });
  test('REFUSED: a brief filed with nothing asked of its words loses some', async () => {
    const failed = await searched(readApart).then(
      () => undefined,
      (err: unknown) => err,
    );
    assert.ok(failed instanceof NotSwept);
    assert.equal(failed.verdict.status, 'broken');
  });
});
