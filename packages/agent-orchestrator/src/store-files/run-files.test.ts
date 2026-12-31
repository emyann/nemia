import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { cardTexts, cloneCacheMade, handedFolders, inputsCopied, runsReal, worktreesReal, worktreesStand } from './run-files.store.ts';

const ROOT = scratch('wf-run-files-');
const RUN = { id: 'r-1' };

/** A store's root of its own, with a file a person gives beside it. */
const seeded = () => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  const given = path.join(home, 'given.md');
  fs.writeFileSync(given, 'given');
  return { home, given, at: (rel: string) => path.join(home, 'runs', RUN.id, rel) };
};

test('the files and cards given to a run are copied into its inputs, and neither is written over one that is there', () => {
  const { home, given, at } = seeded();
  assert.deepEqual(cardTexts(home, RUN), []);
  inputsCopied(home, RUN, [{ name: 'a.md', source: given }], new Map([['card', 'The card.']]));
  assert.equal(fs.readFileSync(at('inputs/a.md'), 'utf8'), 'given');
  assert.deepEqual(cardTexts(home, RUN), ['The card.']);

  fs.writeFileSync(given, 'another');
  assert.throws(() => inputsCopied(home, RUN, [{ name: 'a.md', source: given }], new Map()), { code: 'EEXIST' });
  assert.equal(fs.readFileSync(at('inputs/a.md'), 'utf8'), 'given');

  const card = seeded();
  fs.mkdirSync(card.at('inputs'), { recursive: true });
  const twice = new Map([['card', 'The card.']]);
  inputsCopied(card.home, RUN, [], twice);
  assert.throws(() => inputsCopied(card.home, RUN, [], twice), { code: 'EEXIST' });
});

test('a run handed to another names the folders of its files that are there, with their steps and the files given it', () => {
  const { home, given, at } = seeded();
  assert.deepEqual(handedFolders(home, RUN.id), {});
  inputsCopied(home, RUN, [{ name: 'b.md', source: given }], new Map([['card', 'The card.']]));
  assert.deepEqual(handedFolders(home, RUN.id), { inputs: at('inputs'), inputFiles: ['b.md', path.join('cards', 'card.md')] });
  fs.mkdirSync(at('artifacts/plan'), { recursive: true });
  fs.mkdirSync(at('artifacts/build'));
  fs.writeFileSync(at('artifacts/note.md'), '');
  const { artifacts, stepFolders } = handedFolders(home, RUN.id);
  assert.deepEqual({ artifacts, stepFolders }, { artifacts: at('artifacts'), stepFolders: ['build', 'plan'] });
});

test('a store under a link has its runs and its worktrees at their real paths, and at the path written where they are not there', () => {
  const real = fs.realpathSync(fs.mkdtempSync(path.join(ROOT, 'real-')));
  const home = path.join(ROOT, 'linked');
  fs.symlinkSync(real, home);
  assert.deepEqual([runsReal(home), worktreesReal(home)], [path.join(home, 'runs'), path.join(home, 'worktrees')]);
  for (const name of ['runs', 'worktrees']) fs.mkdirSync(path.join(real, name));
  assert.deepEqual([runsReal(home), worktreesReal(home)], [path.join(real, 'runs'), path.join(real, 'worktrees')]);
});

test("a run's folder of worktrees stands as a link that leads nowhere", () => {
  const { home } = seeded();
  assert.equal(worktreesStand(home, RUN.id), false);
  fs.mkdirSync(path.join(home, 'worktrees'));
  fs.symlinkSync(path.join(home, 'nowhere'), path.join(home, 'worktrees', RUN.id));
  assert.equal(worktreesStand(home, RUN.id), true);
});

test('one worktree of a run stands as a link that leads nowhere, and not once it is gone', () => {
  const { home } = seeded();
  const at = path.join(home, 'worktrees', RUN.id, 'plan');
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(path.join(home, 'nowhere'), at);
  assert.equal(worktreesStand(home, RUN.id, 'plan'), true);
  fs.rmSync(at);
  assert.equal(worktreesStand(home, RUN.id, 'plan'), false);
});

test("a clone's cache is made under the store's caches, and made again where it is there", () => {
  const { home } = seeded();
  assert.equal(cloneCacheMade(home, 'acme'), path.join(home, 'caches', 'acme'));
  assert.equal(cloneCacheMade(home, 'acme'), path.join(home, 'caches', 'acme'));
  assert.ok(fs.statSync(path.join(home, 'caches', 'acme')).isDirectory());
});
