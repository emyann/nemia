/**
 * What load refuses of a workflow's routing (`routeRefusal` and `startsRefusal`, called by `validate`), one row per refusal, each a
 * `WorkflowError` (an `Invalid`, exit code 2) at the step and the key to mend — never its sentence; then the shapes of `routes:` and
 * `route:` a node file reads (`parseWorkflow`), and the keys a kind does not take.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { validate } from '../workflow/validate.ts';
import { parseWorkflow, renderStep } from '../workflow/step-file.ts';
import { PARTS_SCHEMA } from '../parts/parts.ts';
import { CHANGES_SCHEMA } from '../changes/index.ts';
import { DEFAULT_ROUNDS, WorkflowError, type StepSpec } from '../step/step.ts';

const step = (name: string, after: string[] = []) => ({ name, kind: 'step' as const, after, body: `do ${name}` });

/** `plan` declares `surface`, a fact: the surface the change touches, one of three. */
const PLAN_SCHEMA = {
  type: 'object' as const,
  properties: { surface: { type: 'string', enum: ['web', 'backend', 'docs'] } },
  required: ['surface'],
  additionalProperties: false as const,
};
const TABLE = { kind: 'table' as const, from: 'scope.surface', table: { web: 'web', backend: 'backend', docs: 'docs' } };

/** plan → triage (a table over plan's surface, docs ends the run) → build-web | build-backend → notes. */
const TRIAGE = () => [
  { ...step('plan'), produces: 'scope', output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
  {
    ...step('triage'),
    kind: 'condition' as const,
    routes: { web: ['build-web'], backend: ['build-backend'], docs: [] as string[] },
    route: TABLE,
  },
  step('build-web'),
  step('build-backend'),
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

/** `design` declares `changes` (the changes shape) and `parts` (the parts shape). */
const CHANGES_OUT = {
  file: 'design.schema.json',
  schema: {
    type: 'object' as const,
    properties: { changes: CHANGES_SCHEMA, parts: PARTS_SCHEMA },
    required: ['changes', 'parts'],
    additionalProperties: false as const,
  },
};

/** design → a card node of `card` over `forEach`, a step of `design`'s. */
const edits = (forEach: string) => [
  { ...step('design'), produces: 'design', output: CHANGES_OUT },
  { ...step('edit'), kind: 'card' as const, forEach },
];

/** design → a node starting a run of `build` for each part of `forEach`, a step of `design`'s. */
const cut = (forEach: string, keys: Partial<StepSpec> = {}) => [
  { ...step('design'), produces: 'design', output: PARTS_OUT },
  { ...step('to-build'), kind: 'workflow' as const, workflow: 'build', forEach, ...keys },
];

/** A page that hands back `scope` where a step of `steps` produces it, so a workflow that reads it nowhere leaves no gap. */
const page = (steps: StepSpec[]) => ({ takes: [], handsBack: steps.some((s) => s.produces === 'scope') ? ['scope'] : [] });

/** That load refuses `steps` for an invalid value at each of `fields`, in the order found, and nothing else. */
const refusedAtLoad = (steps: StepSpec[], ...fields: string[]) => {
  assert.throws(
    () => validate(steps, page(steps)),
    (e: unknown) => {
      assert.ok(e instanceof WorkflowError);
      assert.equal(e.exitCode, 2);
      assert.deepEqual(
        e.causes.map((cause) => [cause.reason, cause.field]),
        fields.map((field) => ['FieldValueInvalid', field]),
      );
      return true;
    },
  );
};

describe('load refuses a workflow whose routes do not close', () => {
  const another = {
    ...step('again'),
    kind: 'condition' as const,
    routes: { web: ['build-web'], docs: [] as string[] },
    route: TABLE,
  };
  const rows: Array<[string, string, StepSpec[]]> = [
    ['a judge whose agent runs in a mode that writes', 'steps[triage].route', judged({ permissionMode: 'acceptEdits' })],
    [
      'a judge whose agent writes with its tools, unasked',
      'steps[triage].route',
      judged({ permissionMode: 'auto', tools: ['Read', 'Edit'] }),
    ],
    ['a judge with no agent whose own fence writes', 'steps[triage].route', judged({ agent: undefined, permissionMode: 'auto' })],
    [
      'a judge on codex in a sandbox that writes',
      'steps[triage].route',
      judged({ harness: 'codex', permissionMode: undefined, sandbox: 'workspace-write' }),
    ],
    [
      'a judge whose output declares route, which the run owes it',
      'steps[triage].output',
      judged({ output: { file: 'o.json', schema: { ...PLAN_SCHEMA, properties: { route: { type: 'string' } }, required: ['route'] } } }),
    ],
    [
      'a route that starts no node of the workflow',
      'steps[triage].routes',
      changed('triage', (s) => ({ ...s, routes: { ...s.routes, web: ['mobile'] } })),
    ],
    [
      'a node that waits on a condition no route of it starts',
      'steps[notes].after',
      changed('notes', (s) => ({ ...s, after: ['build-web', 'triage'] })),
    ],
    ['a node that two conditions start', 'steps[again].routes', [...TRIAGE(), another]],
    ['a node named end, the word a route ends the run by', 'steps[end]', [...TRIAGE(), step('end')]],
    [
      'a table row whose route is not in routes:',
      'steps[triage].route',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { ...TABLE.table, docs: 'mobile' } } })),
    ],
    ['a forEach: reading a thing no node produces', 'steps[to-build].forEach', cut('nothing.parts')],
    ['a forEach: reading a field its step does not declare', 'steps[to-build].forEach', cut('design.cut')],
    ['a forEach: reading a field declared with another shape', 'steps[to-build].forEach', cut('design.note')],
    [
      'a workflow node over a field declared with the changes shape',
      'steps[to-build].forEach',
      [
        { ...step('design'), produces: 'design', output: CHANGES_OUT },
        { ...step('to-build'), kind: 'workflow' as const, workflow: 'build', forEach: 'design.changes' },
      ],
    ],
    ['a card node over a field declared with the parts shape', 'steps[edit].forEach', edits('design.parts')],
    [
      'a table key outside the field’s enum',
      'steps[triage].route',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { ...TABLE.table, mobile: 'web' } } })),
    ],
    [
      'a value of the field’s enum with no row',
      'steps[triage].route',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, table: { web: 'web', backend: 'backend' } } })),
    ],
    [
      'a table reading a field its producer does not declare',
      'steps[triage].route',
      changed('triage', (s) => ({ ...s, route: { ...TABLE, from: 'scope.size' } })),
    ],
    [
      'a table over a field with no enum',
      'steps[triage].route',
      changed('plan', (s) => ({
        ...s,
        output: { file: 'plan.schema.json', schema: { ...PLAN_SCHEMA, properties: { surface: { type: 'string' } } } },
      })),
    ],
    ['a check: on a table condition', 'steps[triage].check', changed('triage', (s) => ({ ...s, check: 'npm test' }))],
    ['a retries: on a table condition', 'steps[triage].retries', changed('triage', (s) => ({ ...s, retries: 1 }))],
    ['a resume: on a table condition', 'steps[triage].resume', changed('triage', (s) => ({ ...s, resume: 'plan' }))],
    ['a budget: on a table condition', 'steps[triage].budget', changed('triage', (s) => ({ ...s, budget: 2 }))],
    [
      'a budget: on a script condition',
      'steps[triage].budget',
      changed('triage', (s) => ({ ...s, route: { kind: 'script', script: 'routes/pick.ts' }, budget: 2 })),
    ],
    [
      'a loop whose span holds a condition other than the looping step',
      'steps[review].loop',
      [
        { ...step('plan'), produces: 'scope', output: { file: 'plan.schema.json', schema: PLAN_SCHEMA } },
        {
          ...step('triage'),
          kind: 'condition' as const,
          routes: { web: ['build-web'], docs: [] as string[] },
          route: { ...TABLE, table: { web: 'web', backend: 'web', docs: 'docs' } },
        },
        step('build-web'),
        { ...step('review', ['build-web']), loop: 'plan', rounds: DEFAULT_ROUNDS },
      ],
    ],
  ];
  for (const [name, field, steps] of rows) test(`REFUSED: ${name}`, () => refusedAtLoad(steps, field));
  test('REFUSED: a loop whose span holds a node a route starts, other than its target, beside the node waiting on two', () =>
    refusedAtLoad(
      [
        step('draft'),
        {
          ...step('ask'),
          kind: 'condition' as const,
          routes: { go: ['polish'], stop: [] },
          route: { kind: 'script', script: 'routes/pick.ts' },
        },
        step('polish', ['draft']),
        { ...step('review', ['polish']), loop: 'draft', rounds: DEFAULT_ROUNDS },
      ],
      'steps[polish].after',
      'steps[review].loop',
    ));
});

describe('load takes a workflow whose routes close', () => {
  const rows: Array<[string, StepSpec[]]> = [
    ['the triage workflow', TRIAGE()],
    ['a node that two routes of one condition start', changed('triage', (s) => ({ ...s, routes: { ...s.routes, docs: ['build-web'] } }))],
    [
      'a loop on one route, its target started by it',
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
    ['a workflow node on a route', changed('build-backend', (s) => ({ ...s, kind: 'workflow' as const, workflow: 'build' }))],
    ['a forEach: over a field declared with the parts shape', cut('design.parts')],
    ['a card node over a field declared with the changes shape', edits('design.changes')],
    ['a workflow without a condition', [step('implement'), step('review', ['implement'])]],
  ];
  for (const [name, steps] of rows) test(name, () => validate(steps, page(steps)));
});

/** A node file of `kind` with `keys` in its frontmatter. */
const file = (keys: string, kind = 'step') => `---\nkind: ${kind}\nplace: git\n${keys}\n---\nroute the change\n`;

/** A node file of `kind`, which has no key but the ones `keys` says. */
const bare = (kind: string, keys: string) => parseWorkflow('n', file(keys, kind));

describe('a node file reads routes: and route: in their shapes, and refuses any other', () => {
  const SAYS = 'routes: { web: build-web, docs: end }';
  test('a table', () => {
    const s = parseWorkflow(
      'triage',
      file(
        'after: plan\nroutes: { web: build-web, docs: end }\nroute: { from: plan.surface, table: { web: web, docs: docs } }',
        'condition',
      ),
    );
    assert.deepEqual(s.route, { kind: 'table', from: 'plan.surface', table: { web: 'web', docs: 'docs' } });
    assert.deepEqual(s.routes, { web: ['build-web'], docs: [] });
    assert.equal(s.kind, 'condition');
  });
  test('a script', () => {
    const s = parseWorkflow('triage', file(`${SAYS}\nroute: { script: routes/pick.ts }`, 'condition'));
    assert.deepEqual(s.route, { kind: 'script', script: 'routes/pick.ts' });
  });
  test('a judge', () => {
    assert.deepEqual(parseWorkflow('triage', file(`${SAYS}\nroute: judge`, 'condition')).route, { kind: 'judge' });
  });
  test('a route that starts several nodes, and one that ends the run', () => {
    const s = parseWorkflow('triage', file('routes: { web: [build-web, handoff], docs: end }\nroute: judge', 'condition'));
    assert.deepEqual(s.routes, { web: ['build-web', 'handoff'], docs: [] });
  });
  test('workflow:, brief: and relabel: on their own kinds, a card node with a list or none', () => {
    const briefed = bare('workflow', 'workflow: build\nbrief: card');
    assert.deepEqual([briefed.workflow, briefed.brief], ['build', 'card']);
    const back = bare('card', 'relabel: [team.example/stage=backlog, ready-]');
    assert.deepEqual([back.workflow, back.relabel, back.forEach], [undefined, ['team.example/stage=backlog', 'ready-'], undefined]);
    assert.throws(() => bare('card', "relabel: ''"), WorkflowError);
    const listed = bare('card', 'after: plan\nforEach: plan.changes');
    assert.deepEqual([listed.kind, listed.forEach, listed.workflow], ['card', 'plan.changes', undefined]);
    assert.equal(bare('card', 'forEach: plan.changes\nworkflow: triage').workflow, 'triage');
  });
  const refused: Array<[string, string, string]> = [
    ['a word that is no eval', 'condition', `${SAYS}\nroute: table`],
    ['a map with neither from and table nor script', 'condition', `${SAYS}\nroute: { judge: true }`],
    ['a table with no field', 'condition', `${SAYS}\nroute: { from: plan, table: { web: web } }`],
    ['a table that is no map', 'condition', `${SAYS}\nroute: { from: plan.surface, table: web }`],
    ['a script naming no file', 'condition', `${SAYS}\nroute: { script: '' }`],
    ['routes: with one route', 'condition', 'routes: { web: build-web }\nroute: judge'],
    ['routes: as the former list of words', 'condition', 'routes: [web, docs]\nroute: judge'],
    ['routes: starting a node a route cannot name', 'condition', 'routes: { web: "a b", docs: end }\nroute: judge'],
    ['a route that starts nodes and ends the run', 'condition', 'routes: { web: [a, end], docs: end }\nroute: judge'],
    ['a route that starts one node twice', 'condition', 'routes: { web: [a, a], docs: end }\nroute: judge'],
    ['a condition with routes: and no route:', 'condition', SAYS],
    ['a condition with route: and no routes:', 'condition', 'route: judge'],
    ['a route that is no word', 'condition', 'routes: { Web: a, docs: end }\nroute: judge'],
    ['a workflow: that is no name', 'workflow', 'workflow: ../build'],
    ['the retired card: patch, which a card node no longer says', 'card', 'card: patch\nrelabel: [ready-]'],
    ['the retired card: create over a list of changes', 'card', 'card: create\nforEach: plan.changes'],
    ['the retired card: backlog', 'card', 'card: backlog\nrelabel: [ready-]'],
    ['relabel: beside the forEach: of a card node over a list', 'card', 'forEach: plan.changes\nrelabel: [ready-]'],
    ['workflow: on a card node that sends its card back', 'card', 'workflow: build\nrelabel: [ready-]'],
    ['relabel: on a step that is no card node', 'step', 'relabel: [ready-]'],
    ['the retired card: given, which brief: card says now', 'workflow', 'workflow: build\ncard: given'],
    ['a brief: that is no word of its list', 'workflow', 'workflow: build\nbrief: copied'],
    ['a forEach: beside a brief:', 'workflow', 'workflow: build\nforEach: design.parts\nbrief: card'],
    ['a forEach: that names no field', 'workflow', 'workflow: build\nforEach: design'],
    ['relabel: with an item that is no edit', 'card', 'relabel: [ready]'],
    ['relabel: editing one key twice', 'card', 'relabel: [a=b, a-]'],
    ['relabel: setting a key Nemia sets itself', 'card', 'relabel: [workflow=build]'],
    ['unlabel:, the key relabel: took the place of', 'card', 'relabel: [ready-]\nunlabel: [ready]'],
    ['a workflow node that lacks workflow:', 'workflow', 'after: plan'],
    ['a node that says no kind', '', 'after: plan'],
    ['a kind that is no kind of node', 'branch', 'after: plan'],
  ];
  for (const [name, kind, keys] of refused) {
    test(`REFUSED: ${name}`, () =>
      assert.throws(
        () => parseWorkflow('triage', kind === '' ? `---\nplace: git\n${keys}\n---\nroute the change\n` : file(keys, kind)),
        (e: unknown) => e instanceof WorkflowError && e.exitCode === 2,
      ));
  }
});

describe('a node file refuses a key its kind does not take, naming the key and the kinds that take it', () => {
  const rows: Array<[string, string, string, string]> = [
    ['an agent on a workflow node', 'workflow', 'workflow: build\nagent: implementer', 'agent'],
    ['a check on a wait node', 'wait', 'waitsFor: [ci]\ncheck: npm test', 'check'],
    ['routes on a card node', 'card', 'relabel: [ready-]\nroutes: { a: b, c: end }', 'routes'],
    ['a workflow on a step', 'step', 'workflow: build', 'workflow'],
    ['a run on a step', 'step', 'run: ls', 'run'],
    ['a forEach on a condition', 'condition', 'forEach: a.b\nroutes: { a: b, c: end }\nroute: judge', 'forEach'],
  ];
  for (const [name, kind, keys, key] of rows) {
    test(`REFUSED: ${name}`, () =>
      assert.throws(
        () => parseWorkflow('n', file(keys, kind)),
        (e: unknown) => {
          assert.ok(e instanceof WorkflowError);
          assert.equal(e.exitCode, 2);
          assert.deepEqual(
            e.causes.map(({ reason, field }) => [reason, field]),
            [['FieldValueInvalid', key]],
          );
          return true;
        },
      ));
  }
});

describe('a node file with the routing keys renders to a file that reads back as the same node', () => {
  for (const [kind, keys] of [
    ['condition', 'after: plan\nroutes: { web: build-web, docs: end }\nroute: { from: plan.surface, table: { web: web, docs: docs } }'],
    ['condition', 'routes: { web: [a, b], docs: end }\nroute: { script: routes/pick.ts }'],
    ['condition', 'routes: { web: a, docs: end }\nroute: judge'],
    ['workflow', 'after: triage\nworkflow: build'],
    ['workflow', 'after: triage\nworkflow: build\nbrief: card'],
    ['card', 'after: triage\nrelabel: [team.example/stage=backlog, ready-]'],
    ['card', 'after: plan\nforEach: plan.changes'],
    ['card', 'after: plan\nforEach: plan.changes\nworkflow: triage'],
  ] as const) {
    test(`${kind}: ${keys.split('\n').join('; ')}`, () => {
      const read = parseWorkflow('triage', file(keys, kind));
      assert.deepEqual(parseWorkflow('triage', renderStep(read)), read);
    });
  }
});
