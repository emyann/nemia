/**
 * sdlc's `research` as a factory gets it: it loads with its hires, its four angles start side by side on the brief and its report waits on
 * them alone, runs on those that finished, and is the run's one gate; approving files the ticked cards, and the route `declined` a person
 * gave first ends the run with none; no node changes the repository. What `triggerRule` does is the orchestrator's to prove: here it is the
 * wiring. That a report names a disagreement and recommends is a model's work, which no test here reads.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkflows } from 'agent-orchestrator';
import { assess } from 'agent-orchestrator/run';
import { fieldNodeOf, gateViewOf, gateWithAsked } from 'objects';
import { renderedSdlc } from './template.ts';

const { tree, store } = await renderedSdlc();

const ANGLES = ['own-code', 'prior-art', 'measure', 'case-against'];

/** The steps of research, loaded as a start of it in the factory loads them: with the factory's hires. */
const STEPS = (() => {
  const { hires } = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { hires: Record<string, string> };
  const agents = Object.fromEntries(
    Object.entries(hires).flatMap(([step, agent]) => (step.startsWith('research/') ? [[step.slice('research/'.length), agent]] : [])),
  );
  return loadWorkflows(path.join(tree, 'workflows', 'research'), { home: store }, { factory: 'sdlc', workflow: 'research', agents });
})();

/** The step `name` of research. */
const stepOf = (name: string) => {
  const step = STEPS.find((one) => one.name === name);
  assert.ok(step, `${name} is a step of research`);
  return step;
};

test('one researcher fills the six steps, whose budgets add up to 80', () => {
  const sessions = STEPS.filter((step) => step.agent !== undefined);
  assert.deepEqual(sessions.map((step) => step.name).sort(), ['frame-question', ...ANGLES, 'reduce'].sort());
  assert.deepEqual([...new Set(sessions.map((step) => step.agent?.name))], ['hypatia']);
  assert.equal(
    sessions.reduce((sum, step) => sum + (step.budget ?? 0), 0),
    80,
  );
});

test('the angles wait on the brief alone, and the report on the four angles alone, run on what finished, and is the one gate', () => {
  for (const angle of ANGLES) assert.deepEqual(stepOf(angle).after, ['frame-question'], angle);
  const reduce = stepOf('reduce');
  assert.deepEqual([...reduce.after].sort(), [...ANGLES].sort());
  assert.deepEqual(
    reduce.consumes,
    ANGLES.map((angle) => stepOf(angle).produces),
    'it is told what the angles signed off and nothing else, not the brief',
  );
  assert.equal(reduce.triggerRule, 'all_done_min_one_success');
  assert.deepEqual(
    STEPS.filter((step) => step.gate).map((step) => step.name),
    ['reduce'],
  );
});

test('no node starts a workflow, waits on a landing, runs a command or has a check', () => {
  for (const step of STEPS)
    assert.deepEqual(
      [step.kind === 'workflow', step.waitsFor, step.kind === 'command', step.checks?.length ?? 0],
      [false, undefined, false, 0],
      step.name,
    );
});

/** What `assess` takes, by the type of its setting. */
type AssessRead = Parameters<typeof assess>[0];

/** A report as the reduce signs it, with a card to file. */
const REPORT = {
  status: 'proposed',
  title: 'Keep one queue',
  question: 'One queue or two?',
  evidence: [{ angle: 'own-code', finding: 'One reader.', source: 'src/queue.ts:3', read: '2026-01-01', excerpt: 'read()' }],
  disagreements: ['The measure favours two queues, the code favours one.'],
  unchecked: ['prior-art: it failed'],
  context: 'Two teams write.',
  options: [{ option: 'One queue', for: ['Simple'], against: ['Slower'] }],
  decision: 'We will keep one queue.',
  consequences: ['Writes wait.'],
  cards: [
    { kind: 'Card', action: 'create', name: 'a', resourceVersion: null, body: 'docs: Say it', labels: [], files: [], workflow: 'quick' },
  ],
  workedOut: [],
};

/** The brief and an angle's evidence, as the steps before the report sign them. */
const BRIEF = { question: 'One queue or two?', leadingOption: 'One queue', criteria: ['Speed'], angles: [], workedOut: [] };
const EVIDENCE = { question: 'One queue or two?', evidence: [], leaning: null, unchecked: [], workedOut: [] };

/**
 * One pass of a run of research whose frame is done.
 * @param phases How each step filed stands.
 * @param answer What the person gave: an approval of the report, and the route `declined` before it.
 */
const pass = (phases: Readonly<Record<string, 'succeeded' | 'failed'>>, answer: { approved?: boolean; declined?: boolean } = {}) => {
  const signed: Record<string, Record<string, unknown>> = { 'frame-question': BRIEF, reduce: REPORT };
  const read: AssessRead = {
    steps: STEPS,
    run: {
      id: 'r-1',
      repo: '/repo',
      workspace: '/wt',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'a question',
      workflowDir: '/wf',
      createdAt: '2026-01-01T00:00:00Z',
      steps: Object.fromEntries(
        STEPS.map((step) => [
          step.name,
          {
            taskId: step.name in phases ? `t-${step.name}` : null,
            ...(answer.declined && step.name === 'proposed-decision'
              ? { route: { route: 'declined', try: 1, by: 'person' as const } }
              : {}),
          },
        ]),
      ),
      ...(answer.approved ? { approvals: [{ step: 'reduce', try: 1, at: '2026-01-01T00:00:00Z' }] } : {}),
    },
    phaseOf: (id) => phases[(id ?? '').replace(/^t-/, '')] ?? 'unknown',
    signedOff: (step) =>
      phases[step] === 'succeeded' ? { outcome: 'done', summary: step, artifacts: [], output: signed[step] ?? EVIDENCE } : undefined,
    asked: () => false,
    verdictOf: () => undefined,
    checkKillOf: () => undefined,
    sessionBlocked: () => false,
    spendOf: () => undefined,
    asks: [],
    roundAsks: [],
    standings: [],
  };
  const a = assess(read);
  return { ready: a.ready, send: a.send, omit: a.omit, status: a.status };
};

const FRAMED = { 'frame-question': 'succeeded' } as const;
const REPORTED = {
  ...FRAMED,
  'own-code': 'succeeded',
  'prior-art': 'succeeded',
  measure: 'succeeded',
  'case-against': 'succeeded',
  reduce: 'succeeded',
} as const;

test('the frame done, the four angles start together', () => {
  assert.deepEqual([...pass(FRAMED).ready].sort(), [...ANGLES].sort());
});

test('an angle lost, the run goes on to its report and waits on nobody', () => {
  const { reduce: _reduce, ...angles } = REPORTED;
  assert.deepEqual(pass({ ...angles, measure: 'failed' }), { ready: [], send: [], omit: ['reduce'], status: 'running' });
});

test('every angle lost, the run stops with no report written from nothing', () => {
  const lost = { 'own-code': 'failed', 'prior-art': 'failed', measure: 'failed', 'case-against': 'failed' } as const;
  assert.deepEqual(pass({ ...FRAMED, ...lost }), { ready: [], send: [], omit: [], status: 'failed' });
});

describe('the gate on the report', () => {
  test('nothing is filed before a person answers', () => {
    assert.deepEqual(pass(REPORTED), { ready: [], send: [], omit: [], status: 'awaiting approval' });
  });
  test('approved, the decision is accepted and the cards are filed', () => {
    assert.deepEqual(pass(REPORTED, { approved: true }), { ready: [], send: ['file-cards'], omit: [], status: 'running' });
  });
  test('routed to declined, then approved, the run ends with no card', () => {
    assert.deepEqual(pass(REPORTED, { approved: true, declined: true }), { ready: [], send: [], omit: [], status: 'succeeded' });
  });
});

test("the gate's first line says how to decline, and the cards are added after a view that leaves them out", () => {
  const { schema, shapes, gateView, view } = stepOf('reduce').output ?? {};
  assert.ok(schema && gateView && view);
  const said: Record<string, unknown> = REPORT;
  const fields = Object.entries(schema.properties).map(([name, of]) => ({
    name,
    node: fieldNodeOf({ name, schema: of, shape: shapes?.[name] ?? null, value: said[name] }, []),
  }));
  const asks = { questions: [], asks: [], files: false, changes: true, budgets: false };
  const servedOf = (spec: typeof gateView.spec) => {
    const filled = gateViewOf(spec, { fields, output: said, handed: { any: false, framed: false }, asks });
    assert.ok(filled);
    return gateWithAsked(filled, { fields, asks });
  };
  const served = servedOf(gateView.spec);
  const first = served.elements[served.elements[served.root]?.children[0] ?? ''];
  assert.match(JSON.stringify(first?.props), /nemia route <run> proposed-decision declined/);
  const root = gateView.spec.elements[gateView.spec.root] as { children: string[] };
  const without = {
    ...gateView.spec,
    elements: { ...gateView.spec.elements, [gateView.spec.root]: { ...root, children: root.children.filter((c) => c !== 'field:cards') } },
  };
  assert.equal(servedOf(without).elements[without.root]?.children.at(-1), 'field:cards');
});
