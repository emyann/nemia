/**
 * A session is told its factory's changed rules once, wherever the pass that tells it is killed. The real `tellRules` runs over the
 * engine's stand-in and the Frozen door on a keyspace in memory, killed before each write (`exploreKills`): the kept rules, the words and
 * the run's record, the last two each led by a marker file, so a kill there leaves them undone. The recovery is the next pass, over the
 * record as it was last written and the task as the engine holds it. A planted fault shows the search finds one: a pass that cannot read
 * what was already said to the task.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { aRun } from './run-walks.ts';
import { clockAt } from './steered.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { FrozenDoor, frozenRecords } from '../src/frozen/frozen.store.ts';
import { memoryKeyspace } from '../src/keyspace/keyspace.store.ts';
import type { Run } from '../src/record/record.ts';
import type { PassRevisions } from '../src/revisions/pin.verb.ts';
import { tellingsOf, tellRules } from '../src/rules-told/rules-told.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { StepSpec } from '../src/step/step.ts';

const ROOT = scratch('wf-rules-told-kills-');
const TASK = 'r-1-build';
const STEPS = [{ name: 'build', kind: 'step', after: [], agent: { name: 'builder', factoryRules: 'Old.' } }] as unknown as StepSpec[];
const REVISIONS = {
  rules: () => Effect.succeed('New.'),
  factory: () => Effect.succeed({ name: 'acme', revisions: 'follow' }),
} as unknown as PassRevisions;

/** The world: a session at work whose factory's rules changed, and two passes over its run; `deaf` hides what the task was told. */
const world = (deaf: boolean) => () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'w-'));
  fs.mkdirSync(path.join(dir, 'marks'));
  let marks = 0;
  const mark = (what: string) => fs.writeFileSync(path.join(dir, 'marks', `${what}-${++marks}`), '');
  const board = testEngine();
  const e = engineOf(board.layer);
  Effect.runSync(e.file({ id: TASK, brief: 'Build it.', cwd: dir }));
  board.settle(TASK, 'working');
  const telling = Object.assign(Object.create(e) as typeof e, {
    say: (...given: Parameters<typeof e.say>) =>
      Effect.andThen(
        Effect.sync(() => mark('said')),
        e.say(...given),
      ),
  });
  const memory = Effect.runSync(memoryKeyspace());
  const frozen = frozenRecords(Effect.succeed(memory), dir);
  let stored: Run = { ...aRun('r-1'), factory: 'acme', steps: { build: { taskId: TASK } } };
  const pass = Effect.gen(function* () {
    const run = structuredClone(stored);
    const seen = yield* e.view(TASK);
    const view = deaf ? { ...seen, state: { ...seen.state, said: [] } } : seen;
    const reads = { steps: STEPS, views: new Map([[TASK, view]]), phaseOf: () => 'running' as const };
    const { wrote } = yield* tellRules(telling, run, reads, REVISIONS, tellingsOf());
    if (!wrote) return;
    mark('record');
    stored = run;
  }).pipe(
    Effect.provideService(StoreRoot, dir),
    Effect.provideService(FrozenDoor, frozen),
    Effect.provide(clockAt({ now: Date.parse('2100-01-01T00:00:00.000Z') })),
  );
  const passes = () => void Effect.runSync(Effect.andThen(pass, pass));
  return {
    program: passes,
    recovery: passes,
    invariant: () => {
      const told = board.said.length;
      if (told !== 1) return `told ${told} times`;
      return stored.steps.build?.rulesHeld === undefined ? 'the record does not say what the session holds' : null;
    },
  };
};

test('a session is told once, and its record says so, wherever a pass is killed', async () => {
  await exploreKills(world(false));
});

test('REFUSED: a pass that does not read what the task was told tells it twice after a kill', async () => {
  const verdict = await exploreKills(world(true)).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );
  assert.equal(verdict, 'broken');
});
