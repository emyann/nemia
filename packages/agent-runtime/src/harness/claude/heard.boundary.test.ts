/**
 * What a job heard of the plan, copied by a look of its runner from the run's own folder to the store's one file (`heardCopied`,
 * `withHeardFiles` in `code.ts`): the wiring alone, over files planted as a worker and a job's process leave them. Which reading takes
 * the kept one's place is proved (`contracts/heard-taken.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { claudeCodeOps } from './code.ts';
import { claudeHeardFile, readHeard } from './heard.ts';

/** A reading of `usedPercentage` received at `at`, as a heard file holds it. */
const reading = (at: string, usedPercentage: number) => ({
  at,
  limits: [{ key: 'seven_day', usedPercentage, resetsAt: null, status: 'allowed' as const }],
});

const KEPT = reading('2026-11-12T09:00:00.000Z', 40);
const NEWER = reading('2026-11-12T09:01:00.000Z', 41);

/** A store that keeps `KEPT` and the run files of two jobs, each with a folder of its own; `heard` is a job's heard file. */
const planted = () => {
  const root = scratch('ae-heard-look-');
  const runs = path.join(root, 'runs', 'claude');
  const names = ['ae/h1/1', 'ae/h2/1'];
  const at = new Date().toISOString();
  for (const name of names) {
    const base = path.join(runs, name.replaceAll('/', '_'));
    fs.mkdirSync(`${base}.own`, { recursive: true });
    fs.writeFileSync(
      `${base}.json`,
      JSON.stringify({ name, state: 'working', pid: 999_999, logFile: '/dev/null', heartbeatAt: at, startedAt: at }),
    );
  }
  fs.mkdirSync(path.dirname(claudeHeardFile(root)));
  fs.writeFileSync(claudeHeardFile(root), JSON.stringify(KEPT));
  const look = claudeCodeOps({ root }).observeFor;
  assert.ok(look !== undefined);
  return {
    root,
    heard: (n: 1 | 2) => path.join(runs, `ae_h${n}_1.own`, 'heard'),
    looked: async () => {
      const { seen } = await Effect.runPromise(look(names.map((name) => ({ name }))));
      assert.deepEqual([...seen.keys()], names);
      return readHeard(claudeHeardFile(root));
    },
  };
};

test('a look copies the newest of what its jobs heard to the store', async () => {
  const { heard, looked } = planted();
  fs.writeFileSync(heard(1), JSON.stringify(NEWER));
  fs.writeFileSync(heard(2), JSON.stringify(KEPT));
  assert.deepEqual(await looked(), NEWER);
});

describe('REFUSED: what is no reading of the job leaves the store’s as it was', () => {
  const rows: Record<string, (at: string, root: string) => void> = {
    'a link, to a newer reading': (at, root) => {
      fs.writeFileSync(path.join(root, 'elsewhere'), JSON.stringify(NEWER));
      fs.symlinkSync(path.join(root, 'elsewhere'), at);
    },
    'a FIFO': (at) => void assert.equal(spawnSync('mkfifo', [at]).status, 0),
    'a file that does not decode': (at) => fs.writeFileSync(at, JSON.stringify({ ...NEWER, limits: 'none' })),
    'a link in place of the job’s own folder': (at, root) => {
      const elsewhere = path.join(root, 'folder');
      fs.mkdirSync(elsewhere);
      fs.writeFileSync(path.join(elsewhere, 'heard'), JSON.stringify(NEWER));
      fs.rmdirSync(path.dirname(at));
      fs.symlinkSync(elsewhere, path.dirname(at));
    },
  };
  test.each(Object.entries(rows))('%s', async (_what, plant) => {
    const { root, heard, looked } = planted();
    plant(heard(1), root);
    assert.deepEqual(await looked(), KEPT);
  });
});
