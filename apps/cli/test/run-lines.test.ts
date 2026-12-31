/**
 * `runLines`: the step line of a run says `needs-human: <words>` for a step whose codes say its session awaits an answer
 * (`reason` `AwaitingAnswer`, `via` `session`, `waitingFor` set), whatever its message says; any other step says its message.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Run } from 'objects';
import { runLines } from '../src/reads/run-lines.ts';

/** A run with one step, its codes and message as given, and what waits on a person where given. */
const runWith = (step: Record<string, unknown>, status: Record<string, unknown> = {}) =>
  ({
    metadata: { name: 'r-1', labels: {} },
    spec: { brief: 'Cache the views' },
    status: {
      waitingOnYouWords: [],
      holding: null,
      steps: [
        {
          name: 'build',
          branch: null,
          note: null,
          spent: null,
          denied: null,
          waitingFor: null,
          attempts: { count: 0, latest: null },
          ...step,
        },
      ],
      ...status,
    },
  }) as unknown as Run;

const stepLine = (run: Run) => runLines(run, { showLabels: false, columns: [] } as never).find((line) => line.includes('build')) ?? '';

test('a step at AwaitingAnswer by session says needs-human and what it waits for, though its message does not start so', () => {
  const run = runWith({
    message: 'working',
    reason: 'AwaitingAnswer',
    via: 'session',
    waitingFor: { words: 'a permission', advice: 'answer it' },
  });
  assert.ok(stepLine(run).includes('needs-human: a permission'), stepLine(run));
  assert.ok(!stepLine(run).includes('working'), stepLine(run));
});

test('the same step and waitingFor at Running says its message as it is', () => {
  const run = runWith({
    message: 'working',
    reason: 'Running',
    via: 'session',
    waitingFor: { words: 'a permission', advice: 'answer it' },
  });
  assert.ok(stepLine(run).includes('working'), stepLine(run));
  assert.ok(!stepLine(run).includes('needs-human'), stepLine(run));
});

test('a step whose current try signed off is followed by its sign-off line; one with none prints no such line', () => {
  const asked = { showLabels: false, columns: [] } as never;
  const signed = runLines(runWith({ message: 'done', current: { summary: 'Cut the cache' } }), asked);
  const at = signed.findIndex((line) => line.includes('build'));
  assert.equal(signed[at + 1]?.trim(), 'Cut the cache');
  assert.equal(signed[at + 1]?.indexOf('Cut'), signed[at]?.indexOf('done'), 'it starts under the step word');
  for (const current of [null, { summary: null }]) {
    assert.equal(runLines(runWith({ message: 'done', current }), asked).length, 2, 'the head and the step, nothing more');
  }
});

test('a gate whose step asks more than a yes is named once: by what to decide, not again among what waits on you', () => {
  const run = runWith(
    { message: 'awaiting approval' },
    {
      waitingOnYou: ['build', 'tokens'],
      waitingOnYouWords: ['approve build · 1 wait, 2 to file', 'tokens'],
      toDecide: { kind: 'approve', step: 'build', said: 'nemia approve r-1 build' },
    },
  );
  const asks = runLines(run, { showLabels: false, columns: [] } as never).filter((line) => line.includes('→'));
  assert.equal(asks.length, 2);
  assert.equal(asks.filter((line) => line.includes('build')).length, 1, asks.join('\n'));
  assert.ok(asks[1]?.includes('tokens'), 'another step waiting on you is still named');
});

test('a step that waits on a condition says it on its line, with the command to write it under it only where that is offered', () => {
  const now = 'waits on ci (Running, #12): the tests run';
  const command = 'nemia condition r-1 build ci --status True';
  const waiting = (byHand?: object) =>
    runWith({ message: 'checking', reason: 'Checking', now, check: { condition: { name: 'ci', ...(byHand ? { byHand } : {}) } } });
  const asked = { showLabels: false, columns: [] } as never;
  assert.ok(stepLine(waiting()).includes(now));
  assert.ok(!runLines(waiting(), asked).some((line) => line.includes(command)));
  const lines = runLines(waiting({ reason: 'Down', program: 'watcher', message: '', command }), asked);
  const under = lines[lines.findIndex((line) => line.includes(now)) + 1] ?? '';
  assert.match(under, /watcher is down/);
  assert.ok(under.endsWith(command));
});

test('a step sent back says nothing of it on its line: its now is no wait', () => {
  const line = stepLine(runWith({ message: 'working', reason: 'Running', now: 'sent back: fix the cut' }));
  assert.ok(!line.includes('sent back'), line);
});

test('a step that left files in its work folder says so on its line, and a run read alone what it holds on the disk, one read in the list not', () => {
  const asked = { showLabels: false, columns: [] } as never;
  const left = { message: 'done', workLeft: { files: 2, size: 2048 } };
  assert.ok(stepLine(runWith(left)).includes('2 files left in its work folder · 2.0 KB'), stepLine(runWith(left)));
  const uploads = { count: 0, size: 0, unmeasured: 0 };
  const storage = { products: { count: 1, size: 4 }, byproducts: { count: 3, size: 1024 ** 2, unmeasured: 1 }, uploads };
  const read = runLines(runWith(left, { storage }), asked);
  const line = read.find((one) => one.includes('on disk')) ?? '';
  for (const part of ['1 file · 4 B', '3 folders · 1.0 MB · 1 not measured']) assert.ok(line.includes(part), line);
  assert.ok(!line.includes('handed in'), 'nothing was handed to the run');
  assert.equal(runLines(runWith(left), asked).length, read.length - 1);
  const nothing = { products: { count: 0, size: 0 }, byproducts: uploads, uploads };
  assert.equal(runLines(runWith(left, { storage: nothing }), asked).length, read.length - 1, 'a run that holds nothing has no such line');
});
