/**
 * The sessions' drain on disk (`drain.ts`): put and lifted at its own path and at its former one, which the request files of jobs at work
 * since before the move hold, so that path is spelled out here; and its own folder holding it alone, since a walled job reads that folder.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { liftSessionDrain, putSessionDrain, sessionDrainFile, sessionDrainFolder, sessionDrainOf } from './drain.ts';

/** A store of its own, and the sessions' drain's former path in it. */
const store = () => {
  const root = scratch('ae-drain-');
  return { root, former: path.join(root, 'runs', 'attached', 'sessions-drain.json') };
};

/** A drain put long ago, so a new stamp is told from it. */
const STANDING = { at: '2026-01-01T00:00:00.000Z', graceMs: 1_000 };

const plant = (file: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(STANDING));
};

describe("the sessions' drain, at its path and its former one", () => {
  test('put: the same drain at both, alone in its own folder; lifted: at neither', () => {
    const { root, former } = store();
    putSessionDrain(root, { graceMs: 5 });
    const put = sessionDrainOf(sessionDrainFile(root));
    assert.equal(put?.graceMs, 5);
    assert.deepEqual(sessionDrainOf(former), put);
    assert.deepEqual(fs.readdirSync(sessionDrainFolder(root)), ['drain.json']);
    liftSessionDrain(root);
    assert.deepEqual([fs.existsSync(sessionDrainFile(root)), fs.existsSync(former)], [false, false]);
  });

  test('put again with the same grace: neither is stamped anew', () => {
    const { root, former } = store();
    for (const file of [sessionDrainFile(root), former]) plant(file);
    putSessionDrain(root, { graceMs: STANDING.graceMs });
    assert.deepEqual([sessionDrainOf(sessionDrainFile(root)), sessionDrainOf(former)], [STANDING, STANDING]);
  });

  test('standing at the former path alone, as an older release put it: the next put stamps both, and a lift clears it', () => {
    const { root, former } = store();
    plant(former);
    putSessionDrain(root, { graceMs: STANDING.graceMs });
    const put = sessionDrainOf(sessionDrainFile(root));
    assert.equal(put?.graceMs, STANDING.graceMs);
    assert.notEqual(put.at, STANDING.at);
    assert.deepEqual(sessionDrainOf(former), put);
    fs.rmSync(sessionDrainFile(root));
    liftSessionDrain(root);
    assert.equal(fs.existsSync(former), false);
  });
});
