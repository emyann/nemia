/**
 * The daemon's loop over the factories' files: its first look takes a factory as it stands, an edit made between two looks is recorded by
 * the next, five seconds on, and a factory removed takes its ledger with it. Stories told by what the audit log then holds.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { isOutsideEdit } from 'objects';
import { scratch } from 'test-kit/scratch';
import { steeredClock } from '../../test/steered.ts';
import { plantFactory } from '../../testing.ts';
import { StoreRoot } from '../config/root.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { keyspaceAt } from '../keyspace/keyspace.store.ts';
import { auditFile } from './audit.store.ts';
import { auditRead } from './audit.verb.ts';
import { outsideEditsNoticed, outsideEditSweep } from './outside-edit.verb.ts';

/** A store with one factory, `team`, of one step: its root, and the step's file. */
function store() {
  const root = scratch('wf-outside-edit-');
  const step = path.join(root, 'factories', 'team', 'tree', 'workflows', 'dev', 'plan.md');
  fs.mkdirSync(path.dirname(step), { recursive: true });
  fs.writeFileSync(step, 'Plan it.\n');
  plantFactory(root, 'team', JSON.stringify({ volumes: [], instruction: { store: true } }));
  return { root, step };
}

test('the loop looks as it starts, then every five seconds: an edit between two looks is recorded by the next', WAITED, async (t) => {
  const { root, step } = store();
  const clock = steeredClock();
  const loop = Effect.runFork(outsideEditSweep().pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, root)));
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
  const recorded = async () =>
    (await Effect.runPromise(Effect.provideService(auditRead({ limit: null }), StoreRoot, root))).items.filter(isOutsideEdit).length;
  await until(t, () => clock.asked.length === 1, 'the first look done', { bell: clock.bell });
  assert.equal(await recorded(), 0, 'the first look takes the files as they stand');
  fs.writeFileSync(step, 'Plan it twice.\n');
  await clock.adjust(5_000);
  await until(t, () => clock.asked.length === 2, 'the second look done', { bell: clock.bell });
  assert.equal(await recorded(), 1);
});

test('a factory with a file that cannot be read keeps no edit of the next factory from the audit log', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root reads what a mode forbids');
  const { root, step } = store();
  const sealed = path.join(root, 'factories', 'first', 'tree', 'workflows', 'dev', 'plan.md');
  fs.mkdirSync(path.dirname(sealed), { recursive: true });
  fs.writeFileSync(sealed, 'Plan it.\n');
  plantFactory(root, 'first', JSON.stringify({ volumes: [], instruction: { store: true } }));
  const looked = () => Effect.runPromise(Effect.provideService(outsideEditsNoticed({ stillAsked: 0 }), StoreRoot, root));
  await looked();
  fs.chmodSync(sealed, 0o000);
  fs.writeFileSync(step, 'Plan it twice.\n');
  assert.equal(await looked(), 1);
});

test('a factory that cannot be looked at at all stops no look at the next', async () => {
  const { root, step } = store();
  plantFactory(root, 'first', JSON.stringify({ volumes: [], instruction: { store: true } }));
  const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(Effect.provideService(program, StoreRoot, root));
  await run(outsideEditsNoticed({ stillAsked: 0 }));
  await run(
    Effect.flatMap(keyspaceAt(auditFile(root)), (ks) =>
      ks.within((tx) =>
        tx.rows.run(
          "CREATE TRIGGER refused BEFORE INSERT ON factory_ledger_files WHEN NEW.factory = 'first' BEGIN SELECT RAISE(ABORT, 'refused'); END",
          [],
        ),
      ),
    ),
  );
  fs.mkdirSync(path.join(root, 'factories', 'first', 'tree'), { recursive: true });
  fs.writeFileSync(path.join(root, 'factories', 'first', 'tree', 'RULES.md'), 'By hand.\n');
  fs.writeFileSync(step, 'Plan it twice.\n');
  assert.equal(await run(outsideEditsNoticed({ stillAsked: 0 })), 1);
});

test('the ledger of a factory removed is dropped by the next look', async () => {
  const { root } = store();
  const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(Effect.provideService(program, StoreRoot, root));
  const held = async () =>
    (await run(Effect.flatMap(keyspaceAt(auditFile(root)), (ks) => ks.rows.all('SELECT path FROM factory_ledger_files', [])))).length;
  await run(outsideEditsNoticed({ stillAsked: 0 }));
  assert.equal(await held(), 1);
  await run(Effect.flatMap(FactoryDoor, (door) => door.factories.remove(FactoryName.read('team'))));
  await run(outsideEditsNoticed({ stillAsked: 0 }));
  assert.equal(await held(), 0);
});
