/**
 * What the git place's reads of a commit (`locate`, `list`, `search`, `log`) say of what the test place does not model, on real git: a
 * link, a repository inside the repository, a binary file, a file whose own name reads as a pattern, and a checkout on no branch.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gitPlace } from '../place/git/place.ts';
import type { PlaceOutcome, PlaceVerb } from '../src/place/place.ts';
import { GIT_ENV } from './git-world.ts';
import { scratch } from 'test-kit/scratch';

const PLACE = gitPlace({ env: GIT_ENV });

/** Git run in `dir`, its stdout trimmed. */
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, env: GIT_ENV, encoding: 'utf8' }).trim();

/** The answer of `outcome`, which is one. */
function answerOf<V extends PlaceVerb>(outcome: PlaceOutcome<V>) {
  assert.ok('answer' in outcome, `an answer was expected, not ${JSON.stringify(outcome)}`);
  return outcome.answer;
}

/** A repository whose one commit holds a link, a repository of its own, a binary file, a file named as a pattern and a text file. */
function repository() {
  const repo = scratch('wf-git-files-');
  git(repo, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, '*.ts'), 'foo\n');
  fs.writeFileSync(path.join(repo, 'a.ts'), 'foo\nfoo\n');
  fs.writeFileSync(path.join(repo, 'binary'), Buffer.from('foo\n\0foo\n'));
  fs.symlinkSync('a.ts', path.join(repo, 'link'));
  const inner = path.join(repo, 'inner');
  fs.mkdirSync(inner);
  git(inner, 'init', '-q', '-b', 'main');
  git(inner, 'commit', '-q', '--allow-empty', '-m', 'inner');
  git(repo, '-c', 'advice.addEmbeddedRepo=false', 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'one');
  return { repo, commit: git(repo, 'rev-parse', 'HEAD') };
}

const WINDOW = { skip: 0, most: 10 };

test('a link and a repository inside the repository are listed as what they are, with no size, by folder and by pattern alike', () => {
  const at = repository();
  const kinds = [
    { path: '*.ts', kind: 'file', size: 4 },
    { path: 'a.ts', kind: 'file', size: 8 },
    { path: 'binary', kind: 'file', size: 9 },
    { path: 'inner', kind: 'other', size: null },
    { path: 'link', kind: 'link', size: null },
  ];
  for (const match of [null, '**'])
    assert.deepEqual(answerOf(PLACE.askNow('list', { ...at, ...WINDOW, path: null, match })), {
      at: 'directory',
      items: kinds,
      total: kinds.length,
    });
});

test('a binary file and a link are not searched, and a file named as a pattern brings no line of a file the pattern names', () => {
  const at = repository();
  const search = (window: typeof WINDOW) =>
    answerOf(PLACE.askNow('search', { ...at, ...window, pattern: 'foo', fixed: false, ignoreCase: false, match: null }));
  assert.deepEqual(search(WINDOW).items, [
    { path: '*.ts', line: 1, text: 'foo' },
    { path: 'a.ts', line: 1, text: 'foo' },
    { path: 'a.ts', line: 2, text: 'foo' },
  ]);
  assert.deepEqual(search({ skip: 0, most: 1 }), { items: [{ path: '*.ts', line: 1, text: 'foo' }], total: 3 });
});

test('a checkout on no branch reads as the commit it is at, following no remote', () => {
  const { repo, commit } = repository();
  git(repo, 'checkout', '-q', '--detach');
  assert.deepEqual(answerOf(PLACE.askNow('locate', { repo, ref: null })), { commit, ref: null, base: true, remote: false });
  assert.deepEqual(answerOf(PLACE.askNow('fetch', { repo })), { state: 'no-upstream' });
});
