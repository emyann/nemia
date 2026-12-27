/**
 * What a step's files are handed to the look's frame as (`lib/filesShown.ts`), past what `contracts/files-shown.contract.ts` proves of
 * one file: their order, which one an address names, a pair's name and the line that counts them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { StepArtifact } from '../src/lib/api/tries.ts';
import { owedFiles, type OwedFile } from '../src/lib/gateOwed.ts';
import { thumbnailOf } from '../src/lib/thumbnail.ts';
import { countsSaid, fileNamed, filesShown, pairNameOf } from '../src/lib/filesShown.ts';

/** A file of the step's folder, served; `more` is what its closeout said of it. */
const served = (name: string, kind: 'image' | 'text' | 'other', more: object = {}) =>
  ({ path: `/s/${name}`, relativePath: name, name, url: `/api/${name}`, kind, size: 10, ...more }) as StepArtifact;

/** An after and its before, both named by the closeout, as the api lays the pair. */
const pair = (stem: string) => [
  served(`${stem}-before.png`, 'image', { beforeOf: `${stem}-after.png` }),
  served(`${stem}-after.png`, 'image', {
    says: `What ${stem} shows.`,
    before: { path: `${stem}-before.png`, from: 'closeout', url: `/api/${stem}-before.png` },
  }),
];

const FILES: StepArtifact[] = [
  served('data.json', 'text'),
  served('notes.md', 'text'),
  ...pair('rest'),
  served('trace.zip', 'other'),
  served('one.png', 'image'),
  served('run.log', 'text'),
  { path: 'RESPONSE.md' },
];

const ids = (files: readonly { id: string }[]) => files.map((file) => file.id);

test('pictures come before texts, a pair once at its after, and JSON is a chip in the panel and the last text in the viewer', () => {
  const panel = filesShown(FILES, 'panel');
  assert.deepEqual(ids(panel.framed), ['rest-after.png', 'one.png', 'notes.md', 'run.log']);
  assert.deepEqual(
    panel.chips.map((file) => file.name),
    ['data.json', 'trace.zip'],
  );
  assert.deepEqual(panel.lines, [{ path: 'RESPONSE.md' }]);
  assert.deepEqual(ids(filesShown(FILES, 'viewer').framed), ['rest-after.png', 'one.png', 'notes.md', 'run.log', 'data.json']);
});

test('a pair is handed both its pictures, its shared name and the sentence of its after', () => {
  assert.deepEqual(filesShown(pair('e2e/rest'), 'panel').framed, [
    {
      id: 'e2e/rest-after.png',
      name: 'e2e/rest',
      says: 'What e2e/rest shows.',
      kind: 'pair',
      before: '/api/e2e/rest-before.png',
      after: '/api/e2e/rest-after.png',
      thumb: '/api/e2e/rest-after.png',
    },
  ]);
});

test("a plate reads the thumbnail of a picture, and of a pair's after, where the api makes one", () => {
  const file = '/api/runs/r-1/steps/shoot/files/a%2Fb.png';
  const gate = '/api/runs/r-1/steps/shoot/gate/files/a%2Fb.png?at=';
  const rows: Array<[string, string]> = [
    [file, `${file}?as=thumbnail`],
    [`${file}?from=folder`, `${file}?from=folder&as=thumbnail`],
    [`${gate}b2c3`, `${gate}b2c3&as=thumbnail`],
    ['/api/runs/r-1/base/files/b.png', '/api/runs/r-1/base/files/b.png'],
    ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
  ];
  for (const [url, thumb] of rows) assert.equal(thumbnailOf(url), thumb);
  const [pairShown] = filesShown(owedFiles([owed('b.png', 'image', { before: `${gate}a1b2`, after: `${gate}b2c3` })]), 'viewer').framed;
  assert.equal(pairShown?.kind === 'pair' && pairShown.thumb, `${gate}b2c3&as=thumbnail`);
});

test('a before the api does not serve makes no pair, and one whose after is not among the files is shown alone', () => {
  const unread = served('x-after.png', 'image', { before: { path: 'x-before.png' } });
  assert.equal(filesShown([unread], 'panel').framed[0]?.kind, 'picture');
  assert.deepEqual(ids(filesShown(pair('x').slice(0, 1), 'panel').framed), ['x-before.png']);
});

test('an address names a file by its path, a pair by either of its two, and nothing outside every folder', () => {
  const keyOf = (path: string) => fileNamed(FILES, path)?.relativePath;
  assert.equal(keyOf('notes.md'), 'notes.md');
  assert.equal(keyOf('rest-after.png'), 'rest-after.png');
  assert.equal(keyOf('rest-before.png'), 'rest-after.png');
  assert.equal(fileNamed(FILES, 'RESPONSE.md'), undefined);
  assert.equal(fileNamed(FILES, 'gone.png'), undefined);
});

test('a pair is called by what its two names share, else by its after', () => {
  const rows: Array<[string, string, string]> = [
    ['x-after.png', 'x-before.png', 'x'],
    ['e2e/x-after.png', 'e2e/x-before.webp', 'e2e/x'],
    ['x-after.png', 'e2e/x-before.png', 'x-after.png'],
    ['x-after.png', 'y-before.png', 'x-after.png'],
    ['x.png', 'x.png', 'x.png'],
    ['-after.png', '-before.png', '-after.png'],
    ['e2e/-after.png', 'e2e/-before.png', 'e2e/-after.png'],
  ];
  for (const [after, before, name] of rows) assert.equal(pairNameOf(after, before), name);
});

test('the line counts changes, pictures and texts, and says nothing of one file alone', () => {
  const said = (files: readonly StepArtifact[]) => countsSaid(filesShown(files, 'panel').framed);
  assert.equal(said(['a', 'b', 'c', 'd'].flatMap(pair)), '4 changes · 8 pictures');
  assert.equal(said([served('a.png', 'image'), served('b.png', 'image'), served('c.png', 'image')]), '3 pictures');
  assert.equal(said(FILES), '1 change · 3 pictures · 2 texts');
  assert.equal(said([served('a.md', 'text'), served('b.png', 'image')]), '1 picture · 1 text');
  assert.equal(said(pair('a')), null);
  assert.equal(said([]), null);
});

/** A file a gate asks a yes for, served at the addresses `more` gives. */
const owed = (path: string, kind: OwedFile['kind'], more: Partial<OwedFile> = {}) =>
  ({
    path,
    change: 'modified',
    content: `at-${path}`,
    kind,
    before: `/b/${path}`,
    after: `/a/${path}`,
    accepted: false,
    ...more,
  }) satisfies OwedFile;

test("a gate's modified picture is a pair, a removed one the picture that goes, an added one as it is, and an unknown kind a chip", () => {
  const items = [
    owed('home.png', 'image'),
    owed('old.png', 'image', { change: 'removed', after: null }),
    owed('new.png', 'image', { change: 'added', before: null }),
    owed('ink.yaml', 'text'),
    owed('face.woff2', 'other'),
  ];
  const { framed, chips } = filesShown(owedFiles(items), 'viewer');
  const drawn = framed.map((file) => [file.id, file.kind, file.says, file.kind === 'pair' ? [file.before, file.after] : file.src]);
  assert.deepEqual(drawn, [
    ['home.png', 'pair', null, ['/b/home.png', '/a/home.png']],
    ['old.png', 'picture', 'Removed', '/b/old.png'],
    ['new.png', 'picture', 'Added', '/a/new.png'],
    ['ink.yaml', 'text', null, '/a/ink.yaml'],
  ]);
  assert.deepEqual(
    chips.map((chip) => chip.name),
    ['face.woff2'],
  );
});
