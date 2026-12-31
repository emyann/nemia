/**
 * What a step's files are paired from (`filesPaired`), on the test place: a before its step said, in the closeout or at the base; its own
 * path at the base, by its size and then its bytes; its name; and what the place is asked for all of it, whatever the number of
 * pictures. The rule itself is proved by `contracts/file-before.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest } from '../../test/placed.ts';
import type { NamedFile } from '../closeout/index.ts';
import type { PlaceOutcome, PlaceRequests } from '../place/place.ts';
import { unreadNow, type Place } from '../place/place.store.ts';
import type { Run } from '../record/record.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { filesNamed } from '../step-files/step-files.ts';
import type { ProductNamed } from '../store-files/products.store.ts';
import { filesPaired } from './file-before.store.ts';

const ROOT = scratch('wf-file-before-');
const stand = eachTest(testPlace);

/** A run on a repository whose base holds `base`, its step `build` with `collected` in its files directory. */
function aRun(base: Record<string, string>, collected: Record<string, string>) {
  const repo = scratch('wf-file-before-repo-');
  const baseRef = stand().world.repository(repo, base);
  const run = { id: path.basename(repo), repo, baseRef, branch: 'main', steps: { build: {} } } as unknown as Run;
  const dir = artifactsDir(ROOT, run, 'build');
  for (const [name, text] of Object.entries(collected)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return { run, dir };
}

/** The place of the test, noting each `read` it is asked, answered by `own` where one is given. */
function noted(own?: () => PlaceOutcome<'read'>) {
  const reads: PlaceRequests['read'][] = [];
  const { place } = stand();
  const noting: Place = {
    ...place,
    ask: (verb, request, options) => {
      if (verb !== 'read') return place.ask(verb, request, options);
      reads.push(request as PlaceRequests['read']);
      return own ? Effect.succeed(own() as PlaceOutcome<typeof verb>) : place.ask(verb, request, options);
    },
  };
  return { place: noting, reads };
}

/** The rows of the files the step `build` of `run` left, none of them compared yet. */
const rowsOf = (run: Run) => {
  const dir = artifactsDir(ROOT, run, 'build');
  const files = fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => fs.statSync(path.join(dir, file)).isFile());
  return new Map(
    files.map((file) => {
      const st = fs.statSync(path.join(dir, file));
      return [file, { path: file, state: 'kept', size: st.size, writtenMs: Math.trunc(st.mtimeMs), compared: null } satisfies ProductNamed];
    }),
  ) satisfies ReadonlyMap<string, ProductNamed>;
};

/** The files each of `closeouts` named, paired, as each file's before and the file it is the before of, by its path. */
const paired = async (run: Run, closeouts: readonly NamedFile[][], place: Place = stand().place) => {
  const lists = closeouts.map((artifacts) => filesNamed(artifactsDir(ROOT, run, 'build'), { artifacts }, null));
  const { paired: read } = await Effect.runPromise(filesPaired(ROOT, place, run, 'build', lists, rowsOf(run)));
  return read.map((files) => files.map(({ path: file, before, beforeOf }) => [file, before ?? null, beforeOf ?? null]));
};

/** A before at the base of `run`, as it is served. */
const atBase = (run: Run, file: string) => ({
  path: file,
  from: 'base',
  url: `/api/runs/${run.id}/base/files/${encodeURIComponent(file)}`,
});
/** A before the closeout named, as it is served. */
const inCloseout = (run: Run, file: string) => ({
  path: file,
  from: 'closeout',
  url: `/api/runs/${run.id}/steps/build/files/${encodeURIComponent(file)}`,
});

describe('a before its step said', () => {
  test('is another file the closeout named, by either way a file is named, and that file says whose before it is', async () => {
    const { run, dir } = aRun({}, { 'new.png': 'new', 'e2e/old.png': 'old' });
    assert.deepEqual(await paired(run, [[{ path: 'new.png', before: path.join(dir, 'e2e/old.png') }, { path: 'e2e/old.png' }]]), [
      [
        ['new.png', inCloseout(run, 'e2e/old.png'), null],
        ['e2e/old.png', null, 'new.png'],
      ],
    ]);
  });
  test('is a path of the repository at the base, its own path among them, for a file of the files directory too', async () => {
    const { run, dir } = aRun({ 'docs/was.png': 'was', 'own.png': 'was' }, { 'shot.png': 'now', 'own.png': 'now' });
    const files = [
      { path: path.join(dir, 'shot.png'), before: './docs/was.png' },
      { path: 'own.png', before: 'own.png' },
    ];
    assert.deepEqual(await paired(run, [files]), [
      [
        [path.join(dir, 'shot.png'), atBase(run, 'docs/was.png'), null],
        ['own.png', atBase(run, 'own.png'), null],
      ],
    ]);
  });
  test('that cannot be read stays the path it wrote, and nothing is guessed in its place', async () => {
    const { run } = aRun({ 'x-after.png': 'was', 'notes.md': 'n' }, { 'x-after.png': 'now', 'x-before.png': 'b' });
    for (const before of ['gone.png', 'notes.md', '/etc/hosts', '../out.png'])
      assert.deepEqual(
        await paired(run, [[{ path: 'x-after.png', before }, { path: 'x-before.png' }]]),
        [
          [
            ['x-after.png', { path: before }, null],
            ['x-before.png', null, null],
          ],
        ],
        before,
      );
  });
  test('comes before a guess for the same file, wherever the closeout names it', async () => {
    const { run } = aRun({}, { 'x-after.png': 'a', 'x-before.png': 'b', 'y.png': 'y' });
    const files = [{ path: 'x-after.png' }, { path: 'x-before.png' }, { path: 'y.png', before: 'x-before.png' }];
    assert.deepEqual(await paired(run, [files]), [
      [
        ['x-after.png', null, null],
        ['x-before.png', null, 'y.png'],
        ['y.png', inCloseout(run, 'x-before.png'), null],
      ],
    ]);
  });
});

describe('a picture its step said nothing of', () => {
  test('has its own path at the base where the bytes differ, of another size or the same, and none where they do not', async () => {
    const base = { 'longer.png': 'was', 'same-size.png': 'was', 'same.png': 'was', 'note.md': 'was' };
    const { run } = aRun(base, {
      'longer.png': 'longer now',
      'same-size.png': 'now',
      'same.png': 'was',
      'note.md': 'now',
      'added.png': 'a',
    });
    const names = ['longer.png', 'same-size.png', 'same.png', 'note.md', 'added.png'];
    assert.deepEqual(await paired(run, [names.map((name) => ({ path: name }))]), [
      [
        ['longer.png', atBase(run, 'longer.png'), null],
        ['same-size.png', atBase(run, 'same-size.png'), null],
        ['same.png', null, null],
        ['note.md', null, null],
        ['added.png', null, null],
      ],
    ]);
  });
  test('has x-before beside x-after, and is a file alone in the files directory whatever the base holds at that name', async () => {
    const { run, dir } = aRun({ 'lone.png': 'was' }, { 'x-after.png': 'a', 'x-before.png': 'b', 'lone.png': 'now' });
    const files = ['x-after.png', 'x-before.png', 'lone.png'].map((name) => ({ path: path.join(dir, name) }));
    assert.deepEqual(await paired(run, [files]), [
      [
        [path.join(dir, 'x-after.png'), inCloseout(run, 'x-before.png'), null],
        [path.join(dir, 'x-before.png'), null, 'x-after.png'],
        [path.join(dir, 'lone.png'), null, null],
      ],
    ]);
  });
  test('named twice carries its pair on its first entry', async () => {
    const { run } = aRun({ 'a.png': 'was' }, { 'a.png': 'now' });
    assert.deepEqual(await paired(run, [[{ path: 'a.png' }, { path: './a.png' }]]), [
      [
        ['a.png', atBase(run, 'a.png'), null],
        ['./a.png', null, null],
      ],
    ]);
  });
  test('is alone where the place is not heard or refuses, and its name still pairs it', async () => {
    const { run } = aRun({ 'x-after.png': 'was', 'a.png': 'was' }, { 'x-after.png': 'now', 'x-before.png': 'b', 'a.png': 'now' });
    const files = ['x-after.png', 'x-before.png', 'a.png'].map((name) => ({ path: name }));
    for (const own of [() => unreadNow('read', 'it was stopped'), () => ({ refused: 'gone' })])
      assert.deepEqual(await paired(run, [files], noted(own).place), [
        [
          ['x-after.png', inCloseout(run, 'x-before.png'), null],
          ['x-before.png', null, 'x-after.png'],
          ['a.png', null, null],
        ],
      ]);
  });
});

describe('what the place is asked', () => {
  const names = Array.from({ length: 50 }, (_, i) => `shots/${i}.png`);
  const all = (text: string) => Object.fromEntries(names.map((name) => [name, text]));
  test('fifty pictures over two tries are two asks: every size at once, then the bytes of those of the same size', async () => {
    const { run } = aRun(all('was'), { ...all('now'), 'shots/0.png': 'longer now' });
    const { place, reads } = noted();
    const files = names.map((name) => ({ path: name }));
    const [first, second] = await paired(run, [files, files], place);
    assert.deepEqual(second, first);
    assert.equal(first?.filter(([, before]) => before !== null).length, 50);
    assert.deepEqual(
      reads.map(({ paths, most }) => [paths.length, most === null]),
      [
        [50, true],
        [49, false],
      ],
    );
  });
  test('no bytes of a picture compared at that commit before, and its bytes again where the base moved', async () => {
    const { run, dir } = aRun({ 'a.png': 'was', 'b.png': 'was' }, { 'a.png': 'now', 'b.png': 'was' });
    const { place, reads } = noted();
    const lists = [filesNamed(dir, { artifacts: [{ path: 'a.png' }, { path: 'b.png' }] }, null)];
    const first = await Effect.runPromise(filesPaired(ROOT, place, run, 'build', lists, rowsOf(run)));
    assert.deepEqual(
      first.compared.map((row) => [row.path, row.compared]),
      [
        ['a.png', { base: run.baseRef, at: 'differs' }],
        ['b.png', { base: run.baseRef, at: 'same' }],
      ],
    );
    const known = new Map(first.compared.map((row) => [row.path, row]));
    const again = await Effect.runPromise(filesPaired(ROOT, place, run, 'build', lists, known));
    assert.deepEqual(again, { paired: first.paired, compared: [] });
    assert.deepEqual(
      reads.map(({ most }) => most === null),
      [true, false, true],
    );
    const moved = new Map([...known].map(([file, row]) => [file, { ...row, compared: { base: 'another', at: 'same' as const } }]));
    assert.deepEqual((await Effect.runPromise(filesPaired(ROOT, place, run, 'build', lists, moved))).paired, first.paired);
  });
  test('nothing for a run in folders, a closeout with no picture, or pictures the run does not have', async () => {
    const { run } = aRun({ 'a.png': 'was', 'a.md': 'was' }, { 'a.png': 'now', 'a.md': 'now' });
    const { place, reads } = noted();
    await paired({ ...run, place: { kind: 'folder' } } as unknown as Run, [[{ path: 'a.png' }]], place);
    await paired(run, [[{ path: 'a.md' }, { path: 'gone.png' }], []], place);
    assert.deepEqual(reads, []);
  });
});
