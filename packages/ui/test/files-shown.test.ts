/**
 * What a step's files are handed to the look's frame as (`src/facts/filesShown.ts`), past what `contracts/files-shown.contract.ts` proves
 * of one file: their order, which one an address names, a pair's name and the line that counts them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { filesHandedOf } from 'objects';
import type { StepArtifact } from '../src/facts/closeoutParts.ts';
import { owedFiles, type OwedFile } from '../src/facts/gateOwed.ts';
import { previewOf, thumbnailOf } from '../src/facts/servedPicture.ts';
import { countsSaid, fileNamed, filesShown, pairNameOf } from '../src/facts/filesShown.ts';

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

test('a gate that places the files where a frame shows one judges each as the panel does', () => {
  for (const file of FILES) assert.equal(filesHandedOf([file]).framed, filesShown([file], 'panel').framed.length > 0, file.path);
});

test('a pair is handed both its pictures, its shared name and the sentence of its after', () => {
  assert.deepEqual(filesShown(pair('e2e/rest'), 'panel').framed, [
    {
      id: 'e2e/rest-after.png',
      name: 'e2e/rest',
      says: 'What e2e/rest shows.',
      size: 10,
      kind: 'pair',
      before: '/api/e2e/rest-before.png',
      after: '/api/e2e/rest-after.png',
      thumb: '/api/e2e/rest-after.png',
      full: { before: '/api/e2e/rest-before.png', after: '/api/e2e/rest-after.png' },
    },
  ]);
});

test("a plate reads the thumbnail of a picture, and of a pair's after, where the api makes one", () => {
  const file = '/api/runs/r-1/steps/shoot/files/a%2Fb.png';
  const gate = '/api/runs/r-1/steps/shoot/gate/files/a%2Fb.png?at=';
  const base = '/api/runs/r-1/base/files/b.png';
  const listed = '/api/namespaces/mill/products/r-1.7.0123456789abcdef/content';
  const rows: Array<[string, string]> = [
    [file, `${file}?as=thumbnail`],
    [`${gate}b2c3`, `${gate}b2c3&as=thumbnail`],
    [base, `${base}?as=thumbnail`],
    [listed, `${listed}?as=thumbnail`],
    ['/api/namespaces/mill/files/file_1/content', '/api/namespaces/mill/files/file_1/content'],
    ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
  ];
  for (const [url, thumb] of rows) assert.equal(thumbnailOf(url), thumb);
  const [pairShown] = filesShown(owedFiles([owed('b.png', 'image', { before: `${gate}a1b2`, after: `${gate}b2c3` })]), 'viewer').framed;
  assert.equal(pairShown?.kind === 'pair' && pairShown.thumb, `${gate}b2c3&as=thumbnail`);
});

test('a frame reads the preview of a picture and links its original, and each of a pair asks to be made beside the other', () => {
  const file = '/api/runs/r-1/steps/shoot/files/a%2Fb.png';
  const base = '/api/runs/r-1/base/files/a%2Fb.png';
  assert.equal(previewOf(file), `${file}?as=preview`);
  assert.equal(previewOf('data:image/png;base64,AAAA', file), 'data:image/png;base64,AAAA');
  assert.equal(previewOf(file, '/api/files/b.png'), `${file}?as=preview`, 'an address the api reads no picture at is not sent');
  const after = served('a/b.png', 'image', { url: file, before: { path: 'a/b.png', from: 'base', url: base } });
  const [pairShown, alone] = filesShown([after, served('c.png', 'image', { url: file })], 'panel').framed;
  assert.deepEqual(pairShown?.kind === 'pair' && [pairShown.before, pairShown.after, pairShown.full], [
    `${base}?as=preview&beside=${encodeURIComponent(file)}`,
    `${file}?as=preview&beside=${encodeURIComponent(base)}`,
    { before: base, after: file },
  ]);
  assert.deepEqual(alone?.kind === 'picture' && [alone.src, alone.full], [`${file}?as=preview`, file]);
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
    owed('new.png', 'image', { change: 'added', before: null, says: 'A calmer page.' }),
    owed('ink.yaml', 'text'),
    owed('face.woff2', 'other'),
  ];
  const { framed, chips } = filesShown(owedFiles(items), 'viewer');
  const drawn = framed.map((file) => [
    file.id,
    file.kind,
    file.mark,
    file.says,
    file.kind === 'pair' ? [file.before, file.after] : file.src,
  ]);
  assert.deepEqual(drawn, [
    ['home.png', 'pair', undefined, null, ['/b/home.png', '/a/home.png']],
    ['old.png', 'picture', 'Removed', null, '/b/old.png'],
    ['new.png', 'picture', 'New', 'A calmer page.', '/a/new.png'],
    ['ink.yaml', 'text', undefined, null, '/a/ink.yaml'],
  ]);
  assert.ok(!framed.some((file) => 'size' in file), 'a gate lists no size, so none is said');
  assert.deepEqual(
    chips.map((chip) => chip.name),
    ['face.woff2'],
  );
});
