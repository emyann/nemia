/**
 * What the board sends to check one step's file and to save it, and how each answer is read (src/lib/api/workflows.ts): the api's dry
 * run of the workflow's write with every step as its file, a 422's causes as problems, a 409 as a conflict; for a factory's own workflow
 * the namespace's save, or a proposal and its dry run.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { checkStepFile, saveStepFile } from '../src/lib/api/workflows.ts';
import { workflow, workflowObject } from './library.fixture.ts';
import { proposal } from '../.storybook/fixtures/proposals';
import { apiAnswers } from './network.ts';
import { refusal } from '../.storybook/fixtures/refusal';

const YOURS = { press: 'save', factory: undefined } as const;
const SAVES = { press: 'save', factory: 'treed' } as const;
const PROPOSES = { press: 'propose', factory: 'treed' } as const;

const listing = () => {
  const [ship] = workflow().steps;
  if (ship === undefined) throw new Error('the fixture has a step');
  return workflow({
    name: 'w',
    version: 'v-7',
    steps: [ship, { ...ship, name: 'land' }],
    sources: [
      { path: 'WORKFLOW.md', text: '# build\n' },
      { path: 'ship.md', text: 'old\n' },
      { path: 'land.md', text: 'land as it was\n' },
    ],
  });
};

/** Every request answered with `body` and `status`; what was sent. */
function answering(body: unknown, status: number) {
  const sent: Array<{ method: string; url: string; body: unknown }> = [];
  apiAnswers(async (url, request) => {
    sent.push({ method: request.method, url, body: request.body === undefined ? undefined : JSON.parse(request.body) });
    return new Response(JSON.stringify(body), { status });
  });
  return sent;
}

describe("Nemia's check of a step's file", () => {
  test('a dry run sends every step as its file, this one typed, at the version read', async () => {
    const sent = answering(workflowObject(), 200);
    assert.equal((await checkStepFile(listing(), 'ship', 'new\n', YOURS)).kind, 'clean');
    assert.equal(sent[0]?.method, 'PUT');
    assert.equal(sent[0]?.url, '/api/workflows/w?dryRun=All');
    assert.deepEqual(sent[0]?.body, {
      metadata: { resourceVersion: 'v-7' },
      spec: {
        nodes: [
          { name: 'ship', file: 'new\n' },
          { name: 'land', file: 'land as it was\n' },
        ],
      },
    });
  });

  test('a 422 reads as its causes, with their line and column, and a 409 as a conflict', async () => {
    answering(
      refusal(422, 'ship.md has problems.', {
        causes: [{ reason: 'FieldValueInvalid', field: 'steps[ship].retry', message: 'Unknown key.', line: 3, column: 1 }],
      }),
      422,
    );
    const problems = await checkStepFile(listing(), 'ship', 'x', YOURS);
    assert.equal(problems.kind, 'problems');
    assert.deepEqual(problems.kind === 'problems' ? problems.causes.map((c) => [c.field, c.line, c.column]) : [], [
      ['steps[ship].retry', 3, 1],
    ]);
    answering(refusal(409, 'w changed since it was read.'), 409);
    assert.equal((await checkStepFile(listing(), 'ship', 'x', YOURS)).kind, 'conflict');
  });

  test('a save sends the same write without the dry run', async () => {
    const sent = answering(workflowObject(), 200);
    await saveStepFile(listing(), 'ship', 'new\n', YOURS);
    assert.equal(sent[0]?.url, '/api/workflows/w');
  });
});

describe("A factory's own workflow", () => {
  const ofFactory = () => ({ ...listing(), from: 'factory' as const });
  const nodes = [
    { name: 'ship', file: 'new\n' },
    { name: 'land', file: 'land as it was\n' },
  ];

  test('a Save checks and writes by the namespace, the dry run first, and names the proposal the api filed', async () => {
    const sent = answering({ ...workflowObject(), status: { ...workflowObject().status, savedAs: 'person-ab12c' } }, 200);
    assert.equal((await checkStepFile(ofFactory(), 'ship', 'new\n', SAVES)).kind, 'clean');
    const saved = await saveStepFile(ofFactory(), 'ship', 'new\n', SAVES);
    assert.deepEqual(
      sent.map((one) => [one.method, one.url]),
      [
        ['PUT', '/api/namespaces/treed/workflows/w?dryRun=All'],
        ['PUT', '/api/namespaces/treed/workflows/w'],
      ],
    );
    assert.deepEqual(sent[1]?.body, { metadata: { resourceVersion: 'v-7' }, spec: { nodes } });
    assert.equal(saved.proposal, 'person-ab12c');
  });

  test('a Propose checks by the proposals dry run, sends one Workflow update at the version read, and answers the proposal filed', async () => {
    const sent = answering(proposal('person-zz9yx', 'waiting'), 201);
    const checked = await checkStepFile(ofFactory(), 'ship', 'new\n', PROPOSES);
    assert.equal(checked.kind, 'clean');
    assert.equal(checked.kind === 'clean' ? checked.keys : undefined, null, 'a proposal holds no parsed keys');
    const filed = await saveStepFile(ofFactory(), 'ship', 'new\n', PROPOSES);
    assert.deepEqual(
      sent.map((one) => [one.method, one.url]),
      [
        ['POST', '/api/namespaces/treed/proposals?dryRun=All'],
        ['POST', '/api/namespaces/treed/proposals'],
      ],
    );
    const body = sent[1]?.body as { objects: unknown[] } | undefined;
    assert.deepEqual(body?.objects, [
      { kind: 'Workflow', verb: 'update', metadata: { name: 'w', resourceVersion: 'v-7' }, spec: { nodes } },
    ]);
    assert.equal(filed.proposal, 'person-zz9yx');
  });

  test("a Propose's 422 reads as its causes", async () => {
    answering(
      refusal(422, 'ship.md has problems.', {
        causes: [{ reason: 'FieldValueInvalid', field: 'steps[ship].retry', message: 'Unknown key.', line: 3, column: 1 }],
      }),
      422,
    );
    assert.equal((await checkStepFile(ofFactory(), 'ship', 'x', PROPOSES)).kind, 'problems');
  });
});
