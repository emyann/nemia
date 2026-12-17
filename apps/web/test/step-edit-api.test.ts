/**
 * What the board sends to check one step's file and to save it, and how each answer is read (src/lib/api/workflows.ts): the api's dry
 * run of the workflow's write with every step as its file, a 422's causes as problems, a 409 as a conflict.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { checkStepFile, saveStepFile } from '../src/lib/api/workflows.ts';
import { workflow, workflowObject } from './library.fixture.ts';
import { apiAnswers } from './network.ts';
import { refusal } from '../.storybook/fixtures/refusal';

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
    assert.equal((await checkStepFile(listing(), 'ship', 'new\n')).kind, 'clean');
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
    const problems = await checkStepFile(listing(), 'ship', 'x');
    assert.equal(problems.kind, 'problems');
    assert.deepEqual(problems.kind === 'problems' ? problems.causes.map((c) => [c.field, c.line, c.column]) : [], [
      ['steps[ship].retry', 3, 1],
    ]);
    answering(refusal(409, 'w changed since it was read.'), 409);
    assert.equal((await checkStepFile(listing(), 'ship', 'x')).kind, 'conflict');
  });

  test('a save sends the same write without the dry run', async () => {
    const sent = answering(workflowObject(), 200);
    await saveStepFile(listing(), 'ship', 'new\n');
    assert.equal(sent[0]?.url, '/api/workflows/w');
  });
});
