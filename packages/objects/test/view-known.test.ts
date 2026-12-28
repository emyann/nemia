/**
 * A view frozen with a part this catalog lacks, rewritten (`knownViewOf`, `src/view-known.ts`) and then filled, as a closeout and as its
 * gate. Which stand-in a node gets is proved (`contracts/view-stand-in.contract.ts`); here is where it is put.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { authoredViewOf } from '../src/authored-view.ts';
import { filesHandedOf, gateViewOf } from '../src/gate-view.ts';
import { fieldNodeOf } from '../src/view.ts';
import { knownViewOf } from '../src/view-known.ts';

const OUTPUT = { 'a/b': 'first', b: 'second', c: 'third' };
const FIELDS = Object.entries(OUTPUT).map(([name, value]) => ({
  name,
  node: fieldNodeOf({ name, schema: { type: 'string' }, shape: null, value }, []),
}));

const stack = (...children: string[]) => ({ type: 'Stack', props: {}, children });
const chart = (props: Record<string, unknown> = {}, children: string[] = []) => ({ type: 'Chart', props, children });
const text = { type: 'Prose', props: { text: 'written out' }, children: [] };
const BOUND = { of: { $state: '/output/a~1b' } };

/** Each view with a part no catalog names, and what its root holds once filled for the closeout and for the gate. */
const ROWS: Record<string, { elements: Record<string, unknown>; root?: string; closeout: string[]; gate: string[]; drawn?: string[] }> = {
  "a field's own node is the field placed by name, where it stood": {
    elements: { root: stack('field:a/b', 'said'), 'field:a/b': chart(), said: text },
    closeout: ['field:a/b', 'said', 'field:b', 'field:c'],
    gate: ['field:a/b', 'said'],
  },
  'a node bound to a field placed nowhere is that field, where it stood': {
    elements: { root: stack('drawn', 'field:b'), drawn: chart(BOUND) },
    closeout: ['field:a/b', 'field:b', 'field:c'],
    gate: ['field:a/b', 'field:b'],
  },
  'two nodes bound to one field are that field once': {
    elements: { root: stack('drawn', 'field:b', 'again'), drawn: chart(BOUND), again: chart(BOUND) },
    closeout: ['field:a/b', 'field:b', 'field:c'],
    gate: ['field:a/b', 'field:b'],
  },
  'a node bound to a field the view places is left out': {
    elements: { root: stack('field:b', 'drawn', 'field:a/b'), drawn: chart(BOUND) },
    closeout: ['field:b', 'field:a/b', 'field:c'],
    gate: ['field:b', 'field:a/b'],
  },
  'a node that holds others is a column of the field it alone read, then of them': {
    elements: { root: stack('drawn'), drawn: chart(BOUND, ['said']), said: text },
    closeout: ['drawn', 'field:b', 'field:c'],
    gate: ['drawn'],
    drawn: ['field:a/b', 'said'],
  },
  'a node that reads nothing is left out': {
    elements: { root: stack('drawn', 'field:b'), drawn: chart() },
    closeout: ['field:b', 'field:a/b', 'field:c'],
    gate: ['field:b'],
  },
  'a root that cannot be drawn gives its place to what it read': {
    elements: { drawn: chart(BOUND) },
    root: 'drawn',
    closeout: ['field:a/b', 'field:b', 'field:c'],
    gate: ['field:a/b'],
  },
};

/** A gate that asks nothing. */
const NOTHING = { questions: [], asks: [], files: false, changes: false, budgets: false };

for (const [row, { elements, root = 'root', closeout, gate, drawn }] of Object.entries(ROWS))
  test(row, () => {
    const known = knownViewOf({ root, elements });
    const filled = authoredViewOf(known, FIELDS);
    assert.deepEqual(filled.elements[filled.root]?.children, closeout);
    const shown = gateViewOf(known, { fields: FIELDS, output: OUTPUT, handed: filesHandedOf([]), asks: NOTHING });
    assert.deepEqual(shown?.elements[shown.root]?.children, gate);
    assert.deepEqual(
      [filled, shown].map((view) => view?.elements.drawn?.children),
      [drawn, drawn],
    );
    assert.doesNotMatch(JSON.stringify([filled, shown]), /Chart/);
  });

describe('a holder and a view with nothing to replace', () => {
  test('a node that held others is a column of them', () => {
    const known = knownViewOf({ root: 'root', elements: { root: stack('drawn'), drawn: chart({}, ['field:b', 'said']), said: text } });
    assert.deepEqual(known.elements.drawn, stack('field:b', 'said'));
    assert.deepEqual(known.elements.root, stack('drawn'));
  });
  test('a view of known parts alone is answered as it is', () => {
    const view = { root: 'root', elements: { root: stack('said'), said: text } };
    assert.equal(knownViewOf(view), view);
  });
});
