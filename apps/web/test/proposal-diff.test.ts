/**
 * What a proposal's page shows it changes (`src/lib/proposalDiff.ts`): a proposal like grace-m2ml8, one step's body grown by a paragraph
 * and one other field changed, shows exactly those two under their paths, the body line by line with its context; an agent's field opens on
 * the agent; a definition made is all added and one removed all removed; and the proposed side is merged as apply merges it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CONTEXT_LINES, fieldChanges, proposedOf } from '../src/lib/proposalDiff.ts';

const REVIEW_BODY = Array.from({ length: 10 }, (_, i) => `Review line ${i + 1}.`).join('\n');
const PARAGRAPH = Array.from({ length: 14 }, (_, i) => `New line ${i + 1} of the paragraph.`);

/** Build's spec, its implement step on `model`, its review step's body `review`. */
const build = (model: string, review: string) => ({
  readme: '---\ndescription: build\n---\nBuild it.',
  steps: [
    { name: 'plan', keys: { agent: 'seldon' }, body: 'Plan it.' },
    { name: 'implement', keys: { agent: 'grace', model }, body: 'Build it.' },
    { name: 'review', keys: { agent: 'agora' }, body: review },
  ],
});

test('a proposal like grace-m2ml8 shows exactly its two changes, under their paths', () => {
  const before = build('opus', REVIEW_BODY);
  const after = build('sonnet', [REVIEW_BODY, '', ...PARAGRAPH].join('\n'));
  const changes = fieldChanges('Workflow', 'build', before, after);
  assert.deepEqual(
    changes.map((c) => c.path),
    ['step implement · model', 'step review · body'],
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
  const added = body.filter((l) => l.kind === 'added').map((l) => l.text);
  assert.deepEqual(added, ['', ...PARAGRAPH]);
  assert.equal(body.filter((l) => l.kind === 'removed').length, 0);
});

test('a line changed in a long text keeps its context on each side and leaves the rest out', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
  const changed = lines.map((l, i) => (i === 15 ? 'line fifteen' : l));
  const [field] = fieldChanges('Agent', 'grace', { instructions: lines.join('\n') }, { instructions: changed.join('\n') });
  assert.equal(field?.path, 'agent grace · instructions');
  assert.deepEqual(
    field?.lines.map((l) => l.kind),
    [
      'hunk',
      ...Array.from({ length: CONTEXT_LINES }, () => 'context'),
      'removed',
      'added',
      ...Array.from({ length: CONTEXT_LINES }, () => 'context'),
      'hunk',
    ],
  );
});

test("an agent's harness key opens on the agent, and an unchanged field is not shown", () => {
  const changes = fieldChanges(
    'Agent',
    'grace',
    { role: 'engineer', keys: { disallowedTools: 'Bash(git push *)', model: 'opus' } },
    { role: 'engineer', keys: { disallowedTools: 'Bash(git push *), WebFetch', model: 'opus' } },
  );
  assert.deepEqual(
    changes.map((c) => c.path),
    ['agent grace · disallowedTools'],
  );
});

test('a definition the proposal makes is all added, and one it removes all removed', () => {
  const hire = { workflow: 'build', step: 'plan', agent: 'seldon' };
  const made = fieldChanges('Hire', 'build.plan', undefined, hire);
  assert.deepEqual(
    made.map((c) => c.path),
    ['hire build.plan · workflow', 'hire build.plan · step', 'hire build.plan · agent'],
  );
  assert.ok(made.every((c) => c.lines.every((l) => l.kind === 'added')));
  const removed = fieldChanges('Hire', 'build.plan', hire, undefined);
  assert.equal(removed.length, 3);
  assert.ok(removed.every((c) => c.lines.every((l) => l.kind === 'removed')));
});

test('the proposed side is merged as apply merges it', () => {
  const before = build('opus', REVIEW_BODY);
  const { readme: _readme, ...partial } = build('opus', REVIEW_BODY);
  assert.deepEqual(fieldChanges('Workflow', 'build', before, proposedOf('Workflow', before, partial)), []);
  assert.deepEqual(proposedOf('Factory', { workflows: ['build'], hires: {} }, { hires: { 'build.plan': 'seldon' } }), {
    workflows: ['build'],
    hires: { 'build.plan': 'seldon' },
  });
  assert.equal(proposedOf('Workflow', before, undefined), undefined);
});
