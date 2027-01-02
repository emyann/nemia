/**
 * What a Workflow proposal changes of the commands its workflow runs (`workflowPairs`), one row a kind, read from folders as the store
 * reads them. Which files are scripts is proved (`contracts/scripts-changed.contract.ts`); what the proof does not reach is held here: the
 * commands, which are parsed frontmatter, and which files the steps are read to name.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { accessChange, accessTogether, widenedLines } from './access.ts';
import { workflowPairs } from './workflow-access.ts';
import { workflowSpecOf } from './workflow-spec.ts';

/** A step's file with the frontmatter lines `keys`. */
const step = (keys: string, body = 'Do it.') => `---\nkind: step\n${keys}\n---\n${body}\n`;

/** A page whose frontmatter declares `needs`. */
const page = (needs: string, body = 'Plan.') => `---\ndescription: Plan.\nneeds: ${needs}\n---\n${body}\n`;

/** A page whose setting `cmd` has the default `given`, and the machine needs `needs`. */
const defaulted = (given: string, needs = '[]') =>
  page(needs).replace('needs:', `settings: { cmd: { type: string, description: The command., default: ${given} } }\nneeds:`);

/** The spec of the folder whose files are `files`, by name. */
const folder = (files: Record<string, string>) => workflowSpecOf(Object.entries(files).map(([name, text]) => ({ name, text })));

/** What going from `before` to `after` does to access, and the lines a person reads. */
const judged = (before: unknown, after: unknown) => {
  const pairs = workflowPairs(before, after);
  return {
    access: accessTogether(pairs.map((pair) => accessChange(pair.before, pair.after))),
    said: pairs.flatMap((pair) => widenedLines(pair.before, pair.after)),
  };
};

const GH = '[{ name: gh, message: gh is there., check: gh --version, fixes: [{ command: brew install gh, message: Install it. }] }]';

describe('a command or a script changed widens, and is named', () => {
  for (const [what, before, after, said] of [
    ['a run', { 'a.md': step('run: node a.ts') }, { 'a.md': step('run: node b.ts') }, ['a: its run command changes']],
    ['a check', { 'a.md': step('check: npm test') }, { 'a.md': step('check: "true"') }, ['a: its check command changes']],
    [
      'one of several checks',
      { 'a.md': step('checks: [{ name: x, run: a }, { name: y, run: b }]') },
      { 'a.md': step('checks: [{ name: x, run: a }, { name: y, run: "true" }]') },
      ['a: its checks command changes'],
    ],
    [
      'a check turned off',
      { 'a.md': step('checks: [{ name: x, run: a }]') },
      { 'a.md': step('checks: [{ name: x, run: a, enabled: false }]') },
      ['a: its checks command changes'],
    ],
    [
      'a check a setting may turn off',
      { 'a.md': step('checks: [{ name: x, run: a }]') },
      { 'a.md': step("checks: [{ name: x, run: a, enabled: '${{ settings.on }}' }]") },
      ['a: its checks command changes'],
    ],
    [
      'the condition a check waits on',
      { 'a.md': step('checks: [{ name: ci, condition: ci }]') },
      { 'a.md': step('checks: [{ name: ci, condition: pushed }]') },
      ['a: its checks command changes'],
    ],
    ...[
      ['run', "run: '${{ settings.cmd }}'"],
      ['check', "check: '${{ settings.cmd }}'"],
      ['check', "check: \"npm test ${{ case(settings.cmd, 'a', 'b') }}\""],
      ['checks', "checks: [{ name: x, run: '${{ settings.cmd }}' }]"],
    ].map(
      ([key = '', keys = '']) =>
        [
          `the default of a setting read by ${keys}`,
          { 'WORKFLOW.md': defaulted('npm test'), 'a.md': step(keys) },
          { 'WORKFLOW.md': defaulted('"true"'), 'a.md': step(keys) },
          [`a: its ${key} command changes`],
        ] as const,
    ),
    [
      "the default of a setting a need's check reads",
      { 'WORKFLOW.md': defaulted('npm test', GH.replace('gh --version', "'${{ settings.cmd }}'")) },
      { 'WORKFLOW.md': defaulted('"true"', GH.replace('gh --version', "'${{ settings.cmd }}'")) },
      ['need gh: its check command changes'],
    ],
    ['a check taken away', { 'a.md': step('check: npm test') }, { 'a.md': step('') }, ['a: its check command changes']],
    [
      "a condition's script",
      { 'a.md': step('route: { script: a.ts }') },
      { 'a.md': step('route: { script: b.ts }') },
      ['a: its route command changes'],
    ],
    [
      "a need's check",
      { 'WORKFLOW.md': page(GH) },
      { 'WORKFLOW.md': page(GH.replace('gh --version', '"true"')) },
      ['need gh: its check command changes'],
    ],
    [
      "a need's fix",
      { 'WORKFLOW.md': page(GH) },
      { 'WORKFLOW.md': page(GH.replace('brew install gh', 'sh x')) },
      ['need gh: its fix command changes'],
    ],
    [
      'who runs a fix',
      { 'WORKFLOW.md': page(GH.replace('command:', 'kind: typed, command:')) },
      { 'WORKFLOW.md': page(GH) },
      ['need gh: its fix command changes'],
    ],
    [
      'a fix added',
      { 'WORKFLOW.md': page('[{ name: gh, message: gh is there., check: gh --version }]') },
      { 'WORKFLOW.md': page(GH) },
      ['need gh: its fix command changes'],
    ],
    ['a script rewritten', { 'check.ts': 'one' }, { 'check.ts': 'two' }, ['script check.ts changes']],
    ['a script added, whatever its name ends in', {}, { 'table.json': '[]' }, ['script table.json changes']],
    [
      'a step that is new: the command it has, and no other',
      {},
      { 'a.md': step('check: npm test\noutput: a.json'), 'a.json': '{}' },
      ['a: its check command changes'],
    ],
  ] as const)
    test(what, () => {
      assert.deepEqual(judged(folder(before), folder(after)), { access: 'widens', said });
    });
});

describe('what runs no other command stays the same, and says nothing', () => {
  for (const [what, before, after] of [
    ["a step's text", { 'a.md': step('check: npm test') }, { 'a.md': step('check: npm test', 'Do it twice.') }],
    ["the page's text", { 'WORKFLOW.md': page(GH) }, { 'WORKFLOW.md': page(GH, 'Plan twice.') }],
    ['a schema', { 'a.md': step('output: a.json'), 'a.json': '{}' }, { 'a.md': step('output: a.json'), 'a.json': '{ }' }],
    ['a schema named from its folder', { 'a.md': step('output: ./a.json') }, { 'a.md': step('output: ./a.json'), 'a.json': '{}' }],
    [
      'a view and a gate view',
      { 'a.md': step('view: v.json\ngateView: g.json') },
      { 'a.md': step('view: v.json\ngateView: g.json'), 'v.json': '{}', 'g.json': '{}' },
    ],
    [
      'a schema left there when its step names it no more',
      { 'a.md': step('output: a.json'), 'a.json': '{}' },
      { 'a.md': step(''), 'a.json': '{}' },
    ],
    [
      "a check's memory and what it waits on",
      { 'a.md': step('checks: [{ name: x, run: a }, { name: y, run: b }]') },
      { 'a.md': step('checks: [{ name: x, run: a, memoryRequest: 1Gi }, { name: y, run: b, after: [] }]') },
    ],
    ["a need's words", { 'WORKFLOW.md': page(GH) }, { 'WORKFLOW.md': page(GH.replace('Install it.', 'Put it there.')) }],
    [
      'the default of a setting no command reads',
      { 'WORKFLOW.md': defaulted('one'), 'a.md': step('check: npm test', 'Say ${{ settings.cmd }}.') },
      { 'WORKFLOW.md': defaulted('two'), 'a.md': step('check: npm test', 'Say ${{ settings.cmd }}.') },
    ],
    [
      'a route table',
      { 'a.md': step('route: { from: b.kind, table: { x: one } }') },
      { 'a.md': step('route: { from: b.kind, table: { x: two } }') },
    ],
    [
      'a step, a need and a script taken away',
      { 'a.md': step('check: npm test'), 'b.md': step(''), 'WORKFLOW.md': page(GH), 'check.ts': 'one' },
      { 'b.md': step('') },
    ],
  ] as const)
    test(what, () => {
      assert.deepEqual(judged(folder(before), folder(after)), { access: 'same', said: [] });
    });
  test('a workflow removed', () => {
    assert.deepEqual(workflowPairs(folder({ 'a.md': step('check: npm test') }), null), []);
  });
});

test('a step sent as its whole file is read by the keys in it', () => {
  const now = folder({ 'a.md': step('checks: [{ name: x, run: a }]') });
  const sent = (keys: string) => ({ nodes: [{ name: 'a', file: step(keys) }] });
  assert.deepEqual(judged(now, sent('checks: [{ name: x, run: a }]')), { access: 'same', said: [] });
  assert.deepEqual(judged(now, sent('checks: [{ name: x, run: b }]')), { access: 'widens', said: ['a: its checks command changes'] });
});
