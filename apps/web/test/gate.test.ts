/**
 * What a gate asks of a person, in words, on the Factory's card, the gate's node and the step inspector (lib/gate.ts): off the api's
 * `toDecide` (with `back` and `onto`), a step's `approve`, the graph, the tries and the run's decision alone.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { collisionFacts, decideLine, gateCardLine, gateNodeLine, gateOfStep, gateOfSummary, readLink, takenLine } from '../src/lib/gate.ts';
import type { Collision, Collisions } from '../src/lib/api/decision.ts';
import type { RunView } from '../src/lib/api/judged.ts';
import type { RunDetail } from '../src/lib/runView.ts';

type Step = RunDetail['steps'][number];

const step = (name: string, over: Partial<Step> = {}) => {
  const made = {
    name,
    status: 'succeeded',
    note: null,
    needs: null,
    approve: null,
    lastLine: null,
    asked: null,
    check: null,
    taskId: `t-${name}`,
    spec: {},
    tries: [],
    closeout: null,
    ...over,
  } as Step;
  const last = made.tries.at(-1);
  return { ...made, current: last ? ({ try: last.try, round: last.round } as Step['current']) : null } as Step;
};

const GATE_DECIDE = {
  kind: 'approve',
  step: 'plan',
  back: ['plan'],
  onto: 'main',
  said: 'approve plan',
  command: 'wf approve r plan',
} as unknown as NonNullable<RunView['toDecide']>;

const summary = (over: Partial<RunView> = {}) =>
  ({ cancelledAt: null, waitingOnYou: [], steps: [], toDecide: null, ...over }) as Pick<
    RunView,
    'cancelledAt' | 'waitingOnYou' | 'steps' | 'toDecide'
  >;

const detail = (steps: Step[], over: Partial<RunDetail> = {}) =>
  ({
    cancelledAt: null,
    waitingOnYou: ['ship'],
    branch: 'main',
    cost: { said: '$1.20' },
    graph: {
      edges: [
        { from: 'implement', to: 'review', kind: 'after' },
        { from: 'review', to: 'implement', kind: 'loop' },
        { from: 'review', to: 'ship', kind: 'after' },
      ],
    },
    steps,
    ...over,
  }) as unknown as RunDetail;

/** A result's collisions, with `more` over a run no other collides with. */
const colliding = (more: Partial<Collisions>) =>
  ({ onto: 'main', base: [], inFlight: [], colliding: [], said: 'no other run is in flight on main', ...more }) satisfies Collisions;

describe("gateOfSummary, readLink: the card's gate, what it approves and sends back, and none on a run held or called off", () => {
  test("the card's gate is the one the to-decide names: approving files what waits on it, and a send-back goes to the step itself", () => {
    const gate = gateOfSummary(summary({ toDecide: GATE_DECIDE, waitingOnYou: ['plan'] }))!;
    assert.deepEqual(gate, { step: 'plan', back: ['plan'], onto: 'main' });
    assert.equal(gateCardLine(gate), 'approve what plan handed on, or send it back');
    assert.equal(gateNodeLine(gate), "approve plan's hand-off");
    assert.equal(takenLine({ approved: true }, gate), 'approved — the next pass files what waits on plan');
    assert.equal(
      takenLine({ asked: { try: 2, stopFirst: false }, to: 'plan' }, gate),
      'sent back to plan — try 2 asked — the next tick files it',
    );
  });
  test("a step waiting at its gate on you is the card's gate when no to-decide names one; a run called off, or a gate not waiting on you, has none", () => {
    const steps = [step('plan', { approve: 'approve plan' }), step('implement')] as unknown as RunView['steps'];
    assert.deepEqual(gateOfSummary(summary({ steps, waitingOnYou: ['plan'] })), {
      step: 'plan',
      back: ['plan'],
      onto: null,
    });
    assert.equal(gateOfSummary(summary({ steps, waitingOnYou: [] })), null, 'approved already: not waiting on you');
    assert.equal(gateOfSummary(summary({ steps, waitingOnYou: ['plan'], cancelledAt: '2026-09-19T07:00:00.000Z' })), null);
    assert.equal(gateOfSummary(summary({ toDecide: GATE_DECIDE, cancelledAt: '2026-09-19T07:00:00.000Z' })), null);
    const asks = [step('implement', { needs: 'Which database?' })] as unknown as RunView['steps'];
    assert.equal(
      gateOfSummary(summary({ steps: asks, waitingOnYou: ['implement'] })),
      null,
      'a question is not a gate: it is answered on the run page',
    );
  });
  test('a gate that has nobody to send back says so rather than offering it', () => {
    const decide = { ...GATE_DECIDE, back: [] } as unknown as NonNullable<RunView['toDecide']>;
    const gate = gateOfSummary(summary({ toDecide: decide }))!;
    assert.equal(gateCardLine(gate), 'approve what plan handed on: it waits on no step to send back');
  });
  test('REFUSED: a run a person holds has no gate on its card, whether a to-decide or a step waiting at its gate names it — the package refuses the approval', () => {
    const holding = {
      at: '2026-09-23T07:00:00.000Z',
      runs: [],
      word: 'held until a-1 succeeds',
      advice: 'wf hold r --off',
      waitingOnYou: false,
    };
    const steps = [step('plan', { approve: 'approve plan' })] as unknown as RunView['steps'];
    assert.notEqual(gateOfSummary(summary({ toDecide: GATE_DECIDE })), null);
    assert.equal(gateOfSummary({ ...summary({ toDecide: GATE_DECIDE }), holding }), null);
    assert.notEqual(gateOfSummary(summary({ steps, waitingOnYou: ['plan'] })), null);
    assert.equal(gateOfSummary({ ...summary({ steps, waitingOnYou: ['plan'] }), holding }), null);
    assert.notEqual(gateOfSummary({ ...summary({ steps, waitingOnYou: ['plan'] }), holding: null }), null, 'a run nobody holds');
  });
  test("the card's link to what a gate approves: the step's inspector, in one set of words whatever its name", () => {
    assert.deepEqual(readLink({ step: 'plan' }), { words: 'Read what it handed on', step: 'plan' });
    assert.deepEqual(readLink({ step: 'review' }), { words: 'Read what it handed on', step: 'review' });
  });
});

describe("gateOfStep, collisionFacts, decideLine: a step's gate, the runs its result collides with, and a result nobody decided", () => {
  test("a step's gate is read off the step, and a send-back asks the step itself", () => {
    const plan = step('plan', { approve: 'approve plan', spec: {} as Step['spec'] });
    const run = detail([plan], { waitingOnYou: ['plan'] });
    const gate = gateOfStep(run, plan)!;
    assert.deepEqual(gate, { step: 'plan', back: ['plan'], onto: 'main' });
    assert.equal(gateOfStep({ ...run, waitingOnYou: [] }, plan), null, 'not waiting on you');
    assert.equal(gateOfStep({ ...run, cancelledAt: '2026-09-19T07:00:00.000Z' }, plan), null, 'called off');
    assert.equal(gateOfStep(run, { ...plan, approve: null }), null, 'no words: no gate offered');
  });
  test("the facts of a result's collisions: the runs in flight on its base, each it collides with and in which files", () => {
    const conflict: Collision = {
      run: 'r-2',
      branch: 'wf/r-2/implement',
      ours: 'wf/r-1/implement',
      merge: { clean: false, conflicts: ['src/a.ts'] },
      said: "conflicts with r-2's wf/r-2/implement in 1 file: src/a.ts",
    };
    const unknown: Collision = {
      ...conflict,
      run: 'r-4',
      merge: { error: 'fatal' },
      said: "whether it merges onto r-4's x is not known",
    };
    const said = 'collides with 1 of the 2 runs in flight on main: r-2; whether it collides with r-4 is not known';
    assert.deepEqual(collisionFacts(colliding({ inFlight: ['r-2', 'r-4'], colliding: [conflict, unknown], said })), [
      { label: 'others', said, state: 'bad' },
      { label: 'collides', said: "wf/r-1/implement conflicts with r-2's wf/r-2/implement in 1 file: src/a.ts", state: 'bad' },
      { label: 'collides', said: "wf/r-1/implement whether it merges onto r-4's x is not known", state: undefined },
    ]);
    assert.deepEqual(collisionFacts(colliding({ inFlight: ['r-4'], colliding: [unknown], said: 'not known' }))[0], {
      label: 'others',
      said: 'not known',
      state: undefined,
    });
  });
  test('a result nobody decided, in a line that fits the card', () => {
    assert.equal(decideLine(['wf/r/implement']), 'decide its result: a branch not merged');
    assert.equal(decideLine(['a', 'b']), 'decide its result: 2 branches not merged');
  });
});
