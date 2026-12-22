/**
 * The words the board says of what a step asks around its gate (src/lib/askStands.ts), a row a case: who waits, where that work is, and
 * what there is to do, at the gate, after the approval and in a closeout's view. How an ask stands is proved
 * (contracts/ask-stands.contract.ts), and the words of the press are here beside them (src/lib/gatePress.ts).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { thingsNote, waitWords, type AskPlace, type AskView } from '../src/lib/askStands.ts';
import { pressWords } from '../src/lib/gatePress.ts';

const ON = {
  kind: 'Run',
  name: 'r-2',
  run: 'r-2',
  title: 'The other work',
  status: 'running',
  step: 'build',
  costUsd: 3.11,
  needsYou: false,
  never: false,
  message: 'it has not succeeded yet',
} as const;

/** An open wait of a gate with `build` after it, but for `over`, what it is on but for `on`. */
const wait = (over: Partial<AskView> = {}, on: Partial<NonNullable<AskView['on']>> = {}) =>
  ({
    name: 'other',
    field: 'asks',
    kind: 'wait',
    words: 'r-2 succeeds',
    why: 'it comes first',
    state: 'open',
    metAt: null,
    metBy: null,
    on: { ...ON, ...on },
    before: ['build'],
    holds: false,
    command: null,
    ...over,
  }) satisfies AskView;

const NEVER = { never: true, needsYou: true, message: 'it failed, so it is not met without you' };

describe('waitWords', () => {
  test.each<{ what: string; ask: AskView; place: AskPlace; lead: string; facts: string[]; end: string }>([
    {
      what: 'a wait on a run at work, at the gate',
      ask: wait(),
      place: 'gate',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving now holds it until then.',
    },
    {
      what: 'two steps that wait',
      ask: wait({ before: ['web', 'api'] }),
      place: 'gate',
      lead: 'Web and api wait for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving now holds them until then.',
    },
    {
      what: 'a card no run was started from',
      ask: wait({}, { kind: 'Card', run: null, status: null, step: null, costUsd: null }),
      place: 'gate',
      lead: 'Build waits for',
      facts: ['not started'],
      end: 'Nothing to do: approving now holds it until then.',
    },
    {
      what: 'nothing after the gate to hold',
      ask: wait({ before: [] }),
      place: 'gate',
      lead: 'Waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving holds nothing.',
    },
    {
      what: 'work that asks the person',
      ask: wait({}, { needsYou: true, status: 'awaiting approval', costUsd: null }),
      place: 'gate',
      lead: 'Build waits for',
      facts: ['build', 'awaiting approval'],
      end: 'That work waits on you. Approving now holds it until then.',
    },
    {
      what: 'work that never succeeds by itself',
      ask: wait({}, NEVER),
      place: 'gate',
      lead: 'Build waits for',
      facts: [],
      end: 'It failed, so it is not met without you. Approving now holds it until you act.',
    },
    { what: 'one met', ask: wait({ state: 'met' }), place: 'gate', lead: 'Build waited for', facts: [], end: 'It holds nothing.' },
    { what: 'one met, after the approval', ask: wait({ state: 'met' }), place: 'after', lead: 'Build waited for', facts: [], end: '' },
    {
      what: 'one that holds, after the approval',
      ask: wait({ holds: true }),
      place: 'after',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Held until then.',
    },
    {
      what: 'one whose hold was lifted by hand',
      ask: wait(),
      place: 'after',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'It holds nothing now.',
    },
    {
      what: 'one never met, in a closeout',
      ask: wait({}, NEVER),
      place: 'view',
      lead: 'Build waits for',
      facts: [],
      end: 'It failed, so it is not met without you.',
    },
  ])('$what', ({ ask, place, lead, facts, end }) => {
    assert.deepEqual(waitWords(ask, place), { lead, facts, why: 'It comes first.', end });
  });
});

test('the things to do are counted while one is open, then said done', () => {
  const thing = (state: AskView['state']) => wait({ kind: 'do', on: null, before: [], state });
  assert.deepEqual([[], [thing('open'), thing('met')], [thing('met')]].map(thingsNote), [null, '1 to do, now or later', '1 done']);
});

test.each([
  { answers: false, act: 'none', count: 0, holds: true, says: 'Approve and hold' },
  { answers: true, act: 'none', count: 0, holds: true, says: 'Answer, approve and hold' },
  { answers: false, act: 'file', count: 2, holds: true, says: 'Approve, file 2 cards and hold' },
  { answers: true, act: 'change', count: 1, holds: true, says: 'Answer, approve, make 1 change and hold' },
  { answers: true, act: 'file', count: 2, holds: false, says: 'Answer, approve and file 2 cards' },
  { answers: false, act: 'none', count: 0, holds: false, says: 'Approve' },
] as const)('the press says $says', ({ says, ...press }) => {
  const { before, count, after } = pressWords(press);
  assert.equal([before, count, after].filter((word) => word !== null && word !== '').join(' '), says);
});
