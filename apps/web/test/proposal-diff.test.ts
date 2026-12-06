/**
 * What a proposal's page shows it changes (`src/lib/proposalDiff.ts`): a proposal that grows one step's body by a paragraph and changes
 * one other field shows exactly those two under their paths, the body line by line with its context; an agent's field opens on the agent;
 * a definition made is all added and one removed all removed; and the proposed side is merged as apply merges it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CONTEXT_LINES, fieldChanges, proposedOf } from '../src/lib/proposalDiff.ts';

const CHECK_BODY = Array.from({ length: 10 }, (_, i) => `Check line ${i + 1}.`).join('\n');
const PARAGRAPH = Array.from({ length: 14 }, (_, i) => `New line ${i + 1} of the paragraph.`);

/** A workflow's spec, its `write` step on `model`, its `check` step's body `check`. */
const deliver = (model: string, check: string) => ({
  readme: '---\ndescription: deliver\n---\nDeliver it.',
  steps: [
    { name: 'draft', keys: { agent: 'shipper' }, body: 'Draft it.' },
    { name: 'write', keys: { agent: 'implementer', model }, body: 'Write it.' },
    { name: 'check', keys: { agent: 'reviewer' }, body: check },
  ],
});

test("a step's body grown by a paragraph and another step's model changed show as exactly those two, under their paths", () => {
  const before = deliver('opus', CHECK_BODY);
  const after = deliver('sonnet', [CHECK_BODY, '', ...PARAGRAPH].join('\n'));
  const changes = fieldChanges('Workflow', 'deliver', before, after);
  assert.deepEqual(
    changes.map((c) => c.path),
    ['step write · model', 'step check · body'],
  );
  assert.deepEqual(changes[0]?.lines, [
    { kind: 'removed', text: 'opus' },
    { kind: 'added', text: 'sonnet' },
  ]);
  const body = changes[1]?.lines ?? [];
  assert.deepEqual(body[0], { kind: 'hunk', text: `${10 - CONTEXT_LINES} unchanged lines` });
  assert.deepEqual(
    body.slice(1, 1 + CONTEXT_LINES).map((l) => l.kind),
    Array.from({ length: CONTEXT_LINES }, () => 'context'),
  );
  assert.deepEqual(
    body.filter((l) => l.kind === 'added').map((l) => l.text),
    ['', ...PARAGRAPH],
  );
  assert.equal(body.filter((l) => l.kind === 'removed').length, 0);
});

test('a line changed in a long text keeps its context on each side and leaves the rest out', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
  const changed = lines.map((l, i) => (i === 15 ? 'line fifteen' : l));
  const [field] = fieldChanges('Agent', 'implementer', { instructions: lines.join('\n') }, { instructions: changed.join('\n') });
  const around = Array.from({ length: CONTEXT_LINES }, () => 'context');
  assert.equal(field?.path, 'agent implementer · instructions');
  assert.deepEqual(
    field?.lines.map((l) => l.kind),
    ['hunk', ...around, 'removed', 'added', ...around, 'hunk'],
  );
});

test("an agent's harness key opens on the agent, and an unchanged field is not shown", () => {
  const changes = fieldChanges(
    'Agent',
    'implementer',
    { role: 'engineer', keys: { effort: 'high', model: 'opus' } },
    { role: 'engineer', keys: { effort: 'max', model: 'opus' } },
  );
  assert.deepEqual(
    changes.map((c) => c.path),
    ['agent implementer · effort'],
  );
});

test('a definition the proposal makes is all added, and one it removes all removed', () => {
  const hire = { workflow: 'deliver', step: 'draft', agent: 'shipper' };
  const made = fieldChanges('Hire', 'deliver.draft', undefined, hire);
  assert.deepEqual(
    made.map((c) => c.path),
    ['hire deliver.draft · workflow', 'hire deliver.draft · step', 'hire deliver.draft · agent'],
  );
  assert.ok(made.every((c) => c.lines.every((l) => l.kind === 'added')));
  const removed = fieldChanges('Hire', 'deliver.draft', hire, undefined);
  assert.equal(removed.length, 3);
  assert.ok(removed.every((c) => c.lines.every((l) => l.kind === 'removed')));
});

test('the proposed side is merged as apply merges it', () => {
  const before = deliver('opus', CHECK_BODY);
  const { readme: _readme, ...partial } = deliver('opus', CHECK_BODY);
  assert.deepEqual(fieldChanges('Workflow', 'deliver', before, proposedOf('Workflow', before, partial)), []);
  assert.deepEqual(proposedOf('Factory', { workflows: ['deliver'], hires: {} }, { hires: { 'deliver.draft': 'shipper' } }), {
    workflows: ['deliver'],
    hires: { 'deliver.draft': 'shipper' },
  });
  assert.equal(proposedOf('Workflow', before, undefined), undefined);
});

test('a README proposed without a frontmatter is written under the one it has, so only its instruction differs', () => {
  const before = deliver('opus', CHECK_BODY);
  const proposed = { ...before, readme: 'Deliver it, and say what shipped.' };
  const changes = fieldChanges('Workflow', 'deliver', before, proposedOf('Workflow', before, proposed));
  assert.deepEqual(
    changes.map((c) => c.path),
    ['workflow deliver · README'],
  );
  assert.deepEqual(
    changes[0]?.lines.filter((l) => l.kind !== 'context'),
    [
      { kind: 'removed', text: 'Deliver it.' },
      { kind: 'added', text: 'Deliver it, and say what shipped.' },
    ],
  );
});
