/**
 * What the git place's reads of a commit (`locate`, `list`, `search`, `log`) say of what the test place does not model, on real git: a
 * link, a repository inside the repository, a binary file, a file whose own name reads as a pattern, a checkout on no branch, a folder
 * inside a repository, and a commit whose time zone is malformed.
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

test('a folder inside a repository reads the whole repository, each path from its root, by every read alike', () => {
  const repo = scratch('wf-git-folder-');
  git(repo, 'init', '-q', '-b', 'main');
  const sub = path.join(repo, 'sub');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub, 'x.ts'), 'foo\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'one');
  fs.writeFileSync(path.join(repo, 'top.ts'), 'foo\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'two');
  const at = { repo: sub, commit: git(repo, 'rev-parse', 'HEAD') };
  const files = [
    { path: 'sub/x.ts', line: 1, text: 'foo' },
    { path: 'top.ts', line: 1, text: 'foo' },
  ];
  const listed = answerOf(PLACE.askNow('list', { ...at, ...WINDOW, path: null, match: '**' }));
  assert.deepEqual(listed.at === 'directory' && listed.items.map((item) => item.path), ['sub/x.ts', 'top.ts']);
  const asked = { ...at, ...WINDOW, pattern: 'foo', fixed: false, ignoreCase: false };
  assert.deepEqual(answerOf(PLACE.askNow('search', { ...asked, match: null })), { items: files, total: 2 });
  assert.deepEqual(answerOf(PLACE.askNow('search', { ...asked, match: 'sub/*' })), { items: files.slice(0, 1), total: 1 });
  const messages = (of: string) => answerOf(PLACE.askNow('log', { ...at, ...WINDOW, path: of })).items.map((item) => item.message);
  assert.deepEqual([messages('sub/x.ts'), messages('top.ts')], [['one'], ['two']]);
});

test('a commit whose time zone or time is malformed is told with a date, and the commits before it are read', () => {
  const { repo, commit } = repository();
  const tree = git(repo, 'rev-parse', 'HEAD^{tree}');
  const after = (parent: string, when: string) =>
    execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--literally', '--stdin'], {
      cwd: repo,
      env: GIT_ENV,
      encoding: 'utf8',
      input: `tree ${tree}\nparent ${parent}\nauthor A <a@example.com> ${when}\ncommitter A <a@example.com> ${when}\n\nodd\n`,
    }).trim();
  const zone = after(commit, '1314575423 +051800');
  const far = after(zone, '99999999999999 +0000');
  const read = answerOf(PLACE.askNow('log', { repo, commit: far, ...WINDOW, path: null }));
  assert.deepEqual(
    read.items.map((item) => item.commit),
    [far, zone, commit],
  );
  assert.equal(read.items[1]?.date, '2011-08-28T23:50:23.000Z');
  for (const item of read.items) assert.equal(Number.isNaN(Date.parse(item.date)), false, item.date);
});
