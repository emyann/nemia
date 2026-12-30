/**
 * The budgets a gated step proposes, as data (`budget.ts`): the `x-shape` marker the output-schema loader expands to `BUDGETS_SCHEMA`,
 * the strict decoder (`budgetsOf`), a closeout whose budgets cannot be set read `unsigned` and refused back to its session
 * (`closeoutRefusals`), and the cap a step is filed under read from the approvals in force (`budgetOf`). The four functions a contract
 * proves are its laws' (`contracts/budget.contract.ts`), not rows here. Each refusal row breaks one rule and is asserted by its kind and
 * the facts it names.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { looseAt, type Closeout } from '../closeout/closeout.ts';
import { closeoutRefusals, expandShapes } from '../question/question.ts';
import { parseWorkflow, type StepSpec } from '../workflow.ts';
import { Invalid } from '../refusal/refusal.ts';
import { budgetOf, stepStatus } from '../status/status.ts';
import type { Run } from '../record/record.ts';
import { names, phases, run } from '../../test/assessed.ts';
import { gateBudgets } from '../gate-budgets/gate-budgets.ts';
import { BUDGETS_SCHEMA, budgetFields, budgetsOf, budgetRefusals, laterSteps, proposedBudgets } from './budget.ts';

/** A gated `design` whose output declares `budgets` as the shape, with `budget:` 12 of its own. */
const design = parseWorkflow(
  'design',
  '---\nkind: step\nplace: git\ngate: true\nbudget: 12\noutput: design.schema.json\n---\nDesign it.\n',
  () =>
    JSON.stringify({
      type: 'object',
      properties: { budgets: { 'x-shape': 'budgets', description: 'd' } },
      required: ['budgets'],
      additionalProperties: false,
    }),
);
const STEPS: StepSpec[] = [
  { name: 'intake', kind: 'step' as const, after: [], body: 'x' },
  { ...design, after: ['intake'] },
  { name: 'implement', kind: 'step' as const, after: ['design'], body: 'x', budget: 40 },
  { name: 'review', kind: 'step' as const, after: ['implement'], body: 'x', budget: 10 },
];
const [, DESIGN, IMPLEMENT] = STEPS as [StepSpec, StepSpec, StepSpec, StepSpec];

/** A closeout of design proposing `budgets`, flat as a harness gives it under `output`. */
const proposing = (budgets: unknown) => ({ outcome: 'done', summary: 's', artifacts: [], output: { budgets } }) satisfies Closeout;

/** What `budgetsOf` gives `value` when it refuses it, or a failure when it decodes. */
const decodeFails = (value: unknown) => {
  const read = budgetsOf(value);
  assert.ok(!Array.isArray(read), `${JSON.stringify(value)} decoded`);
  return read.error;
};

describe('expandShapes and budgetFields: the `budgets` shape of a step’s `output:`', () => {
  test('BUDGETS_SCHEMA is strict, as every schema handed to a harness is', () => {
    assert.equal(looseAt(BUDGETS_SCHEMA, ''), undefined);
  });
  test('the loader expands a marked field to the strict schema, its description kept, and knows it by its schema', () => {
    assert.deepEqual(design.output?.schema.properties.budgets, { ...BUDGETS_SCHEMA, description: 'd' });
    assert.deepEqual(expandShapes({ caps: { 'x-shape': 'budgets' } }), {
      properties: { caps: BUDGETS_SCHEMA },
      shapes: { caps: 'budgets' },
    });
    assert.deepEqual(budgetFields(design), ['budgets']);
  });
  test('REFUSED: a shape it does not know still, naming the shapes there are', () => {
    const read = expandShapes({ open: { 'x-shape': 'poll' } });
    assert.ok('error' in read);
    names(read.error, '`open`', '"poll"', '`questions`', '`budgets`', '`link`', '`commit`');
    assert.throws(
      () =>
        parseWorkflow('design', '---\nkind: step\noutput: d.json\n---\nx\n', () =>
          JSON.stringify({ type: 'object', properties: { open: { 'x-shape': 'poll' } }, required: ['open'], additionalProperties: false }),
        ),
      (err: unknown) => err instanceof Invalid && err.exitCode === 2,
    );
  });
});

describe('budgetsOf: a field read as budgets, strictly', () => {
  test('reads a list of budgets as it is, an empty one too', () => {
    const row = { step: 'implement', usd: 7, why: 'p90 of implement' };
    assert.deepEqual(budgetsOf([row]), [row]);
    assert.deepEqual(budgetsOf([]), []);
  });
  test('REFUSED: a value that is no list', () => names(decodeFails({ step: 'implement' }), 'not a list'));
  test('REFUSED: a budget without `why`', () => names(decodeFails([{ step: 'implement', usd: 7 }]), 'budget 1', 'step, usd, why'));
  test('REFUSED: a budget with a key beside its three', () =>
    names(decodeFails([{ step: 'implement', usd: 7, why: 'w', note: 'n' }]), 'budget 1', 'note'));
  test('REFUSED: a `usd` that is no number', () => names(decodeFails([{ step: 'implement', usd: '7', why: 'w' }]), 'budget 1', '`usd`'));
});

describe('budgetRefusals and closeoutRefusals: budgets a gate cannot set refuse the closeout back to its session', () => {
  test('the steps after the gate are those that wait on it, directly or through another', () => {
    assert.deepEqual(laterSteps(STEPS, 'design'), ['implement', 'review']);
  });
  const refused = (budgets: unknown, ...facts: string[]) => {
    const said = proposing(budgets);
    const why = budgetRefusals(DESIGN, STEPS, said);
    assert.equal(why.length, 1, JSON.stringify(why));
    names(why[0], ...facts);
    assert.deepEqual(closeoutRefusals(DESIGN, said, STEPS).slice(-1), why, 'closeoutRefusals carries them');
  };
  const row = (step: string, usd: number) => ({ step, usd, why: 'w' });
  test('REFUSED: a budget for the gated step itself', () => refused([row('design', 5)], '"design"', 'implement, review'));
  test('REFUSED: a budget for an earlier step', () => refused([row('intake', 5)], '"intake"'));
  test('REFUSED: a budget for a step the workflow does not have', () => refused([row('nosuch', 5)], '"nosuch"'));
  test('REFUSED: a budget of no dollars', () => refused([row('implement', 0)], 'implement', 'not an amount'));
  test('REFUSED: two budgets for one step', () => refused([row('implement', 5), row('implement', 6)], 'implement', 'two'));
  test('REFUSED: a field that does not decode', () => refused('seven', '`budgets`', 'not a list'));
  test('budgets each naming a later step once, each an amount, are taken', () => {
    const said = proposing([row('implement', 7), row('review', 3)]);
    assert.deepEqual(budgetRefusals(DESIGN, STEPS, said), []);
    assert.deepEqual(
      proposedBudgets(DESIGN, said).map((b) => [b.step, b.usd]),
      [
        ['implement', 7],
        ['review', 3],
      ],
    );
  });
});

test('ownStatus: a gated step whose budgets cannot be set reads unsigned, and with budgets it can set awaits approval', () => {
  const r = run({ intake: 'i1', design: 'd1', implement: null, review: null });
  const done = phases({ i1: 'succeeded', d1: 'succeeded' });
  const status = (said: Closeout) =>
    stepStatus(
      DESIGN,
      r,
      done,
      (s) => (s === 'design' ? said : undefined),
      () => false,
      STEPS,
    );
  assert.equal(status(proposing([{ step: 'design', usd: 5, why: 'w' }])), 'unsigned');
  assert.equal(status(proposing([{ step: 'implement', usd: 0, why: 'w' }])), 'unsigned');
  assert.equal(status(proposing([{ step: 'implement', usd: 7, why: 'w' }])), 'awaiting approval');
});

describe('budgetOf: the cap in force, read from the record and the approvals in force on every pass', () => {
  const onTry = (approvals: Run['approvals'], tries?: Run['steps'][string]['tries']) =>
    run(
      { design: 'd1', implement: 'm1' },
      {
        approvals,
        steps: { design: { taskId: 'd1' }, implement: { taskId: 'm1', ...(tries ? { tries } : {}) } },
      },
    ) satisfies Run;
  const at = (n: number, budgets: Record<string, number>, tryNo = 1) => ({
    step: 'design',
    try: tryNo,
    at: `2026-01-01T00:00:0${n}Z`,
    budgets,
  });
  test("no approval: the step's own budget", () => assert.equal(budgetOf(IMPLEMENT, onTry(undefined)), 40));
  test('an approval of the try its step is on: its cap for the step', () =>
    assert.equal(budgetOf(IMPLEMENT, onTry([at(1, { implement: 7 })])), 7));
  test('two approvals capping one step: the last given, whatever order the files are read in', () =>
    assert.equal(budgetOf(IMPLEMENT, onTry([at(2, { implement: 9 }, 1), { ...at(1, { implement: 7 }), step: 'intake' }])), 9));
  test('an approval a later try of its step spent sets nothing: the step falls back to its own budget', () =>
    assert.equal(budgetOf(IMPLEMENT, onTry([at(1, { implement: 7 }, 0)])), 40));
  test("a person's raise on the step's own try wins over the approval", () =>
    assert.equal(budgetOf(IMPLEMENT, onTry([at(1, { implement: 7 })], [{ taskId: 'm0', cause: 'continue', budget: 9 }])), 9));
});

describe("gateBudgets: a gate's budgets, proposed before its approval and approved after, each against its step's own budget", () => {
  let said!: Closeout;
  beforeAll(() => {
    said = proposing([
      { step: 'implement', usd: 60, why: 'two wide runs' },
      { step: 'review', usd: 3, why: 'p90' },
    ]);
  });
  const gated = (approvals?: Run['approvals']) => run({ intake: 'i1', design: 'd1', implement: null, review: null }, { approvals });
  const spent = () => ({ usd: 1.5, measured: 1, unmeasured: 0, budgetEnded: false });
  test('before the approval: the proposal, a cap above its step’s own budget said above, and the run line', () => {
    const at = gateBudgets(gated(), DESIGN, STEPS, said, spent);
    assert.equal(at?.from, 'proposed');
    assert.deepEqual(
      at?.steps.map((b) => [b.step, b.usd, b.said, b.why, b.workflow, b.above]),
      [
        ['implement', 60, '$60.00', 'two wide runs', 40, true],
        ['review', 3, '$3.00', 'p90', 10, false],
      ],
    );
    names(at?.said, 'the run has spent $3.00', 'at most', 'intake', 'no cap');
  });
  test('after it: the caps it set, the why of an amount the person changed gone', () => {
    const approved = gated([{ step: 'design', try: 1, at: '2026-01-01T00:00:00Z', budgets: { implement: 60, review: 4 } }]);
    const at = gateBudgets(approved, DESIGN, STEPS, said, spent);
    assert.equal(at?.from, 'approved');
    assert.deepEqual(
      at?.steps.map((b) => [b.step, b.usd, b.why]),
      [
        ['implement', 60, 'two wide runs'],
        ['review', 4, null],
      ],
    );
  });
  test('what recent runs measured of a step is laid on its row, and null on a row none measured', () => {
    const costs = [{ step: 'implement', runs: 4, median: 7.5, p90: 12.75, tries: { median: 2, max: 6 } }];
    assert.deepEqual(
      gateBudgets(gated(), DESIGN, STEPS, said, spent, costs)?.steps.map((b) => b.measured),
      [{ runs: 4, median: 7.5, p90: 12.75 }, null],
    );
  });
  test('once approved, a row carries what its approval kept of them, whatever is read since, and null where it kept none', () => {
    const kept = { implement: { runs: 4, median: 7.5, p90: 12.75 } };
    const approval = { step: 'design', try: 1, at: '2026-01-01T00:00:00Z', budgets: { implement: 60, review: 4 } };
    const costs = [{ step: 'implement', runs: 9, median: 1, p90: 2, tries: { median: 1, max: 1 } }];
    const measuredOf = (approvals: Run['approvals']) =>
      gateBudgets(gated(approvals), DESIGN, STEPS, said, spent, costs)?.steps.map((b) => b.measured);
    assert.deepEqual(measuredOf([{ ...approval, measured: kept }]), [kept.implement, null]);
    assert.deepEqual(measuredOf([approval]), [null, null]);
  });
  test("a row says what its step's tries have cost, and the whole what the run has spent", () => {
    const ran = run({ intake: 'i1', design: 'd1', implement: 'm1', review: null });
    const at = gateBudgets(ran, DESIGN, STEPS, said, spent);
    assert.deepEqual(
      at?.steps.map((b) => b.spent),
      [1.5, 0],
    );
    assert.deepEqual(at?.spent, { usd: 4.5, said: '$4.50' });
  });
  test('the rest: what each later session with no row may still spend, never below nothing, one with no cap named, no other node', () => {
    const one = proposing([{ step: 'implement', usd: 5, why: 'w' }]);
    const more: StepSpec[] = [
      ...STEPS,
      { name: 'over', kind: 'step', after: ['implement'], body: 'x', budget: 1 },
      { name: 'open', kind: 'step', after: ['implement'], body: 'x' },
      { name: 'cards', kind: 'card', after: ['design'], body: '' },
      { name: 'apart', kind: 'step', after: ['intake'], body: 'x', budget: 90 },
    ];
    const ran = run({ intake: 'i1', design: 'd1', implement: null, review: 'r1', over: 'o1', open: null, cards: null, apart: null });
    assert.deepEqual(gateBudgets(ran, DESIGN, more, one, spent)?.rest, { usd: 8.5, uncapped: ['open'] });
  });
  test('none for a step with no gate, or a closeout whose budgets the run refuses', () => {
    assert.equal(gateBudgets(gated(), IMPLEMENT, STEPS, said, spent), undefined);
    assert.equal(gateBudgets(gated(), DESIGN, STEPS, proposing([{ step: 'design', usd: 5, why: 'w' }]), spent), undefined);
  });
});

describe("gateBudgets: a gate whose caps pass the run's cost line says so, with the most, the line, the factory and the workflow", () => {
  const spent = () => ({ usd: 1.5, measured: 1, unmeasured: 0, budgetEnded: false });
  const capping = (implement: number) =>
    proposing([
      { step: 'implement', usd: implement, why: 'w' },
      { step: 'review', usd: 1.5, why: 'w' },
    ]);
  const lined = (costLine?: number) =>
    run(
      { intake: 'i1', design: 'd1', implement: null, review: null },
      { factory: 'mill', workflowDir: '/wf/build', ...(costLine === undefined ? {} : { costLine }) },
    );
  test('caps totalling $95 (intake $1.50 spent, design $12, implement $80, review $1.50) against a line of $80: the gate carries the line, its sentence naming both', () => {
    const line = gateBudgets(lined(80), DESIGN, STEPS, capping(80), spent)?.line;
    assert.equal(line?.usd, 80);
    names(line?.said, '$95.00', '$80.00', 'mill', 'build');
  });
  test('caps totalling $70 against the same line: no line said', () =>
    assert.equal(gateBudgets(lined(80), DESIGN, STEPS, capping(55), spent)?.line, undefined));
  test('caps at the line exactly: not past it', () =>
    assert.equal(gateBudgets(lined(80), DESIGN, STEPS, capping(65), spent)?.line, undefined));
  test('a run with no cost line: no line said, whatever its caps', () =>
    assert.equal(gateBudgets(lined(), DESIGN, STEPS, capping(80), spent)?.line, undefined));
});
