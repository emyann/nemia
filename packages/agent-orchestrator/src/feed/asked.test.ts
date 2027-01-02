/**
 * What a step's line that waits on a person says of the wait (`feedWords`, `feedChanges`): what blocks it and its two counts, on that line
 * alone; that a line written, read back off the feed (`parseLine`) and folded owes nothing on the next pass; and that a line of before,
 * which says none of it, is not said again only to add it. When a line is owed is proved by contracts/line-owed.contract.ts.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { EventBlocker } from 'objects';
import type { Listing } from '../list/list.ts';
import type { GateAsking } from '../step-asks/step-asks.ts';
import { parseLine } from './feed.store.ts';
import { feedChanges, feedWords, foldFeed, freshFold, upgraded, type FeedLine } from './feed.ts';

const AT = '2026-12-26T10:00:00.000Z';
const RED: EventBlocker = { remedy: 'Label it', message: 'No release label.\n\nPick one.' };

/** A listing of one step, `plan`, whose row is `row`. */
const listed = (row: Partial<Listing['steps'][number]>) =>
  ({
    steps: [{ name: 'plan', message: 'failed ✗ check (exit 1)', reason: 'CheckFailed', phase: 'failed', branch: null, ...row }],
    waitingOnYou: ['plan'],
    waiting: [],
  }) as Listing;

/** What a gate asks besides a yes: so many things only a person can do. */
const asking = (toDo: number) => ({ asks: [], waits: 0, toDo, toFile: 0, words: '' }) satisfies GateAsking;

/** The run's words as a pass judged it, its one step's row `row`, stopped by `RED` where it asks what blocks it. */
const words = (row: Partial<Listing['steps'][number]> = {}, status: 'failed' | 'cancelled' = 'failed') =>
  feedWords(listed(row), { steps: {} }, { status }, undefined, { waitOf: () => ({ blockers: [RED], questions: 0 }) });

/** The lines a pass owes a feed holding `held`. */
const owedBy = (held: readonly FeedLine[], now: ReturnType<typeof words>) =>
  feedChanges(foldFeed(freshFold(), held), new Map([['r-1', now]]), AT);

const GATE = { message: 'awaiting approval', reason: 'AwaitingApproval', phase: 'waiting' } as const;

describe('a waiting step’s line says what blocks it and how much it asks, and no other line does', () => {
  test('the step’s line says them; the run’s own line, and the step of a cancelled run, none', () => {
    const [run, plan] = owedBy([], words());
    assert.deepEqual([plan?.blockers, plan?.questions, plan?.toDo], [[RED], 0, 0]);
    const [, off] = owedBy([], words({}, 'cancelled'));
    for (const line of [run, off]) assert.deepEqual([line?.blockers, line?.questions, line?.toDo], [undefined, undefined, undefined]);
  });
  test('a step at its gate counts its questions and its open things to do; one ticked is said again', () => {
    const gate = (toDo: number, note: string) =>
      feedWords(listed({ ...GATE, note, asking: asking(toDo) }), { steps: {} }, { status: 'awaiting approval' }, undefined, {
        waitOf: () => ({ blockers: [], questions: 2 }),
      });
    const lines = owedBy([], gate(1, 'do: sign in (open)'));
    assert.deepEqual([lines[1]?.questions, lines[1]?.toDo, lines[1]?.blockers], [2, 1, undefined]);
    const ticked = owedBy(lines, gate(0, 'do: sign in (met)'));
    assert.deepEqual(
      ticked.map((l) => [l.questions, l.toDo]),
      [[2, 0]],
    );
  });
  test('a line read back off the feed owes nothing on the next pass, though its keys come in another order', () => {
    const read = owedBy([], words()).flatMap((line) => parseLine(JSON.stringify(line)));
    const shuffled = read.map((line) =>
      line.blockers
        ? { ...line, blockers: line.blockers.map(({ message, remedy }) => ({ message, ...(remedy ? { remedy } : {}) })) }
        : line,
    );
    assert.deepEqual(owedBy(read, words()), []);
    assert.deepEqual(owedBy(shuffled, words()), []);
  });
  test('REFUSED: a stopped step whose run is pruned asks nobody, and is not said again for what blocked it', () => {
    const pruned = feedWords(
      listed({ note: 'another note' }),
      { steps: {}, pruned: { at: AT, worktrees: [] } },
      { status: 'failed' },
      undefined,
      { waitOf: () => ({ blockers: [{ message: 'Another reason.' }], questions: 0 }) },
    );
    assert.deepEqual(owedBy(owedBy([], words()), pruned), []);
  });
  test('a step stopped before lines said what blocks it is not said again', () => {
    const before = owedBy([], words()).map((line) => {
      const { blockers: _blockers, questions: _questions, toDo: _count, ...said } = line;
      return upgraded(said);
    });
    assert.deepEqual(owedBy(before, words()), []);
  });
});
