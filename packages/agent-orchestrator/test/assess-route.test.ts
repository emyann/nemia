/**
 * What `assess` makes of a workflow that routes: a condition answered by its table off its producer's signed closeout, the nodes
 * on the route not taken read `skipped` and file nothing, a join files after the parents that ran, a route that starts no node
 * ends the run, a workflow node is due its card (`send`), and a run succeeds when every node is satisfied, sent or skipped. With
 * the words each step reads (`runWords`), what a try may be (`retryable`) and where a join is cut (`ranShape`). A workflow
 * without the routing keys assesses as it always did. Pure: the engine's view of each task is handed in.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { assess } from '../src/tick/assess.ts';
import { runWords } from '../src/route/routed/routed-words.ts';
import { listedWords, routedRows, SENT_NONE } from '../src/route/routed/routed-lines.ts';
import { retryable } from '../src/retry/retry.ts';
import { homeOf, ranShape, workspacePlan } from '../src/workspace/workspace.ts';
import type { Closeout } from '../src/closeout/closeout.ts';
import type { Run, StepRecord, TaskPhase } from '../src/record/record.ts';
import type { StepSpec } from '../src/step/step.ts';
import { aRead, listing, listingInput, phases, run, step, STEPS, type ListedInput } from './assessed.ts';
import { decision, onYouWords } from '../src/run.ts';
import { listing as listed } from '../src/list/list.ts';

const PLAN_SCHEMA = {
  type: 'object' as const,
  properties: { surface: { type: 'string', enum: ['web', 'backend', 'docs'] } },
  required: ['surface'],
  additionalProperties: false as const,
};

/** plan → triage (a table over plan's surface; docs ends the run) → build-web | build-backend, and log on every route → notes. */
const TRIAGE: StepSpec[] = [
  { ...step('plan'), produces: 'scope', output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
  {
    ...step('triage', ['plan']),
    kind: 'condition' as const,
    routes: { web: ['build-web', 'log'], backend: ['build-backend', 'log'], docs: [] },
    route: { kind: 'table', from: 'scope.surface', table: { web: 'web', backend: 'backend', docs: 'docs' } },
  },
  step('build-web', ['triage']),
  step('build-backend', ['triage']),
  step('log', ['triage']),
  step('notes', ['build-web', 'build-backend', 'log']),
];

/** The world of one pass: which steps are filed, the engine's phase of each task, and plan's surface. */
type Pass = {
  filed?: Record<string, TaskPhase>;
  surface?: string;
  steps?: StepSpec[];
  records?: Record<string, Partial<StepRecord>>;
  approvals?: Run['approvals'];
};

const NAMES = ['sign', 'plan', 'triage', 'build-web', 'build-backend', 'log', 'notes', 'report'];

const passOf = ({ filed = {}, surface = 'web', steps = TRIAGE, records = {}, approvals }: Pass) => {
  const names = NAMES.filter((n) => steps.some((s) => s.name === n));
  const r: Run = run(Object.fromEntries(names.map((n) => [n, n in filed ? `t-${n}` : null])));
  if (approvals !== undefined) r.approvals = approvals;
  for (const [name, extra] of Object.entries(records)) r.steps[name] = { taskId: r.steps[name]?.taskId ?? null, ...extra };
  const phaseOf = phases(Object.fromEntries(Object.entries(filed).map(([n, p]) => [`t-${n}`, p])));
  const said = (name: string) =>
    (filed[name] === 'succeeded'
      ? { outcome: 'done', summary: `did ${name}`, artifacts: [], ...(name === 'plan' ? { output: { surface } } : {}) }
      : undefined) satisfies Closeout | undefined;
  const asked = () => true;
  return {
    run: r,
    a: assess(aRead(steps, r, { phaseOf, signedOff: said, asked })),
    words: Object.fromEntries(runWords(steps, r, phaseOf, said, asked)),
    retryOf: (name: string) => {
      const s = steps.find((x) => x.name === name);
      assert.ok(s);
      return retryable(s, r, phaseOf, said, asked, steps);
    },
  };
};

describe('route web: the backend branch is skipped, the join files after what ran, and the run succeeds', () => {
  test('plan signed web: triage answers web unfiled, build-web and log are filed, build-backend skipped', () => {
    const { a, words } = passOf({ filed: { plan: 'succeeded' } });
    assert.deepEqual(a.ready, ['build-web', 'log'], 'a table condition is never filed as a task');
    assert.equal(words.triage, 'unverified');
    assert.equal(words['build-backend'], 'skipped');
    assert.equal(a.status, 'running');
  });
  test('the join waits while a parent runs', () => {
    const { a, words } = passOf({ filed: { plan: 'succeeded', 'build-web': 'running', log: 'succeeded' } });
    assert.deepEqual(a.ready, []);
    assert.equal(words.notes, 'pending');
  });
  test('both parents that ran signed: the join is filed, after them alone', () => {
    const { a, run } = passOf({ filed: { plan: 'succeeded', 'build-web': 'succeeded', log: 'succeeded' } });
    assert.deepEqual(a.ready, ['notes']);
    const notes = TRIAGE.find((s) => s.name === 'notes');
    assert.ok(notes);
    run.steps['build-web'] = { taskId: 't-build-web', workspace: '/wt/build-web', branch: 'wf/r-1/build-web' };
    run.steps.log = { taskId: 't-log', workspace: '/wt/log', branch: 'wf/r-1/log' };
    const shaped = ranShape(run, TRIAGE, notes);
    assert.deepEqual(shaped.step.after, ['build-web', 'log'], 'the skipped build-backend is no line of work to merge');
    assert.deepEqual(workspacePlan(shaped.steps, shaped.step), { kind: 'merge', from: 'build-web', also: ['log'] });
  });
  test('every node satisfied or skipped: the run succeeds', () => {
    const { a, words } = passOf({ filed: { plan: 'succeeded', 'build-web': 'succeeded', log: 'succeeded', notes: 'succeeded' } });
    assert.equal(words['build-backend'], 'skipped');
    assert.equal(a.status, 'succeeded');
  });
});

test('a step after a join is cut from all the work before its split, and one after a workflow node no join follows from none of it', () => {
  const plan = step('plan');
  const web = step('web', ['plan']);
  const ship: StepSpec = { ...step('ship', ['plan', 'web']), kind: 'workflow', workflow: 'deliver' };
  const gather: StepSpec = { ...step('gather', ['ship']), kind: 'join' };
  const judge = step('judge', ['gather']);
  const notes = step('notes', ['ship']);
  const r = run({ plan: 't-plan', web: 't-web', ship: null, gather: null, judge: null, notes: null });
  assert.deepEqual(ranShape(r, [plan, web, ship, gather, judge], judge).step.after, ['plan', 'web']);
  assert.deepEqual(ranShape(r, [plan, web, ship, notes], notes).step.after, []);
});

test('a step after a condition is cut from the condition’s first parent, and a join after one parent that ran forks from it', () => {
  const r = run({ plan: 't-plan', triage: null, 'build-web': 't-web', 'build-backend': null, log: null, notes: null });
  const web = TRIAGE.find((s) => s.name === 'build-web');
  const notes = TRIAGE.find((s) => s.name === 'notes');
  assert.ok(web && notes);
  assert.deepEqual(ranShape(r, TRIAGE, web).step.after, ['plan'], "the condition's workspace is its first parent's");
  const shaped = ranShape(r, TRIAGE, notes);
  assert.deepEqual(shaped.step.after, ['build-web']);
  assert.notEqual(workspacePlan(shaped.steps, shaped.step).kind, 'merge');
});

/** A script condition `name` after `after`, whose one route starts `go`. */
const scripted = (name: string, after: string[], go: string) =>
  ({
    ...step(name, after),
    kind: 'condition',
    route: { kind: 'script', script: `${name}.ts` },
    routes: { go: [go] },
  }) satisfies StepSpec;

/** The record of a step filed in a worktree of its own. */
const stood = (name: string) => ({ taskId: `t-${name}`, workspace: `/wt/${name}`, branch: `wf/r-1/${name}` });

describe('a step filed before a script condition continues its only predecessor, whose workspace the script may yet run in', () => {
  const rows: readonly { name: string; steps: StepSpec[]; asked: string; from: string }[] = [
    {
      name: 'the step the script waits on',
      steps: [step('p'), step('a', ['p']), scripted('pick', ['a'], 'web'), step('web', ['pick'])],
      asked: 'a',
      from: 'p',
    },
    {
      name: 'a step beside the script, whose first parent by name is not filed',
      steps: [step('a'), step('b'), scripted('pick', ['a', 'b'], 'web'), step('c', ['b']), step('web', ['pick'])],
      asked: 'c',
      from: 'b',
    },
  ];
  for (const { name, steps, asked, from } of rows)
    test(name, () => {
      const s = steps.find((x) => x.name === asked);
      assert.ok(s);
      const shaped = ranShape({ steps: { [from]: stood(from) } }, steps, s);
      assert.deepEqual(workspacePlan(shaped.steps, shaped.step, shaped.shared), { kind: 'inherit', from });
    });
});

test('a script condition after another stands where that one does, its first parent by name, and so does the step it starts', () => {
  const two = scripted('two', ['one'], 'web');
  const web = step('web', ['two']);
  const steps = [step('a'), step('b'), scripted('one', ['b', 'a'], 'two'), two, web];
  const ran = { steps: { a: stood('a'), b: stood('b'), one: { taskId: 't-one' }, two: { taskId: 't-two' } } };
  assert.equal(homeOf(ran, steps, two)?.step, 'a');
  assert.deepEqual(ranShape(ran, steps, web).step.after, ['a']);
});

test('a step after a script condition behind a join is cut from all the work before the split, not only where the script ran', () => {
  const ship: StepSpec = { ...step('ship', ['plan', 'web']), kind: 'workflow', workflow: 'deliver' };
  const gather: StepSpec = { ...step('gather', ['ship']), kind: 'join' };
  const pick = scripted('pick', ['gather'], 'notes');
  const notes = step('notes', ['pick']);
  const ran = { steps: { plan: stood('plan'), web: stood('web'), pick: { taskId: 't-pick' } } };
  assert.deepEqual(ranShape(ran, [step('plan'), step('web'), ship, gather, pick, notes], notes).step.after, ['plan', 'web']);
});

test('a step filed without one before it is cut from the others alone, and forks from the last one left', () => {
  const steps: StepSpec[] = [step('a'), step('b'), step('c'), { ...step('d', ['a', 'b', 'c']), triggerRule: 'all_done_min_one_success' }];
  const filed = run({ a: 't-a', b: 't-b', c: 't-c', d: null });
  const cutWithout = (without: string[]) =>
    ranShape({ steps: { ...filed.steps, d: { taskId: null, without } } }, steps, step('d', ['a', 'b', 'c'])).step.after;
  assert.deepEqual(cutWithout(['b']), ['a', 'c']);
  assert.deepEqual(cutWithout(['a', 'b']), ['c']);
});

/** Where the step `name` of `steps` works once `plan` ran: its workspace plan, of the shape its cut reads. */
const continued = (steps: StepSpec[], name: string) => {
  const s = steps.find((x) => x.name === name);
  assert.ok(s);
  const filed = { steps: { plan: { taskId: 't-plan', workspace: '/wt/run', branch: 'wf/r-1/run' } } };
  const shaped = ranShape(filed, steps, s);
  return workspacePlan(shaped.steps, shaped.step);
};

describe('followers a condition routes apart are one line of work', () => {
  const CHOSEN: StepSpec[] = [
    step('plan'),
    {
      ...step('choose', ['plan']),
      kind: 'condition' as const,
      routes: { a: ['x'], b: ['y'] },
      route: { kind: 'table', from: 'plan.kind', table: { a: 'a', b: 'b' } },
    },
    step('x', ['choose']),
    step('y', ['choose']),
  ];
  test('the one a run takes continues its parent’s workspace', () => {
    assert.deepEqual(continued(CHOSEN, 'x'), { kind: 'inherit', from: 'plan' });
    assert.deepEqual(continued(CHOSEN, 'y'), { kind: 'inherit', from: 'plan' });
  });
  test('a follower on every route of the condition still forks beside a routed one', () => {
    assert.deepEqual(continued(TRIAGE, 'build-web'), { kind: 'fork', from: 'plan' });
  });
  test('followers of two conditions are not apart, whatever their route words', () => {
    const two: StepSpec[] = [
      step('plan'),
      {
        ...step('c1', ['plan']),
        kind: 'condition' as const,
        routes: { a: ['x'], b: [] },
        route: { kind: 'table', from: 'plan.kind', table: { a: 'a', b: 'b' } },
      },
      {
        ...step('c2', ['plan']),
        kind: 'condition' as const,
        routes: { a: [], b: ['y'] },
        route: { kind: 'table', from: 'plan.kind', table: { a: 'a', b: 'b' } },
      },
      step('x', ['c1']),
      step('y', ['c2']),
    ];
    assert.deepEqual(continued(two, 'x'), { kind: 'fork', from: 'plan' });
  });
});

/** plan → choose, which routes to the step `make` or the workflow node `parts`, with `extra` on both of its routes. */
const gated = (extra: string[] = [], ...nodes: StepSpec[]) =>
  [
    { ...step('plan'), gate: true },
    {
      ...step('choose', ['plan']),
      kind: 'condition' as const,
      routes: { one: ['make', ...extra], many: ['parts', ...extra] },
      route: { kind: 'table', from: 'plan.kind', table: { one: 'one', many: 'many' } },
    },
    step('make', ['choose']),
    { ...step('parts', ['choose']), kind: 'workflow', workflow: 'w' },
    ...nodes,
  ] satisfies StepSpec[];

describe('a node with no workspace is no line of work beside a step', () => {
  const cards = (after: string) => ({ ...step('cards', [after]), kind: 'card', forEach: 'plan.cards' }) satisfies StepSpec;
  const inherits = { kind: 'inherit', from: 'plan' };
  const forks = { kind: 'fork', from: 'plan' };
  const rows: [string, StepSpec[], string, object][] = [
    ['a step on one route and a workflow node on the other', gated(), 'make', inherits],
    ['a card node straight after the gated step, on no route', gated([], cards('plan')), 'make', inherits],
    ['a card node on both routes of the condition', gated(['cards'], cards('choose')), 'make', inherits],
    ['a wait node beside a step', [step('plan'), step('x', ['plan']), { ...step('w', ['plan']), kind: 'wait' }], 'x', inherits],
    ['two steps side by side', [step('plan'), step('x', ['plan']), step('y', ['plan'])], 'x', forks],
    ['the other of the two', [step('plan'), step('x', ['plan']), step('y', ['plan'])], 'y', forks],
    [
      'a command node beside a step, which has a workspace',
      [step('plan'), step('x', ['plan']), { ...step('c', ['plan']), kind: 'command' }],
      'x',
      forks,
    ],
  ];
  for (const [says, steps, name, plan] of rows) test(`${says}: ${name}`, () => assert.deepEqual(continued(steps, name), plan));
});

test('a route that starts no node skips everything after the condition, and the run succeeds', () => {
  const { a, words } = passOf({ filed: { plan: 'succeeded' }, surface: 'docs' });
  assert.deepEqual(a.ready, []);
  assert.deepEqual(
    ['build-web', 'build-backend', 'log', 'notes'].map((n) => words[n]),
    ['skipped', 'skipped', 'skipped', 'skipped'],
  );
  assert.equal(a.status, 'succeeded');
});

test('a stopped parent on the route taken leaves the join unreachable, and the run failed', () => {
  const { a } = passOf({ filed: { plan: 'succeeded', 'build-web': 'stopped', log: 'succeeded' } });
  assert.deepEqual(a.unreachable, ['notes']);
  assert.equal(a.status, 'failed');
});

test("a person's route wins over the table's", () => {
  const { a, words } = passOf({ filed: { plan: 'succeeded' }, records: { triage: { route: { route: 'backend', try: 1, by: 'person' } } } });
  assert.deepEqual(a.ready, ['build-backend', 'log']);
  assert.equal(words['build-web'], 'skipped');
});

describe('a gate that names a role holds whatever a route says, until its approval; one that names none does as before', () => {
  const person = { triage: { route: { route: 'backend', try: 1, by: 'person' as const } } };
  const gatedAt = (name: string, more: Partial<StepSpec> = {}) =>
    TRIAGE.map((s) => (s.name === name ? { ...s, gate: true as const, ...more } : s));
  const approved = (steps: StepSpec[], name: string, filed: Record<string, TaskPhase>) =>
    passOf({ filed, steps, records: person, approvals: [{ step: name, try: 1, at: '2026-12-25T00:00:00.000Z' }] }).a.ready;

  test("a person's route on a table after the gate starts nothing behind it", () => {
    const steps = gatedAt('plan', { gateRole: 'signer' });
    const held = passOf({ filed: { plan: 'succeeded' }, steps, records: person });
    assert.deepEqual([held.words.plan, held.a.ready], ['awaiting approval', []]);
    assert.deepEqual(approved(steps, 'plan', { plan: 'succeeded' }), ['build-backend', 'log']);
    assert.deepEqual(passOf({ filed: { plan: 'succeeded' }, steps: gatedAt('plan'), records: person }).a.ready, ['build-backend', 'log']);
  });

  test("a person's route on a filed condition at such a gate leaves it at the gate", () => {
    const steps = gatedAt('triage', { gateRole: 'signer', route: { kind: 'script', script: 'route.sh' } });
    const filed = { plan: 'succeeded', triage: 'succeeded' } as const;
    const held = passOf({ filed, steps, records: person });
    assert.deepEqual([held.words.triage, held.a.ready], ['awaiting approval', []]);
    assert.deepEqual(approved(steps, 'triage', filed), ['build-backend', 'log']);
  });

  test('a gate that asks about files holds the route while one is owed, and holds nothing once none is', () => {
    const steps = gatedAt('plan', { gateRole: 'signer', gateFiles: { paths: ['docs/**'], changes: ['modified'] } });
    const readWith = (owed: { path: string; change: 'modified'; content: string }[]) => {
      const taskId = passOf({ filed: { plan: 'succeeded' }, steps }).run.steps.plan.taskId!;
      const gateFiles = { taskId, base: 'b', head: 'h', owed, asked: '' };
      return passOf({ filed: { plan: 'succeeded' }, steps, records: { ...person, plan: { gateFiles } } }).a.ready;
    };
    assert.deepEqual(readWith([{ path: 'docs/a.md', change: 'modified', content: '1' }]), []);
    assert.deepEqual(readWith([]), ['build-backend', 'log']);
  });

  test('a gate further up holds a table whose own producer has signed off', () => {
    const steps = [
      { ...step('sign'), gate: true as const, gateRole: 'signer' },
      ...TRIAGE.map((s) => (s.name === 'triage' ? { ...s, after: ['plan', 'sign'] } : s)),
    ];
    assert.deepEqual(passOf({ filed: { plan: 'succeeded', sign: 'succeeded' }, steps }).a.ready, []);
    assert.deepEqual(approved(steps, 'sign', { plan: 'succeeded', sign: 'succeeded' }), ['build-backend', 'log']);
  });

  const script = { kind: 'script', script: 'route.sh' } as const;
  const signed = { plan: 'succeeded', sign: 'succeeded' } as const;
  const own = { gate: true, gateRole: 'signer' } as const;
  for (const [where, gate, filed, records, more] of [
    ['before a table, by its own answer', 'sign', signed, {}, {}],
    ["before a table, by a person's route", 'sign', signed, person, {}],
    ['on the table itself, by its own answer', 'triage', { plan: 'succeeded' }, {}, own],
    ["on the table itself, by a person's route", 'triage', { plan: 'succeeded' }, person, own],
    ["on a filed condition, by a person's route", 'triage', { plan: 'succeeded', triage: 'succeeded' }, person, { ...own, route: script }],
  ] as const)
    test(`a route skips nothing while the gate waits, so a join behind the branch not taken stays: ${where}`, () => {
      const steps: StepSpec[] = [
        ...TRIAGE.flatMap((s) => {
          if (s.name !== 'triage') return [s];
          const sign = { ...step('sign'), after: ['plan'], gate: true as const, gateRole: 'signer' };
          return gate === 'sign' ? [sign, { ...s, after: ['plan', 'sign'] }] : [{ ...s, ...more }];
        }),
        { ...step('report'), after: ['plan', 'build-web'] },
      ];
      const held = passOf({ filed, surface: 'backend', steps, records });
      assert.deepEqual([held.words['build-web'], held.a.ready], ['pending', []]);
      assert.deepEqual(approved(steps, gate, filed), ['build-backend', 'log', 'report']);
    });
});

test("a table's copied route yields to its producer tried again, until a node after it is filed", () => {
  const fresh = passOf({
    filed: { plan: 'succeeded' },
    surface: 'backend',
    records: { triage: { route: { route: 'web', try: 1, by: 'table' } } },
  });
  assert.deepEqual(fresh.a.ready, ['build-backend', 'log']);
  assert.equal(fresh.words['build-web'], 'skipped');
  const settled = passOf({
    filed: { plan: 'succeeded', 'build-web': 'running' },
    surface: 'backend',
    records: { triage: { route: { route: 'web', try: 1, by: 'table' } } },
  });
  assert.equal(settled.words['build-backend'], 'skipped');
});

test("a gated condition's row says the route it proposes beside its gate", () => {
  const gated = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s));
  const held = passOf({ filed: { plan: 'succeeded' }, steps: gated });
  const said = (name: string) =>
    (name === 'plan' ? { outcome: 'done', summary: 'did plan', artifacts: [], output: { surface: 'web' } } : undefined) satisfies
      | Closeout
      | undefined;
  const input = { steps: gated, run: held.run, phaseOf: phases({ 't-plan': 'succeeded' }), closeoutOf: said, askedCloseout: () => true };
  const rows = routedRows(input, listedWords(listingInput(input).read));
  assert.deepEqual(rows.get('triage'), { besides: 'proposes web' });
});

describe('a listing says each step of a routed run its route as data, beside the sentence it always said', () => {
  const routedOf = (change: Partial<StepSpec>, filed: Record<string, TaskPhase>, route?: string, given = TRIAGE) => {
    const steps = given.map((s) => (s.name === 'triage' ? { ...s, ...change } : s));
    const held = passOf({ filed, steps });
    const outputs: Record<string, object> = { plan: { surface: 'web' }, ...(route === undefined ? {} : { triage: { route } }) };
    const closeoutOf = (name: string) =>
      (filed[name] === 'succeeded'
        ? { outcome: 'done', summary: `did ${name}`, artifacts: [], ...(outputs[name] ? { output: { ...outputs[name] } } : {}) }
        : undefined) satisfies Closeout | undefined;
    const phaseOf = phases(Object.fromEntries(Object.entries(filed).map(([n, p]) => [`t-${n}`, p])));
    const l = listed(listingInput({ steps, run: held.run, phaseOf, closeoutOf, askedCloseout: () => true }));
    return (name: string) => {
      const row = l.steps.find((s) => s.name === name);
      return [row?.message, row?.route];
    };
  };
  test('a table took it, the node off the route was skipped for it, and a node on it says none', () => {
    const said = routedOf({}, { plan: 'succeeded' });
    assert.deepEqual(said('triage'), ['routed: web', { kind: 'took', route: 'web', by: 'table' }]);
    assert.deepEqual(said('build-backend'), ['skipped (triage: web)', { kind: 'skipped', condition: 'triage', route: 'web' }]);
    assert.equal(said('build-web')[1], undefined);
    assert.equal(said('plan')[1], undefined);
  });
  test('at its gate, the table proposes it', () =>
    assert.deepEqual(routedOf({ gate: true }, { plan: 'succeeded' })('triage'), [
      'awaiting approval · proposes web',
      { kind: 'proposes', route: 'web', by: 'table' },
    ]));
  test('a judge took it, though its own sentence says how its session ended', () => {
    const said = routedOf({ route: { kind: 'judge' } }, { plan: 'succeeded', triage: 'succeeded' }, 'backend');
    assert.deepEqual(said('triage')[1], { kind: 'took', route: 'backend', by: 'judge' });
    assert.ok(!String(said('triage')[0]).includes('backend'), String(said('triage')[0]));
    assert.deepEqual(said('build-web'), ['skipped (triage: backend)', { kind: 'skipped', condition: 'triage', route: 'backend' }]);
  });
  test('a condition passed by took no route, so the nodes behind it name none, though its table would answer one', () => {
    const table = (after: string, routes: Record<string, string[]>) => ({
      after: [after],
      kind: 'condition' as const,
      routes,
      route: { kind: 'table' as const, from: 'scope.surface', table: { web: 'web', docs: 'docs' } },
    });
    const steps: StepSpec[] = [
      { ...step('plan'), produces: 'scope', output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
      { ...step('triage'), ...table('plan', { web: ['log'], docs: ['inner'] }) },
      { ...step('inner'), ...table('triage', { web: ['build-web'], docs: ['build-backend'] }) },
      step('build-web', ['inner']),
      step('build-backend', ['inner']),
      step('log', ['triage']),
    ];
    const said = routedOf({}, { plan: 'succeeded' }, undefined, steps);
    assert.deepEqual(said('inner'), ['skipped (triage: web)', { kind: 'skipped', condition: 'triage', route: 'web' }]);
    assert.deepEqual(['build-web', 'build-backend'].map(said), [
      ['skipped', undefined],
      ['skipped', undefined],
    ]);
  });
});

test('nemia get runs and nemia decide read a gated condition whose table answered as at its gate, waiting on you', () => {
  const gated = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s));
  const held = passOf({ filed: { plan: 'succeeded' }, steps: gated });
  const said = (name: string) =>
    (name === 'plan' ? { outcome: 'done', summary: 'did plan', artifacts: [], output: { surface: 'web' } } : undefined) satisfies
      | Closeout
      | undefined;
  const phaseOf = phases({ 't-plan': 'succeeded' });
  const l = listing({ steps: gated, run: held.run, phaseOf, closeoutOf: said, askedCloseout: () => true });
  const triage = l.steps.find((s) => s.name === 'triage');
  assert.equal(triage?.message, 'awaiting approval · proposes web');
  assert.equal(triage?.reason, 'AwaitingApproval');
  assert.deepEqual(l.waitingOnYou, ['triage']);
  assert.deepEqual(onYouWords(l), ['approve triage']);
  assert.ok(triage?.note?.includes(`nemia approve ${held.run.id} triage`), triage?.note);
  assert.ok(triage?.note?.includes(`nemia retry ${held.run.id} plan`), triage?.note);
  const d = decision(aRead(gated, held.run, { phaseOf, signedOff: said, asked: () => true }), () => false);
  assert.equal(d.kind, 'awaiting');
  assert.ok(d.kind === 'awaiting' && d.awaitingApproval.includes('triage'));
});

test('a table with no row for what its producer said reads unsigned, and nothing after it runs', () => {
  const { a, words } = passOf({ filed: { plan: 'succeeded' }, surface: 'mobile' });
  assert.equal(words.triage, 'unsigned');
  assert.deepEqual(a.ready, []);
  assert.equal(a.status, 'waiting');
});

test('a gated condition holds its answered route for a person, and files on the approval', () => {
  const gated = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s));
  const held = passOf({ filed: { plan: 'succeeded' }, steps: gated });
  assert.equal(held.words.triage, 'awaiting approval');
  assert.deepEqual(held.a.ready, []);
  assert.equal(held.a.status, 'awaiting approval');
  held.run.approvals = [{ step: 'triage', try: 1, at: '2026-01-01T00:00:00Z' }];
  const approved = assess(
    aRead(gated, held.run, {
      phaseOf: phases({ 't-plan': 'succeeded' }),
      signedOff: (n) => (n === 'plan' ? { outcome: 'done', summary: 's', artifacts: [], output: { surface: 'web' } } : undefined),
    }),
  );
  assert.deepEqual(approved.ready, ['build-web', 'log']);
});

test('a gated condition on a route that starts no node holds the run awaiting approval, and it succeeds on the approval, filing nothing', () => {
  const gated = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s));
  const held = passOf({ filed: { plan: 'succeeded' }, surface: 'docs', steps: gated });
  assert.deepEqual([held.a.ready, held.a.send], [[], []]);
  assert.deepEqual(
    ['build-web', 'build-backend', 'log', 'notes'].map((n) => held.words[n]),
    ['skipped', 'skipped', 'skipped', 'skipped'],
  );
  assert.equal(held.a.status, 'awaiting approval');
  held.run.approvals = [{ step: 'triage', try: 1, at: '2026-01-01T00:00:00Z' }];
  const approved = assess(
    aRead(gated, held.run, {
      phaseOf: phases({ 't-plan': 'succeeded' }),
      signedOff: (n) => (n === 'plan' ? { outcome: 'done', summary: 's', artifacts: [], output: { surface: 'docs' } } : undefined),
    }),
  );
  assert.deepEqual([approved.ready, approved.send], [[], []]);
  assert.equal(approved.status, 'succeeded');
});

test('a workflow node on the route taken is due its card, then reads sent and satisfies what follows', () => {
  const routed = TRIAGE.map((s) => (s.name === 'build-backend' ? { ...s, kind: 'workflow' as const, workflow: 'build' } : s));
  const due = passOf({ filed: { plan: 'succeeded', log: 'succeeded' }, surface: 'backend', steps: routed });
  assert.deepEqual(due.a.send, ['build-backend']);
  assert.deepEqual(due.a.ready, [], 'a workflow node is sent, never filed as a session');
  const sent = passOf({
    filed: { plan: 'succeeded', log: 'succeeded' },
    surface: 'backend',
    steps: routed,
    records: { 'build-backend': { sent: { card: 'r-1-build-backend', at: '2026-01-01T00:00:00Z' } } },
  });
  assert.equal(sent.words['build-backend'], 'sent');
  assert.deepEqual(sent.a.send, []);
  assert.deepEqual(sent.a.ready, ['notes']);
});

test('a card node on the route taken is due its card like a workflow node, then reads sent', () => {
  const routed = TRIAGE.map((s) => (s.name === 'build-backend' ? { ...s, kind: 'card' as const, card: 'patch' as const } : s));
  const due = passOf({ filed: { plan: 'succeeded', log: 'succeeded' }, surface: 'backend', steps: routed });
  assert.deepEqual(due.a.send, ['build-backend']);
  assert.deepEqual(due.a.ready, [], 'a card node is sent, never filed as a session');
  const sent = passOf({
    filed: { plan: 'succeeded', log: 'succeeded' },
    surface: 'backend',
    steps: routed,
    records: { 'build-backend': { sent: { card: 'r-1-build-backend', at: '2026-01-01T00:00:00Z' } } },
  });
  assert.equal(sent.words['build-backend'], 'sent');
  assert.deepEqual(sent.a.send, []);
});

test('a node that sent an empty list says so, coded as sent, and never an arrow to nothing', () => {
  const at = '2026-01-01T00:00:00Z';
  const messageOf = (sent: StepRecord['sent']) => {
    const steps = TRIAGE.map((s) => (s.name === 'build-backend' ? { ...s, kind: 'card' as const, card: 'list' as const } : s));
    const { run: r } = passOf({ filed: { plan: 'succeeded' }, surface: 'backend', steps, records: { 'build-backend': { sent } } });
    const input = { steps, run: r, phaseOf: phases({ 't-plan': 'succeeded' }), closeoutOf: () => undefined, askedCloseout: () => true };
    const row = routedRows(input, listedWords(listingInput(input).read)).get('build-backend');
    assert.ok(row && 'message' in row);
    assert.equal(row.reason, 'Sent');
    return row.message;
  };
  assert.equal(messageOf({ cards: [], at }), SENT_NONE.cards);
  assert.equal(messageOf({ runs: [], at }), SENT_NONE.runs);
  assert.equal(messageOf({ cards: [{ card: 'a', act: 'create' }], at }), 'sent → a');
});

test('a condition is tried only while none of its followers is filed; a skipped node never', () => {
  const judged = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, route: { kind: 'judge' as const } } : s));
  const before = passOf({ filed: { plan: 'succeeded', triage: 'failed' }, steps: judged });
  assert.deepEqual(before.retryOf('triage').modes, ['continue', 'fresh']);
  const after = passOf({ filed: { plan: 'succeeded', triage: 'failed', log: 'running' }, steps: judged });
  assert.deepEqual(after.retryOf('triage').modes, [], 'a follower filed settles the route');
  const skipped = passOf({ filed: { plan: 'succeeded' } });
  assert.deepEqual(skipped.retryOf('build-backend').modes, []);
});

test('a workflow without the routing keys assesses exactly as before', () => {
  const r = run({ implement: 't-i', review: null });
  const { stepWords, due, ...a } = assess(aRead(STEPS, r, { phaseOf: phases({ 't-i': 'succeeded' }) }));
  assert.deepEqual([[...stepWords.keys()], due], [['implement', 'review'], { retry: [], round: [] }]);
  assert.deepEqual(a, {
    ready: ['review'],
    omit: [],
    send: [],
    check: [],
    retry: [],
    round: [],
    unreachable: [],
    status: 'running',
  });
  const done = assess(
    aRead(STEPS, run({ implement: 't-i', review: 't-r' }), { phaseOf: phases({ 't-i': 'succeeded', 't-r': 'succeeded' }) }),
  );
  assert.equal(done.status, 'succeeded');
  const broke = assess(aRead(STEPS, run({ implement: 't-i', review: null }), { phaseOf: phases({ 't-i': 'failed' }) }));
  assert.deepEqual([broke.unreachable, broke.status], [['review'], 'failed']);
});

describe("a run's listing stands no step itself: each step's standing is its assessment's, with the routing keys or without them", () => {
  const planted = (input: ListedInput, step: string) => {
    const given = listingInput(input);
    const assessed = assess(given.read);
    const l = listed({ ...given, assessed });
    assert.deepEqual(l, listed(given), 'the assessment handed in changes nothing the listing prints');
    const stepWords = new Map(assessed.stepWords).set(step, { status: 'exhausted', own: 'exhausted' });
    return { l, moved: listed({ ...given, assessed: { ...assessed, stepWords } }) };
  };
  test('a workflow with none of the routing keys: the words are the standings', () => {
    const r = run({ implement: 't-implement', review: null });
    const said = () => ({ outcome: 'done', summary: 'did implement', artifacts: [] }) satisfies Closeout;
    const { l, moved } = planted({ steps: STEPS, run: r, phaseOf: phases({ 't-implement': 'succeeded' }), closeoutOf: said }, 'implement');
    assert.notEqual(l.steps.find((s) => s.name === 'implement')?.message, 'rounds exhausted');
    assert.equal(moved.steps.find((s) => s.name === 'implement')?.message, 'rounds exhausted', 'the planted standing is what it says');
  });
  test('a routed workflow: its rows still routed over the standings', () => {
    const gated = TRIAGE.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s));
    const held = passOf({ filed: { plan: 'succeeded' }, steps: gated });
    const said = (name: string) =>
      (name === 'plan' ? { outcome: 'done', summary: 'did plan', artifacts: [], output: { surface: 'web' } } : undefined) satisfies
        | Closeout
        | undefined;
    const input = { steps: gated, run: held.run, phaseOf: phases({ 't-plan': 'succeeded' }), closeoutOf: said, askedCloseout: () => true };
    const { l, moved } = planted(input, 'plan');
    assert.equal(l.steps.find((s) => s.name === 'triage')?.message, 'awaiting approval · proposes web');
    assert.equal(l.steps.find((s) => s.name === 'build-backend')?.message, 'skipped (triage: web)');
    assert.equal(moved.steps.find((s) => s.name === 'plan')?.message, 'rounds exhausted', 'the planted standing is what it says');
  });
});
