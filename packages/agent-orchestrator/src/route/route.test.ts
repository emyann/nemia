/**
 * What load refuses of a workflow's routing (`routeRefusal`, called by `validate`), one row per refusal of the design's §1, each a
 * `WorkflowError` (an `Invalid`, exit code 2) — never its sentence; then the shapes of `route:` a step file reads (`parseWorkflow`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { validate } from '../workflow/validate.ts';
import { parseWorkflow, renderStep } from '../workflow/step-file.ts';
import { PARTS_SCHEMA } from '../parts/parts.ts';
import { CARDS_SCHEMA } from '../card-node/index.ts';
import { DEFAULT_ROUNDS, WorkflowError, type StepSpec } from '../step/step.ts';

const step = (name: string, after: string[] = []) => ({ name, after, body: `do ${name}` });

/** `plan` declares `surface`, a fact: the surface the change touches, one of three. */
const PLAN_SCHEMA = {
  type: 'object' as const,
  properties: { surface: { type: 'string', enum: ['web', 'backend', 'docs'] } },
  required: ['surface'],
  additionalProperties: false as const,
};
const TABLE = { kind: 'table' as const, from: 'plan.surface', table: { web: 'web', backend: 'backend', docs: 'docs' } };

/** plan → triage (a table over plan's surface, docs ends the run) → build-web | build-backend → notes. */
const TRIAGE = () => [
  { ...step('plan'), output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
  { ...step('triage', ['plan']), input: ['plan'], routes: ['web', 'backend', 'docs'], route: TABLE, ends: ['docs'] },
  { ...step('build-web', ['triage']), when: ['web'] },
  { ...step('build-backend', ['triage']), when: ['backend'] },
  step('notes', ['build-web', 'build-backend']),
];

/** The triage workflow with the step `name` replaced by what `change` makes of it, or added where it has none. */
const changed = (name: string, change: (s: StepSpec) => StepSpec, steps = TRIAGE()) =>
  steps.some((s) => s.name === name) ? steps.map((s) => (s.name === name ? change(s) : s)) : [...steps, change(step(name))];

/** The triage workflow with triage a judge on the reviewer, read-only (`dontAsk`), with what `keys` change of it. */
const judged = (keys: Partial<StepSpec> = {}) =>
  changed('triage', (s) => ({
    ...s,
    route: { kind: 'judge' },
    agent: { name: 'reviewer', keys: [], body: '', given: {} },
    permissionMode: 'dontAsk',
    ...keys,
  }));

/** `design` declares `parts` (the parts shape, as `x-shape` expands it) and `notes` something else. */
const PARTS_OUT = {
  file: 'design.schema.json',
  schema: {
    type: 'object' as const,
    properties: { parts: PARTS_SCHEMA, note: { type: 'string' } },
    required: ['parts', 'note'],
    additionalProperties: false as const,
  },
};

/** `design` declares `cards` (the cards shape) and `parts` (the parts shape). */
const CARDS_OUT = {
  file: 'design.schema.json',
  schema: {
    type: 'object' as const,
    properties: { cards: CARDS_SCHEMA, parts: PARTS_SCHEMA },
    required: ['cards', 'parts'],
    additionalProperties: false as const,
  },
};

/** design → a card node of `card` over `forEach`, a step of `design`'s. */
const edits = (card: 'create' | 'patch' | 'delete', forEach: string) => [
  { ...step('design'), output: CARDS_OUT },
  { ...step('edit', ['design']), card, forEach },
];

/** design → a node starting a run of `build` for each part of `forEach`, a step of `design`'s. */
const cut = (forEach: string, keys: Partial<StepSpec> = {}, after = ['design']) => [
  { ...step('design'), output: PARTS_OUT },
  { ...step('to-build', after), workflow: 'build', forEach, ...keys },
];

const refusedAtLoad = (steps: StepSpec[]) => {
  assert.throws(
    () => validate(steps),
    (e: unknown) => e instanceof WorkflowError && e.exitCode === 2,
  );
};

describe('load refuses a workflow whose routes do not close', () => {
  const rows: Array<[string, StepSpec[]]> = [
    ['a judge whose agent runs in a mode that writes', judged({ permissionMode: 'acceptEdits' })],
    ['a judge whose agent writes with its tools, unasked', judged({ permissionMode: 'auto', tools: ['Read', 'Edit'] })],
    ['a judge with no agent whose own fence writes', judged({ agent: undefined, permissionMode: 'auto' })],
    ['a judge on codex in a sandbox that writes', judged({ harness: 'codex', permissionMode: undefined, sandbox: 'workspace-write' })],
    [
      'a judge whose output declares route, which the run owes it',
      judged({ output: { file: 'o.json', schema: { ...PLAN_SCHEMA, properties: { route: { type: 'string' } }, required: ['route'] } } }),
    ],
    ['a when: naming a route the condition does not declare', changed('build-web', (s) => ({ ...s, when: ['mobile'] }))],
    ['a when: on a node that waits on no condition', changed('notes', (s) => ({ ...s, when: ['web'] }))],
    [
      'a when: on a node that waits on two conditions',
      changed('build-web', (s) => ({ ...s, after: ['triage', 'again'] }), [
        ...TRIAGE(),
        { ...step('again', ['plan']), input: ['plan'], routes: ['web', 'backend', 'docs'], route: TABLE, ends: ['backend', 'docs'] },
      ]),
    ],
    ['a when: naming a route the condition ends on', changed('build-web', (s) => ({ ...s, when: ['web', 'docs'] }))],
    ['a route nobody takes and not in ends:', changed('triage', (s) => ({ ...s, ends: [] }))],
    ['an ends: naming no route of the condition', changed('triage', (s) => ({ ...s, ends: ['docs', 'mobile'] }))],
    [
      'a workflow: node with an agent',
      changed('to-build', (s) => ({
        ...s,
        after: ['notes'],
        workflow: 'build',
        agent: { name: 'implementer', keys: [], body: '', given: {} },
      })),
    ],
    ['a workflow: node with a check', changed('to-build', (s) => ({ ...s, after: ['notes'], workflow: 'build', check: 'npm test' }))],
    ['a workflow: node with a gate', changed('to-build', (s) => ({ ...s, after: ['notes'], workflow: 'build', gate: true }))],
    ['a forEach: reading a step the node does not wait on', cut('design.parts', {}, [])],
    ['a forEach: reading a field its step does not declare', cut('design.cut')],
    ['a forEach: reading a field declared with another shape', cut('design.note')],
    [
      'a workflow node over a field declared with the cards shape',
      [
        { ...step('design'), output: CARDS_OUT },
        { ...step('to-build', ['design']), workflow: 'build', forEach: 'design.cards' },
      ],
    ],
    ['a card node over a field declared with the parts shape', edits('patch', 'design.parts')],
    [
      'a table key outside the field’s enum',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { ...TABLE.table, mobile: 'web' } } })),
    ],
    [
      'a value of the field’s enum with no row',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { web: 'web', backend: 'backend' } } })),
    ],
    [
      'a row whose route is not in routes:',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { ...TABLE.table, docs: 'mobile' } } })),
    ],
    [
      'a table reading a step the condition does not wait on',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, from: 'notes.surface' } })),
    ],
    ['a table reading a field its producer does not declare', changed('triage', (s) => ({ ...s, route: { ...TABLE, from: 'plan.size' } }))],
    [
      'a table over a field with no enum',
      changed('plan', (s) => ({
        ...s,
        output: { file: 'plan.schema.json', schema: { ...PLAN_SCHEMA, properties: { surface: { type: 'string' } } } },
      })),
    ],
    ['a check: on a table condition', changed('triage', (s) => ({ ...s, check: 'npm test' }))],
    ['a retries: on a table condition', changed('triage', (s) => ({ ...s, retries: 1 }))],
    ['a resume: on a table condition', changed('triage', (s) => ({ ...s, resume: 'plan' }))],
    ['a budget: on a table condition', changed('triage', (s) => ({ ...s, budget: 2 }))],
    [
      'a budget: on a script condition',
      changed('triage', (s) => ({ ...s, route: { kind: 'script', script: 'routes/pick.ts' }, budget: 2 })),
    ],
    [
      'a loop whose span holds a condition other than the looping step',
      [
        { ...step('plan'), output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
        {
          ...step('triage', ['plan']),
          input: ['plan'],
          routes: ['web', 'docs'],
          route: { ...TABLE, table: { web: 'web', backend: 'web', docs: 'docs' } },
          ends: ['docs'],
        },
        { ...step('build-web', ['triage']), when: ['web'] },
        { ...step('review', ['build-web']), loop: 'plan', rounds: DEFAULT_ROUNDS },
      ],
    ],
  ];
  for (const [name, steps] of rows) test(`REFUSED: ${name}`, () => refusedAtLoad(steps));
});

describe('load takes a workflow whose routes close', () => {
  const rows: Array<[string, StepSpec[]]> = [
    ['the triage workflow', TRIAGE()],
    ['a node after a condition with no when:, on every route', changed('log', (s) => ({ ...s, after: ['triage'] }))],
    [
      'a loop on one route, its target saying when:',
      changed(
        'review',
        (s) => ({ ...s, after: ['build-web'], loop: 'build-web', rounds: DEFAULT_ROUNDS }),
        TRIAGE().map((s) => (s.name === 'notes' ? { ...s, after: ['build-backend', 'review'] } : s)),
      ),
    ],
    ['a judge with a budget, on a read-only agent', judged({ budget: 2 })],
    ['a judge on an agent whose tools write nothing', judged({ permissionMode: 'auto', tools: ['Read', 'Grep'] })],
    ['a judge on codex, read-only', judged({ harness: 'codex', permissionMode: undefined, sandbox: 'read-only' })],
    ['a judge with no agent nor fence of its own, which a factory hires into', judged({ agent: undefined, permissionMode: undefined })],
    ['a workflow node on a route', changed('build-backend', (s) => ({ ...s, workflow: 'build' }))],
    ['a forEach: over a field declared with the parts shape', cut('design.parts')],
    ['a card node over a field declared with the cards shape', edits('create', 'design.cards')],
    ['a workflow without the routing keys', [step('implement'), step('review', ['implement'])]],
  ];
  for (const [name, steps] of rows) test(name, () => validate(steps));
});

/** A step file with `keys` in its frontmatter. */
const file = (keys: string) => `---\nplace: git\n${keys}\n---\nroute the change\n`;

describe('a step file reads route: in its three shapes, and refuses any other', () => {
  test('a table', () => {
    const s = parseWorkflow(
      'triage',
      file('after: plan\nroutes: [web, docs]\nroute: { from: plan.surface, table: { web: web, docs: docs } }'),
    );
    assert.deepEqual(s.route, { kind: 'table', from: 'plan.surface', table: { web: 'web', docs: 'docs' } });
    assert.deepEqual(s.routes, ['web', 'docs']);
  });
  test('a script', () => {
    const s = parseWorkflow('triage', file('routes: [web, docs]\nroute: { script: routes/pick.ts }'));
    assert.deepEqual(s.route, { kind: 'script', script: 'routes/pick.ts' });
  });
  test('a judge', () => {
    assert.deepEqual(parseWorkflow('triage', file('routes: [web, docs]\nroute: judge')).route, { kind: 'judge' });
  });
  test('when:, ends: and workflow:', () => {
    const s = parseWorkflow('w', file('after: triage\nwhen: [web, docs]\nworkflow: build'));
    assert.deepEqual([s.when, s.workflow], [['web', 'docs'], 'build']);
    const c = parseWorkflow('triage', file('routes: [web, docs]\nroute: judge\nends: [docs]'));
    assert.deepEqual(c.ends, ['docs']);
  });
  test('brief: on a workflow node; card: and relabel:, a patch node that edits labels, with a list or none, and create and delete with their list; a blank relabel: is refused as any blank key, since a template renders an empty parameter as no line', () => {
    const briefed = parseWorkflow('w', file('after: triage\nwhen: [web]\nworkflow: build\nbrief: card'));
    assert.deepEqual([briefed.workflow, briefed.brief, briefed.card], ['build', 'card', undefined]);
    const back = parseWorkflow('b', file('after: triage\nwhen: [docs]\ncard: patch\nrelabel: [team.example/stage=backlog, ready-]'));
    assert.deepEqual(
      [back.card, back.workflow, back.relabel, back.forEach],
      ['patch', undefined, ['team.example/stage=backlog', 'ready-'], undefined],
    );
    assert.throws(() => parseWorkflow('b', file("after: triage\nwhen: [docs]\ncard: patch\nrelabel: ''")), WorkflowError);
    const listed = parseWorkflow('l', file('after: plan\ncard: patch\nforEach: plan.cards'));
    assert.deepEqual([listed.card, listed.forEach], ['patch', 'plan.cards']);
    for (const verb of ['create', 'delete'])
      assert.equal(parseWorkflow('l', file(`after: plan\ncard: ${verb}\nforEach: plan.cards`)).card, verb);
  });
  const refused: Array<[string, string]> = [
    ['a word that is no eval', 'routes: [web, docs]\nroute: table'],
    ['a map with neither from and table nor script', 'routes: [web, docs]\nroute: { judge: true }'],
    ['a table with no field', 'routes: [web, docs]\nroute: { from: plan, table: { web: web } }'],
    ['a table that is no map', 'routes: [web, docs]\nroute: { from: plan.surface, table: web }'],
    ['a script naming no file', "routes: [web, docs]\nroute: { script: '' }"],
    ['routes: with one route', 'routes: [web]\nroute: judge'],
    ['routes: with no route:', 'routes: [web, docs]'],
    ['route: with no routes:', 'route: judge'],
    ['ends: on a step that is no condition', 'ends: [docs]'],
    ['a route that is no word', 'routes: [Web, docs]\nroute: judge'],
    ['a workflow: that is no name', 'workflow: ../build'],
    ['a card: that is no word of its list', 'workflow: build\ncard: copied'],
    ['a card node that names a workflow', 'workflow: build\ncard: patch'],
    ['the retired card: backlog, which card: patch says now', 'card: backlog\nrelabel: [ready-]'],
    ['card: create with no forEach:', 'card: create'],
    ['card: delete with no forEach:', 'card: delete'],
    ['relabel: on card: create', 'card: create\nforEach: plan.cards\nrelabel: [ready-]'],
    ['relabel: on card: delete', 'card: delete\nforEach: plan.cards\nrelabel: [ready-]'],
    ['relabel: beside the forEach: of a patch over a list', 'card: patch\nforEach: plan.cards\nrelabel: [ready-]'],
    ['the retired card: given, which brief: card says now', 'workflow: build\ncard: given'],
    ['the retired card: routed, which is the default now', 'workflow: build\ncard: routed'],
    ['a brief: that is no word of its list', 'workflow: build\nbrief: copied'],
    ['a brief: on a step with no workflow', 'brief: card'],
    ['a forEach: on a step with no workflow', 'forEach: design.parts'],
    ['a forEach: beside a brief:', 'workflow: build\nforEach: design.parts\nbrief: card'],
    ['a forEach: that names no field', 'workflow: build\nforEach: design'],
    ['relabel: on a node that is no card node', 'workflow: build\nrelabel: [ready-]'],
    ['relabel: with an item that is no edit', 'card: patch\nrelabel: [ready]'],
    ['relabel: editing one key twice', 'card: patch\nrelabel: [a=b, a-]'],
    ['relabel: setting a key Nemia sets itself', 'card: patch\nrelabel: [workflow=build]'],
    ['unlabel:, the key relabel: took the place of', 'card: patch\nunlabel: [ready]'],
  ];
  for (const [name, keys] of refused) {
    test(`REFUSED: ${name}`, () =>
      assert.throws(
        () => parseWorkflow('triage', file(keys)),
        (e: unknown) => e instanceof WorkflowError && e.exitCode === 2,
      ));
  }
});

describe('a step file with the routing keys renders to a file that reads back as the same step', () => {
  for (const keys of [
    'after: plan\nroutes: [web, docs]\nroute: { from: plan.surface, table: { web: web, docs: docs } }\nends: [docs]',
    'routes: [web, docs]\nroute: { script: routes/pick.ts }',
    'routes: [web, docs]\nroute: judge',
    'after: triage\nwhen: [web]\nworkflow: build',
    'after: triage\nwhen: [web]\nworkflow: build\nbrief: card',
    'after: triage\nwhen: [web]\ncard: patch\nrelabel: [team.example/stage=backlog, ready-]',
    'after: plan\ncard: create\nforEach: plan.cards',
  ]) {
    test(keys.split('\n').join('; '), () => {
      const read = parseWorkflow('triage', file(keys));
      assert.deepEqual(parseWorkflow('triage', renderStep(read)), read);
    });
  }
});
