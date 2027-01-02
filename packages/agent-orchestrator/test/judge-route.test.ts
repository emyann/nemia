/**
 * A judge (`route: judge`): filed as a step, its signed closeout's `route` routes the nodes after it, and a closeout without one is
 * unsigned (`owedFields`); its closeout schema owes `route` over its routes (`closeoutSchemaOf`); its brief names each route's targets
 * (`judgeSection`); and a start refuses one that nothing hired, which load left to a hire (`stepSetRefusal`). Pure: the engine's view of
 * each task is handed in.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { assess } from '../src/tick/assess.ts';
import { runWords } from '../src/route/routed/routed-words.ts';
import { closeoutSchemaOf, type Closeout } from '../src/closeout/closeout.ts';
import { composeBrief } from '../src/brief/brief.ts';
import { listing } from '../src/list/list.ts';
import { stepSetRefusal, validate } from '../src/workflow/validate.ts';
import type { Run, TaskPhase } from '../src/record/record.ts';
import type { StepSpec } from '../src/step/step.ts';
import { aRead, listingInput, phases, run, step } from './assessed.ts';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { workflowTargets } from '../src/tick/told.verb.ts';

const READER = { name: 'reviewer', keys: [], body: 'Read the change and choose.', given: {} };

/** plan → triage (a judge on a read-only agent; docs ends the run) → build-web | to-backend (a card for backend). */
const JUDGED: StepSpec[] = [
  step('plan'),
  {
    ...step('triage', ['plan']),
    kind: 'condition' as const,
    routes: { web: ['build-web'], backend: ['to-backend'], docs: [] },
    route: { kind: 'judge' },
    agent: READER,
    permissionMode: 'dontAsk',
  },
  { ...step('build-web', ['triage']), body: 'Build the web change.\n\nThen test it.' },
  { ...step('to-backend', ['triage']), kind: 'workflow' as const, body: 'Hand the backend change on.', workflow: 'backend' },
];

/** The steps as their files write them: a node a route starts says no `after:`, since the order is worked out from the route. */
const WRITTEN = JUDGED.map((s) => (s.name === 'build-web' || s.name === 'to-backend' ? { ...s, after: [] } : s));

/** One pass over `steps`: those of `filed` filed, triage signed with `output` when it succeeded. */
const passOf = (
  filed: Record<string, TaskPhase>,
  output?: Record<string, unknown>,
  { steps = JUDGED, approvals }: { steps?: StepSpec[]; approvals?: Run['approvals'] } = {},
) => {
  const r = run(Object.fromEntries(steps.map((s) => [s.name, s.name in filed ? `t-${s.name}` : null])));
  if (approvals !== undefined) r.approvals = approvals;
  const phaseOf = phases(Object.fromEntries(Object.entries(filed).map(([n, p]) => [`t-${n}`, p])));
  const said = (name: string) =>
    (filed[name] === 'succeeded'
      ? { outcome: 'done', summary: `did ${name}`, artifacts: [], ...(name === 'triage' && output ? { output } : {}) }
      : undefined) satisfies Closeout | undefined;
  const asked = () => true;
  return {
    a: assess(aRead(steps, r, { phaseOf, signedOff: said, asked })),
    words: Object.fromEntries(runWords(steps, r, phaseOf, said, asked)),
    rows: listing(listingInput({ steps, run: r, phaseOf, closeoutOf: said, askedCloseout: asked })).steps,
  };
};

describe('a judge is filed as a step, and its signed route routes the nodes after it', () => {
  test('the workflow loads', () => validate(WRITTEN));
  test('plan signed: the judge is filed, as a step is', () => {
    assert.deepEqual(passOf({ plan: 'succeeded' }).a.ready, ['triage']);
  });
  test('the judge signed route web: build-web is filed, the card for backend is skipped', () => {
    const { a, words } = passOf({ plan: 'succeeded', triage: 'succeeded' }, { route: 'web' });
    assert.deepEqual(a.ready, ['build-web']);
    assert.deepEqual(a.send, []);
    assert.equal(words['to-backend'], 'skipped');
  });
  test('the judge signed route backend: the card is due, build-web skipped', () => {
    const { a, words } = passOf({ plan: 'succeeded', triage: 'succeeded' }, { route: 'backend' });
    assert.deepEqual([a.ready, a.send], [[], ['to-backend']]);
    assert.equal(words['build-web'], 'skipped');
  });
  test('a closeout with no route is unsigned, and nothing after the judge starts', () => {
    const { a, words } = passOf({ plan: 'succeeded', triage: 'succeeded' }, {});
    assert.equal(words.triage, 'unsigned');
    assert.deepEqual([a.ready, a.send], [[], []]);
  });
  test('a closeout naming a route the judge does not declare is unsigned, never a route', () => {
    const { a, words } = passOf({ plan: 'succeeded', triage: 'succeeded' }, { route: 'mobile' });
    assert.equal(words.triage, 'unsigned');
    assert.deepEqual([a.ready, a.send], [[], []]);
  });
});

/** The judge gated, and `report` after plan and the card for backend: a join that would start were the card skipped too soon. */
const GATED: StepSpec[] = [
  ...JUDGED.map((s) => (s.name === 'triage' ? { ...s, gate: true as const } : s)),
  step('report', ['plan', 'to-backend']),
];

describe('a judge with a gate waits at it on the route it signed', () => {
  const filed = { plan: 'succeeded', triage: 'succeeded' } as const;
  const approvals = [{ step: 'triage', try: 1, at: '2026-01-01T00:00:00Z' }];

  test('it signed a route it declares: it awaits approval, proposes the route, and nothing after it starts', () => {
    const { a, words, rows } = passOf(filed, { route: 'web' }, { steps: GATED });
    assert.equal(words.triage, 'awaiting approval');
    assert.deepEqual([a.ready, a.send, a.status], [[], [], 'awaiting approval']);
    const row = rows.find((s) => s.name === 'triage');
    assert.deepEqual(row?.route, { kind: 'proposes', route: 'web', by: 'judge' });
    assert.ok(row?.message.includes('proposes web'), row?.message);
  });
  test('approved: the route is taken, and the join behind the card it skips starts', () => {
    const { a, words } = passOf(filed, { route: 'web' }, { steps: GATED, approvals });
    assert.deepEqual([a.ready, a.send], [['build-web', 'report'], []]);
    assert.equal(words['to-backend'], 'skipped');
  });
  for (const [says, output] of [
    ['no route', {}],
    ['a route it does not declare', { route: 'mobile' }],
  ] as const)
    test(`it signed ${says}: it stays unsigned, and nothing after it starts`, () => {
      const { a, words } = passOf(filed, output, { steps: GATED });
      assert.equal(words.triage, 'unsigned');
      assert.deepEqual([a.ready, a.send], [[], []]);
    });
});

test("a judge's closeout schema owes route, one of its routes; no other step's does", () => {
  const [plan, triage] = JUDGED;
  assert.ok(plan && triage);
  const schema = closeoutSchemaOf(triage, JUDGED);
  assert.deepEqual(schema.properties.route, { type: 'string', enum: ['web', 'backend', 'docs'] });
  assert.ok(schema.required.includes('route'));
  assert.equal(closeoutSchemaOf(plan, JUDGED).properties.route, undefined);
});

test("a judge's brief names each route's targets, and the route it ends on", () => {
  const [plan, triage] = JUDGED;
  assert.ok(plan && triage);
  const brief = composeBrief(triage, run({ plan: 't-plan', triage: null }), JUDGED);
  assert.match(brief, /`web`: the step build-web: Build the web change\./);
  assert.match(brief, /`backend`: a run of the workflow backend \(to-backend: Hand the backend change on\.\)/);
  assert.match(brief, /`docs`: ends the run/);
  assert.doesNotMatch(composeBrief(plan, run({ plan: null }), JUDGED), /routes you choose between/);
});

test("a judge's brief describes a workflow it routes to by that workflow's description and body, read beside the run's own", () => {
  const [, triage] = JUDGED;
  assert.ok(triage);
  const team = scratch('judge-targets');
  fs.mkdirSync(path.join(team, 'backend'), { recursive: true });
  fs.writeFileSync(
    path.join(team, 'backend', 'WORKFLOW.md'),
    '---\ndescription: Build a backend change to main.\n---\nFor a change to the backend alone.\n',
  );
  const r = { ...run({ plan: 't-plan', triage: null }), workflowDir: path.join(team, 'triage') };
  const targets = workflowTargets(r, JUDGED, triage);
  assert.deepEqual(Object.keys(targets), ['backend']);
  const filing = [...JUDGED, { ...step('file', ['triage']), kind: 'card' as const, forEach: 'plan.changes', workflow: 'web' }];
  fs.mkdirSync(path.join(team, 'web'));
  fs.writeFileSync(path.join(team, 'web', 'WORKFLOW.md'), '---\ndescription: Build a web change to main.\n---\n');
  assert.deepEqual(Object.keys(workflowTargets(r, filing, triage)), ['backend'], 'a card node files cards for a workflow, and starts none');
  const none = [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const;
  const brief = composeBrief(triage, r, JUDGED, ...none, { targets });
  assert.match(brief, /a run of the workflow backend \(to-backend: Build a backend change to main\.\)/);
  assert.match(brief, /### backend\n\nFor a change to the backend alone\./, 'its body, under its name');
});

test('a judge load left to a hire is refused at start while nothing hired it, and taken once a read-only agent is', () => {
  const unhired = JUDGED.map((s) => (s.name === 'triage' ? { ...s, agent: undefined, permissionMode: undefined } : s));
  validate(WRITTEN.map((s) => (s.name === 'triage' ? { ...s, agent: undefined, permissionMode: undefined } : s)));
  assert.notEqual(stepSetRefusal(unhired), undefined);
  assert.equal(stepSetRefusal(JUDGED), undefined);
});
