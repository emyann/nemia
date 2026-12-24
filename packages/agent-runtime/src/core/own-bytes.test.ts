/**
 * What the host reads of a file a session can write (`ownBytesOf`): a regular file's bytes, and nothing of a link, a FIFO or a folder,
 * whose read would leave the session's folder or hold the engine.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scratch } from 'test-kit/scratch';
import { ownBytesOf } from './own-bytes.ts';

/** What a read of `at` in a process of its own answers: a read that waits on a FIFO is ended with its process, and answers nothing. */
const readApart = (at: string) => {
  const module = pathToFileURL(path.join(import.meta.dirname, 'own-bytes.ts')).href;
  const script = `import { ownBytesOf } from ${JSON.stringify(module)}; process.stdout.write(String(ownBytesOf(${JSON.stringify(at)})))`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 20_000 }).stdout;
};

test('a regular file is read; a link, a FIFO, a folder and nothing there are none', () => {
  const dir = scratch('ae-own-bytes-');
  const at = (name: string) => path.join(dir, name);
  fs.writeFileSync(at('file'), 'said');
  fs.symlinkSync(at('file'), at('link'));
  fs.mkdirSync(at('folder'));
  assert.equal(spawnSync('mkfifo', [at('fifo')]).status, 0);
  assert.equal(ownBytesOf(at('file'))?.toString('utf8'), 'said');
  assert.deepEqual(
    ['link', 'folder', 'none'].map((name) => ownBytesOf(at(name))),
    [null, null, null],
  );
  assert.equal(readApart(at('fifo')), 'null');
});
