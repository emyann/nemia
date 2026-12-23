import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Effect } from 'effect';
import type { Event } from '../domain.ts';
import type { PlainJournalOps } from './journal.ts';
import { journalsKept, type JournalsRead } from './kept.ts';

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
