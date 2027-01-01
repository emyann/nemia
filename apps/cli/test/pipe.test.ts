/**
 * A verb's whole output reaches a pipe before `nemia` exits. A pipe holds 64 KiB; what a verb prints past that waits in the process
 * until the reader drains it, and a bin that called `process.exit` as soon as the verb answered dropped the tail (`nemia get runs -o wide |
 * awk` lost 219 of 321 lines). The reader here drains nothing until the child has exited or a short while has passed, whichever is
 * first: a bin that exits on a full pipe has exited by then, and one that waits for its streams is still there to be read.
 */
import { plantCard } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { servedStore, type Said } from './served.ts';

const BIN = path.join(import.meta.dirname, '..', 'bin');
const CARDS = 1500;
const LONG = 'x'.repeat(120);

/** The page the reads ask: the most cards one page holds, since `nemia get cards` prints one page and names the next. */
const PAGE = ['get', 'cards', '--all', '--limit', '500'];
const name = (i: number) => `card-${String(i).padStart(4, '0')}-${LONG}`;

const store = await servedStore('nemia-cli-pipe-', (root) => {
  for (let i = 0; i < CARDS; i++) plantCard(root, name(i), `Card ${i}, ${LONG}.\n`);
});
afterAll(() => store.stop());

/** Each line's first word, the card a row names: the reads are compared by it, since a time cell may read differently a second later. */
const firstWords = (out: string) => out.split('\n').map((line) => line.split(' ')[0]);

/** The bin `bin` run with `argv`, its stdout read through a pipe left full until the child exits or `holdMs` has passed. */
const slowlyRead = (argv: readonly string[], bin = 'nemia', holdMs = 1000) =>
  new Promise((resolve, reject) => {
    const run = spawn(process.execPath, [path.join(BIN, `${bin}.ts`), ...argv], { env: store.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    run.stdout.pause();
    const drain = () => {
      clearTimeout(held);
      run.stdout.on('data', (chunk) => (out += chunk));
      run.stdout.resume();
    };
    const held = setTimeout(drain, holdMs);
    run.once('exit', drain);
    run.stderr.on('data', (chunk) => (err += chunk));
    run.on('error', reject);
    run.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;

test('a page of `nemia get cards --all` and `wf get cards --all`, longer than a pipe holds, reach a slow reader whole, with exit 0', async () => {
  const eager = await store.nemia(PAGE);
  assert.equal(eager.code, 0, eager.err);
  assert.ok(Buffer.byteLength(eager.out) > 2 * 64 * 1024, `the output outgrows a pipe: ${Buffer.byteLength(eager.out)} bytes`);
  for (const bin of ['nemia', 'wf']) {
    const slow = await slowlyRead(PAGE, bin);
    assert.equal(slow.code, 0, slow.err);
    assert.deepEqual(firstWords(slow.out), firstWords(eager.out), `every line reached ${bin}'s slow reader`);
    assert.equal(slow.out.trimEnd().split('\n').at(-1), eager.out.trimEnd().split('\n').at(-1), 'down to the last line');
    assert.match(slow.out, /more: nemia get cards --all --limit 500 --continue \S+/, 'and the line that names the next page');
  }
});

test('a refusal read through a slow pipe keeps its exit code and its words', async () => {
  const refused = await slowlyRead(['get', 'no-such-resource']);
  assert.equal(refused.code, 2);
  assert.match(refused.err, /nemia explain/);
});
