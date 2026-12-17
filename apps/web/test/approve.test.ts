/**
 * The approval of candidate pictures (`e2e/stories/approve.ts`) on a scratch board folder with a planted approved picture and a
 * planted candidate of other bytes: a candidate named moves over its approved picture and the folder empties; one not named, or a name
 * no candidate answers to, moves nothing. In a planted repository, an approval committed and run again passes and changes nothing, and
 * a name git never held a candidate of is still refused: what the tree and git read as already in place. The rule itself is proved by
 * `contracts/approve-candidates.contract.ts`.
 */
import { execFileSync } from 'node:child_process';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { approveIn } from './e2e/stories/approve.ts';

/** A scratch board folder with an approved and a candidate picture of one story, and a second candidate. */
const board = () => {
  const web = scratch('approve-');
  for (const [file, text] of Object.entries({
    'test/approved/look-tag--plain.png': 'old',
    'test/candidates/look-tag--plain.png': 'new',
    'test/approved/look-tag--other.png': 'kept',
    'test/candidates/look-tag--other.png': 'draft',
  })) {
    fs.mkdirSync(path.dirname(path.join(web, file)), { recursive: true });
    fs.writeFileSync(path.join(web, file), text);
  }
  return web;
};

/** The text of `file` under `web`. */
const read = (web: string, file: string) => fs.readFileSync(path.join(web, file), 'utf8');

const BOTH = ['apps/web/test/candidates/look-tag--plain.png', 'test/candidates/look-tag--other.png'];

/**
 * Runs git in `web`, its output as text.
 * @param web The scratch board folder.
 * @param args What git is asked.
 */
const git = (web: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: web,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** A scratch board folder in a repository of its own, its pictures and candidates committed. */
const committedBoard = () => {
  const web = board();
  git(web, 'init', '-q');
  git(web, 'add', '-A');
  git(web, 'commit', '-q', '-m', 'Draw the candidates');
  return web;
};

/** Every file under `web` but git's own, each by its path with its text. */
const snapshot = (web: string) =>
  fs
    .readdirSync(web, { recursive: true, encoding: 'utf8' })
    .filter((file) => !file.startsWith('.git') && fs.statSync(path.join(web, file)).isFile())
    .sort()
    .map((file) => `${file}=${read(web, file)}`);

test('every candidate named moves over its approved picture and the folder is gone', () => {
  const web = board();
  assert.equal(approveIn(web, BOTH).code, 0);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'new');
  assert.equal(read(web, 'test/approved/look-tag--other.png'), 'draft');
  assert.equal(fs.existsSync(path.join(web, 'test/candidates')), false);
});

test('a candidate not named refuses the approval and moves nothing', () => {
  const web = board();
  assert.equal(approveIn(web, [BOTH[0] ?? '']).code, 1);
  assert.equal(approveIn(web, []).code, 1);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'old');
  assert.equal(read(web, 'test/candidates/look-tag--plain.png'), 'new');
});

test('a name no candidate answers to refuses the approval and moves nothing', () => {
  const web = board();
  assert.equal(approveIn(web, [...BOTH, 'apps/web/test/candidates/look-tag--gone.png']).code, 1);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'old');
});

test('an approval committed and run again passes and changes nothing', () => {
  const web = committedBoard();
  assert.equal(approveIn(web, BOTH).code, 0);
  git(web, 'add', '-A');
  git(web, 'commit', '-q', '-m', 'Approve the candidates review named');
  const before = snapshot(web);
  const again = approveIn(web, BOTH);
  assert.equal(again.code, 0);
  assert.deepEqual(again.moved, []);
  assert.deepEqual(again.settled, ['look-tag--plain', 'look-tag--other']);
  assert.deepEqual(snapshot(web), before);
  assert.equal(git(web, 'status', '--porcelain'), '');
});

test('an approval moved but not committed, run again, passes', () => {
  const web = committedBoard();
  assert.equal(approveIn(web, BOTH).code, 0);
  assert.equal(approveIn(web, BOTH).code, 0);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'new');
});

test('after an approval, a name git never held a candidate of is still refused', () => {
  const web = committedBoard();
  assert.equal(approveIn(web, BOTH).code, 0);
  assert.equal(approveIn(web, [...BOTH, 'apps/web/test/candidates/look-tag--gone.png']).code, 1);
});

test('a picture changed since its candidate was approved is no longer in place', () => {
  const web = committedBoard();
  assert.equal(approveIn(web, BOTH).code, 0);
  fs.writeFileSync(path.join(web, 'test/approved/look-tag--plain.png'), 'other');
  assert.equal(approveIn(web, BOTH).code, 1);
});

test('no candidate and no name approves nothing, exit 0', () => {
  assert.equal(approveIn(scratch('approve-'), []).code, 0);
});
