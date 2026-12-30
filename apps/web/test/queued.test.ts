/**
 * Why a task filed to start has not, as the board says it (lib/queued.ts): one sentence per wait the api serves, memory with what is kept
 * for a person's turn, a slot, or the server paused, and the step's which task waits.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { memoryWord, queuedSaid, queuedWords, stepQueuedSaid } from '../src/lib/queued.ts';

const GI = 2 ** 30;

describe('queuedSaid: each wait says its own words and its numbers', () => {
  const rows: Array<[string, Parameters<typeof queuedSaid>[0], readonly string[]]> = [
    ['memory, none kept', { for: 'memory', needBytes: 2 * GI, roomBytes: GI, keptBytes: null }, ['memory', '2Gi', '1Gi']],
    [
      'memory, some kept',
      { for: 'memory', needBytes: 2 * GI, roomBytes: 1.5 * GI, keptBytes: 2.5 * GI },
      ['memory', '2Gi', '1.5Gi', '2.5Gi', 'person'],
    ],
    ['a slot', { for: 'slot', pool: 'claude', ceiling: 4 }, ['slot', 'claude', '4']],
    ['paused', { for: 'paused' }, ['paused']],
  ];
  for (const [name, wait, facts] of rows)
    test(name, () => {
      const said = queuedSaid(wait);
      for (const fact of facts) assert.ok(said.includes(fact), `${fact} in ${said}`);
    });
  test('memory with none kept names no person', () =>
    assert.ok(!queuedSaid({ for: 'memory', needBytes: GI, roomBytes: 0, keptBytes: null }).includes('person')));
});

describe("queuedWords: a runs-page row's few words after queued, by its wait and which task waits", () => {
  const rows: Array<[string, Parameters<typeof queuedWords>[0], readonly string[]]> = [
    [
      'a check, for memory, some kept',
      { task: 'check', wait: { for: 'memory', needBytes: 4 * GI, roomBytes: 248 * 2 ** 20, keptBytes: 2 * GI } },
      ['memory', 'check', '4Gi', '248Mi', '2Gi'],
    ],
    [
      'an install, for memory',
      { task: 'install', wait: { for: 'memory', needBytes: 1.25 * GI, roomBytes: GI, keptBytes: null } },
      ['memory', 'install', '1Gi'],
    ],
    ['a session, for a slot', { task: 'session', wait: { for: 'slot', pool: 'claude', ceiling: 4 } }, ['slot', 'claude', '4']],
    ['paused', { task: 'session', wait: { for: 'paused' } }, ['paused']],
  ];
  for (const [name, queued, facts] of rows)
    test(name, () => {
      const said = queuedWords(queued);
      for (const fact of facts) assert.ok(said.includes(fact), `${fact} in ${said}`);
    });
  test('memory with none kept says nothing kept', () =>
    assert.ok(!queuedWords({ task: 'check', wait: { for: 'memory', needBytes: GI, roomBytes: 0, keptBytes: null } }).includes('kept')));
});

describe('stepQueuedSaid and memoryWord', () => {
  test.each([
    ['check', 'Its check'],
    ['install', 'Its install'],
  ] as const)('a step whose %s waits says it of that', (task, opens) =>
    assert.ok(stepQueuedSaid({ task, wait: { for: 'paused' } }).startsWith(opens)),
  );
  test('memory as the settings write it', () =>
    assert.deepEqual([memoryWord(4 * GI), memoryWord(2.5 * GI), memoryWord(512 * 2 ** 20)], ['4Gi', '2.5Gi', '512Mi']));
});
