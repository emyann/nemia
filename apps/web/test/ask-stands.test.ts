/**
 * The words the board says of what a step asks around its gate (`ui/facts/askStands`), a row a case: who waits, where that work is, and
 * what there is to do, at the gate, after the approval and in a closeout's view. How an ask stands is proved
 * (packages/ui/contracts/ask-stands.contract.ts), and the words of the press are here beside them (src/lib/gatePress.ts).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { thingsNote, waitWords, type AskView } from 'ui/facts/askStands';
import type { ViewState } from 'ui/facts/viewStand';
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

const GONE = { ...NEVER, status: null, message: 'the store no longer has it, so it is never met' };

describe('waitWords', () => {
  test.each<{ what: string; ask: AskView; state: ViewState; lead: string; facts: string[]; end: string }>([
    {
      what: 'a wait on a run at work, at the gate',
      ask: wait(),
      state: 'open',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving now holds it until then.',
    },
    {
      what: 'two steps that wait',
      ask: wait({ before: ['web', 'api'] }),
      state: 'open',
      lead: 'Web and api wait for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving now holds them until then.',
    },
    {
      what: 'a card no run was started from',
      ask: wait({}, { kind: 'Card', run: null, status: null, step: null, costUsd: null }),
      state: 'open',
      lead: 'Build waits for',
      facts: ['not started'],
      end: 'It needs its card started. Approving now holds it until then.',
    },
    {
      what: 'a card no run was started from, after the approval',
      ask: wait({ holds: true }, { kind: 'Card', run: null, status: null, step: null, costUsd: null }),
      state: 'settled',
      lead: 'Build waits for',
      facts: ['not started'],
      end: 'It needs its card started. Held until then.',
    },
    {
      what: 'a card whose run failed, named by its id as it is written',
      ask: wait(
        { command: 'nemia retry quick-3e8b' },
        { ...NEVER, kind: 'Card', run: 'quick-3e8b', message: 'quick-3e8b failed, so it is not met without you' },
      ),
      state: 'open',
      lead: 'Build waits for',
      facts: [],
      end: 'quick-3e8b failed, so it is not met without you. Approving now holds it until you act.',
    },
    {
      what: 'work the store no longer has, which only lifting the hold lets go',
      ask: wait({}, GONE),
      state: 'open',
      lead: 'Build waits for',
      facts: [],
      end: 'The store no longer has it, so it is never met. Approving now holds it until you lift the hold.',
    },
    {
      what: 'the same, after the approval',
      ask: wait({ holds: true }, GONE),
      state: 'settled',
      lead: 'Build waits for',
      facts: [],
      end: 'The store no longer has it, so it is never met. Held until you lift the hold.',
    },
    {
      what: 'nothing after the gate to hold',
      ask: wait({ before: [] }),
      state: 'open',
      lead: 'Waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Nothing to do: approving holds nothing.',
    },
    {
      what: 'work that asks the person',
      ask: wait({}, { needsYou: true, status: 'awaiting approval', costUsd: null }),
      state: 'open',
      lead: 'Build waits for',
      facts: ['build', 'awaiting approval'],
      end: 'That work waits on you. Approving now holds it until then.',
    },
    {
      what: 'work that never succeeds by itself',
      ask: wait({ command: 'nemia retry r-2' }, NEVER),
      state: 'open',
      lead: 'Build waits for',
      facts: [],
      end: 'It failed, so it is not met without you. Approving now holds it until you act.',
    },
    { what: 'one met', ask: wait({ state: 'met' }), state: 'open', lead: 'Build waited for', facts: [], end: 'It holds nothing.' },
    { what: 'one met, after the approval', ask: wait({ state: 'met' }), state: 'settled', lead: 'Build waited for', facts: [], end: '' },
    {
      what: 'one that holds, after the approval',
      ask: wait({ holds: true }),
      state: 'settled',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'Held until then.',
    },
    {
      what: 'one whose hold was lifted by hand',
      ask: wait(),
      state: 'settled',
      lead: 'Build waits for',
      facts: ['build', 'working', '$3.11 so far'],
      end: 'It holds nothing now.',
    },
    {
      what: 'one never met, in a closeout',
      ask: wait({}, NEVER),
      state: 'superseded',
      lead: 'Build waits for',
      facts: [],
      end: 'It failed, so it is not met without you.',
    },
  ])('$what', ({ ask, state, lead, facts, end }) => {
    const { command, ...said } = waitWords(ask, state);
    assert.deepEqual(said, { lead, facts, why: 'It comes first.', end });
    assert.ok(command === null || command === ask.command, 'no command of the board’s own');
  });
  test('the command is said where only the person moves the wait, and not beside work that ends by itself', () => {
    const command = 'nemia x';
    const on = { kind: 'Card', run: null, status: null } as const;
    const asks = [wait({ command }), wait({ command }, on), wait({ command }, NEVER), wait({ command }, { needsYou: true })];
    assert.deepEqual(
      asks.map((ask) => waitWords(ask, 'open').command),
      [null, command, command, null],
    );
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
