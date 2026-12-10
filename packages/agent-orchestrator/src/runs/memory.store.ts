/**
 * The Run door's memory stand-in: a fresh layer of `RunDoor` per call, its runs held in a keyspace of its own in memory (`:memory:`),
 * opened when a method first runs and kept, a run's files and the pause read under the root it is given, and built by `runRecords` as the
 * rooted door is, so the walks (`test/run-walks.ts`) hold one code. A test's alone: no file of `src` imports it (`test/boundary.test.ts`,
 * `STAND_INS`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { keyspaceAt, type Keyspace } from '../keyspace/keyspace.store.ts';
import { runRecords } from './records.store.ts';
import { RunDoor, runDoorChecked } from './runs.store.ts';

/**
 * A fresh Run door over a keyspace in memory: no run made.
 * @param home The root a run's files directory and the store's pause are read under; a folder of its own, made now, where none is given.
 */
export function runDoorMemory(home: string = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-run-door-'))) {
  let held: Keyspace | undefined;
  const open = Effect.suspend(() =>
    held === undefined
      ? Effect.map(keyspaceAt(':memory:'), (keyspace) => {
          held ??= keyspace;
          return held;
        })
      : Effect.succeed(held),
  );
  return Layer.succeed(RunDoor)(runDoorChecked(runRecords(home, open, open)));
}
