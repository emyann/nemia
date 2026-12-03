/**
 * A program's task, as the programs' controller files it (`programsBeat`), over the runtime's own engine under the store's own admission
 * (`storeAdmission`, `storeLimits`) and a planted machine: it asks the memory a program uses (`PROGRAM_RESOURCES`), and admission counts
 * it at that, where a session with none of its own keeps the store's default ask (`WF_MEMORY_REQUEST`). A boundary test: the engine's
 * stand-in has no pass that admits.
 */
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../config/root.store.ts';
import { settingsOf, type Env } from '../config/config.store.ts';
import { engineOf, EngineService, storeAdmission, storeLimits } from '../runtime-client.ts';
import { tokenDoorAt } from '../token/token.store.ts';
import { asyncOps, type AsyncRunner } from '../../test/promised.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { PROGRAM_RESOURCES } from './program.ts';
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
  const runner = asyncOps(working());
  const e = engineOf(
    RuntimeEngine.layer({
      root: path.join(root, 'engine'),
      harnesses: { command: runner, claude: runner },
      defaultHarness: 'claude',
      ...storeAdmission(root, settingsOf(env), () => 4 * GI),
      ...storeLimits(settingsOf(env)),
      machine: () => ({ totalBytes: 4 * GI, availableBytes: 4 * GI }),
    }),
  );
  await Effect.runPromise(
    programsBeat(declaredPrograms([listed('mill'), listed('forge')])).pipe(
      Effect.provide(EngineService.layer(e)),
      Effect.provide(tokenDoorAt(root)),
      Effect.provide(StoreRoot.layer(root)),
    ),
  );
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
