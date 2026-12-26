/**
 * What a run's page decides of the run (src/lib/runOverview.ts): its adapters, which hand the contracted functions the right facts from a
 * run as served, on the shapes of a merged build, an intake that hands on and an intake that ends on its closeout; the grouping of
 * Changed and the cutting of an address out of a sentence, which the verifier does not read; and the laws the contract leaves bounded
 * (`rowsOf`'s two laws of the fold), held on examples. The laws it proves are not restated.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  askedOf,
  changedByFolder,
  costCaps,
  factNodeOf,
  linkedWords,
  metConditions,
  resultNodesOf,
  resultSourceOf,
  rowNodesOf,
  rowsOf,
  spendShown,
} from '../src/lib/runOverview.ts';
import type { RunDetail, StepView } from '../src/lib/runView.ts';
import { ENDS_ON_ITS_CLOSEOUT, MERGED } from '../.storybook/fixtures/runPage.ts';
import { CODES, stepOf } from '../.storybook/fixtures/steps.ts';

const AT = '2026-11-19T00:00:00Z';

/** A node of the run `run` by its name. */
const stepIn = (run: RunDetail, name: string) => run.steps.find((s) => s.name === name)!;

/** The merged build with its first idle node sent a run and its second a card list: the shape of an intake that hands on. */
const HANDS_ON = {
  ...MERGED,
  steps: [
    MERGED.steps[0],
    { ...stepIn(MERGED, 'approve-candidates'), name: 'to-build', sent: { run: 'r-2-build', at: AT } },
    { ...stepIn(MERGED, 'start-parts'), name: 'file-cards', sent: { cards: [{ card: 'c-1', act: 'create' as const }], at: AT } },
  ],
} satisfies RunDetail;

describe('the adapters read a run as served into what the contracted functions take', () => {
  test("a merged build: land's met conditions come in its waitsFor order, and the two nodes that did nothing fold", () => {
    const nodes = resultNodesOf(MERGED);
    assert.deepEqual(nodes.find((n) => n.name === 'land')?.met, ['turn', 'ci', 'merged', 'base-ci']);
    assert.deepEqual(resultSourceOf(nodes), { kind: 'met', step: 'land', conditions: ['turn', 'ci', 'merged', 'base-ci'] });
    assert.deepEqual(rowsOf(rowNodesOf(MERGED)), {
      rows: ['design', 'implement', 'land'],
      folded: ['approve-candidates', 'start-parts'],
    });
    assert.deepEqual(
      metConditions(stepIn(MERGED, 'land')).map((c) => c.name),
      ['turn', 'ci', 'merged', 'base-ci'],
    );
  });

  test('an intake that hands on: the nodes that sent are the result, and the thing it made is named', () => {
    const source = resultSourceOf(resultNodesOf(HANDS_ON));
    assert.deepEqual(source, { kind: 'sent', steps: ['to-build', 'file-cards'], made: 'design' });
    assert.equal(factNodeOf(HANDS_ON, stepIn(HANDS_ON, 'to-build')).sent, 'run');
    assert.equal(factNodeOf(HANDS_ON, stepIn(HANDS_ON, 'file-cards')).sent, 'cards');
    assert.deepEqual(rowsOf(rowNodesOf(HANDS_ON)).folded, [], 'a node that sent has a row of its own');
  });

  test('a condition is the result line’s route, and its row’s fact, where its table answered; not where a judge did', () => {
    const [first] = MERGED.steps;
    const routedBy = (by: 'table' | 'judge') =>
      ({
        ...MERGED,
        graph: { ...MERGED.graph, nodes: [{ name: 'triage', kind: 'condition' }] },
        steps: [first, { ...stepIn(MERGED, 'approve-candidates'), name: 'triage', route: { kind: 'took', route: 'web', by } }],
      }) satisfies RunDetail;
    const said = (run: RunDetail) => [
      resultNodesOf(run).find((n) => n.name === 'triage')?.routed,
      factNodeOf(run, stepIn(run, 'triage')).routed,
    ];
    assert.deepEqual(said(routedBy('table')), ['triage', 'web']);
    assert.deepEqual(said(routedBy('judge')), [null, null]);
  });

  test('an intake that ends on its closeout: what it made, with no route and nothing sent', () => {
    assert.deepEqual(resultSourceOf(resultNodesOf(ENDS_ON_ITS_CLOSEOUT)), { kind: 'made', step: 'intake', route: null });
    assert.equal(factNodeOf(ENDS_ON_ITS_CLOSEOUT, stepIn(ENDS_ON_ITS_CLOSEOUT, 'intake')).made, 'intent');
  });

  test('a step not done says nothing it made, and a run froze none says nothing of what it met', () => {
    const working: StepView = { ...stepOf(CODES.work, []), spec: { ...stepIn(MERGED, 'design').spec!, produces: 'spec' } };
    const run = { ...ENDS_ON_ITS_CLOSEOUT, status: 'running', steps: [working] } satisfies RunDetail;
    assert.deepEqual(resultSourceOf(resultNodesOf(run)), { kind: 'nothing' });
    assert.equal(factNodeOf(run, working).made, null);
  });

  test("the caps are the steps' budgets summed, or none where no step has one", () => {
    assert.equal(costCaps(MERGED), 25);
    assert.equal(costCaps(ENDS_ON_ITS_CLOSEOUT), null);
  });
});

describe('the laws the contract leaves bounded, held on examples', () => {
  const node = (name: string, idle: boolean) => ({ name, session: !idle, waits: false, sent: false, answered: false });

  test('two idle nodes or more fold together in their order; one alone keeps its row', () => {
    assert.deepEqual(rowsOf([node('a', true), node('b', false), node('c', true)]), { rows: ['b'], folded: ['a', 'c'] });
    assert.deepEqual(rowsOf([node('a', true), node('b', false)]), { rows: ['a', 'b'], folded: [] });
    assert.deepEqual(rowsOf([]), { rows: [], folded: [] });
  });

  test('a row shows its spend from 70% of its cap, never where there is no cap', () => {
    assert.equal(spendShown(69, 100), false);
    assert.equal(spendShown(70, 100), true);
    assert.equal(spendShown(1, null), false);
    assert.equal(spendShown(5, 0), false);
  });
});

describe('what the brief asked, as the head says it', () => {
  test('the first paragraph after the title line, on one line; none where the brief is its title alone', () => {
    assert.equal(askedOf('# Title\n\nSweep it, then mop.\nTwice.\n\nMore.'), 'Sweep it, then mop. Twice.');
    assert.equal(askedOf('Title only'), null);
    assert.equal(askedOf('# Title\n\n\n'), null);
  });
});

describe('Changed groups the diff by folder', () => {
  test('by the first two segments of a file, the largest group first, with its lines', () => {
    const files = [
      { path: 'apps/web/src/a.ts', added: 3, removed: 1 },
      { path: 'apps/web/src/b.ts', added: 2, removed: 0 },
      { path: 'packages/objects/src/x.ts', added: 1, removed: 1 },
      { path: 'README.md', added: 4, removed: 0 },
    ];
    assert.deepEqual(changedByFolder(files), [
      { folder: 'apps/web', files: 2, added: 5, removed: 1 },
      { folder: '.', files: 1, added: 4, removed: 0 },
      { folder: 'packages/objects', files: 1, added: 1, removed: 1 },
    ]);
    assert.deepEqual(changedByFolder([]), []);
  });
});

describe('an address in a sentence is pressable', () => {
  test('the address is a piece of its own, whole, without the full stop that ends the sentence', () => {
    assert.deepEqual(linkedWords('merged as https://github.com/nemia/nemia/pull/12.'), [
      { kind: 'text', text: 'merged as ' },
      { kind: 'link', text: 'https://github.com/nemia/nemia/pull/12' },
      { kind: 'text', text: '.' },
    ]);
    assert.deepEqual(linkedWords('main passed'), [{ kind: 'text', text: 'main passed' }]);
    assert.deepEqual(linkedWords(''), []);
  });
});
