/**
 * The files of a run's step as the rows of the tree in the viewer's sheet (src/lib/runFiles.ts). How each file opens is proved by
 * `contracts/run-file.contract.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { StepArtifact } from 'ui/facts/closeoutParts';
import type { FileFacts } from 'ui/facts/filesShown';
import { runFileRows } from '../src/lib/runFiles.ts';

const served = (rel: string, size = 1) =>
  ({
    path: `/wf/a/${rel}`,
    relativePath: rel,
    state: 'kept',
    name: rel,
    url: `/f/${rel}`,
    kind: 'text',
    size,
  }) satisfies StepArtifact;

/** The rows as their depth, their name and their word. */
const shape = (files: readonly FileFacts[]) => runFileRows(files).map(({ depth, name, word }) => [depth, name, word]);

test('runFileRows: each file under the folders its path names, each folder once, where its first file came, with its count', () => {
  const rows: Array<[string, StepArtifact[], ReturnType<typeof shape>]> = [
    ['none', [], []],
    ['a file at the top is a row of the top, its size its word', [served('stories.json', 2048)], [[0, 'stories.json', '2.0 KB']]],
    [
      'files of one folder share it, wherever they come',
      [served('e2e/a.png'), served('RESPONSE.md'), served('e2e/b.png')],
      [
        [0, 'e2e', '2'],
        [1, 'a.png', '1 B'],
        [1, 'b.png', '1 B'],
        [0, 'RESPONSE.md', '1 B'],
      ],
    ],
    [
      'a folder counts the files at every depth beneath it',
      [served('e2e/pages/deep/x.png'), served('e2e/y.png')],
      [
        [0, 'e2e', '2'],
        [1, 'pages', '1'],
        [2, 'deep', '1'],
        [3, 'x.png', '1 B'],
        [1, 'y.png', '1 B'],
      ],
    ],
    ['a path outside the step is one row at the top, by its path', [{ path: '/tmp/RESPONSE.md' }], [[0, '/tmp/RESPONSE.md', 'not served']]],
  ];
  for (const [why, files, want] of rows) assert.deepEqual(shape(files), want, why);
});

/** A picture listed with no size, as a gate lists it. */
const sizeless = (rel: string, mark?: 'New' | 'Removed') => ({
  ...served(rel),
  kind: 'image' as const,
  size: undefined,
  ...(mark ? { mark } : {}),
});

test('runFileRows: a file listed with no size says how it changed, or nothing', () => {
  assert.deepEqual(shape([sizeless('a.png'), sizeless('b.png', 'Removed')]), [
    [0, 'a.png', null],
    [0, 'b.png', 'Removed'],
  ]);
});

test('runFileRows: a folder and a file of one name are two rows, and a file is known by its path', () => {
  assert.deepEqual(
    runFileRows([served('notes'), served('notes/a.md')]).map(({ id }) => id),
    ['notes', 'notes/', 'notes/a.md'],
  );
});

test('runFileRows: a folder, a file gone and one not served open nothing, a gone one saying which it is; a file served opens', () => {
  const files: StepArtifact[] = [
    served('e2e/a.png'),
    { path: 'old.png', relativePath: 'old.png', state: 'removed', name: 'old.png', kind: 'image', size: 2048 },
    { path: 'run.log', relativePath: 'run.log', state: 'lost', name: 'run.log', kind: 'text', size: null },
    { path: 'RESPONSE.md' },
  ];
  assert.deepEqual(
    runFileRows(files)
      .filter(({ opens }) => opens !== false)
      .map(({ id }) => id),
    ['e2e/a.png'],
  );
  assert.deepEqual(
    runFileRows(files)
      .slice(2)
      .map(({ word }) => word),
    ['Removed · 2.0 KB', 'Lost', 'not served'],
  );
});

test('runFileRows: a folder is counted only where every file was read', () => {
  const wordOf = (whole: boolean) => runFileRows([served('e2e/a.png')], whole)[0]?.word;
  assert.deepEqual([wordOf(true), wordOf(false)], ['1', null]);
});
