/**
 * The steps frozen under a digest are read once for the process and remembered by it: the content under a digest never changes.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { frozenDir } from '../record/places.store.ts';
import { frozenStepsAt, STEPS_FILE, stepsFilesOf } from './steps.store.ts';

const HEX = 'f'.repeat(64);

test('the steps under a digest are read once, handed back as the same array, and still answered once the file is gone', () => {
  const home = scratch('wf-steps-store-');
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  const [file] = stepsFilesOf([{ name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.' }]);
  fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
  const first = frozenStepsAt(home, HEX);
  assert.equal(first.length, 1);
  fs.rmSync(path.join(dir, STEPS_FILE), { force: true });
  assert.equal(frozenStepsAt(home, HEX), first, 'the same array, with no second read');
});

test('a steps file whose keys hold the wrong types is refused, as a record that held them was', () => {
  const home = scratch('wf-steps-store-');
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  const [file] = stepsFilesOf([{ name: 'plan', kind: 'step' as const, after: 'implement', body: 'Plan it.' }]);
  fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
  assert.throws(() => frozenStepsAt(home, HEX));
});

test('a digest nothing was frozen under is refused naming the path', () => {
  const home = scratch('wf-steps-store-');
  assert.throws(() => frozenStepsAt(home, HEX), /steps\.json/);
});
