/**
 * The programs' controller over the engine's stand-in and a token store of its own (`programsBeat`): one task filed for a declared program
 * — the command harness, long-lived, in the factory's tree, with a session token whose record is no run's —, none filed again by a second
 * beat or once the runtime settled it, a stop asked for the one whose factory went, and the old id stopped and the new one filed where
 * what a program runs changed. The record of the ids it filed is the store's `programs.json`. A program's task asks the memory a program
 * uses (`PROGRAM_RESOURCES`), counted at that by the store's own admission over the runtime itself, where a session keeps the store's
 * default ask; and a program an older daemon filed with no ask of its own is stopped and filed again with it.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { engineOf, EngineService, storeAdmission, storeLimits, type Engine } from '../runtime-client.ts';
import { settingsOf, type Env } from '../config/config.store.ts';
import { asyncOps, type AsyncRunner } from '../../test/promised.ts';
import { PROGRAM_RESOURCES } from './program.ts';
import { SESSION_TOKEN } from '../filed/filed.ts';
import { TokenDoor, tokenDoorAt } from '../token/token.store.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { declaredPrograms, programsBeat } from './program.verb.ts';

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

/**
 * A store of its own, an engine's stand-in (or the engine `over` builds at the store's root), and a beat over the programs the given
 * factories declare.
 */
const world = (over?: (root: string) => Engine) => {
  const root = scratch('wf-programs-');
  const stand = testEngine();
  const layers = [EngineService.layer(over?.(root) ?? engineOf(stand.layer)), tokenDoorAt(root), StoreRoot.layer(root)] as const;
  const beat = (...factories: FactoryListing[]) =>
    Effect.runPromise(
      programsBeat(declaredPrograms(factories)).pipe(Effect.provide(layers[0]), Effect.provide(layers[1]), Effect.provide(layers[2])),
    );
  const record = () => JSON.parse(fs.readFileSync(path.join(root, 'programs.json'), 'utf8')) as string[];
  const tokenRecord = (token: string) =>
    Effect.runPromise(Effect.flatMap(TokenDoor, (door) => door.tokens.read(token)).pipe(Effect.provide(layers[1])));
  return { root, stand, beat, record, tokenRecord };
};

test('files one command task for a declared program, long-lived, in the factory’s tree, under a token that is no run’s, and none again', async () => {
  const { stand, beat, record, tokenRecord } = world();
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1);
  const spec = stand.specs[0];
  assert.ok(spec);
  assert.deepEqual([spec.harness, spec.restartPolicy, spec.cwd], ['command', 'Always', '/trees/mill']);
  const token = (spec.config as { env: Record<string, string> }).env[SESSION_TOKEN];
  assert.ok(token, 'the program is given its session token');
  const kept = await tokenRecord(token);
  assert.deepEqual([kept?.run, kept?.step, kept?.factory], [null, null, 'mill']);
  await beat(listed('node writer.ts'));
  assert.equal(stand.specs.length, 1, 'a second beat files nothing');
  assert.deepEqual(record(), [spec.id]);
});

test('asks the stop of a program whose factory went, and files the new id and stops the old where what it runs changed', async () => {
  const { stand, beat } = world();
  await beat(listed('node writer.ts'));
  const first = stand.specs[0]?.id;
  await beat();
  assert.deepEqual(stand.stopped, [first], 'the factory’s removal stops its program');
  await beat(listed('node other.ts'));
  assert.equal(stand.specs.length, 2, 'a changed run is a task of its own');
  assert.notEqual(stand.specs[1]?.id, first);
  await beat(listed('node other.ts'));
  assert.deepEqual(stand.stopped, [first], 'nothing else is stopped');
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

const GI = 2 ** 30;
const MI = 2 ** 20;

/** A hand harness whose sessions work until the test ends. */
const working = () => {
  const sessions = new Map<string, Sighting>();
  return {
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
  } satisfies AsyncRunner;
};

test('a program’s task asks 256Mi and is limited to 1Gi, and the store’s admission counts it at that, where a session keeps the store’s default ask', async () => {
  let built: Engine | undefined;
  const { beat } = world((root) => {
    const env: Env = {
      ...process.env,
      WF_ROOT: root,
      WF_MAX_CONCURRENT: '50',
      WF_MEMORY_LIMIT: '8Gi',
      WF_MEMORY_REQUEST: '2048Mi',
      WF_MEMORY_RESERVED: '3072Mi',
      WF_KEPT_TURNS: '0',
    };
    const runner = asyncOps(working());
    built = engineOf(
      RuntimeEngine.layer({
        root: path.join(root, 'engine'),
        harnesses: { command: runner, claude: runner },
        defaultHarness: 'claude',
        ...storeAdmission(root, settingsOf(env), () => 4 * GI),
        ...storeLimits(settingsOf(env)),
        machine: () => ({ totalBytes: 4 * GI, availableBytes: 4 * GI }),
      }),
    );
    return built;
  });
  await beat(listed('node writer.ts'), listed('node writer.ts', 'forge'));
  const e = built;
  assert.ok(e);
  const session = await Effect.runPromise(e.file({ brief: 'a session', cwd: '/r', harness: 'claude' }));
  const pass = await Effect.runPromise(e.tick());
  const programs = pass.views.filter((v) => v.id.startsWith('program-'));
  assert.equal(programs.length, 2);
  for (const v of programs) {
    assert.deepEqual(v.state.resources, PROGRAM_RESOURCES);
    assert.equal(v.admission, 'admitted', 'two programs at 256Mi fit the 1Gi above the floor, where two at 2048Mi would not');
  }
  assert.deepEqual(pass.views.find((v) => v.id === session)?.waits, { for: 'memory', needBytes: 2048 * MI, roomBytes: 512 * MI });
});

test('a program an older daemon filed with no memory of its own is stopped, and filed again under a new id with it', async () => {
  const { root, stand, beat } = world();
  const old = `program-mill-ci-writer-${createHash('sha256')
    .update(JSON.stringify(['node writer.ts', ['ci'], 1, '/trees/mill']))
    .digest('hex')
    .slice(0, 8)}`;
  await Effect.runPromise(engineOf(stand.layer).file({ id: old, brief: 'program', cwd: '/trees/mill', harness: 'command' }));
  fs.writeFileSync(path.join(root, 'programs.json'), JSON.stringify([old]));
  await beat(listed('node writer.ts'));
  assert.deepEqual(stand.stopped, [old]);
  const refiled = stand.specs.at(-1);
  assert.notEqual(refiled?.id, old);
  assert.deepEqual(refiled?.resources, PROGRAM_RESOURCES);
});
