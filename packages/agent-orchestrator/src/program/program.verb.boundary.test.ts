/**
 * A program's task, as the programs' controller files it (`programsBeat`), over the runtime's own engine under the store's own admission
 * (`storeAdmission`, `storeLimits`) and a planted machine: it asks the memory a program holds at rest (`PROGRAM_RESOURCES`) and no limit,
 * admission counts it at that, where a session with none of its own keeps the store's default ask (`WF_MEMORY_REQUEST`), and it starts
 * under the store's default limit (`WF_MEMORY_LIMIT`); and on a host with no limit set, whose harness refuses a limited start as the
 * runtime's host backend does on a host that makes no scope, the program starts bare; and it goes before the steps and checks that wait
 * for memory (`PROGRAM_PRIORITY`). And, on the runtime's own program harness, a program finds what it kept in its state folder after a
 * restart and an upgrade, and one stopped on request runs again under its own id once declared again, by a daemon started since. A
 * boundary test: the engine's stand-in has no pass that admits, and files an id twice.
 */
import { secretsStandIn } from '../../test/promised.ts';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { settingsOf, type Env } from '../config/config.store.ts';
import { engineOf, EngineService, HARNESSES, storeAdmission, storeLimits } from '../runtime-client.ts';
import { tokenDoorAt } from '../token/token.store.ts';
import { asyncOps, type AsyncRunner } from '../../test/promised.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { PROGRAM_HARNESS, PROGRAM_RESOURCES } from './program.ts';
import { CHECK_PRIORITY, MOMENTUM } from '../status/status.ts';
import { declaredPrograms, programsBeat } from './program.verb.ts';

const GI = 2 ** 30;
const MI = 2 ** 20;

const listed = (name: string) =>
  ({
    name,
    file: `/f/${name}.json`,
    volumes: [],
    workflows: [],
    hires: {},
    schedules: {},
    tree: `/trees/${name}`,
    programs: { 'ci-writer': { run: 'node writer.ts', writes: ['ci'] } },
  }) as FactoryListing;

/**
 * A hand harness whose sessions work until the test ends, refusing a limited start where `scopeless`, as a host that makes no scope
 * does, and the sessions it spawned.
 */
const working = (scopeless = false) => {
  const sessions = new Map<string, Sighting>();
  const runner = {
    async spawn(r) {
      if (scopeless && r.resources?.limits?.memory !== undefined)
        throw Object.assign(new Error('no scope on this host'), { refused: true });
      sessions.set(r.name, { sessionId: `s-${sessions.size}`, nativeId: `n-${sessions.size}`, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
  } satisfies AsyncRunner;
  return { runner, sessions };
};

/**
 * The runtime's own engine at `root`, under the store's admission of `env` on a 4Gi machine, its harness `h` for programs and sessions.
 * @param root The store's root.
 * @param env The store's settings.
 * @param h The hand harness.
 */
const engineAt = (root: string, env: Env, h: AsyncRunner) => {
  const runner = asyncOps(h);
  return engineOf(
    RuntimeEngine.layer({
      secrets: secretsStandIn,
      root: path.join(root, 'engine'),
      harnesses: { command: runner, program: runner, claude: runner },
      defaultHarness: 'claude',
      ...storeAdmission(root, settingsOf(env), () => 4 * GI),
      ...storeLimits(settingsOf(env)),
      machine: () => ({ totalBytes: 4 * GI, availableBytes: 4 * GI }),
    }),
  );
};

/**
 * The runtime's own engine at `root` on its own program harness, whose programs are real processes.
 * @param root The store's root.
 */
const programEngine = (root: string) => {
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '3',
    WF_MEMORY_LIMIT: undefined,
    WF_MEMORY_REQUEST: '256Mi',
    WF_MEMORY_RESERVED: '1Gi',
    WF_KEPT_TURNS: '0',
  };
  return engineOf(
    RuntimeEngine.layer({
      secrets: secretsStandIn,
      root: path.join(root, 'engine'),
      harnesses: { program: HARNESSES.program },
      defaultHarness: 'program',
      ...storeAdmission(root, settingsOf(env), () => 4 * GI),
      machine: () => ({ totalBytes: 4 * GI, availableBytes: 4 * GI }),
    }),
  );
};

/**
 * One beat of the controller over `factories` on `e`, at the store `root`.
 * @param root The store's root.
 * @param e The engine.
 * @param factories The factories that declare programs.
 */
const beatOn = (root: string, e: ReturnType<typeof engineAt>, factories: readonly FactoryListing[]) =>
  Effect.runPromise(
    programsBeat(declaredPrograms(factories, root)).pipe(
      Effect.provide(EngineService.layer(e)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );

test('a program’s task asks 128Mi and no limit, the store’s admission counts it at that, where a session keeps the store’s default ask, and it starts under the store’s default limit', async () => {
  const root = scratch('wf-programs-admitted-');
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '50',
    WF_MEMORY_LIMIT: '8Gi',
    WF_MEMORY_REQUEST: '2048Mi',
    WF_MEMORY_RESERVED: '3072Mi',
    WF_KEPT_TURNS: '0',
  };
  const e = engineAt(root, env, working().runner);
  await beatOn(root, e, [listed('mill'), listed('forge')]);
  const session = await Effect.runPromise(e.file({ brief: 'a session', cwd: '/r', harness: 'claude' }));
  const pass = await Effect.runPromise(e.tick());
  const programs = pass.views.filter((v) => v.id.startsWith('program-'));
  assert.equal(programs.length, 2);
  for (const v of programs) {
    assert.deepEqual(v.state.resources, { requests: { memory: '128Mi' } });
    assert.equal(v.admission, 'admitted', 'two programs at 128Mi fit the 1Gi above the floor, where two at 2048Mi would not');
  }
  assert.deepEqual(pass.views.find((v) => v.id === session)?.waits, { for: 'memory', needBytes: 2048 * MI, roomBytes: 768 * MI });
  await Effect.runPromise(e.tick());
  for (const v of programs)
    assert.deepEqual(
      (await Effect.runPromise(e.view(v.id))).state.attempts?.at(-1)?.resources,
      { limits: { memory: '8Gi' }, requests: { memory: '128Mi' } },
      'it runs under the store’s default limit beside its own request',
    );
});

test('on a host with no memory limit set, a program starts bare, where a limited one would be refused its start', async () => {
  const root = scratch('wf-programs-scopeless-');
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '50',
    WF_MEMORY_LIMIT: undefined,
    WF_MEMORY_REQUEST: '2048Mi',
    WF_MEMORY_RESERVED: '3072Mi',
    WF_KEPT_TURNS: '0',
  };
  const h = working(true);
  const e = engineAt(root, env, h.runner);
  await beatOn(root, e, [listed('mill')]);
  await Effect.runPromise(e.tick());
  await Effect.runPromise(e.tick());
  const [id] = JSON.parse(fs.readFileSync(path.join(root, 'programs.json'), 'utf8')) as string[];
  assert.ok(id);
  const view = await Effect.runPromise(e.view(id));
  assert.deepEqual(view.state.resources, PROGRAM_RESOURCES);
  assert.equal(view.state.settled ?? null, null, 'its start was not refused');
  assert.equal(h.sessions.size, 1, 'its session was spawned');
});

test('four factories’ programs are all admitted and started under a ceiling of 3, and the command pool keeps its ceiling: a fourth command task waits for a slot', async () => {
  const root = scratch('wf-programs-pool-');
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '3',
    WF_MEMORY_LIMIT: undefined,
    WF_MEMORY_REQUEST: '256Mi',
    WF_MEMORY_RESERVED: '1Gi',
    WF_KEPT_TURNS: '0',
  };
  const h = working();
  const e = engineAt(root, env, h.runner);
  const names = ['mill', 'forge', 'press', 'kiln'];
  await beatOn(
    root,
    e,
    names.map((n) => listed(n)),
  );
  const commands: string[] = [];
  for (const i of [1, 2, 3, 4])
    commands.push(
      await Effect.runPromise(
        e.file({ brief: `command ${i}`, cwd: '/r', harness: 'command', queued: true, config: { command: ['true'] } }),
      ),
    );
  const pass = await Effect.runPromise(e.tick());
  const programs = pass.views.filter((v) => v.id.startsWith('program-'));
  assert.equal(programs.length, 4);
  for (const v of programs) {
    assert.equal(v.state.harness, PROGRAM_HARNESS);
    assert.equal(v.admission, 'admitted', 'a program never waits for a slot');
  }
  const waiting = pass.views.filter((v) => commands.includes(v.id) && v.admission === 'queued');
  assert.equal(waiting.length, 1, 'three command tasks fill the command pool, the fourth waits');
  assert.deepEqual(waiting[0]?.waits, { for: 'slot', pool: 'command', ceiling: 3 });
  await Effect.runPromise(e.tick());
  assert.equal(h.sessions.size, 7, 'four programs and three command tasks are running');
});

test('a program filed behind a step on a retry and a check that wait for memory is admitted before them, into the room free now', async () => {
  const root = scratch('wf-programs-first-');
  const env: Env = {
    ...process.env,
    WF_ROOT: root,
    WF_MAX_CONCURRENT: '50',
    WF_MEMORY_LIMIT: '8Gi',
    WF_MEMORY_REQUEST: '1024Mi',
    WF_MEMORY_RESERVED: '1024Mi',
    WF_KEPT_TURNS: '0',
  };
  const e = engineAt(root, env, working().runner);
  await Effect.runPromise(e.file({ brief: 'at work', cwd: '/r', harness: 'claude', priority: MOMENTUM }));
  await Effect.runPromise(e.tick());
  const resources = { requests: { memory: '3Gi' } };
  const ahead = [
    await Effect.runPromise(e.file({ brief: 'a retry', cwd: '/r', harness: 'claude', priority: MOMENTUM, resources })),
    await Effect.runPromise(e.file({ brief: 'a check', cwd: '/r', harness: 'claude', priority: CHECK_PRIORITY, resources })),
  ];
  await beatOn(root, e, [listed('mill')]);
  const { views } = await Effect.runPromise(e.tick());
  assert.equal(views.find((v) => v.id.startsWith('program-'))?.admission, 'admitted', 'the 2Gi free now is not held from the program');
  for (const id of ahead) assert.equal(views.find((v) => v.id === id)?.waits?.for, 'memory');
});

test(
  'a file a program keeps in its state folder is there after a restart, and after an upgrade that files it under a new id',
  WAITED,
  async (t) => {
    const root = fs.realpathSync(scratch('wf-programs-state-'));
    const e = programEngine(root);
    const starts = path.join(root, 'factories/mill/state/ci-writer/starts');
    const run = 'echo "$$" >> "$STATE_DIRECTORY/starts"; [ "$(wc -l < "$STATE_DIRECTORY/starts")" -gt 1 ] && exec sleep 600; exit 1';
    const at = (generation: number) =>
      ({ ...listed('mill'), tree: root, generation, programs: { 'ci-writer': { run, writes: [] } } }) as FactoryListing;
    const startsAt = (generation: number, count: number) =>
      until(
        t,
        async () => {
          await beatOn(root, e, [at(generation)]);
          await Effect.runPromise(e.tick());
          const lines = fs.existsSync(starts) ? fs.readFileSync(starts, 'utf8').trim().split('\n') : [];
          return lines.length === count && lines;
        },
        () => `${count} starts kept`,
        { everyMs: 100 },
      );
    const [first, second] = await startsAt(1, 2);
    const upgraded = await startsAt(2, 3);
    assert.deepEqual(upgraded.slice(0, 2), [first, second], 'the upgrade kept what the starts before it wrote');
    const filed = JSON.parse(fs.readFileSync(path.join(root, 'programs.json'), 'utf8')) as string[];
    assert.equal(filed.includes(declaredPrograms([at(1)], root)[0]?.id ?? ''), false, 'it runs under a new id');
    await beatOn(root, e, []);
    await until(
      t,
      async () => {
        await Effect.runPromise(e.tick());
        return (await Effect.runPromise(e.view(filed.at(-1) ?? ''))).phase === 'stopped';
      },
      () => 'the program stopped',
      { everyMs: 100 },
    );
    assert.equal(fs.readFileSync(starts, 'utf8').trim().split('\n').length, 3, 'a program no longer declared leaves its state');
  },
);

test('a program stopped on request, then declared again to a daemon started since, runs again under its own id', WAITED, async (t) => {
  const root = fs.realpathSync(scratch('wf-programs-again-'));
  const daemon = () => programEngine(root);
  const mill = { ...listed('mill'), tree: root, programs: { 'ci-writer': { run: 'exec sleep 600', writes: ['ci'] } } } as FactoryListing;
  const [id] = declaredPrograms([mill], root).map((d) => d.id);
  assert.ok(id);
  const phased = (e: ReturnType<typeof daemon>, phase: string) =>
    until(
      t,
      async () => {
        await Effect.runPromise(e.tick());
        const view = await Effect.runPromise(e.view(id));
        return view.phase === phase && view;
      },
      () => `${id} ${phase}`,
      { everyMs: 100 },
    );
  const before = daemon();
  await beatOn(root, before, [mill]);
  const first = await phased(before, 'working');
  await beatOn(root, before, []);
  await phased(before, 'stopped');
  await beatOn(root, before, []);
  const after = daemon();
  await beatOn(root, after, [mill]);
  const again = await phased(after, 'working');
  assert.notEqual(again.state.filedAt, first.state.filedAt, 'a task filed anew');
  assert.deepEqual([again.state.stopRequested, again.state.attempts.length], [false, 1]);
  await beatOn(root, after, []);
  await phased(after, 'stopped');
});
