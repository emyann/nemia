/**
 * The programs' controller over the engine's stand-in and a token store of its own (`programsBeat`): one task filed for a declared program
 * — the command harness, long-lived, in the factory's tree, with a session token whose record is no run's —, none filed again by a second
 * beat or once the runtime settled it by itself, one that was stopped on request forgotten and filed again once declared again,
 * a stop asked for the one whose factory went, and the old id stopped, the new one filed once it ended, where what a program runs or is
 * filed with changed, and its state folder made before it is filed. The record of the tasks it keeps is the store's rows. A
 * program an older daemon filed under another ask (none, or v1.55.0's fixed 1Gi limit) is stopped and filed again with its request alone
 * (`PROGRAM_RESOURCES`); how admission counts that ask and the limit it runs under are `program.verb.boundary.test.ts`.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, PubSub } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { engineOf, EngineService, ForgetRefused } from '../runtime-client.ts';
import { PROGRAM_RESOURCES } from './program.ts';
import { PROGRAM_PRIORITY } from '../status/status.ts';
import { SESSION_TOKEN } from '../filed/filed.ts';
import { sessionSecrets, TokenDoor, tokenDoorAt } from '../token/token.store.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { heldUrl, takeStore } from '../daemon/daemon.store.ts';
import { ENGINE_MOVED, StoreWrites, storeWritesLayer } from '../pace/pace.store.ts';
import { declaredPrograms, programsBeat, standingOf } from './program.verb.ts';
import { programsKept, programsWritten } from './record.store.ts';
import { secretFiles } from '../secret/secret.store.ts';

const listed = (run: string, name = 'mill') =>
  ({
    name,
    file: `/f/${name}.json`,
    volumes: [],
    workflows: [],
    hires: {},
    schedules: {},
    tree: `/trees/${name}`,
    programs: { 'ci-writer': { run, writes: ['ci'] } },
  }) as FactoryListing;

/** A store of its own, an engine's stand-in, and a beat over the programs the given factories declare. */
const world = () => {
  const root = scratch('wf-programs-');
  const stand = testEngine();
  const layers = [EngineService.layer(engineOf(stand.layer)), tokenDoorAt(root), StoreRoot.layer(root)] as const;
  const beat = (...factories: FactoryListing[]) =>
    Effect.runPromise(
      programsBeat(declaredPrograms(factories, root)).pipe(Effect.provide(layers[0]), Effect.provide(layers[1]), Effect.provide(layers[2])),
    );
  const record = () => Effect.runSync(programsKept(root)).map((one) => one.id);
  const tokenRecord = (token: string) =>
    Effect.runPromise(Effect.flatMap(TokenDoor, (door) => door.tokens.read(token)).pipe(Effect.provide(layers[1])));
  const minted = (of: { readonly agent: string; readonly factory: string; readonly task: string }) =>
    Effect.runPromise(
      Effect.flatMap(TokenDoor, (door) =>
        door.tokens.mint({ ...of, holds: 'program', run: null, workflow: null, step: null, attempt: 1 }),
      ).pipe(Effect.provide(layers[1])),
    );
  return { root, stand, beat, record, tokenRecord, minted };
};

test('files one program-harness task for a declared program, long-lived, in the factory’s tree, under a token that is no run’s, and none again', async () => {
  const { root, stand, beat, record, tokenRecord } = world();
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1);
  const spec = stand.specs[0];
  assert.ok(spec);
  assert.deepEqual([spec.harness, spec.restartPolicy, spec.cwd, spec.priority], ['program', 'Always', '/trees/mill', PROGRAM_PRIORITY]);
  const config = spec.config as { env: Record<string, string>; secretEnv: Record<string, string> };
  assert.equal(SESSION_TOKEN in config.env, false, 'the token is named as a secret, never put in the environment the task journals');
  const token = sessionSecrets(root)(config.secretEnv[SESSION_TOKEN] ?? '', spec.id ?? '');
  assert.ok(token, 'the program is given its session token');
  assert.deepEqual(Object.keys(config.secretEnv), [SESSION_TOKEN], 'one that names no Secret is filed with what it always was');
  const kept = await tokenRecord(token);
  assert.deepEqual([kept?.run, kept?.step, kept?.factory], [null, null, 'mill']);
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1, 'a second beat files nothing');
  assert.deepEqual(record(), [spec.id]);
});

test('a program is given a folder of its own for its state, there for its owner alone before its task is filed', async () => {
  const { root, stand } = world();
  const e = engineOf(stand.layer);
  const modes: number[] = [];
  const watching = {
    ...e,
    file: (spec: Parameters<typeof e.file>[0]) =>
      Effect.andThen(
        Effect.sync(() => modes.push(fs.statSync((spec.config as { env: Record<string, string> }).env.STATE_DIRECTORY ?? '').mode & 0o777)),
        e.file(spec),
      ),
  };
  await Effect.runPromise(
    programsBeat(declaredPrograms([listed('node writer.ts')], root)).pipe(
      Effect.provide(EngineService.layer(watching)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );
  assert.deepEqual(modes, [0o700]);
});

test("files a program's environment as the store's own variables alone, never the daemon's", async () => {
  process.env.NEMIA_PROBE_SECRET = 'planted';
  try {
    const { stand, beat } = world();
    await beat(listed('node writer.ts'));
    const spec = stand.specs[0];
    assert.ok(spec);
    const { env } = spec.config as { env: Record<string, string> };
    assert.equal('NEMIA_PROBE_SECRET' in env, false);
    assert.deepEqual(
      Object.keys(env).filter((name) => !['PATH', 'NEMIA_TOOLS', 'WF_FACTORY', 'WF_CARRIED_FILES', 'STATE_DIRECTORY'].includes(name)),
      [],
    );
  } finally {
    delete process.env.NEMIA_PROBE_SECRET;
  }
});

test("files a program's environment with the url of the api that ticks the store, and with none where none does", async () => {
  const { root, stand, beat } = world();
  await beat(listed('node writer.ts'));
  const first = stand.specs[0];
  assert.ok(first);
  const bare = (first.config as { env: Record<string, string> }).env;
  assert.equal('NEMIA_SERVER' in bare, false);
  takeStore(root, { every: 4000, cwd: '/here', by: 'api' });
  assert.ok(heldUrl(root, 'http://127.0.0.1:4321'));
  await beat(listed('node writer.ts'));
  stand.settle(first.id ?? '', 'stopped');
  await beat(listed('node writer.ts'));
  const spec = stand.specs[1];
  assert.ok(spec, 'a program filed under a new environment is filed again');
  assert.equal((spec.config as { env: Record<string, string> }).env.NEMIA_SERVER, 'http://127.0.0.1:4321');
});

test('asks the stop of a program whose factory went, and files the new id once the old has ended where what it runs changed', async () => {
  const { stand, beat } = world();
  await beat(listed('node writer.ts'));
  const first = stand.specs[0]?.id;
  await beat();
  assert.deepEqual(stand.stopped, [first], 'the factory’s removal stops its program');
  await beat(listed('node other.ts'));
  assert.equal(stand.specs.length, 1, 'its successor waits while the one before it still ends');
  stand.settle(first ?? '', 'stopped');
  await beat(listed('node other.ts'));
  assert.equal(stand.specs.length, 2, 'a changed run is a task of its own');
  assert.notEqual(stand.specs[1]?.id, first);
  await beat(listed('node other.ts'));
  assert.deepEqual(stand.stopped, [first], 'nothing else is stopped');
});

test('a program filed under one environment is stopped, filed again under the new one by the beat after it ended, and by no other', async () => {
  const { stand, beat, record } = world();
  const daemonPath = process.env.PATH;
  try {
    process.env.PATH = '/planted/before';
    await beat(listed('node writer.ts'));
    const old = stand.specs[0]?.id;
    assert.ok(old);
    process.env.PATH = '/planted/after';
    await beat(listed('node writer.ts'));
    assert.deepEqual(stand.stopped, [old], 'the task filed under the old environment is stopped');
    assert.equal(stand.specs.length, 1, 'and none is filed beside it');
    stand.settle(old, 'stopped');
    await beat(listed('node writer.ts'));
    assert.equal(stand.specs.length, 2, 'the program is filed again');
    const refiled = stand.specs[1];
    assert.ok(refiled?.id);
    assert.notEqual(refiled.id, old);
    const { env } = refiled.config as { env: Record<string, string> };
    assert.ok(env.PATH?.split(path.delimiter).includes('/planted/after'));
    assert.ok(record().includes(refiled.id));
    await beat(listed('node writer.ts'));
    assert.deepEqual([stand.specs.length, stand.stopped], [2, [old]], 'a beat after it, or a daemon restarted, files and stops nothing');
  } finally {
    process.env.PATH = daemonPath;
  }
});

test('a reader whose environment is not the controller’s finds the task the controller filed, not Pending', async () => {
  const { root, stand, beat } = world();
  const daemonPath = process.env.PATH;
  try {
    process.env.PATH = '/planted/daemon';
    await beat(listed('node writer.ts'));
    assert.equal(stand.specs.length, 1);
    process.env.PATH = '/planted/reader';
    const read = await Effect.runPromise(standingOf(engineOf(stand.layer), root, declaredPrograms([listed('node writer.ts')], root)));
    const phase = read.get('mill')?.[0]?.phase;
    assert.ok(phase === 'Running' || phase === 'Waiting', `the program reads ${String(phase)}`);
    const unfiled = await Effect.runPromise(
      standingOf(engineOf(stand.layer), root, declaredPrograms([listed('node writer.ts', 'forge')], root)),
    );
    assert.equal(unfiled.get('forge')?.[0]?.phase, 'Pending', 'a program the controller filed nothing of is Pending');
  } finally {
    process.env.PATH = daemonPath;
  }
});

test('does not file again a program whose task the runtime settled, and forgets a settled one no factory declares', async () => {
  const { stand, beat, record } = world();
  await beat(listed('node writer.ts'));
  const id = stand.specs[0]?.id ?? '';
  stand.settle(id, 'failed');
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1, 'a settled task is not filed again under its id');
  assert.deepEqual(record(), [id]);
  await beat();
  assert.deepEqual(record(), [], 'the record forgets a settled task no factory declares');
});

/** The factory `mill` whose one program names the key `token` of the Secret `github`. */
const naming = {
  ...listed(''),
  programs: {
    reader: {
      run: 'node reader.ts',
      writes: [],
      env: { GITHUB_TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } }, LEVEL: 'info' },
    },
  },
} as FactoryListing;

test('a program whose key has no value is not filed, and says what to type; it is filed with the key’s name once the value is set', async () => {
  const { root, stand, beat } = world();
  const standing = async () =>
    (
      await Effect.runPromise(
        standingOf(engineOf(stand.layer), root, declaredPrograms([naming], root)).pipe(Effect.provide(StoreRoot.layer(root))),
      )
    ).get('mill')?.[0];
  await beat(naming);
  assert.equal(stand.specs.length, 0);
  const waits = await standing();
  assert.equal(waits?.phase, 'Waiting');
  assert.match(waits?.message ?? '', /nemia factory secret set mill github token/);
  secretFiles(root).secrets.set('mill', 'github', 'token', 'planted-value', new Date().toISOString());
  await beat(naming);
  assert.equal(stand.specs.length, 1);
  const { env, secretEnv } = (stand.specs[0] ?? assert.fail()).config as Record<'env' | 'secretEnv', Record<string, string>>;
  assert.deepEqual([env.LEVEL, secretEnv.GITHUB_TOKEN], ['info', 'secret/mill/github/token']);
  assert.equal(JSON.stringify(stand.specs).includes('planted-value'), false);
});

test('a program settled since its key was removed is filed again once the key is set, and never after that by itself', async () => {
  const { root, stand, beat } = world();
  const { secrets } = secretFiles(root);
  secrets.set('mill', 'github', 'token', 'first', '2026-12-31T00:00:00.000Z');
  await beat(naming);
  const id = stand.specs[0]?.id ?? '';
  secrets.unset('mill', 'github', 'token');
  await beat(naming);
  assert.deepEqual([stand.specs.length, stand.stopped], [1, []], 'one that runs goes on');
  stand.settle(id, 'failed');
  await beat(naming);
  await beat(naming);
  assert.equal(stand.specs.length, 1, 'and is not started while the key has no value');
  const { state } = await Effect.runPromise(engineOf(stand.layer).view(id));
  const settled = state.attempts.at(-1)?.endedAt ?? state.attempts.at(-1)?.startedAt ?? state.filedAt ?? '';
  secrets.set('mill', 'github', 'token', 'second', new Date(Date.parse(settled) + 1).toISOString());
  await beat(naming);
  assert.deepEqual(
    stand.specs.map((spec) => spec.id),
    [id, id],
  );
  await beat(naming);
  assert.equal(stand.specs.length, 2, 'the beat after it files nothing');
  stand.settle(id, 'failed');
  await beat(naming);
  assert.equal(stand.specs.length, 2, 'one that then ended by itself, its value older than its end, is not filed again');
});

test('files again, once, under its own id, a program that was stopped on request and is declared again, by a daemon that kept no record of it', async () => {
  const { root, stand, beat, record } = world();
  await beat(listed('node writer.ts'));
  const id = stand.specs[0]?.id ?? '';
  await beat();
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1, 'a task asked to stop and not settled yet is waited for');
  stand.settle(id, 'stopped');
  await beat();
  assert.deepEqual(record(), [], 'the record forgets it');
  await beat(listed('node writer.ts'));
  assert.deepEqual(
    stand.specs.map((s) => s.id),
    [id, id],
  );
  assert.deepEqual(record(), [id]);
  const [standing] = (
    await Effect.runPromise(standingOf(engineOf(stand.layer), root, declaredPrograms([listed('node writer.ts')], root)))
  ).get('mill') ?? [undefined];
  assert.notEqual(standing?.phase, 'Down');
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 2, 'the beat after it files nothing');
  stand.settle(id, 'failed');
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 2, 'one that then ended by itself is not filed again');
});

test('a stopped program the engine cannot forget yet leaves the other programs of the beat filed, and is filed by a later beat', async () => {
  const { root, stand, beat } = world();
  await beat(listed('node writer.ts'));
  const id = stand.specs[0]?.id ?? '';
  await beat();
  stand.settle(id, 'stopped');
  const holding = {
    ...engineOf(stand.layer),
    forget: () => Effect.fail(new ForgetRefused({ reason: 'WrongState', taskId: id, message: 'its harness still holds the session' })),
  };
  const both = [listed('node writer.ts'), listed('node writer.ts', 'forge')];
  await Effect.runPromise(
    programsBeat(declaredPrograms(both, root)).pipe(
      Effect.provide(EngineService.layer(holding)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );
  assert.equal(stand.specs.length, 2);
  assert.notEqual(stand.specs[1]?.id, id, 'the other factory’s program is filed');
  await beat(...both);
  assert.deepEqual([stand.specs.length, stand.specs[2]?.id], [3, id]);
});

/**
 * The id an older daemon gave the program `node writer.ts` of `mill`, from the fields its digest read.
 * @param fields What its digest read after the line, the conditions, the generation and the tree: v1.55.0's ask, or nothing before it.
 */
const olderId = (...fields: unknown[]) =>
  `program-mill-ci-writer-${createHash('sha256')
    .update(JSON.stringify(['node writer.ts', ['ci'], 1, '/trees/mill', ...fields]))
    .digest('hex')
    .slice(0, 8)}`;

for (const [older, old, resources] of [
  ['with no memory of its own', olderId(), undefined],
  [
    'under v1.55.0’s fixed 1Gi limit',
    olderId({ requests: { memory: '256Mi' }, limits: { memory: '1Gi' } }),
    { requests: { memory: '256Mi' }, limits: { memory: '1Gi' } },
  ],
] as const)
  test(`a program an older daemon filed ${older} is stopped, and filed again under a new id with its request alone`, async () => {
    const { root, stand, beat, minted } = world();
    await minted({ agent: 'ci-writer', factory: 'mill', task: old });
    await Effect.runPromise(
      engineOf(stand.layer).file({
        id: old,
        brief: 'program',
        cwd: '/trees/mill',
        harness: 'command',
        ...(resources ? { resources } : {}),
      }),
    );
    const was = { id: old, program: 'ci-writer', shared: false, generation: 1, factories: ['mill'], leaving: [] };
    Effect.runSync(programsWritten(root, [was]));
    await beat(listed('node writer.ts'));
    assert.deepEqual(stand.stopped, [old]);
    assert.equal(stand.specs.length, 1, 'its successor waits');
    stand.settle(old, 'stopped');
    await beat(listed('node writer.ts'));
    const refiled = stand.specs.at(-1);
    assert.notEqual(refiled?.id, old);
    assert.deepEqual(refiled?.resources, { requests: { memory: '128Mi' } });
    assert.deepEqual(refiled?.resources, PROGRAM_RESOURCES);
  });

test('the record names a task before the task is filed, so a daemon killed in between knows it', async () => {
  const { root, stand } = world();
  const e = engineOf(stand.layer);
  const named: boolean[] = [];
  const watched = {
    ...e,
    file: (spec: Parameters<typeof e.file>[0]) =>
      Effect.andThen(
        Effect.map(programsKept(root), (kept) => void named.push(kept.some((one) => one.id === spec.id))),
        e.file(spec),
      ),
  } as typeof e;
  await Effect.runPromise(
    programsBeat(declaredPrograms([listed('node writer.ts')], root)).pipe(
      Effect.provide(EngineService.layer(watched)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );
  assert.deepEqual(named, [true]);
});

test('a beat that files or stops a task says so to the loops, and one that owes nothing says nothing', async () => {
  const { root, stand } = world();
  const beat = (...factories: FactoryListing[]) => programsBeat(declaredPrograms(factories, root));
  const said = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const hub = yield* StoreWrites;
        assert.ok(hub);
        const names = yield* PubSub.subscribe(hub);
        const after = (step: ReturnType<typeof beat>) => Effect.andThen(step, PubSub.takeUpTo(names, 9));
        return [yield* after(beat(listed('node writer.ts'))), yield* after(beat(listed('node writer.ts'))), yield* after(beat())];
      }),
    ).pipe(
      Effect.provide(storeWritesLayer()),
      Effect.provide(EngineService.layer(engineOf(stand.layer))),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );
  assert.deepEqual(said, [[ENGINE_MOVED], [], [ENGINE_MOVED]]);
});
