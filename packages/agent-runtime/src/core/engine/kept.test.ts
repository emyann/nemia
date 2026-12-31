import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Effect } from 'effect';
import type { Event } from '../domain.ts';
import { JournalError, type PlainJournalOps } from './journal.ts';
import { journalsKept, journalSummaryOf, type JournalsRead } from './kept.ts';

const at = '2026-12-23T00:00:00.000Z';
const FILED: Event = { kind: 'filed', at, brief: 'do it', cwd: '/r', harness: 'claude' };
const SETTLED: Event = { kind: 'settled', at, outcome: 'stopped' };

/** A store of `journals` in memory that notes each journal read in `read`, stamping each by its length where `stamped`. */
const storeOf = (journals: Map<string, Event[]>, stamped = true) => {
  const read: string[] = [];
  const ops: PlainJournalOps = {
    append: () => Effect.void,
    read: (taskId) =>
      Effect.sync(() => {
        read.push(taskId);
        return journals.get(taskId) ?? [];
      }),
    list: Effect.sync(() => [...journals.keys()]),
    feed: () => Effect.succeed({ entries: [], cursor: 0 }),
    ...(stamped ? { stamps: Effect.sync(() => new Map([...journals].map(([id, events]) => [id, String(events.length)]))) } : {}),
  };
  return { ops, read };
};

test('a second measure reads the journals that moved alone, and says of each what a first one would', () => {
  const journals = new Map<string, Event[]>([
    ['a', [FILED]],
    ['b', [FILED]],
  ]);
  const { ops, read } = storeOf(journals);
  const known: JournalsRead = new Map();
  Effect.runSync(journalsKept(ops, known));
  assert.deepEqual(read.splice(0), ['a', 'b']);
  journals.set('b', [FILED, SETTLED]);
  const again = Effect.runSync(journalsKept(ops, known));
  assert.deepEqual(read.splice(0), ['b']);
  assert.deepEqual(again, Effect.runSync(journalsKept(ops)), 'what is kept says what a whole read says');
});

test('a task no longer listed is dropped, and is read when it is listed again', () => {
  const journals = new Map<string, Event[]>([['a', [FILED]]]);
  const { ops, read } = storeOf(journals);
  const known: JournalsRead = new Map();
  Effect.runSync(journalsKept(ops, known));
  journals.delete('a');
  assert.deepEqual(Effect.runSync(journalsKept(ops, known)), []);
  assert.equal(known.size, 0);
  journals.set('a', [FILED]);
  Effect.runSync(journalsKept(ops, known));
  assert.deepEqual(read, ['a', 'a']);
});

test('a store that offers no stamp has every journal read at each measure, and nothing kept of it', () => {
  const { ops, read } = storeOf(new Map<string, Event[]>([['a', [FILED]]]), false);
  const known: JournalsRead = new Map();
  Effect.runSync(journalsKept(ops, known));
  Effect.runSync(journalsKept(ops, known));
  assert.deepEqual(read, ['a', 'a']);
  assert.equal(known.size, 0);
});

test('a new process reads no journal the store put away with its summary, and says of each what its journal says', () => {
  const ran: Event[] = [FILED, { kind: 'starting', at, attempt: 1 }, { kind: 'settled', at, outcome: 'stopped', nativeId: 's-1' }];
  const { ops, read } = storeOf(new Map(['away', 'appended', 'odd', 'former', 'whole'].map((id) => [id, ran])));
  const summary = JSON.stringify(journalSummaryOf(ran));
  const summaries = new Map([
    ['away', { stamp: '3', summary }],
    ['appended', { stamp: '2', summary }],
    ['odd', { stamp: '3', summary: '{"refs":0}' }],
    ['former', { stamp: '3', summary: JSON.stringify({ refs: [], harness: 'claude', attempts: [{ n: 1, nativeId: 's-1' }] }) }],
  ]);
  const putAway = { ...ops, summaries: Effect.succeed(summaries) };
  const known: JournalsRead = new Map();
  const first = Effect.runSync(journalsKept(putAway, known));
  assert.deepEqual(
    read.splice(0),
    ['appended', 'odd', 'former', 'whole'],
    'one at another stamp, or kept before it said what its task continued, is read',
  );
  assert.deepEqual(first, Effect.runSync(journalsKept(ops)), 'the answer is the one read from the journals');
  assert.deepEqual(first[0]?.attempts, [{ n: 1, nativeId: 's-1' }]);
  read.splice(0);
  Effect.runSync(journalsKept(putAway, known));
  assert.deepEqual(read, []);
  const unread = { ...ops, summaries: Effect.fail(new JournalError({ taskId: '*', message: 'locked' })) };
  assert.deepEqual(Effect.runSync(journalsKept(unread)), first, 'summaries that do not read have every journal read');
});
