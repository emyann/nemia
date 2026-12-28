/** `agentSpecOf`: an agent as it parses read as the spec an Agent carries, the files beside it where its `read` finds them. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { agentSpecOf } from './agent-spec.ts';
import { parseAgent } from '../agents/agents.ts';

const TEXT =
  '---\nrole: Reviewer\ndescription: Reviews a change.\nskills: git, look\nmcp: docs\nmodel: opus\noutput: review.schema.json\nview: review.view.json\ngateView: review.gate-view.json\n---\nReview it.\n';

test("an agent's spec: its lines, its keys, its skills and servers joined as a line writes them, its instructions and the files beside it", () => {
  const text = JSON.stringify({
    type: 'object',
    properties: { verdict: { type: 'string' } },
    required: ['verdict'],
    additionalProperties: false,
  });
  const view = '{"root":"all","elements":{"all":{"type":"Stack","props":{},"children":[]}}}';
  const files: Record<string, string> = { 'review.schema.json': text, 'review.view.json': view, 'review.gate-view.json': `${view}\n` };
  const spec = agentSpecOf(parseAgent('reviewer', TEXT, (file) => files[file]));
  assert.equal(spec.role, 'Reviewer');
  assert.equal(spec.description, 'Reviews a change.');
  assert.equal(spec.skills, 'git, look');
  assert.equal(spec.mcp, 'docs');
  assert.equal(spec.keys.model, 'opus');
  assert.equal(spec.keys.output, 'review.schema.json');
  assert.equal(spec.instructions.trim(), 'Review it.');
  assert.deepEqual(spec.output, { file: 'review.schema.json', text });
  assert.deepEqual(spec.view, { file: 'review.view.json', text: view });
  assert.deepEqual(spec.gateView, { file: 'review.gate-view.json', text: `${view}\n` });
});

test('no file named, none carried: each left out, as is a line the agent has not', () => {
  const spec = agentSpecOf(parseAgent('plain', '---\nmodel: sonnet\n---\nDo it.\n'));
  for (const key of ['output', 'view', 'gateView', 'role', 'skills', 'mcp', 'description']) assert.equal(key in spec, false, key);
});
