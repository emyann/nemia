/**
 * What a tick pass asks of the folders the records' old files came from (`importsAskedOnce`, `keyspace/import.store.ts`): a factory's
 * file dropped by hand between two passes is imported by the second, and one pass stats each factory's folder at most twice, however
 * many doors open the keyspace in it. Walked over a store of its own, at `ROOT`, given as `ENV`.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { runOver } from '../../test/placed.ts';
import { type Env } from '../config/config.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { IMPORT_FRESH } from '../keyspace/import.store.ts';
import { engineOf, runWith as runEngine } from '../runtime-client.ts';
import { tickRun } from './tick.verb.ts';
import { freshWorkingSet } from './working-set.verb.ts';

const ROOT = scratch('wf-imports-pass-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '10000', WF_VERIFY_REST: undefined, WF_MAX_RUNS: undefined };
const place = testPlace();
const runWith = runOver(runEngine, () => place.layer, ENV);
const e = engineOf(testEngine().layer);
Object.assign(e, {
  tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }),
  tallied: undefined,
});
const ws = freshWorkingSet();
const pass = () => runWith(e, tickRun({ repo: ROOT, workingSet: ws, verifyRest: false }));

/** The factory `name`'s file of before, dropped by hand beside its folder. */
const dropped = (name: string) => {
  fs.mkdirSync(path.join(ROOT, 'factories', name), { recursive: true });
  const file = path.join(ROOT, 'factories', `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({ volumes: [], workflows: [], hires: {}, schedules: {}, generation: 1 }));
  return file;
};

test("a factory's file dropped by hand between two passes is imported by the second", async () => {
  await pass();
  const file = dropped('acme');
  await pass();
  assert.equal(fs.existsSync(file), false, 'the pass moved it, before any other read of the door');
  assert.ok(fs.existsSync(path.join(ROOT, 'imported', 'factories', 'acme.json')));
  const read = await runWith(
    e,
    Effect.flatMap(FactoryDoor, (door) => door.factories.read(FactoryName.read('acme'))),
  );
  assert.equal(read.name, 'acme');
});

test("a pass stats each factory's folder at most twice", async () => {
  const folders = ['acme', 'mill'].map((name) => path.join(ROOT, 'factories', name));
  dropped('acme');
  dropped('mill');
  await pass();
  const settled = new Date(Date.now() - IMPORT_FRESH * 10);
  for (const folder of [path.join(ROOT, 'factories'), ...folders]) fs.utimesSync(folder, settled, settled);
  await pass();
  const spy = vi.spyOn(fs, 'statSync');
  const counts = await pass()
    .then(() => folders.map((folder) => spy.mock.calls.filter(([at]) => String(at) === folder).length))
    .finally(() => spy.mockRestore());
  assert.ok(
    counts.every((count) => count >= 1 && count <= 2),
    `stats of each folder: ${counts.join(', ')}`,
  );
});
