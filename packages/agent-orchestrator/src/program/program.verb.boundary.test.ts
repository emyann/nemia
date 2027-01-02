/**
 * A program's task, as the programs' controller files it (`programsBeat`), over the runtime's own engine under the store's own admission
 * (`storeAdmission`, `storeLimits`), its tasks rows of the store as the daemon's are, and a planted machine: it asks the memory a program
 * holds at rest (`PROGRAM_RESOURCES`) and no limit, admission counts it at that, where a session with none of its own keeps the store's
 * default ask (`WF_MEMORY_REQUEST`), and it starts under the store's default limit (`WF_MEMORY_LIMIT`); and on a host with no limit set,
 * whose harness refuses a limited start as the runtime's host backend does on a host that makes no scope, the program starts bare; and it
 * goes before the steps and checks that wait for memory (`PROGRAM_PRIORITY`). And, on the runtime's own program harness, a program finds
 * what it kept in its state folder after a restart and an upgrade, and one stopped on request runs again under its own id once declared
 * again, by a daemon started since; one started again holds the value its Secret has then, its process started once the one before it has
 * ended; and a program's environment holds what it declares and what is let through, and nothing else of the daemon's. A boundary test:
 * the engine's stand-in has no pass that admits, and files an id twice.
 */
import { secretsStandIn } from '../../test/promised.ts';
import fs from 'node:fs';
import path from 'node:path';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { settingsOf, type Env } from '../config/config.store.ts';
import { engineOf, EngineService, HARNESSES, storeAdmission, storeLimits, taskStoreOps } from '../runtime-client.ts';
import { sessionSecrets, tokenDoorAt } from '../token/token.store.ts';
import { secretFiles } from '../secret/secret.store.ts';
import { plantFactory } from '../../testing.ts';
import { testPlace } from '../../place/memory/index.ts';
import { asyncOps, type AsyncRunner } from '../../test/promised.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { PROGRAM_HARNESS, PROGRAM_RESOURCES } from './program.ts';
import { CHECK_PRIORITY, MOMENTUM } from '../status/status.ts';
import { declaredPrograms, programsBeat, programsOnce } from './program.verb.ts';
import { programRestarted } from './restart.verb.ts';
import { programsKept } from './record.store.ts';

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
      journal: taskStoreOps(root),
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
 * @param secrets What answers a secret a task names, a stand-in's where left out.
 * @param inherits The names of this process's environment let through, none where left out.
 */
const programEngine = (
  root: string,
  secrets: NonNullable<Parameters<typeof RuntimeEngine.layer>[0]>['secrets'] = secretsStandIn,
  inherits: readonly string[] = [],
) => {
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
      secrets,
      inherits,
      root: path.join(root, 'engine'),
      journal: taskStoreOps(root),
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
  const [id] = Effect.runSync(programsKept(root)).map((one) => one.id);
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
    const filed = Effect.runSync(programsKept(root)).map((one) => one.id);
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

test(
  'a program started again holds the value its Secret has then, and starts only once the process before it has ended',
  WAITED,
  async (t) => {
    const root = fs.realpathSync(scratch('wf-programs-restart-'));
    const e = programEngine(root, sessionSecrets(root));
    const kept = path.join(root, 'factories/mill/state/reader/kept');
    const run = [
      "trap '' TERM",
      'before="$(cat "$STATE_DIRECTORY/pid" 2>/dev/null)"',
      'if [ -n "$before" ] && kill -0 "$before" 2>/dev/null; then beside=beside; else beside=alone; fi',
      'echo $$ > "$STATE_DIRECTORY/pid"',
      'echo "$TOKEN $beside" >> "$STATE_DIRECTORY/kept"',
      'while :; do sleep 0.1; done',
    ].join('\n');
    const env = { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } };
    const tree = path.join(root, 'factories/mill/tree');
    fs.mkdirSync(tree, { recursive: true });
    const programs = { reader: { run, writes: [], env } };
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, programs }));
    plantFactory(root, 'mill', JSON.stringify({ volumes: [], template: { source: root, version: '1.0.0', params: {} } }));
    const { secrets } = secretFiles(root);
    const over = <A, E>(program: Effect.Effect<A, E, any>) =>
      Effect.runPromise(
        program.pipe(
          Effect.provide(EngineService.layer(e)),
          Effect.provide(tokenDoorAt(root)),
          Effect.provide(StoreRoot.layer(root)),
          Effect.provide(testPlace().layer),
        ) as Effect.Effect<A, E>,
      );
    const says = (count: number) =>
      until(
        t,
        async () => {
          await over(programsOnce());
          await over(e.tick());
          const lines = fs.existsSync(kept) ? fs.readFileSync(kept, 'utf8').trim().split('\n') : [];
          return lines.length === count && lines;
        },
        () => `${count} lines kept`,
        { everyMs: 100 },
      );
    secrets.set('mill', 'github', 'token', 'first', new Date().toISOString());
    await says(1);
    secrets.set('mill', 'github', 'token', 'second', new Date().toISOString());
    const asked = await over(programRestarted(e, root, 'mill', 'reader', { kind: 'user', name: 'owner' }));
    assert.equal(asked.status?.phase, 'Waiting');
    assert.deepEqual(await says(2), ['first alone', 'second alone']);
    const [task] = Effect.runSync(programsKept(root));
    await over(e.stop(task?.id ?? ''));
    await until(
      t,
      async () => {
        await over(e.tick());
        return (await over(e.view(task?.id ?? ''))).state.settled !== null;
      },
      () => 'the program stopped',
      { everyMs: 100 },
    );
  },
);

test('a program gets the variables it declares and those let through, and no other of the daemon’s', WAITED, async (t) => {
  vi.stubEnv('DAEMON_OWN', 'left');
  vi.stubEnv('DAEMON_ALLOWED', 'let through');
  const root = fs.realpathSync(scratch('wf-programs-inherits-'));
  const e = programEngine(root, secretsStandIn, ['DAEMON_ALLOWED']);
  const names = path.join(root, 'factories/mill/state/reader/names');
  const run =
    'env | cut -d= -f1 > "$STATE_DIRECTORY/names.part"; mv "$STATE_DIRECTORY/names.part" "$STATE_DIRECTORY/names"; exec sleep 600';
  const programs = { reader: { run, writes: [], env: { DECLARED: 'said' } } };
  const mill = { ...listed('mill'), tree: root, programs } as FactoryListing;
  await beatOn(root, e, [mill]);
  const given = await until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      return fs.existsSync(names) && fs.readFileSync(names, 'utf8').trim().split('\n');
    },
    () => 'the program wrote the names it was given',
    { everyMs: 100 },
  );
  const asked = ['PATH', 'DECLARED', 'WF_SESSION_TOKEN', 'DAEMON_ALLOWED', 'DAEMON_OWN'];
  assert.deepEqual(
    asked.filter((name) => given.includes(name)),
    asked.slice(0, -1),
  );
  const [task] = Effect.runSync(programsKept(root));
  await beatOn(root, e, []);
  await until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      return (await Effect.runPromise(e.view(task?.id ?? ''))).phase === 'stopped';
    },
    () => 'the program stopped',
    { everyMs: 100 },
  );
});
