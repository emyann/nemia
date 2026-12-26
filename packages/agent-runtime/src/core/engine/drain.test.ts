/**
 * The sessions' drain on disk (`drain.ts`): put and lifted in a folder that holds it alone, since a walled job is given that folder to
 * read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scratch } from 'test-kit/scratch';
import { liftSessionDrain, putSessionDrain, sessionDrainFile, sessionDrainFolder, sessionDrainOf } from './drain.ts';

test("the sessions' drain: put, alone in its own folder; lifted, gone from it", () => {
  const root = scratch('ae-drain-');
  putSessionDrain(root, { graceMs: 5 });
  assert.equal(sessionDrainOf(sessionDrainFile(root))?.graceMs, 5);
  assert.deepEqual(fs.readdirSync(sessionDrainFolder(root)), ['drain.json']);
  liftSessionDrain(root);
  assert.deepEqual(fs.readdirSync(sessionDrainFolder(root)), []);
});
