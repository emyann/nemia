/**
 * A run's steps as a program (`stepsOf`, `steps.verb.ts`): a frozen record's read from the frozen store at the root it is given; the folder
 * of a run that has filed nothing and froze none, read through the Workflow door the program is given, at the store's root it is given, its
 * agents found through the Agent door, and refused `UnloadedFolder` where it does not load, a defect of the read included, as a frozen
 * record whose steps do not read is; refused
 * `Invalid`, and not as a folder that does not load, where no root was given. `stepsOrNone` and `unloadedOf` read the refusal alone,
 * and `stepsOrWhy` keeps its reason, as `parentRecord` does for a run waited on.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { doorFrom, done } from '../../test/door-walks.ts';
import { aRun } from '../../test/run-walks.ts';
import { keepSteps } from '../../testing.ts';
import { anAgent } from '../../test/agent-walks.ts';
import { aStep, aWorkflow } from '../../test/workflow-walks.ts';
import { StoreRoot } from '../config/root.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { workflowDoorMemory } from '../workflows/memory.store.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { agentDoorMemory } from '../agents/agent-memory.store.ts';
import { AgentName } from '../agents/agents.model.ts';
import { WorkflowDir } from '../folder/folder.model.ts';
import { Invalid } from '../refusal/refusal.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { UnloadedFolder, unloadedFolder } from './steps.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { parentRecord, stepsOf, stepsOrNone, stepsOrWhy, unloadedOf } from './steps.verb.ts';

/** A run that has filed nothing and names no frozen steps, its folder `dir`: the one record whose steps are read from a folder. */
const unfrozen = (dir: string) => {
  const base = aRun('r-unfrozen');
  assert.ok(isRepositoryRun(base));
  const run: Run = { ...base, steps: {}, repo: path.dirname(dir), workflowDir: dir };
  return run satisfies Run;
};

/** The failure `program` ends with, or the defect it dies of; fails the test where it succeeds. */
const failureOf = <A, E>(program: Effect.Effect<A, E>) => {
  const exit = Effect.runSync(Effect.exit(program));
  assert.ok(Exit.isFailure(exit), 'the read was refused');
  return (exit.cause.reasons[0] && 'error' in exit.cause.reasons[0] ? exit.cause.reasons[0].error : exit.cause) satisfies unknown;
};

test('an unfrozen record whose folder only the Workflow door holds reads its steps from the door, in run order', () => {
  const root = scratch('wf-steps-memory-');
  const memory = workflowDoorMemory();
  const dir = WorkflowDir.read(path.join(root, 'workflows', 'dev'));
  const write = doorFrom(WorkflowDoor, memory).workflows.write(dir, aWorkflow([aStep('build', ['plan']), aStep('plan')]), undefined);
  done(Effect.provideService(write, StoreRoot, root));
  assert.equal(fs.existsSync(dir), false, 'no folder on disk');
  const steps = done(Effect.provide(Effect.provideService(stepsOf(unfrozen(dir)), StoreRoot, root), memory));
  assert.deepEqual(
    steps.map((s) => s.name),
    ['plan', 'build'],
  );
});

test('an unfrozen record on the files whose step names an agent only the Agent door holds reads with its keys resolved', () => {
  const root = scratch('wf-steps-agent-');
  const agents = agentDoorMemory();
  done(
    doorFrom(AgentDoor, agents).agents.write(
      AgentName.read('scribe'),
      anAgent('scribe', { keys: { model: 'sonnet', tools: 'Read, Write' } }),
      undefined,
      { dir: path.join(root, 'workflows', 'agents'), anywhere: true },
    ),
  );
  const dir = path.join(root, 'workflows', 'dev');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nagent: scribe\n---\nBuild it.\n');
  const steps = done(Effect.provide(Effect.provideService(stepsOf(unfrozen(dir)), StoreRoot, root), Layer.mergeAll(agents)));
  assert.deepEqual(
    steps.map((s) => [s.name, s.agent?.name, s.model, s.tools]),
    [['build', 'scribe', 'sonnet', ['Read', 'Write']]],
  );
});

test('a frozen record reads from the frozen store in run order', () => {
  const root = scratch('wf-steps-frozen-');
  const steps = [
    { name: 'review', kind: 'step' as const, after: ['implement'], body: 'read it' },
    { name: 'implement', kind: 'step' as const, after: [], body: 'do it' },
  ];
  const run: Run = { ...aRun('r-frozen'), stepsFiles: keepSteps(root, steps) };
  assert.deepEqual(
    Effect.runSync(Effect.provideService(stepsOf(run), StoreRoot, root)).map((s) => s.name),
    ['implement', 'review'],
  );
});

test('an unfrozen record read with no store root is refused Invalid, never as a folder that does not load', () => {
  const err = failureOf(stepsOf(unfrozen(path.join(scratch('wf-steps-unrooted-'), 'workflows', 'dev'))));
  assert.ok(err instanceof Invalid);
  assert.equal(unloadedFolder(err), undefined);
});

test('an unfrozen folder the read dies of is refused UnloadedFolder, naming the run and the folder', () => {
  const root = scratch('wf-steps-defect-');
  const dir = path.join(root, 'workflows', 'dev');
  fs.mkdirSync(path.join(dir, 'build.md'), { recursive: true });
  const err = failureOf(Effect.provideService(stepsOf(unfrozen(dir)), StoreRoot, root));
  assert.ok(err instanceof UnloadedFolder);
  assert.deepEqual(err.details, { kind: 'Run', name: 'r-unfrozen', causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflowDir' }] });
});

test('an unfrozen record whose folder is gone reads no steps, and is left out in the refusal’s words', () => {
  const root = scratch('wf-steps-gone-');
  const run = unfrozen(path.join(root, 'workflows', 'gone'));
  const rooted = <A, E>(program: Effect.Effect<A, E>) => Effect.runSync(Effect.provideService(program, StoreRoot, root));
  assert.deepEqual(rooted(stepsOrNone(run)), []);
  const why = rooted(unloadedOf(run));
  assert.ok(why?.includes(run.workflowDir));
});

test('stepsOrWhy: an unfrozen folder that does not load is answered with its reason, a frozen record with its steps, no root refused', () => {
  const root = scratch('wf-steps-why-');
  const run = unfrozen(path.join(root, 'workflows', 'gone'));
  const rooted = <A, E>(program: Effect.Effect<A, E>) => Effect.runSync(Effect.provideService(program, StoreRoot, root));
  const read = rooted(stepsOrWhy(run));
  assert.ok('unloaded' in read, 'the folder that does not load is answered, not refused');
  const refusal = failureOf(Effect.provideService(stepsOf(run), StoreRoot, root));
  assert.ok(refusal instanceof UnloadedFolder);
  assert.equal(read.unloaded, refusal.why, "the reason is the refusal's own");
  const frozen = { ...aRun('r-frozen'), stepsFiles: keepSteps(root, [{ name: 'only', kind: 'step' as const, after: [], body: 'do it' }]) };
  const steps = rooted(stepsOrWhy(frozen));
  assert.ok('steps' in steps);
  assert.equal(failureOf(stepsOrWhy(unfrozen(path.join(root, 'workflows', 'dev')))) instanceof Invalid, true, 'no root is no reason');
});

test('parentRecord: a run waited on whose unfrozen folder does not load says why (unread), never a run that reads as missing', () => {
  const root = scratch('wf-steps-parent-');
  const run = unfrozen(path.join(root, 'workflows', 'gone'));
  const program = Effect.gen(function* () {
    yield* (yield* RunDoor).runs.create(run);
    return yield* parentRecord(run.id);
  });
  const known = Effect.runSync(Effect.provide(Effect.provideService(program, StoreRoot, root), runDoorMemory()));
  assert.equal(known.record?.id, run.id, 'the record is read');
  const refusal = failureOf(Effect.provideService(stepsOf(run), StoreRoot, root));
  assert.ok(refusal instanceof UnloadedFolder);
  assert.equal(known.unread, refusal.why, "the reason is the refusal's own, as stepsOrWhy keeps it");
});

test('a run that has filed and names no frozen steps is refused, its folder never read, and left out as a folder that does not load is', () => {
  const root = scratch('wf-steps-filed-');
  const dir = path.join(root, 'workflows', 'dev');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\n---\nBuild it.\n');
  const run: Run = { ...aRun('r-filed'), repo: path.dirname(dir), workflowDir: dir };
  const rooted = <A, E>(program: Effect.Effect<A, E>) => Effect.runSync(Effect.provideService(program, StoreRoot, root));
  const refusal = failureOf(Effect.provideService(stepsOf(run), StoreRoot, root));
  assert.ok(refusal instanceof UnloadedFolder);
  assert.deepEqual(refusal.details, { kind: 'Run', name: 'r-filed', causes: [{ reason: 'FieldValueInvalid', field: 'spec.steps' }] });
  assert.deepEqual(rooted(stepsOrNone(run)), []);
  assert.equal(rooted(unloadedOf(run)), refusal.message);
});

test('a run whose frozen steps do not read is refused UnloadedFolder naming their digest, and left out as a folder that does not load is', () => {
  const root = scratch('wf-steps-lost-');
  const hex = 'f'.repeat(64);
  const run: Run = { ...aRun('r-lost'), stepsFiles: hex };
  const rooted = <A, E>(program: Effect.Effect<A, E>) => Effect.runSync(Effect.provideService(program, StoreRoot, root));
  const refusal = failureOf(Effect.provideService(stepsOf(run), StoreRoot, root));
  assert.ok(refusal instanceof UnloadedFolder);
  assert.deepEqual(refusal.details, { kind: 'Run', name: 'r-lost', causes: [{ reason: 'FieldValueInvalid', field: 'spec.steps' }] });
  assert.deepEqual(rooted(stepsOrNone(run)), []);
  assert.equal(rooted(unloadedOf(run)), refusal.message);
  const read = rooted(stepsOrWhy(run));
  assert.ok('unloaded' in read && read.unloaded === refusal.why);
});
