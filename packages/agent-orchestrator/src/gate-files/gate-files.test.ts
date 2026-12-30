/** What the steps before a gate said of its files (`fileSaysOf`), as the gate's list and a kept answer hold it. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { FilesAnswer } from '../../contracts/files-answered.contract.ts';
import type { StepRecord } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { fileSaysOf, filesGranted } from './gate-files.ts';

const step = (name: string, ...after: string[]) => ({ name, kind: 'step', after, body: 'x' }) satisfies StepSpec;
const STEPS: StepSpec[] = [step('build'), step('aside'), step('check', 'build'), step('gate', 'check'), step('land', 'gate')];

/** Closeouts by step, each the sentence it says of each path. */
const saying = (said: Readonly<Record<string, Readonly<Record<string, string | null>>>>) => (name: string) => {
  const files = said[name];
  if (files === undefined) return undefined;
  const artifacts = Object.entries(files).map(([path, says]) => ({ path, ...(says === null ? {} : { says }) }));
  return { outcome: 'done' as const, summary: 's', artifacts };
};

describe('fileSaysOf: the sentence of each file, from the gated step and those before it', () => {
  test('the last step that says something wins, and one that names the file with no sentence takes none away', () => {
    const says = fileSaysOf(STEPS, 'gate', saying({ build: { a: 'first', b: 'only' }, check: { a: 'last', b: null }, gate: { c: 'own' } }));
    assert.deepEqual(Object.fromEntries(says), { a: 'last', b: 'only', c: 'own' });
  });
  test('a step after the gate, one beside it and a closeout that does not read say nothing', () => {
    const read = saying({ land: { a: 'late' }, aside: { a: 'aside' } });
    const says = fileSaysOf(STEPS, 'gate', (name) => (name === 'build' ? { error: 'no closeout' } : read(name)));
    assert.equal(says.size, 0);
  });
});

test('an approval keeps the sentence of each file it accepts, and none for a file nothing was said of', () => {
  const owed = ['a', 'b'].map((path) => ({ path, content: path, change: 'modified' as const }));
  const record: StepRecord = { taskId: 't', gateFiles: { taskId: 't', base: 'x', head: 'y', asked: 'z', owed } };
  const granted: { filesAnswer?: FilesAnswer } = filesGranted(record, owed, {
    try: 1,
    at: 'now',
    says: new Map([['a', 'A calmer page.']]),
  });
  assert.deepEqual(
    granted.filesAnswer?.files.map((f) => [f.path, f.says]),
    [
      ['a', 'A calmer page.'],
      ['b', undefined],
    ],
  );
});
