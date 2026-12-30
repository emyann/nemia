/**
 * The budgets a gated step proposes for the steps after it, at its gate (`Gate.tsx`, the part `Budgets`): what an approval sends of
 * them (`approvalBody`, `budgetsGiven`) — only the amounts the person changed, and no `budgets` at all where they changed none — and how
 * the rows are drawn, before the approval with a field each and after it read only; and the most the run can still spend (`stillToSpend`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const Held = await import('../src/components/gate/GateHeld.tsx');
const { budgetsGiven, stillToSpend } = await import('ui/facts/budgets');
const { readContextOf } = await import('ui/facts/viewContext');
const { Budgets } = await import('ui/parts');

type Gated = NonNullable<import('ui/facts/viewContext').ViewContext['data']['budgets']>;

/** The part's markup over `budgets`: with a field each where `amounts` are typed, else read only. */
const drawn = (budgets: Gated, amounts?: Readonly<Record<string, string>>) => {
  const read = readContextOf({ state: 'open', data: { run: 'r-1', step: 'design', output: {}, budgets, amounts } });
  const context = amounts === undefined ? read : { ...read, does: { ...read.does, amounts: () => {} } };
  return renderToStaticMarkup(createElement(Budgets, { context }));
};

const proposal = (from: 'proposed' | 'approved' = 'proposed') => ({
  from,
  steps: [
    {
      step: 'implement',
      usd: 60,
      said: '$60.00',
      why: 'Five parts, as the two wide runs took.',
      workflow: 40,
      above: true,
      measured: { runs: 9, median: 21.4, p90: 48 },
      spent: 1,
    },
    { step: 'review', usd: 8, said: '$8.00', why: null, workflow: 16, above: false, measured: null, spent: 0 },
  ],
  said: 'spent $3.10 so far; at most $81.10 under these caps',
  spent: { usd: 3.1, said: '$3.10' },
  rest: { usd: 10, uncapped: [] },
});

test('an approval sends no budgets where the person changed none, and the changed ones alone where they changed some', () => {
  assert.deepEqual(budgetsGiven(proposal(), {}), { given: [], unread: [] });
  assert.deepEqual(Held.approvalBody([], {}, '', budgetsGiven(proposal(), {}).given), {});
  assert.ok(!('budgets' in Held.approvalBody([], {}, 'Fine.', [])), 'no budgets key where none changed');

  const put = budgetsGiven(proposal(), { implement: '60', review: ' 8 ' });
  assert.equal(put.given.length, 0, 'a field put back to the proposal gives nothing');
  assert.equal(put.unread.length, 0);

  const changed = budgetsGiven(proposal(), { implement: '60', review: '6' });
  assert.deepEqual(changed, { given: [{ step: 'review', usd: 6 }], unread: [] });
  assert.deepEqual(Held.approvalBody([], {}, 'Go.', changed.given), { message: 'Go.', budgets: [{ step: 'review', usd: 6 }] });
});

test('a field holding no amount above zero gives nothing and holds Approve; caps already approved give nothing', () => {
  assert.deepEqual(budgetsGiven(proposal('approved'), { review: '6' }), { given: [], unread: [] });
  assert.deepEqual(budgetsGiven(undefined, { review: '6' }), { given: [], unread: [] });
  for (const typed of ['', '0', '-3', 'x'])
    assert.deepEqual(budgetsGiven(proposal(), { review: typed }), { given: [], unread: ['review'] }, `typed ${JSON.stringify(typed)}`);
});

test('the most still to spend is what each cap leaves of its step, and what the steps with no row may: a cap typed moves it, one below what is spent adds nothing, and a field with no amount counts the proposal', () => {
  assert.equal(stillToSpend(proposal(), {}), 59 + 8 + 10);
  assert.equal(stillToSpend(proposal(), { implement: '30' }), 29 + 8 + 10);
  assert.equal(stillToSpend(proposal(), { implement: '0.5' }), 8 + 10);
  assert.equal(stillToSpend(proposal(), { review: '' }), 59 + 8 + 10);
});

test("the gate's budgets are drawn per step: its cap, the 'above' words where it is above, its why, and the run line", () => {
  const html = drawn(proposal(), {});
  assert.match(html, /data-gate-budgets="proposed"/);
  assert.match(html, /data-budget="implement" data-above=""/);
  assert.match(html, /above the workflow&#x27;s \$40</);
  assert.equal(html.match(/above the workflow/g)?.length, 1, "review's row says no 'above'");
  assert.match(html, /Five parts, as the two wide runs took\./);
  assert.match(html, /\$77\.00 more[^<]*\$3\.10 spent/);
  assert.equal(html.match(/<input/g)?.length, 2, 'a field per row before approval');

  const edited = drawn(proposal(), { implement: '30' });
  assert.doesNotMatch(edited, /above the workflow/, 'an amount put under the step’s own budget is above it no more');

  const approved = drawn(proposal('approved'), {});
  assert.match(approved, /data-gate-budgets="approved"/);
  assert.doesNotMatch(approved, /<input/, 'read only once approved');
  const marks = (drawnAs: string) => drawnAs.match(/data-mark="[^"]*" [^>]*style="[^"]*"/g);
  assert.deepEqual(marks(approved), marks(html), 'the same marks at the same places as at the open gate');
  assert.match(approved, /\$60\.00/);
});

test("the run's cost line, past it, is said under the run's line in the api's words; under it, or with none, nothing is", () => {
  const past = 'at most $71.10 under these caps passes the cost line of $50.00 factory mill sets for build';
  const html = drawn({ ...proposal(), line: { usd: 50, said: past } });
  const line = /<p [^>]*data-past-line[^>]*>([^<]*)<\/p>/.exec(html);
  assert.equal(line?.[1], past, "the api's sentence, drawn as it is");
  assert.match(line?.[0] ?? '', /text-yours/, 'drawn as what a person weighs');
  assert.ok(html.indexOf('data-said') < html.indexOf('data-past-line'), "under the run's line");
  assert.doesNotMatch(drawn(proposal()), /data-past-line/);
});
