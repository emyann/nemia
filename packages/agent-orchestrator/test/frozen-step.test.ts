/**
 * The schema a frozen step is read back by (`FrozenStepSchema`), held to the parser it reads the output of: every step of the tests'
 * team, of a copy of it whose implement has a closeout schema of its own, and of the package's examples, as `nemia start` freezes it,
 * reads back as it was; the decoded type and `StepSpec` are each the other;
 * and a key of `NODE_KEYS` the schema has no field for fails the typecheck.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Result, Schema } from 'effect';
import { FrozenStepSchema, type FrozenStepFields } from '../src/folder/frozen-step.model.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { asNamed, FORMER_KEYS, type StepSpec } from '../src/workflow.ts';
import { ownDenies } from '../src/workflow/index.ts';
import { plantStepOutput, TEAM_DEV, teamCopy } from './team.ts';

/** The package's example folders (`wf-examples/`), each a workflow but `agents/`, the agents they name. */
const EXAMPLES = path.join(import.meta.dirname, '..', 'wf-examples');

/** The tests' team's `dev`, a copy of it whose implement has a closeout schema of its own, and each example. */
const FOLDERS = [
  TEAM_DEV,
  (() => {
    const team = teamCopy('wf-frozen-step-');
    plantStepOutput(team);
    return path.join(team, 'dev');
  })(),
  ...fs
    .readdirSync(EXAMPLES)
    .filter((name) => name !== 'agents')
    .map((name) => path.join(EXAMPLES, name)),
];

const decode = Schema.decodeUnknownResult(FrozenStepSchema);

/** A step as a record holds it: through JSON, as `nemia start` writes it and `readRun` reads it. */
const frozen = (step: StepSpec) => JSON.parse(JSON.stringify(step));

test("every step of the tests' team, of its copy with a step's own schema and of the examples, frozen, reads back by the schema as it was frozen", () => {
  assert.ok(FOLDERS.includes(TEAM_DEV), `the team is read: ${FOLDERS.join(', ')}`);
  let agents = 0;
  let outputs = 0;
  for (const dir of FOLDERS) {
    const steps = loadWorkflows(dir);
    assert.ok(steps.length > 0, `${dir} has steps`);
    for (const step of steps) {
      const decoded = decode(frozen(step));
      assert.ok(Result.isSuccess(decoded), `${dir}/${step.name} reads: ${Result.isFailure(decoded) ? String(decoded.failure) : ''}`);
      assert.deepEqual(decoded.success, frozen(step), `${dir}/${step.name} reads as it was frozen, no key dropped`);
      if (step.agent) agents += 1;
      if (step.output) outputs += 1;
    }
  }
  assert.ok(agents > 0, 'a step names an agent, so the agent is read too');
  assert.ok(outputs > 1, "a step's own schema and an agent's are read too");
});

test('a step with every key the parser types, its agent and its output reads as it was frozen; one key off, it is refused', () => {
  const step: StepSpec = {
    name: 'review',
    kind: 'step' as const,
    after: ['implement'],
    body: 'Read it.',
    resume: 'implement',
    consumes: ['change'],
    produces: 'verdict',
    place: 'folder',
    slot: 'none',
    harness: 'claude',
    model: 'opus',
    effort: 'high',
    context: 1_000_000,
    permissionMode: 'dontAsk',
    sandbox: 'read-only',
    tools: ['Read'],
    disallowedTools: ['Bash'],
    allowedTools: ['Edit(**)'],
    denials: 'fail',
    remote: false,
    deadlineSeconds: 600,
    memory: '4Gi',
    budget: 2.5,
    check: 'npm test',
    retries: 1,
    checkFailurePolicy: { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [78] } }] },
    gate: true,
    output: {
      file: 'review.json',
      schema: {
        type: 'object',
        properties: { verdict: { type: 'string' } },
        required: ['verdict'],
        additionalProperties: false,
        title: 'a key the parser keeps',
      },
    },
    tally: ['verdict'],
    loop: 'implement',
    rounds: 3,
    agent: {
      name: 'reviewer',
      keys: ['gate'],
      body: 'You review.',
      given: { gate: 'true' },
      instructions: 'Say what is wrong.',
      skills: ['look'],
      harnessPrompt: 'no-coding',
      agentDenies: ['Bash'],
    },
  };
  const decoded = decode(frozen(step));
  assert.ok(Result.isSuccess(decoded));
  assert.deepEqual(decoded.success, frozen(step), "the agent's denies kept apart among them");
  assert.deepEqual(ownDenies(decoded.success as StepSpec), [], "and the step's own line is what its agent did not deny");

  for (const [key, value] of [
    ['context', '1M'],
    ['memory', 4],
    ['slot', 'all'],
    ['denials', 'warn'],
    ['after', 'implement'],
    ['tally', 3],
    ['tally', 'verdict'],
    ['place', 'cloud'],
    ['background', 'true'],
    ['checkFailurePolicy', { rules: [{ action: 'Ignore', onExitCodes: { operator: 'In', values: [78] } }] }],
    ['checkFailurePolicy', { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: ['78'] } }] }],
  ] as const) {
    assert.ok(Result.isFailure(decode({ ...(frozen(step) as object), [key]: value })), `${key}: ${value} is refused`);
  }
  assert.ok(
    Result.isFailure(decode({ ...(frozen(step) as object), agent: { ...step.agent, agentDenies: 'Bash' } })),
    "an agent's denies are a list, or refused",
  );
  for (const agent of [{ harnessPrompt: 'mine' }, { harnessPrompt: 'own' }, { systemPrompt: 'mine' }, { systemPrompt: 'replace' }]) {
    const { harnessPrompt: _, ...rest } = step.agent!;
    assert.ok(
      Result.isFailure(decode({ ...(frozen(step) as object), agent: { ...rest, ...agent } })),
      `${JSON.stringify(agent)} is refused: a harness prompt outside HARNESS_PROMPTS, or a former one outside its three words`,
    );
  }
});

test('a condition of each eval, a node after it and a workflow node read as they were frozen; a route of no eval is refused', () => {
  const conditions: StepSpec[] = [
    {
      name: 'triage',
      kind: 'condition' as const,
      after: ['plan'],
      body: '',
      routes: { web: ['build-web', 'to-build'], docs: [] },
      route: { kind: 'table', from: 'plan.surface', table: { web: 'web', docs: 'docs' } },
    },
    {
      name: 'pick',
      kind: 'condition' as const,
      after: ['plan'],
      body: '',
      routes: { web: ['x'], docs: [] },
      route: { kind: 'script', script: 'routes/pick.ts' },
    },
    {
      name: 'judge',
      kind: 'condition' as const,
      after: ['plan'],
      body: 'Pick one.',
      routes: { web: ['x'], docs: [] },
      route: { kind: 'judge' },
    },
    { name: 'build-web', kind: 'step' as const, after: ['triage'], body: '' },
    { name: 'to-build', kind: 'workflow' as const, after: ['triage'], body: '', workflow: 'build' },
  ];
  for (const step of conditions) {
    const decoded = decode(frozen(step));
    assert.ok(Result.isSuccess(decoded), `${step.name}: ${Result.isFailure(decoded) ? String(decoded.failure) : ''}`);
    assert.deepEqual(decoded.success, frozen(step), `${step.name} reads as it was frozen`);
  }
  const triage = frozen(conditions[0]) as object;
  for (const [key, value] of [
    ['route', 'judge'],
    ['route', { kind: 'table', from: 'plan.surface' }],
    ['route', { kind: 'vote' }],
    ['routes', 'web'],
    ['when', 'web'],
    ['ends', 'docs'],
    ['kind', 'branch'],
    ['workflow', ['build']],
  ] as const) {
    assert.ok(Result.isFailure(decode({ ...triage, [key]: value })), `${key}: ${JSON.stringify(value)} is refused`);
  }
});

test('a node frozen with the retired `card: given` reads as a node briefed by the card, and `card: routed` as one with the default brief', () => {
  const node = { name: 'to-build', kind: 'workflow' as const, after: ['triage'], body: '', workflow: 'build' };
  const briefed = decode(frozen({ ...node, brief: 'card' }));
  assert.ok(Result.isSuccess(briefed) && briefed.success.brief === 'card', 'a node with `brief: card` reads as it was frozen');
  assert.ok(Result.isFailure(decode({ ...node, brief: 'body' })), 'a brief that is neither of its words is refused');
  const given = decode({ ...node, card: 'given' });
  assert.ok(Result.isSuccess(given), 'a record frozen with `card: given` still decodes');
  assert.deepEqual(asNamed(given.success), { ...node, brief: 'card' }, 'and is read as `brief: card`, with no card word');
  const routed = decode({ ...node, card: 'routed' });
  assert.ok(Result.isSuccess(routed), 'a record frozen with `card: routed` still decodes');
  assert.deepEqual(asNamed(routed.success), node, 'and is read as a node with the default brief');
  assert.ok(Result.isFailure(decode({ ...node, card: 'other' })), 'a card word that was never one is refused');
});

test('a node frozen with `card: create | patch | delete` over a list reads as an applying node whose items with no action take that verb', () => {
  const node = { name: 'file-cards', kind: 'card' as const, after: ['next'], body: '' };
  const over = decode({ ...node, forEach: 'intent.cards', card: 'create' });
  assert.ok(Result.isSuccess(over), 'a record frozen with the retired verb still decodes');
  assert.deepEqual(
    asNamed(over.success),
    { ...node, forEach: 'intent.cards', formerAction: 'create' },
    'and keeps the verb as the former action',
  );
  const alone = decode({ ...node, card: 'patch' });
  assert.ok(Result.isSuccess(alone), 'one with no list decodes too');
  assert.deepEqual(asNamed(alone.success), node, 'and is the node that sends the card back, which names no verb');
});

test('a step frozen with a field of the retired shape `cards` still decodes, and reads as `changes`', () => {
  const step = {
    name: 'intent',
    kind: 'step' as const,
    after: [],
    body: '',
    output: {
      file: 'intent.schema.json',
      schema: { type: 'object', properties: { cards: { type: 'array' } }, required: ['cards'], additionalProperties: false },
      shapes: { cards: 'cards' },
    },
  };
  const held = decode(step);
  assert.ok(Result.isSuccess(held), 'a record frozen with the shape `cards` decodes');
  assert.deepEqual(asNamed(held.success).output?.shapes, { cards: 'changes' }, 'and the shape is the one that replaced it');
});

test('every former name of a key (`FORMER_KEYS`) is checked as the key it is now, on a step and in its agent, and read under the new', () => {
  for (const [former, now] of Object.entries(FORMER_KEYS)) {
    const step = {
      name: 'implement',
      kind: 'step' as const,
      after: [],
      body: '',
      [former]: ['SendMessage'],
      agent: { name: 'implementer', keys: [former], body: '', given: { [former]: 'SendMessage' } },
    };
    const decoded = decode(step);
    assert.ok(Result.isSuccess(decoded), `${former}: ${Result.isFailure(decoded) ? String(decoded.failure) : ''}`);
    assert.deepEqual(asNamed(decoded.success), {
      name: 'implement',
      kind: 'step' as const,
      after: [],
      body: '',
      [now]: ['SendMessage'],
      agent: { name: 'implementer', keys: [now], body: '', given: { [now]: 'SendMessage' } },
    });
    assert.ok(Result.isFailure(decode({ ...step, [former]: 'SendMessage' })), `${former} as text is refused, as ${now} is`);
  }
});

test('the decoded step, read under the names its keys have now, is a `StepSpec`, and a `StepSpec` is a decoded step', () => {
  type Decoded = typeof FrozenStepSchema.Type;
  const toWorkflow = (step: Decoded) => asNamed(step);
  const fromWorkflow = (step: StepSpec) => step;
  const step: StepSpec = { name: 'implement', kind: 'step' as const, after: [], body: '' };
  assert.deepEqual(toWorkflow(fromWorkflow(step)), step);
});

/**
 * A field map without a field for a key of `NODE_KEYS` does not typecheck. Nothing calls this: the typecheck reads its lines, and an
 * `@ts-expect-error` over code that stops erring is the failure.
 */
function _shortFieldMap(fields: FrozenStepFields) {
  const { rounds: _, ...rest } = fields;
  // @ts-expect-error -- a field map missing `rounds` is no `FrozenStepFields`, as one missing any key of `NODE_KEYS` is not
  const missing: FrozenStepFields = rest;
  return missing;
}
