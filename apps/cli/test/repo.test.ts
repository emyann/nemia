/**
 * `nemia repo files`, `lines`, `search` and `log` through the bin, on a served store whose factory works on a real repository: standard
 * output is what was asked alone, standard error says the commit read and the command of the next page, and that command, run as it is
 * printed, reads on at the same commit.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { addFactoryAt } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { servedStore } from './served.ts';

const REPO = path.join(scratch('nemia-cli-repo-'), 'app');
fs.mkdirSync(path.join(REPO, 'src'), { recursive: true });
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: REPO, encoding: 'utf8' }).trim();
git('init', '-q', '-b', 'main');
fs.writeFileSync(path.join(REPO, 'a b.txt'), 'one\ntwo\nthree\n');
fs.writeFileSync(path.join(REPO, 'src', 'c.txt'), 'two\n');
fs.writeFileSync(path.join(REPO, 'src', 'wide.md'), `${'w'.repeat(3_000)}\n`);
git('add', '-A');
git('commit', '-qm', 'First');
const COMMIT = git('rev-parse', 'HEAD');

const { nemia, stop } = await servedStore('nemia-cli-repo-', (root) => {
  addFactoryAt(root, { name: 'mill', volumes: [`${REPO}:rw`] });
});
afterAll(stop);

/** The words of the command standard error names for the next page, as a shell splits them: a word quoted, or bare. */
const nextOf = (err: string) => {
  const line = err.split('\n').find((one) => one.startsWith('more: nemia ')) ?? assert.fail(`no next page in: ${err}`);
  return Array.from(line.slice('more: nemia '.length).matchAll(/'([^']*)'|(\S+)/g), (word) => word[1] ?? word[2] ?? '');
};

test('each prints what was asked alone, the commit beside it', async () => {
  const table: readonly (readonly [readonly string[], string])[] = [
    [['files', 'mill', 'app'], 'a b.txt\nsrc/\n'],
    [['files', 'mill', 'app', '--match', '**/*.txt'], 'a b.txt\nsrc/c.txt\n'],
    [['lines', 'mill', 'app', 'a b.txt', '--from', '2'], 'two\nthree\n'],
    [['lines', 'mill', 'app', 'src/c.txt'], 'two\n'],
    [['search', 'mill', 'app', 'TWO', '--ignore-case'], 'a b.txt:2:two\nsrc/c.txt:1:two\n'],
  ];
  for (const [argv, out] of table) {
    const said = await nemia(['repo', ...argv]);
    assert.deepEqual([said.code, said.out], [0, out], said.err);
    assert.ok(said.err.includes(COMMIT), 'standard error names the commit');
  }
  const log = await nemia(['repo', 'log', 'mill', 'app']);
  assert.ok(log.out.startsWith(COMMIT) && log.out.trim().endsWith('First'), log.out);
});

test('a matching line too long to print whole is named on standard error', async () => {
  const said = await nemia(['repo', 'search', 'mill', 'app', 'www']);
  assert.ok(said.out.length < 3_000, 'the line is cut');
  assert.ok(
    said.err.split('\n').some((line) => line.includes('src/wide.md:1') && line.includes('cut')),
    said.err,
  );
});

test("the next page's command reads on, at the first page's commit once the branch has moved", async () => {
  const lines = await nemia(['repo', 'lines', 'mill', 'app', 'a b.txt', '--limit', '2']);
  const found = await nemia(['repo', 'search', 'mill', 'app', 'two', '--limit', '1']);
  assert.deepEqual([lines.out, found.out], ['one\ntwo\n', 'a b.txt:2:two\n']);
  fs.writeFileSync(path.join(REPO, 'a b.txt'), 'moved\n');
  git('commit', '-qam', 'Second');
  const read = await nemia(nextOf(lines.err));
  assert.deepEqual([read.code, read.out], [0, 'three\n'], read.err);
  const rest = await nemia(nextOf(found.err));
  assert.deepEqual([rest.code, rest.out], [0, 'src/c.txt:1:two\n'], rest.err);
});

test('REFUSED: a file the commit does not hold exits as one not found, with nothing on standard output', async () => {
  const said = await nemia(['repo', 'lines', 'mill', 'app', 'nope.txt']);
  assert.notEqual(said.code, 0);
  assert.equal(said.out, '');
});
