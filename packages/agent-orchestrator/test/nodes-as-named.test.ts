/**
 * A run frozen before nodes said their kind (`nodesAsNamed`): its condition's routes were a list, each follower said the routes
 * it ran on (`when`) and the condition said the routes that end the run (`ends`). Read now, the same run routes the same nodes:
 * the map names each route's nodes, a route that ends names none, and every step has its kind. Both places the old shape lost
 * words are held: a follower with no `when` ran on every route, and a route in `ends` started nothing, whatever a follower said
 * of it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { asNamed, nodesAsNamed } from '../src/workflow.ts';
import { producerOf } from '../src/step/step.ts';

type Frozen = Parameters<typeof nodesAsNamed>[0][number];

/** A step as an old record froze it: the keys that mattered, none of the new ones. */
const old = (name: string, extra: object = {}) => ({ name, after: [], body: '', place: 'git', ...extra }) as unknown as Frozen;

/** The triage run as it was frozen, through JSON as a record holds it: web and backend start nodes, docs ends the run. */
const TRIAGE: readonly Frozen[] = JSON.parse(
  JSON.stringify([
    old('plan'),
    old('triage', {
      after: ['plan'],
      routes: ['web', 'backend', 'docs'],
      ends: ['docs'],
      route: { kind: 'table', from: 'plan.surface', table: { web: 'web', backend: 'backend', docs: 'docs' } },
    }),
    old('build-web', { after: ['triage'], when: ['web'] }),
    old('handoff', { after: ['triage'], when: ['web'], workflow: 'review' }),
    old('build-backend', { after: ['triage'], when: ['backend'] }),
    old('notify', { after: ['triage'] }),
    old('write-docs', { after: ['triage'], when: ['docs'] }),
    old('land', { after: ['build-web', 'build-backend'], waitsFor: ['ci'] }),
  ]),
);

const read = nodesAsNamed(TRIAGE.map((step) => asNamed(step as never)));
const node = (name: string) => read.find((step) => step.name === name);

test('an old condition reads as a map from each route to the nodes it starts, a follower with no when on every route and an ending route to none', () => {
  assert.deepEqual(node('triage')?.routes, {
    web: ['build-web', 'handoff', 'notify'],
    backend: ['build-backend', 'notify'],
    docs: [],
  });
});

test('an old run reads every step with its kind, worked out from the keys it holds', () => {
  assert.deepEqual(
    read.map((step) => [step.name, step.kind]),
    [
      ['plan', 'step'],
      ['triage', 'condition'],
      ['build-web', 'step'],
      ['handoff', 'workflow'],
      ['build-backend', 'step'],
      ['notify', 'step'],
      ['write-docs', 'step'],
      ['land', 'wait'],
    ],
  );
});

test('no step of an old run reads with when or ends, and a step already read as a node is returned as it is', () => {
  for (const step of read)
    assert.equal(
      Object.keys(step).some((key) => key === 'when' || key === 'ends'),
      false,
      step.name,
    );
  assert.deepEqual(nodesAsNamed(read), read);
});

test('an old run that read a step by its name (input:, forEach:, a table) reads each step with an output as a thing of its own name, so each still resolves', () => {
  const output = { file: 'design.schema.json', schema: { type: 'object', properties: {}, required: [], additionalProperties: false } };
  const frozen = [
    old('design', { output }),
    old('next', {
      after: ['design'],
      input: ['design'],
      routes: { go: ['cut'] },
      route: { kind: 'table', from: 'design.handsOver', table: {} },
    }),
    old('cut', { after: ['next'], kind: 'workflow', workflow: 'build', forEach: 'design.parts' }),
  ];
  const steps = nodesAsNamed(frozen);
  assert.deepEqual(
    steps.map((step) => [step.name, step.produces, step.consumes]),
    [
      ['design', 'design', undefined],
      ['next', undefined, ['design']],
      ['cut', undefined, undefined],
    ],
  );
  assert.equal(producerOf(steps, 'design')?.name, 'design');
  assert.equal(
    steps.some((step) => Reflect.has(step, 'input')),
    false,
    'no reader past the conversion sees input',
  );
});

test('a run that reads no step by its name gets no produces, whatever its steps declare', () => {
  const output = { file: 'review.schema.json', schema: { type: 'object', properties: {}, required: [], additionalProperties: false } };
  const steps = nodesAsNamed([old('implement'), old('review', { after: ['implement'], output })]);
  assert.deepEqual(
    steps.map((step) => step.produces),
    [undefined, undefined],
  );
});

test('a run frozen with produces is read as it is: a step with an output and no produces gets none', () => {
  const output = { file: 'review.schema.json', schema: { type: 'object', properties: {}, required: [], additionalProperties: false } };
  const steps = nodesAsNamed([old('design', { output, produces: 'spec' }), old('review', { output })]);
  assert.deepEqual(
    steps.map((step) => step.produces),
    ['spec', undefined],
  );
});
