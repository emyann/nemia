/**
 * A served board's folder goes whole, its store's read-only frozen folders with it, and nothing outside it is touched: when a board is
 * served over a folder one left behind, when it is stopped, and when its time is up (`serve`, `stop` and the holder, `e2e/serve.ts`).
 *
 * A boundary test, and the real holder is its whole subject: the frozen folders are the ones the seed writes, and the folder is removed
 * by a detached process on its way out, which no stand-in models. No build is made: the board is a page of one line.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { alive, serve, servedIn, stop } from './e2e/serve.ts';

/** How long a board nobody stops is held here: past the holder's word that it serves, which `serve` looks for five times a second. */
const HELD_MS = 3_000;

const page = (dist: string) => {
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>board</title>\n');
};

const modeOf = (at: string) => fs.statSync(at).mode & 0o777;

/** The folders under the store's `frozen` in `dir` that nobody may write in. */
const lockedIn = (dir: string) => {
  const frozen = path.join(dir, 'store', 'frozen');
  return fs.readdirSync(frozen).filter((name) => modeOf(path.join(frozen, name)) === 0o555);
};

test('a board served over a folder left behind, stopped, served again and left to its end removes its folder each time, and nothing outside', async (t) => {
  const root = scratch('nemia-board-folder-');
  const dir = path.join(root, 'board');
  const outside = path.join(root, 'frozen', 'outside');
  const left = path.join(dir, 'store', 'frozen', 'left');
  for (const locked of [path.join(outside, 'deep'), left]) {
    fs.mkdirSync(locked, { recursive: true });
    fs.writeFileSync(path.join(locked, 'step.md'), 'kept\n');
  }
  fs.symlinkSync(outside, path.join(left, 'link'));
  for (const locked of [path.join(outside, 'deep'), outside, left]) fs.chmodSync(locked, 0o555);

  await serve(dir, page);
  assert.ok(!fs.existsSync(left), 'what the board before left is gone');
  assert.ok(lockedIn(dir).length > 0, 'the store served holds a read-only folder');
  await stop(dir);
  assert.ok(!fs.existsSync(dir), 'stopping it removes its folder');

  const found = process.env.BOARD_HOLD_MS;
  t.onTestFinished(() => {
    if (found === undefined) delete process.env.BOARD_HOLD_MS;
    else process.env.BOARD_HOLD_MS = found;
  });
  process.env.BOARD_HOLD_MS = String(HELD_MS);
  await serve(dir, page);
  const pid = servedIn(dir)?.pid;
  assert.ok(pid !== undefined && lockedIn(dir).length > 0, 'served again, over a store that holds one too');
  for (let waited = 0; alive(pid) && waited < 30_000; waited += 200) await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(alive(pid), false, 'its time up, the holder ends');
  assert.ok(!fs.existsSync(dir), 'and its folder is gone with it');

  assert.deepEqual([modeOf(outside), modeOf(path.join(outside, 'deep'))], [0o555, 0o555], 'a folder a link leads to stays locked');
  assert.equal(fs.readFileSync(path.join(outside, 'deep', 'step.md'), 'utf8'), 'kept\n', 'and whole');
});
