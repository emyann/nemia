/**
 * When a command asked in a run's folder (`execIn`) starts, over the runtime's own engine under the store's own admission
 * (`storeAdmission`) and a planted machine, its queue full of sessions that wait for memory: ahead of every one of them whenever it was
 * asked, in the memory lent to the checks, and told what it waited for where its caller bounded the wait. And when the install of a run's
 * worktree (`treeFor`) starts behind the same queue. A boundary test: the engine's stand-in has no pass that admits, and the folder a
 * command runs in is told by git.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, PubSub, Stream } from 'effect';
import type { ExecEnded } from 'objects';
import { Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { plantRun } from '../testing.ts';
import { settingsOf, type Env } from '../src/config/config.store.ts';
import { execIn, type ExecInput } from '../src/exec/exec.verb.ts';
import { ENGINE_MOVED, StoreWrites } from '../src/pace/pace.store.ts';
import { gitPlaceLayer } from '../src/place/builtin.store.ts';
import { engineOf, storeAdmission, storeLimits } from '../src/runtime-client.ts';
import { runWith } from '../src/runner.ts';
import { gitPlace } from '../place/git/place.ts';
import type { Run } from '../src/record/record.ts';
import { CHECK_PRIORITY, MOMENTUM, RAISED_AFTER_MS } from '../src/status/status.ts';
import { treeFor } from '../src/workspace/install.verb.ts';
import { run as aRun } from './assessed.ts';
import { gitWorld } from './git-world.ts';
import { runOver } from './placed.ts';
import { asyncOps, secretsStandIn, type AsyncRunner } from './promised.ts';

const GI = 2 ** 30;
const PERSON = { kind: 'user', name: 'owner' } as const;

/**
 * A store with the run `r-1` on a machine with `roomGi` above the floor, where every session that waits has waited past
 * `RAISED_AFTER_MS`, or `raisedAfterMs` where given, so each stands at `CHECK_PRIORITY`; its harness is by hand. What it answers with:
 * `started`, which of some tasks were started once a pass that frees what ended and one that gives it have gone; `session`, one filed as a
 * step's next is; `finish`, a task ended by its harness; `install`, the install of the run's worktree filed as a pass files it; `ask`, a
 * command asked, once its task is filed; `ended`, its end, the passes going on until it is told; and `woken`, what it answers while the
 * engine passes only where it is said to have moved (`ENGINE_MOVED`), as the daemon's loop does.
 */
const machineOf = (t: TestContext, roomGi: number, set: Env = {}, raisedAfterMs = 0) => {
  const root = fs.realpathSync(scratch('wf-exec-admission-'));
  const repo = fs.realpathSync(scratch('wf-exec-admission-repo-'));
  gitWorld.repository(repo, { 'README.md': 'x\n' });
  plantRun(root, 'r-1', JSON.stringify({ ...aRun({}), id: 'r-1', repo, workspace: repo, branch: 'main', isolate: true }));
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '50',
    WF_MEMORY_LIMIT: undefined,
    WF_MEMORY_REQUEST: '4Gi',
    WF_CHECK_MEMORY_REQUEST: undefined,
    WF_MEMORY_RESERVED: '1Gi',
    WF_KEPT_TURNS: '0',
    ...set,
  };
  const sessions = new Map<string, Sighting>();
  const runner = asyncOps({
    async spawn(r) {
      sessions.set(r.name, { sessionId: `s-${sessions.size}`, nativeId: `n-${sessions.size}`, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
    async output() {
      return '';
    },
  } satisfies AsyncRunner);
  const totalBytes = (roomGi + 1) * GI;
  const e = engineOf(
    RuntimeEngine.layer({
      secrets: secretsStandIn,
      root: path.join(root, 'engine'),
      harnesses: { claude: runner, check: runner, command: runner },
      defaultHarness: 'claude',
      ...storeAdmission(root, settingsOf(env), () => totalBytes),
      ...storeLimits(settingsOf(env)),
      raiseWaiting: { priority: CHECK_PRIORITY, afterMs: raisedAfterMs },
      machine: () => ({ totalBytes, availableBytes: totalBytes }),
    }),
  );
  const over = runOver(runWith, gitPlaceLayer, env);
  const hub = Effect.runSync(PubSub.sliding<string>(64));
  const view = (id: string) => Effect.runPromise(e.view(id));
  const pass = () => Effect.runPromise(e.tick());
  const started = async (...ids: string[]) => {
    await pass();
    await pass();
    const views = await Promise.all(ids.map(view));
    return ids.filter((_, i) => views[i].state.attempts.length > 0);
  };
  const session = (id: string, memory?: string) =>
    Effect.runPromise(
      e.file({
        id,
        brief: id,
        cwd: repo,
        harness: 'claude',
        priority: MOMENTUM,
        ...(memory === undefined ? {} : { resources: { requests: { memory } } }),
      }),
    );
  const finish = async (id: string) => {
    const name = [...sessions.keys()].find((it) => it.includes(id));
    assert.ok(name, `${id} is at work`);
    sessions.set(name, { ...sessions.get(name)!, state: 'completed', busy: false });
  };
  const install = async () => {
    const workspace = path.join(root, 'worktrees', 'r-1', 'run');
    const made = gitPlace().askNow('make', { repo, at: workspace, run: 'r-1', leaf: 'run', from: gitWorld.head(repo), also: [] });
    assert.ok('answer' in made, JSON.stringify(made));
    fs.writeFileSync(path.join(workspace, 'package-lock.json'), '{ this is no lockfile');
    const run: Run = { ...aRun({}), id: 'r-1', repo, workspace, branch: 'main', isolate: true };
    const f = { e, run, home: root, notes: [], mayFile: Effect.succeed(true), trees: new Map() };
    assert.equal((await over(e, treeFor(f, 'build', workspace, 'cut'))).state, 'waiting');
    const { task } = run.installs?.[workspace] ?? {};
    assert.ok(task, 'its install is filed');
    return task;
  };
  const ask = async (n: number, given: Partial<ExecInput> = {}) => {
    const input: ExecInput = { runId: 'r-1', command: 'true', caller: PERSON, ...given };
    const end = over(
      e,
      Effect.flatMap(execIn(input, 10), (followed) => Stream.runCollect(followed)).pipe(Effect.provideService(StoreWrites, hub)),
    ).then((moments) => [...moments].flatMap((m) => (m.kind === 'ended' ? [m.end] : [])).at(-1));
    const id = `r-1-exec.${n}`;
    await Promise.race([
      end,
      until(
        t,
        async () => Boolean((await view(id)).state.brief),
        () => `${id} is filed`,
        { everyMs: 10 },
      ),
    ]);
    return { id, end };
  };
  const ended = async (end: Awaited<ReturnType<typeof ask>>['end']) => {
    let told = false;
    void end.finally(() => (told = true)).catch(() => undefined);
    await until(
      t,
      async () => (await pass(), told),
      () => 'the command is over',
      { everyMs: 20 },
    );
    return end;
  };
  const woken = <A>(told: () => Promise<A>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const names = yield* PubSub.subscribe(hub);
          const passes = Effect.forever(
            Effect.flatMap(PubSub.take(names), (name) => (name === ENGINE_MOVED ? Effect.andThen(e.tick(), e.tick()) : Effect.void)),
          );
          return yield* Effect.raceFirst(Effect.promise(told), passes);
        }),
      ),
    );
  return { view, pass, started, session, finish, install, ask, ended, woken };
};

const FULL = ['waits-1', 'waits-2', 'waits-3'];

describe('a command that names a Secret', () => {
  test.for(['program', 'agent', 'step'] as const)(
    "REFUSED: a %s of the run's own factory asks, by the kind of its token, before any key is read",
    async (holds, t) => {
      const m = machineOf(t, 8);
      const caller = { kind: 'agent', name: 'keeper', holds, factory: 'default' } as unknown as ExecInput['caller'];
      const env = { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } };
      await assert.rejects(
        m.ask(1, { caller, env }).then(({ end }) => end),
        (refused: { _tag?: string }) => refused._tag === 'Forbidden',
      );
      assert.equal(Boolean((await m.view('r-1-exec.1')).state.brief), false, 'nothing is filed');
    },
  );
});

describe('a command asked behind a full queue of sessions', () => {
  test('asked last, it starts before every session that waits, however long they have', WAITED, async (t) => {
    const m = machineOf(t, 4.5);
    await m.session('at-work');
    await m.pass();
    for (const id of FULL) await m.session(id);
    const { id, end } = await m.ask(1, { memoryRequest: '1Gi' });
    assert.deepEqual(await m.started(id, ...FULL), []);
    await m.finish('at-work');
    assert.deepEqual(await m.started(id, ...FULL), [id]);
    await m.finish(id);
    await m.ended(end);
  });

  test('it asks what a check asks, and starts in the memory kept for a person’s turn where no session does', WAITED, async (t) => {
    const m = machineOf(t, 8, { WF_KEPT_TURNS: '1' });
    await m.session('at-work');
    await m.pass();
    await m.session('waits-1');
    const { id, end } = await m.ask(1);
    assert.deepEqual(await m.started(id, 'waits-1'), [id]);
    assert.deepEqual((await m.view(id)).state.resources, { requests: { memory: '256Mi' } });
    await m.finish(id);
    await m.ended(end);
  });

  test(
    'its filing and its taking back each wake the engine, so its caller is told what it waits for with no other pass',
    WAITED,
    async (t) => {
      const m = machineOf(t, 4.5);
      await m.session('at-work');
      await m.pass();
      const told = await m.woken(async () => (await m.ask(1, { memoryRequest: '1Gi', startTimeoutSeconds: 1 })).end);
      assert.equal(told?.reason, 'NotAdmitted');
      assert.match(told?.message ?? '', /needs 1Gi, 512Mi free/);
    },
  );

  test('taken back while it waits and asked again, it is ahead of them still', WAITED, async (t) => {
    const m = machineOf(t, 4.5);
    await m.session('at-work');
    await m.pass();
    for (const id of FULL) await m.session(id);
    const first = await m.ask(1, { memoryRequest: '1Gi', startTimeoutSeconds: 1 });
    await m.pass();
    const told: ExecEnded | undefined = await m.ended(first.end);
    assert.deepEqual([told?.reason, told?.exitCode], ['NotAdmitted', null]);
    assert.match(told?.message ?? '', /needs 1Gi, 512Mi free/);
    assert.notEqual((await m.view(first.id)).state.settled, null, 'nothing of it can run once its caller is told');
    const again = await m.ask(2, { memoryRequest: '1Gi' });
    await m.finish('at-work');
    assert.deepEqual(await m.started(again.id, ...FULL), [again.id]);
    await m.finish(again.id);
    await m.ended(again.end);
  });

  test(
    'one that does not fit yet holds its need: a smaller session asked before it takes none of the room that frees',
    WAITED,
    async (t) => {
      const m = machineOf(t, 5);
      await m.session('at-work-1', '2Gi');
      await m.session('at-work-2', '3Gi');
      await m.pass();
      await m.session('small', '2Gi');
      const { id, end } = await m.ask(1, { memoryRequest: '4Gi' });
      assert.deepEqual(await m.started(id, 'small'), []);
      await m.finish('at-work-1');
      assert.deepEqual(await m.started(id, 'small'), []);
      await m.finish('at-work-2');
      assert.deepEqual(await m.started(id, 'small'), [id]);
      await m.finish(id);
      await m.ended(end);
    },
  );
});

describe("the install of a run's worktree behind a full queue of sessions", () => {
  test('filed last, it starts before every session that waits, by an amount of its own', WAITED, async (t) => {
    const m = machineOf(t, 4.5, {}, RAISED_AFTER_MS);
    await m.session('at-work');
    await m.pass();
    for (const id of FULL) await m.session(id);
    const id = await m.install();
    assert.deepEqual(await m.started(id, ...FULL), []);
    assert.deepEqual((await m.view(id)).waits, { for: 'memory', needBytes: 2.5 * GI, roomBytes: 0.5 * GI });
    await m.finish('at-work');
    assert.deepEqual(await m.started(id, ...FULL), [id]);
  });

  test('it starts in the memory kept for a person’s turn, where no session does', WAITED, async (t) => {
    const m = machineOf(t, 8, { WF_KEPT_TURNS: '1' });
    await m.session('at-work');
    await m.pass();
    await m.session('waits-1');
    const id = await m.install();
    assert.deepEqual(await m.started(id, 'waits-1'), [id]);
  });
});

describe('REFUSED: a command given what it does not take, naming the field', () => {
  test.each([
    ['a memory request that is no quantity', { memoryRequest: 'lots' }, 'memoryRequest'],
    ['a memory request above the daemon’s limit', { memoryRequest: '9Gi' }, 'memoryRequest'],
    ['no time to start in', { startTimeoutSeconds: 0 }, 'startTimeoutSeconds'],
    ['no time to run', { timeoutSeconds: 1.5 }, 'timeoutSeconds'],
  ] as const)('%s', async (_what, given, field) => {
    const root = scratch('wf-exec-refused-');
    plantRun(root, 'r-1', JSON.stringify({ ...aRun({}), id: 'r-1' }));
    const env: Env = { ...process.env, WF_ROOT: root, WF_MEMORY_LIMIT: '8Gi' };
    const e = engineOf(RuntimeEngine.layer({ secrets: secretsStandIn, root: path.join(root, 'engine') }));
    const asking = runOver(runWith, gitPlaceLayer, env)(e, execIn({ runId: 'r-1', command: 'true', caller: PERSON, ...given }));
    await assert.rejects(asking, (err: { details?: { causes?: unknown } }) => {
      assert.deepEqual(err.details?.causes, [{ reason: 'FieldValueInvalid', field }]);
      return true;
    });
  });
});
