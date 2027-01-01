/** What the steps before a gate said of its files (`fileSaysOf`), as the gate's list and a kept answer hold it. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { FilesAnswer } from '../../contracts/files-answered.contract.ts';
import type { Run, StepRecord } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { fileSaysOf, filesGranted, gateAsked, gateFilesServed, landingBranches, unaskedKept } from './gate-files.ts';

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

test('a record keeps a hundred of the files only shown, and counts the rest', () => {
  const files = (count: number) => Array.from({ length: count }, (_, at) => ({ path: `${at}`, content: 'c', change: 'added' as const }));
  const past = unaskedKept(files(103));
  assert.deepEqual([past.unasked, past.unaskedMore], [files(100), 3]);
  assert.deepEqual(unaskedKept(files(100)), { unasked: files(100) });
});

test('a gate whose added paths alone changed asks something else, so a waiting step is read again', () => {
  const files = { paths: ['docs/**'], changes: ['modified' as const] };
  assert.notEqual(gateAsked({ gateFiles: { ...files, added: ['docs/**'] } }), gateAsked({ gateFiles: files }));
});

/** A run with these steps' records. */
const runOf = (steps: Run['steps']) =>
  ({
    id: 'r-1',
    workflow: '/w',
    brief: '',
    repo: '/r',
    base: 'main',
    baseRef: 'x',
    createdAt: 'now',
    isolate: true,
    steps,
  }) as unknown as Run;

test('a record read before files were only shown still serves, and shows none', () => {
  const owed = [{ path: 'a', content: 'c', change: 'modified' as const }];
  const run = runOf({ gate: { taskId: 't', gateFiles: { taskId: 't', base: 'x', head: 'y', asked: 'z', owed } } });
  const served = gateFilesServed(run, { ...step('gate'), gateFiles: { paths: ['**'], changes: ['modified'] } }, undefined);
  assert.deepEqual([served?.items.map((f) => f.path), served?.unasked, served?.declineWith], [['a'], undefined, undefined]);
});

test('the files of a gate land by its own branch or one after it, never by one beside it', () => {
  const run = runOf({ build: { taskId: 't', branch: 'b' }, aside: { taskId: 't', branch: 'a' }, land: { taskId: 't', branch: 'l' } });
  assert.deepEqual(landingBranches(STEPS, run, step('gate', 'check')), ['b', 'l']);
});
