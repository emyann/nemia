/**
 * What a proposal's page shows it changes (`src/proposal-diff.ts`): a proposal that grows one step's body by a paragraph and changes
 * one other field shows exactly those two under their paths, the body line by line with its context; an agent's field opens on the agent;
 * a definition made is all added and one removed all removed; and the proposed side is merged as apply merges it.
 * The lines a list serves beside each change are `objectLines`, the page's own counts.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { listItemsSpec, setChangeSpec } from '../contracts/tool-sets.contract.ts';
import {
  CONTEXT_LINES,
  fieldChanges,
  fieldLines,
  listItems,
  objectLines,
  proposedOf,
  setChange,
  type FieldLine,
} from '../src/proposal-diff.ts';

/** A row's text. */
const textOf = (row: FieldLine) => row.words.map((word) => word.text).join('');

/** A row as its kind and its text. */
const shape = (row: FieldLine) => ({ kind: row.kind, text: textOf(row) });

const CHECK_BODY = Array.from({ length: 10 }, (_, i) => `Check line ${i + 1}.`).join('\n');
const PARAGRAPH = Array.from({ length: 14 }, (_, i) => `New line ${i + 1} of the paragraph.`);

/** A workflow's spec, its `write` step on `model`, its `check` step's body `check`. */
const deliver = (model: string, check: string) => ({
  description: 'deliver',
  body: 'Deliver it.',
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
  assert.deepEqual(changes[0]?.lines.map(shape), [
    { kind: 'removed', text: 'opus' },
    { kind: 'added', text: 'sonnet' },
  ]);
  const body = changes[1]?.lines ?? [];
  assert.deepEqual(shape(body[0]), { kind: 'hunk', text: `${10 - CONTEXT_LINES} unchanged lines` });
  assert.deepEqual([body[0]?.was, body[0]?.now], [null, null], 'a run left out is numbered on neither side');
  assert.deepEqual([body[1]?.was, body[1]?.now], [8, 8], 'the first line kept after it stands at line 8 on both sides');
  assert.deepEqual(
    body.slice(1, 1 + CONTEXT_LINES).map((l) => l.kind),
    Array.from({ length: CONTEXT_LINES }, () => 'context'),
  );
  assert.deepEqual(body.filter((l) => l.kind === 'added').map(textOf), ['', ...PARAGRAPH]);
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
  const { description: _description, body: _body, ...partial } = deliver('opus', CHECK_BODY);
  assert.deepEqual(fieldChanges('Workflow', 'deliver', before, proposedOf('Workflow', before, partial)), []);
  assert.deepEqual(proposedOf('Factory', { workflows: ['deliver'], hires: {} }, { hires: { 'deliver.draft': 'shipper' } }), {
    workflows: ['deliver'],
    hires: { 'deliver.draft': 'shipper' },
  });
  assert.equal(proposedOf('Workflow', before, undefined), undefined);
});

test('a body proposed alone changes only the body, the description kept', () => {
  const before = deliver('opus', CHECK_BODY);
  const proposed = { ...before, body: 'Deliver it, and say what shipped.' };
  const changes = fieldChanges('Workflow', 'deliver', before, proposedOf('Workflow', before, proposed));
  assert.deepEqual(
    changes.map((c) => c.path),
    ['workflow deliver · body'],
  );
  assert.deepEqual(changes[0]?.lines.filter((l) => l.kind !== 'context').map(shape), [
    { kind: 'removed', text: 'Deliver it.' },
    { kind: 'added', text: 'Deliver it, and say what shipped.' },
  ]);
});

test('an Agent proposed without the files beside it keeps those its lines still name, and shows one removed where its line goes', () => {
  const file = (name: string) => ({ file: name, text: `{"${name}":1}` });
  const keys = { output: 'w.schema.json', view: 'w.view.json', gateView: 'w.gate-view.json' };
  const before = { keys, output: file(keys.output), view: file(keys.view), gateView: file(keys.gateView) };
  assert.deepEqual(fieldChanges('Agent', 'w', before, proposedOf('Agent', before, { keys })), []);
  assert.deepEqual(fieldChanges('Agent', 'w', before, proposedOf('Agent', before, { keys, output: null, view: null, gateView: null })), []);
  const { view: _view, ...rest } = keys;
  const paths = fieldChanges('Agent', 'w', before, proposedOf('Agent', before, { keys: { ...rest, view: null } })).map((c) => c.path);
  assert.ok(paths.some((at) => at.includes('view') && !at.includes('gateView')));
  assert.ok(!paths.some((at) => at.includes('output') || at.includes('gateView')));
});

/** A workflow's spec with one step whose `disallowedTools` are `tools`. */
const guarded = (tools: string[]) => ({
  steps: [{ name: 'write', keys: { agent: 'implementer', disallowedTools: tools }, body: 'Do it.' }],
});

test("a step's tool list reordered is no change, and one grown by a tool reads as a set under its path", () => {
  const before = guarded(['Bash(git push *)', 'Bash(gh *)', 'WebFetch']);
  assert.deepEqual(fieldChanges('Workflow', 'deliver', before, guarded(['WebFetch', 'Bash(gh *)', 'Bash(git push *)'])), []);
  const [field] = fieldChanges('Workflow', 'deliver', before, guarded(['WebFetch', 'Bash(gh *)', 'Bash(git push *)', 'Write']));
  assert.equal(field?.path, 'step write · disallowedTools');
  assert.deepEqual([field?.set?.entered, field?.set?.left, field?.set?.kept], [['Write'], [], 3]);
  assert.deepEqual(field?.set?.rows.map(shape), [{ kind: 'added', text: 'Write' }]);
  assert.ok(
    field?.set?.rows.every((row) => row.was === null && row.now === null),
    'the set has no line numbers',
  );
  assert.ok((field?.lines.length ?? 0) > 1, 'the lines stay for the toggle');
  assert.ok(
    field?.lines.some((row) => row.was !== null || row.now !== null),
    'and are numbered',
  );
});

test("an agent's comma-joined tools read as a set: one in, four out, the rest kept", () => {
  const was = { role: 'engineer', tools: 'Read, Grep, Glob, Edit, Write, Bash(git log --format=%H,%s)' };
  const now = { role: 'engineer', tools: 'Read, Grep, Bash(git log --format=%H,%s), WebFetch' };
  const [field] = fieldChanges('Agent', 'implementer', was, now);
  assert.equal(field?.path, 'agent implementer · tools');
  assert.deepEqual([field?.set?.entered, field?.set?.left, field?.set?.kept], [['WebFetch'], ['Glob', 'Edit', 'Write'], 3]);
  assert.deepEqual(field?.set?.rows.map(shape), [
    { kind: 'added', text: 'WebFetch' },
    { kind: 'removed', text: 'Glob' },
    { kind: 'removed', text: 'Edit' },
    { kind: 'removed', text: 'Write' },
  ]);
});

test('a field that is not a tool list has no set, and a tool list a definition makes is all in', () => {
  const [model] = fieldChanges('Agent', 'implementer', { model: 'opus' }, { model: 'sonnet' });
  assert.equal(model?.set, undefined);
  const [made] = fieldChanges('Agent', 'implementer', undefined, { tools: 'Read, Grep' });
  assert.deepEqual([made?.set?.entered, made?.set?.left, made?.set?.kept], [['Read', 'Grep'], [], 0]);
});

test('a tool with a comma inside its brackets is one item, and a list is split at the commas outside them', () => {
  assert.deepEqual(listItems('Read,Bash(git log --format=%H,%s) , ,Edit'), ['Read', 'Bash(git log --format=%H,%s)', 'Edit']);
  assert.deepEqual(listItems(''), []);
  assert.deepEqual(setChange(['a', 'b', 'b'], ['b', 'c', 'c']), { entered: ['c'], left: ['a'], kept: 1 });
});

test("the contract's laws hold of the lists read on real inputs", () => {
  const broken = (ensures: Record<string, unknown>, input: unknown[], output: unknown) =>
    Object.entries(ensures)
      .filter(([, law]) => !(holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean)({ input, output }))
      .map(([name]) => name);
  for (const text of ['', 'Read', 'Read, Grep', 'Bash(git log --format=%H,%s), Read,', ' , ', 'a(b,c),d,(e,f)'])
    assert.deepEqual(broken(listItemsSpec.ensures, [text], listItems(text)), [], text);
  for (const [was, now] of [
    [[], []],
    [['a'], ['a']],
    [
      ['a', 'b'],
      ['b', 'c'],
    ],
    [
      ['a', 'a'],
      ['a', 'a', 'b'],
    ],
  ] as const)
    assert.deepEqual(broken(setChangeSpec.ensures, [was, now], setChange(was, now)), []);
});

test('a definition made counts every line added, one removed every line removed, one unchanged nothing', () => {
  const spec = { steps: [{ name: 'a', keys: { agent: 'x' }, body: 'one\ntwo\nthree' }] };
  const made = objectLines('Workflow', 'w', 'create', undefined, spec);
  assert.equal(made.removed, 0);
  assert.ok(made.added >= 3);
  assert.deepEqual(objectLines('Workflow', 'w', 'delete', spec, undefined), { added: 0, removed: made.added });
  assert.deepEqual(objectLines('Workflow', 'w', 'update', spec, spec), { added: 0, removed: 0 });
});

test('a changed line counts one removed and one added, and the unchanged lines around it nothing', () => {
  const body = Array.from({ length: 20 }, (_, i) => `line ${i}`);
  const was = { steps: [{ name: 'a', keys: {}, body: body.join('\n') }] };
  const now = { steps: [{ name: 'a', keys: {}, body: [...body.slice(0, 10), 'changed', 'extra', ...body.slice(11)].join('\n') }] };
  assert.deepEqual(objectLines('Workflow', 'w', 'update', was, now), { added: 2, removed: 1 });
});

test('a tool list read as a set counts each tool entered as added and each left as removed, as its page draws them', () => {
  const was = { tools: 'Read, Grep, Edit' };
  const now = { tools: 'Grep, Read, Bash, Write' };
  assert.deepEqual(objectLines('Agent', 'w', 'update', was, now), { added: 2, removed: 1 });
  assert.deepEqual(objectLines('Agent', 'w', 'update', { tools: 'Read, Grep' }, { tools: 'Grep, Read' }), { added: 0, removed: 0 });
});

test('a field counts a set by what entered and left, and any other by its added and removed lines; an object sums its fields', () => {
  const was = { steps: [{ name: 'a', keys: { disallowedTools: ['x', 'y'] }, body: 'one\ntwo' }] };
  const now = { steps: [{ name: 'a', keys: { disallowedTools: ['y', 'z', 'w'] }, body: 'one\ntwo\nthree' }] };
  const fields = fieldChanges('Workflow', 'w', was, now);
  const counts = fields.map(fieldLines);
  assert.ok(fields.some((field) => field.set !== undefined));
  assert.deepEqual(
    counts.reduce((sum, c) => ({ added: sum.added + c.added, removed: sum.removed + c.removed }), { added: 0, removed: 0 }),
    objectLines('Workflow', 'w', 'update', was, now),
  );
  const set = fields.find((field) => field.set !== undefined);
  assert.deepEqual(set && fieldLines(set), { added: 2, removed: 1 });
});

test("a Factory's settings merge name by name: one named is one line out and one in, and one asked null is its held line alone", () => {
  const held = { workflows: ['deliver'], settings: { memory: '1Gi', budget: 5, ci: true } };
  const fields = (settings: Record<string, unknown>) => {
    const after = proposedOf('Factory', held, { settings });
    return fieldChanges('Factory', 'mill', held, after).map((field) => [field.path, fieldLines(field)]);
  };
  assert.deepEqual(fields({ memory: '3Gi' }), [['factory mill · settings · memory', { added: 1, removed: 1 }]]);
  assert.deepEqual(fields({ memory: null }), [['factory mill · settings · memory', { added: 0, removed: 1 }]]);
  assert.deepEqual(fields({ budget: 5 }), []);
});

test("an object's keys in another order are no change, and one of its values changed is that line alone", () => {
  const was = { needs: [{ name: 'gh', fixes: [{ message: 'install it', command: 'get gh' }] }] };
  assert.deepEqual(
    fieldChanges('Workflow', 'w', was, { needs: [{ name: 'gh', fixes: [{ command: 'get gh', message: 'install it' }] }] }),
    [],
  );
  const now = { needs: [{ name: 'gh', fixes: [{ command: 'get gh', message: 'install gh' }] }] };
  assert.deepEqual(objectLines('Workflow', 'w', 'update', was, now), { added: 1, removed: 1 });
});

test("a home's file asked null is its whole text out, and the files it leaves out are no change; a Skill keeps where it is stored", () => {
  const held = { workflows: ['deliver'], homeFiles: { 'notes.json': '{\n}\n', 'other.md': 'Kept.\n' } };
  const after = proposedOf('Factory', held, { homeFiles: { 'notes.json': null } });
  const [only, ...more] = fieldChanges('Factory', 'mill', held, after);
  assert.deepEqual([only?.path, more.length], ['factory mill · homeFiles · notes.json', 0]);
  assert.equal(fieldLines(only ?? assert.fail('the file changes')).added, 0);
  assert.deepEqual(proposedOf('Skill', { body: 'Old.', storedIn: 'home' }, { body: 'New.' }), { body: 'New.', storedIn: 'home' });
});
