/**
 * The lines a failed check's card is read from (`lastSaidLine`, `firstSentence`, `failedInputOf`, src/lib/failedCheck.ts): which line of a
 * check's output is its cause, and where a writer's message is cut. What `failedCheckOf` makes of them is proved by
 * contracts/failed-check.contract.ts.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { failedInputOf, firstSentence, lastSaidLine } from '../src/lib/failedCheck.ts';

const log = (...lines: string[]) => ({ lines, truncated: false });

describe('lastSaidLine: the last non-blank line of stderr, else of stdout', () => {
  test('stderr is read before stdout, and its last non-blank line trimmed', () => {
    assert.equal(
      lastSaidLine({ stdout: log('ok', 'all done'), stderr: log('first', '  Error: out of disk  ', '', '   ') }),
      'Error: out of disk',
    );
  });
  test('stdout is read where stderr says nothing', () => {
    assert.equal(lastSaidLine({ stdout: log('a', 'Tests: 3 failed', ''), stderr: log('', '  ') }), 'Tests: 3 failed');
    assert.equal(lastSaidLine({ stdout: log('summary'), stderr: log() }), 'summary');
  });
  test('null where the check did not refuse, or printed nothing', () => {
    assert.equal(lastSaidLine(null), null);
    assert.equal(lastSaidLine({ stdout: null, stderr: log() }), null);
    assert.equal(lastSaidLine({ stdout: log('', ' '), stderr: log('') }), null);
  });
});

describe('firstSentence: a writer’s message cut at its first sentence', () => {
  const rows: Array<[string | null, string | null]> = [
    ['e2e shard 4 failed. Read the Actions run.', 'e2e shard 4 failed'],
    ['A merge is left unfinished in the worktree. Run git merge --abort there.', 'A merge is left unfinished in the worktree'],
    ['one line with no stop', 'one line with no stop'],
    ['ends on a stop.', 'ends on a stop'],
    ['v1.2 is red. next', 'v1.2 is red'],
    ['first line\nsecond line. third', 'first line'],
    ['\n\n  after blank lines. more', 'after blank lines'],
    ['   ', null],
    [null, null],
  ];
  for (const [message, said] of rows) test(JSON.stringify(message), () => assert.equal(firstSentence(message), said));
});

describe('failedInputOf: a check as the card reads it', () => {
  const check = {
    name: 'ci',
    command: 'condition: ci',
    started: null,
    ended: null,
    taskId: null,
    verdict: null,
    unblock: 'retry',
    oomKilled: null,
    refused: null,
    condition: {
      name: 'ci',
      try: 1,
      status: 'False',
      message: 'red. see logs',
      writtenAt: null,
      lastTransitionTime: null,
      reason: null,
      subject: null,
      link: null,
      unblock: null,
    },
  } as const;
  test('a condition written False failed, with its writer’s whole words and their first sentence', () => {
    assert.deepEqual(failedInputOf(check), {
      name: 'ci',
      result: 'failed',
      exit: null,
      blocks: false,
      oomKilled: null,
      message: 'red. see logs',
      lead: 'red',
      lastLine: null,
    });
  });
  test('a condition not written False has not failed', () => {
    assert.equal(failedInputOf({ ...check, condition: { ...check.condition, status: 'True' } })?.result, null);
  });
  test('the writer’s words are trimmed, and the whole of a two-sentence message is kept beside its first', () => {
    const said = 'A merge is left unfinished in the worktree. Run git merge --abort there, then recheck.';
    const read = failedInputOf({ ...check, condition: { ...check.condition, message: `\n  ${said}\n` } });
    assert.deepEqual([read?.message, read?.lead], [said, 'A merge is left unfinished in the worktree']);
  });
  test('a check blocks where the api says what gets out of it, whatever its word', () => {
    const blocker = { reason: 'CheckFailed' as const, message: 'red', remedies: [], pressable: false };
    assert.equal(failedInputOf({ ...check, unblock: null, blocker })?.blocks, true);
  });
  test('no check, no reading', () => assert.equal(failedInputOf(null), null));
});
