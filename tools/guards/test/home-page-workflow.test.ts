/**
 * The workflow the site's home page shows (`FILES`, `apps/docs/src/landing/copy.ts`) is one Nemia loads: a reader copies it. It is held
 * here because the docs import no package. Each file is written as the page draws it, beside what the page names and does not show: the
 * page of the workflow, its two agents and the schema of its reviewer's answer.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkflows } from 'agent-orchestrator';
import { scratch } from 'test-kit/scratch';
import { FILES } from '../../../apps/docs/src/landing/copy.ts';

/** What the page's workflow names and does not show. */
const UNSHOWN = {
  'ship/WORKFLOW.md': '---\ndescription: A change, reviewed and landed.\n---\n',
  'ship/review.schema.json': JSON.stringify({
    type: 'object',
    additionalProperties: false,
    properties: { again: { type: 'boolean' } },
    required: ['again'],
  }),
  'agents/engineer.md': '---\ndescription: Does the work.\n---\n\nDo the work.\n',
  'agents/reviewer.md': '---\ndescription: Reviews the work.\n---\n\nReview the work.\n',
};

test('the workflow of the home page loads, its steps in the order the page shows them', () => {
  const root = scratch('home-page-workflow-');
  const shown = FILES.map(({ step, lines, brief }) => [
    `ship/${step}.md`,
    `---\n${lines.map(([key, value]) => `${key}: ${value}\n`).join('')}---\n\n${brief}\n`,
  ]);
  for (const [file, text] of [...Object.entries(UNSHOWN), ...shown]) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  assert.deepEqual(
    loadWorkflows(path.join(root, 'ship')).map((step) => step.name),
    FILES.map(({ step }) => step),
  );
});
