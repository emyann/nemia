/**
 * What a node's page reads of a run's graph and its served checks (`src/lib/nodeFacts.ts`), beside the laws of
 * `contracts/node-facts.contract.ts`: which conditions a wait lists, and what stands before a node its clock goes back to.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CHOICE_GRAPH, choiceAt, conditionsTold } from '../.storybook/fixtures/nodes.ts';
import { SEVERAL } from '../.storybook/fixtures/remedies.ts';
import { CODES, conditionCheck, stepOf, tryOf } from '../.storybook/fixtures/steps.ts';
import { nodeClockIn, routeShownOf } from '../src/lib/nodeFacts.ts';
import type { StepView } from '../src/lib/runView.ts';

test('a condition nothing is written for keeps its place in the order the node waits for them', () => {
  const { conditions } = conditionsTold(['tests', 'announced', 'turn']);
  assert.deepEqual(
    conditions?.map(({ line, writtenAt }) => [line.name, writtenAt !== null]),
    [
      ['tests', true],
      ['announced', false],
      ['turn', true],
    ],
  );
});

test("a failed condition names its blocker's fixes in their order, and any other names none", () => {
  const { conditions } = conditionsTold(['signed', 'turn']);
  assert.deepEqual(
    conditions?.map(({ fixes }) => fixes),
    [SEVERAL.remedies.map((fix) => fix.name), []],
  );
});

test('a condition passed by with no route of its own starts nothing: every row is skipped, and none is still open', () => {
  const read = (over: Partial<StepView>) => {
    const route = routeShownOf({ graph: CHOICE_GRAPH }, { ...choiceAt(null), ...over });
    return { passedBy: route?.passedBy, results: [...new Set(route?.rows.map((row) => row.result))] };
  };
  assert.deepEqual(read({ phase: 'stopped', reason: 'Skipped' }), { passedBy: true, results: ['skipped'] });
  assert.deepEqual(read({}), { passedBy: false, results: ['open'] }, 'one still to answer');
});

const STARTED = '2026-10-12T17:00:00.000Z';

/** A step named `name` whose one session ended at `endedAt`, or has not ended. */
const ran = (name: string, endedAt: string | null) => {
  const codes = endedAt === null ? CODES.work : CODES.succeeded;
  const step = stepOf(codes, [tryOf(1, codes, endedAt !== null, null)]);
  const { latest } = step.attempts;
  return { ...step, name, attempts: { ...step.attempts, latest: latest && { ...latest, endedAt } } } satisfies StepView as StepView;
};

/** A condition named `name` whose table answered `route`. */
const routed = (name: string, route: string) =>
  ({
    ...stepOf(CODES.succeeded, []),
    name,
    taskId: null,
    attempts: { count: 0, latest: null },
    route: { kind: 'took', route, by: 'table' },
  }) satisfies StepView as StepView;

/** A step named `name` that its condition passed by. */
const passedBy = (name: string) => ({ ...ran(name, null), phase: 'stopped', reason: 'Skipped' }) satisfies StepView as StepView;

/** When the condition `last` answered, in a run of `steps` where it stands after each of `after` and they after `first`. */
const answeredAt = (steps: StepView[], after: readonly string[]) => {
  const last = routed('last', 'on');
  const run = {
    startedAt: STARTED,
    steps: [...steps, last],
    graph: {
      roots: ['first'],
      edges: [
        ...after.flatMap((name) => (name === 'first' ? [] : [{ from: 'first', to: name, kind: 'after' as const }])),
        ...after.map((name) => ({ from: name, to: 'last', kind: 'after' as const })),
      ],
      nodes: steps
        .map(({ name, route }) => ({ name, kind: route === undefined ? ('step' as const) : ('condition' as const) }))
        .concat({ name: 'last', kind: 'condition' }),
    },
  };
  return nodeClockIn(run, last)?.end ?? null;
};

/** The checks of a wait whose one condition is met. */
const MET = [conditionCheck('turn', 'True', { reason: 'Free', message: 'Nothing else is in the way.' })];

const NOON = '2026-10-12T12:00:00.000Z';
const ONE = '2026-10-12T13:00:00.000Z';

test('a node was ready when the last thing before it was done', () => {
  const rows: [string, StepView[], string[], string | null][] = [
    ['the later of two', [ran('first', NOON), ran('a', ONE), ran('b', NOON)], ['a', 'b'], ONE],
    ['a step passed by is left out', [ran('first', NOON), ran('a', ONE), passedBy('b')], ['a', 'b'], ONE],
    ['a table has no clock: what stands before it has', [ran('first', NOON), routed('a', 'on')], ['a'], NOON],
    ['a table that starts the run was ready with it', [routed('first', 'on')], ['first'], STARTED],
    ['a step before with no known end leaves it unknown', [ran('first', NOON), ran('a', ONE), ran('b', null)], ['a', 'b'], null],
  ];
  for (const [what, steps, after, end] of rows) {
    assert.equal(answeredAt(steps, after), end === null ? null : Date.parse(end), what);
  }
});

test('an earlier try of a wait says no start, though it was the first: what stands before it is served on a later one', () => {
  const met = conditionsTold(['turn']).conditions?.[0]?.writtenAt ?? '';
  const tries = [1, 2].map((n) => ({ ...tryOf(n, CODES.succeeded, true, null, n === 2), checks: MET }));
  const wait = { ...stepOf(CODES.succeeded, tries), name: 'last', checks: MET } satisfies StepView;
  const run = {
    startedAt: STARTED,
    steps: [ran('first', '2026-10-13T12:00:00.000Z'), wait],
    graph: {
      roots: ['first'],
      edges: [{ from: 'first', to: 'last', kind: 'after' as const }],
      nodes: [{ name: 'last', kind: 'wait' as const }],
    },
  };
  assert.deepEqual(nodeClockIn(run, { ...wait, shown: 1 }), { start: null, end: Date.parse(met) });
});
