/**
 * The cause each problem of a workflow folder carries (`parseFolder`): its code, and its field, which names the step (objects'
 * `stepField`) and the key. The words are the refusal's own and are not asserted here.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { stepField as written, wordAt } from 'objects';
import { parseFolder, WorkflowError } from '../src/workflow.ts';
import { filePlacesOf } from '../src/frontmatter/frontmatter.ts';
import { parseAgent, type Agents } from '../src/agents/agents.ts';
import type { ModelLists } from '../src/workflow/index.ts';
import { causesAnswered, gathered, refuse, stepField } from '../src/step/step.ts';

/** The causes of the refusal `parse` throws, by code and field. */
function causesOf(parse: () => unknown) {
  try {
    parse();
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    return e.causes.map(({ reason, field }) => ({ reason, field }));
  }
  return assert.fail('the folder read, and should have been refused');
}

const step = (lines: string) => `---\nkind: step\nplace: git\n${lines}---\nDo it.\n`;

test('a key a step does not take is FieldValueNotSupported, at the step and the key, and each broken step has a cause of its own', () => {
  assert.deepEqual(
    causesOf(() =>
      parseFolder([
        ['a', step('maxAttempts: 3\n')],
        ['b', step('flavour: sweet\n')],
        ['c', step('')],
      ]),
    ),
    [
      { reason: 'FieldValueNotSupported', field: 'steps[a].maxAttempts' },
      { reason: 'FieldValueNotSupported', field: 'steps[b].flavour' },
    ],
  );
});

test('causes about a whole step, with no key, are each answered by a gatherer, and a key keeps its first', () => {
  const gather = gathered();
  const whole = (message: string) => () => refuse({ reason: 'FieldValueInvalid', field: stepField('a', undefined), message });
  const keyed = (message: string) => () => refuse({ reason: 'FieldValueInvalid', field: stepField('a', 'after'), message });
  for (const judge of [whole('one'), whole('two'), keyed('three'), keyed('four')]) gather.run(judge);
  assert.deepEqual(
    causesOf(() => gather.refused()).map(({ field }) => field),
    ['steps[a]', 'steps[a]', 'steps[a].after'],
  );
});

test('a step name with a dot is kept whole in its field, and a key needed and left out is FieldValueRequired', () => {
  assert.deepEqual(
    causesOf(() => parseFolder([['review.v2', '---\nkind: step\nplace: git\n---\n']])),
    [{ reason: 'FieldValueRequired', field: 'steps[review.v2].body' }],
  );
});

test('steps that wait on each other are one cause for each step, at its after', () => {
  assert.deepEqual(
    causesOf(() =>
      parseFolder([
        ['a', step('after: b\n')],
        ['b', step('after: a\n')],
      ]),
    ),
    [
      { reason: 'FieldValueInvalid', field: 'steps[a].after' },
      { reason: 'FieldValueInvalid', field: 'steps[b].after' },
    ],
  );
});

test('the field the orchestrator writes is the one objects spells, which the board reads back', () => {
  for (const [step, key] of [
    ['plan', undefined],
    ['review.v2', 'model'],
    ['a b', 'after'],
  ] as const) {
    assert.equal(stepField(step, key), written(step, key));
  }
});

test('a frontmatter that is no map is Invalid with no key, and a key no node takes is NotSupported at that key', () => {
  assert.deepEqual(
    causesOf(() => parseFolder([['a', '---\n- one\n- two\n---\nDo it.\n']])),
    [{ reason: 'FieldValueInvalid', field: 'steps[a]' }],
  );
  assert.deepEqual(
    causesOf(() => parseFolder([['a', step('flavour: sweet\n')]])),
    [{ reason: 'FieldValueNotSupported', field: 'steps[a].flavour' }],
  );
});

test('rounds without a loop is a loop missing, a reads outside the closed set is not supported, and a check waiting on none is under checks', () => {
  assert.deepEqual(
    causesOf(() => parseFolder([['a', step('rounds: 3\n')]])),
    [{ reason: 'FieldValueRequired', field: 'steps[a].loop' }],
  );
  assert.deepEqual(
    causesOf(() => parseFolder([['a', step('reads: everything\n')]])),
    [{ reason: 'FieldValueNotSupported', field: 'steps[a].reads' }],
  );
  assert.deepEqual(
    causesOf(() => parseFolder([['a', step('checks:\n  - name: types\n    run: true\n    after: ghost\n')]])),
    [{ reason: 'FieldValueNotFound', field: 'steps[a].checks.types.after' }],
  );
});

/** The causes of the refusal `parse` throws, with where each sits in the file. */
function placedOf(parse: () => unknown) {
  try {
    parse();
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    return e.causes.map(({ reason, field, line, column }) => ({ reason, field, line, column }));
  }
  return assert.fail('the folder read, and should have been refused');
}

test("a route, a harness's block and a failure policy that are refused sit on their own lines of the file", () => {
  const route = '---\nkind: condition\nplace: git\nroutes: { web: ghost, docs: end }\nroute: judge\n---\nRoute it.\n';
  assert.deepEqual(
    placedOf(() => parseFolder([['a', route]])),
    [{ reason: 'FieldValueInvalid', field: 'steps[a].routes', line: 4, column: 9 }],
  );
  const block = '---\nkind: step\nplace: git\nclaude:\n  env:\n    WF_ROOT: x\n---\nDo it.\n';
  assert.deepEqual(
    placedOf(() => parseFolder([['a', block]])).map(({ field, line }) => ({ field, line })),
    [{ field: 'steps[a].claude', line: 4 }],
  );
  const policy = '---\nkind: step\nplace: git\ncheck: npm test\ncheckFailurePolicy: { rules: [ { action: Ignore } ] }\n---\nDo it.\n';
  assert.deepEqual(
    placedOf(() => parseFolder([['a', policy]])).map(({ field, line }) => ({ field, line })),
    [{ field: 'steps[a].checkFailurePolicy', line: 5 }],
  );
});

test('a step with three problems is refused with three causes, each at its key and its place in the file', () => {
  const file = '---\nkind: step\nplace: git\nretry: 2\nretries: many\nbudget: lots\n---\nDo it.\n';
  const causes = placedOf(() => parseFolder([['a', file]])).sort((x, y) => (x.line ?? 0) - (y.line ?? 0));
  assert.deepEqual(
    causes.map(({ field, line }) => ({ field, line })),
    [
      { field: 'steps[a].retry', line: 4 },
      { field: 'steps[a].retries', line: 5 },
      { field: 'steps[a].budget', line: 6 },
    ],
  );
  assert.equal(causes[0]?.column, 1);
  assert.equal(causes[1]?.column, 10);
  assert.equal(causes[2]?.column, 9);
});

test('an empty key is refused once, at its line, and not again for being missing', () => {
  const causes = placedOf(() => parseFolder([['a', '---\nkind: step\nplace:\n---\nDo it.\n']]));
  assert.deepEqual(
    causes.map(({ reason, field, line }) => ({ reason, field, line })),
    [{ reason: 'FieldValueRequired', field: 'steps[a].place', line: 3 }],
  );
});

test('a frontmatter YAML refuses carries the line YAML names, and a cause about no key carries none', () => {
  const [yaml] = placedOf(() => parseFolder([['a', '---\nkind: step\ncheck: a: b\n---\nDo it.\n']]));
  assert.equal(yaml?.line, 3);
  const [none] = placedOf(() => parseFolder([['a', '---\nkind: step\nplace: git\n---\n']]));
  assert.equal(none?.line, undefined);
});

test('the judgements across steps are all answered once every step reads, each at its step and key', () => {
  const causes = placedOf(() =>
    parseFolder([
      ['a', '---\nkind: step\nplace: folder\nslot: none\n---\nDo it.\n'],
      ['b', step('')],
    ]),
  );
  assert.ok(causes.length >= 2, JSON.stringify(causes));
  assert.ok(causes.some(({ field }) => field === 'steps[a].slot'));
  assert.ok(causes.every(({ field, line }) => field === undefined || line !== undefined || !/\]\.[a-z]/.test(field)));
});

test('a cycle answers the steps in it and nothing after the graph', () => {
  const causes = placedOf(() =>
    parseFolder([
      ['a', '---\nkind: step\nplace: folder\nslot: none\nafter: b\n---\nDo it.\n'],
      ['b', '---\nkind: step\nplace: git\nafter: a\n---\nDo it.\n'],
    ]),
  );
  assert.deepEqual(
    causes.map(({ field }) => field).sort((x, y) => String(x).localeCompare(String(y))),
    ['steps[a].after', 'steps[b].after'],
  );
});

const cause = (field: string | undefined, message: string) => ({ reason: 'FieldValueInvalid' as const, field, message });

test('what a refusal answers keeps the first cause of each key and every cause of no key, in the order found', () => {
  const found = [cause('a', '1'), cause(undefined, '2'), cause('b', '3'), cause('a', '4'), cause(undefined, '5'), cause('b', '6')];
  assert.deepEqual(causesAnswered(found), [found[0], found[1], found[2], found[4]]);
  assert.deepEqual(causesAnswered([]), []);
});

/** An agent that writes nothing but its words, and one that gives its steps the effort `medum`. */
const AGENTS: Agents = new Map([
  ['reviewer', parseAgent('reviewer', 'Review it.')],
  ['hasty', parseAgent('hasty', '---\nmodel: opus-2\neffort: medum\n---\nHurry.')],
]);

/** The models the default harness lists, as the store records them. */
const LISTS: ModelLists = {
  claude: [
    { id: 'opus-2', aliases: ['opus'], keepsAuto: true, efforts: ['low', 'medium', 'high'] },
    { id: 'haiku-1', aliases: [], keepsAuto: true, efforts: undefined },
  ],
};

/** A step file of kind `step` that hands `spec` on, for a folder where another reads it. */
const MAKES_SPEC = '---\nkind: step\nplace: git\nproduces: spec\noutput: spec.json\n---\nPlan it.\n';
const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { items: { type: 'array', items: { type: 'string' } } },
  required: ['items'],
  additionalProperties: false,
});

/** The first cause of a folder of `plan`, which produces `spec`, and `review`, the file refused. */
const refusedOf = (review: string, lists: ModelLists | undefined = LISTS) => {
  try {
    parseFolder(
      [
        ['plan', MAKES_SPEC],
        ['review', review],
      ],
      (file) => (file === 'spec.json' ? SCHEMA : undefined),
      AGENTS,
      undefined,
      undefined,
      lists,
    );
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    const cause = e.causes[0];
    assert.ok(!('about' in (e.details?.causes?.[0] ?? {})), 'what the reader knew of the word is not served');
    return { fix: cause.fix, at: [cause.line, cause.column], hint: cause.hint };
  }
  return assert.fail('the folder read, and should have been refused');
};

const FIXED: readonly (readonly [row: string, lines: string, fix: string, at: readonly [number, number]])[] = [
  ['an unknown key', 'retry: 2\n', 'retries', [4, 1]],
  ['a place', '', 'folder', [3, 8]],
  ['a harness', 'harness: cluade\n', 'claude', [4, 10]],
  ['a read, beside one it has', 'reads: [inbox, cost]\n', 'costs', [4, 16]],
  ['an agent', 'agent: reviewr\n', 'reviewer', [4, 8]],
  ['an effort the model does not take', 'model: opus-2\neffort: medum\n', 'medium', [5, 9]],
  ['a thing in a flow list', 'consumes: [specs]\n', 'spec', [4, 12]],
  ['a thing in a comma list', 'consumes: specs\n', 'spec', [4, 11]],
  ['a thing in a list of one item a line', 'consumes:\n  - specs\n', 'spec', [5, 5]],
  ['a step it waits on', 'after: plam\n', 'plan', [4, 8]],
  ['a step it resumes', 'resume: plam\n', 'plan', [4, 9]],
];

describe('a word near one the place takes has it as its fix, at the word', () => {
  for (const [row, lines, fix, at] of FIXED)
    test(row, () => {
      const file = `---\nkind: step\nplace: ${row === 'a place' ? 'foldr' : 'git'}\n${lines}---\nDo it.\n`;
      assert.deepEqual(refusedOf(file), { fix, at, hint: undefined });
    });

  test('a kind', () => {
    assert.deepEqual(refusedOf('---\nkind: stp\nplace: git\n---\nDo it.\n'), { fix: 'step', at: [2, 7], hint: undefined });
  });

  test("a forEach's thing, its field kept", () => {
    const file = '---\nkind: workflow\nplace: git\nworkflow: build\nforEach: specs.items\n---\nDo it.\n';
    assert.deepEqual(refusedOf(file), { fix: 'spec.items', at: [5, 10], hint: undefined });
  });

  test("a route table's thing, its field kept", () => {
    const file =
      '---\nkind: condition\nplace: git\nroutes: { web: end, docs: end }\nroute: { from: specs.items, table: { web: web, docs: docs } }\n---\nRoute it.\n';
    assert.deepEqual(refusedOf(file), { fix: 'spec.items', at: [5, 16], hint: undefined });
  });
});

describe('a near word that is not sure is a hint, and never a fix', () => {
  for (const [row, lines] of [
    ['a model id, which a person types', 'model: opus-3\n'],
    ["a model's alias", 'model: opus\n'],
    ['a word in quotes', 'model: opus-2\neffort: "medum"\n'],
    ['an effort the agent gave', 'agent: hasty\n'],
  ] as const)
    test(row, () => {
      const { fix, hint } = refusedOf(`---\nkind: step\nplace: git\n${lines}---\nDo it.\n`);
      assert.equal(fix, undefined);
      assert.ok(hint?.includes(row.startsWith('a model') ? '`opus-2`' : '`medium`'), hint);
    });

  test('a word a setting filled', () => {
    const page = '---\ndescription: One.\nsettings:\n  effort: { type: string, default: medum, description: How hard. }\n---\n';
    const file = '---\nkind: step\nplace: git\nmodel: opus-2\neffort: ${{ settings.effort }}\n---\nDo it.\n';
    try {
      parseFolder([['review', file]], (name) => (name === 'WORKFLOW.md' ? page : undefined), AGENTS, undefined, undefined, LISTS);
    } catch (e) {
      assert.ok(e instanceof WorkflowError, String(e));
      assert.equal(e.causes[0].fix, undefined);
      assert.ok(e.causes[0].hint?.includes('`medium`'), JSON.stringify(e.causes));
      return;
    }
    assert.fail('the folder read, and should have been refused');
  });
});

describe('nothing is suggested', () => {
  for (const [row, lines] of [
    ['where the near key is in the file already', 'retry: 2\nretries: 1\n'],
    ['for a key refused with a reason of its own', 'maxAttempts: 3\n'],
    ['for a word near none', 'flavour: sweet\n'],
  ] as const)
    test(row, () => {
      const { fix, hint } = refusedOf(`---\nkind: step\nplace: git\n${lines}---\nDo it.\n`);
      assert.deepEqual({ fix, hint }, { fix: undefined, hint: undefined });
    });
});

test('each word a file writes plainly is the word objects reads at its place, and one in quotes is none', () => {
  const text = [
    '---',
    'kind: step',
    'consumes: [plan, specs.items] # not, these',
    'after: a-b, c_d',
    'tools:',
    '  - Read',
    '  - "quoted, words"',
    'route: { from: spec.kind, map: [x] }',
    'check: run a[b]{c},d:e',
    '---',
    'Do it.',
  ];
  const { words } = filePlacesOf('a', text.join('\n'));
  for (const { word, line, column } of words) assert.equal(wordAt(text[line - 1] ?? '', column), word);
  assert.deepEqual(
    words.filter(({ of }) => of === 'value').map(({ word }) => word),
    ['step', 'plan', 'specs.items', 'a-b', 'c_d', 'Read', 'spec.kind', 'x', 'run', 'a', 'b', 'c', 'd', 'e'],
  );
});
