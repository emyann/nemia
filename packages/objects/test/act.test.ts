/**
 * What an act says (`src/act.ts`), on the words the commands really have: its line, its tool call and its request worked out by one
 * derivation, a table of acts; each line read back through a real shell as the act's own arguments; and the facts of an act judged off the
 * words of its command. Which refusal wins and which flag is said are laws (`contracts/act-refusal.contract.ts`,
 * `contracts/act-flag.contract.ts`), and are not said again here.
 */
import { execFileSync } from 'node:child_process';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  type Act,
  ACT_WORDS,
  actArgv,
  actAsked,
  actBlanks,
  actCall,
  actConfirmed,
  actJudged,
  actLine,
  actRequest,
  actWith,
  parseArgv,
  toolRequestOf,
} from 'objects';

const v = (value: string | number | boolean | string[]) => ({ value });
const RETRY = { runId: v('r-1'), step: v('implement') };
const NOTE = 'it\'s a "b" $HOME\n`c`';

/** Each act with what is worked out from it: its line, its call with what is still to fill, and its request, null where there is none. */
const ACTS: readonly {
  readonly name: string;
  readonly act: Act;
  readonly line: string;
  readonly call: ReturnType<typeof actCall>;
  readonly request: ReturnType<typeof actRequest>;
}[] = [
  {
    name: 'label with a value',
    act: { command: 'label', args: { resource: v('runs/r-1'), labels: v(['area=api']), overwrite: v(true) } },
    line: 'nemia label runs/r-1 area=api --overwrite',
    call: {
      tool: 'label',
      arguments: { namespace: 'shop', resource: 'runs', name: 'r-1', labels: ['area=api'], overwrite: true },
      fill: [],
    },
    request: {
      method: 'POST',
      path: '/api/namespaces/shop/runs/r-1/labels',
      query: [],
      body: { labels: ['area=api'], overwrite: true },
    },
  },
  {
    name: 'label with a choice',
    act: { command: 'label', args: { resource: v('runs/r-1'), labels: { choice: ['area=api', 'area=board'] } } },
    line: "nemia label runs/r-1 '<area=api|area=board>'",
    call: {
      tool: 'label',
      arguments: { namespace: 'shop', resource: 'runs', name: 'r-1' },
      fill: [{ key: 'labels', choice: ['area=api', 'area=board'], item: true }],
    },
    request: null,
  },
  {
    name: 'label with its object apart',
    act: { command: 'label', args: { resource: v('runs'), labels: v(['r-1', 'area-']) } },
    line: 'nemia label runs r-1 area-',
    call: { tool: 'label', arguments: { namespace: 'shop', resource: 'runs', name: 'r-1', labels: ['area-'] }, fill: [] },
    request: { method: 'POST', path: '/api/namespaces/shop/runs/r-1/labels', query: [], body: { labels: ['area-'] } },
  },
  {
    name: 'a recheck of one check',
    act: { command: 'retry', args: { ...RETRY, mode: v('recheck'), check: v('push') } },
    line: 'nemia retry r-1 implement --recheck --check push',
    call: {
      tool: 'retry',
      arguments: { namespace: 'shop', name: 'r-1', step: 'implement', mode: 'recheck', check: 'push' },
      fill: [],
    },
    request: {
      method: 'POST',
      path: '/api/namespaces/shop/runs/r-1/steps/implement/retry',
      query: [],
      body: { mode: 'recheck', check: 'push' },
    },
  },
  {
    name: 'a try on a model, whose flag is a fresh session by itself',
    act: { command: 'retry', args: { ...RETRY, mode: v('fresh'), model: v('opus') } },
    line: 'nemia retry r-1 implement --model opus',
    call: { tool: 'retry', arguments: { namespace: 'shop', name: 'r-1', step: 'implement', mode: 'fresh', model: 'opus' }, fill: [] },
    request: {
      method: 'POST',
      path: '/api/namespaces/shop/runs/r-1/steps/implement/retry',
      query: [],
      body: { mode: 'fresh', model: 'opus' },
    },
  },
  {
    name: 'a try with words to fill in',
    act: { command: 'retry', args: { ...RETRY, message: { open: 'message' } } },
    line: "nemia retry r-1 implement --message '<message>'",
    call: {
      tool: 'retry',
      arguments: { namespace: 'shop', name: 'r-1', step: 'implement' },
      fill: [{ key: 'message', open: 'message', item: false }],
    },
    request: null,
  },
  {
    name: 'a setting whose name is written ahead of the value to fill in',
    act: { command: 'factory upgrade', args: { factory: v('mill'), sets: { open: 'text', before: 'region=' } } },
    line: "nemia factory upgrade mill --set 'region=<text>'",
    call: {
      tool: 'factory_upgrade',
      arguments: { factory: 'mill' },
      fill: [{ key: 'sets', open: 'text', before: 'region=', item: true }],
    },
    request: null,
  },
  {
    name: 'a setting whose name is written ahead of the values to choose from',
    act: { command: 'factory upgrade', args: { factory: v('mill'), sets: { choice: ['true', 'false'], before: 'gated=' } } },
    line: "nemia factory upgrade mill --set 'gated=<true|false>'",
    call: {
      tool: 'factory_upgrade',
      arguments: { factory: 'mill' },
      fill: [{ key: 'sets', choice: ['true', 'false'], before: 'gated=', item: true }],
    },
    request: null,
  },
  {
    name: 'a try with words a shell would read',
    act: { command: 'retry', args: { ...RETRY, mode: v('continue'), message: v(NOTE), budget: v(12.5) } },
    line: `nemia retry r-1 implement --message 'it'\\''s a "b" $HOME\n\`c\`' --budget 12.5`,
    call: {
      tool: 'retry',
      arguments: { namespace: 'shop', name: 'r-1', step: 'implement', mode: 'continue', message: NOTE, budget: 12.5 },
      fill: [],
    },
    request: {
      method: 'POST',
      path: '/api/namespaces/shop/runs/r-1/steps/implement/retry',
      query: [],
      body: { mode: 'continue', message: NOTE, budget: 12.5 },
    },
  },
  {
    name: 'a flag that picks another tool of the command',
    act: { command: 'hold', args: { runId: v('r-1'), off: v(true) } },
    line: 'nemia hold r-1 --off',
    call: { tool: 'unhold', arguments: { namespace: 'shop', name: 'r-1' }, fill: [] },
    request: { method: 'DELETE', path: '/api/namespaces/shop/runs/r-1/hold', query: [], body: {} },
  },
  {
    name: 'a run forgotten, whose endpoint takes its switches in the query',
    act: { command: 'delete', args: { resource: v('runs/r-1'), deleteBranches: v(true) } },
    line: 'nemia delete runs/r-1 --delete-branches',
    call: { tool: 'delete', arguments: { namespace: 'shop', resource: 'runs', name: 'r-1', deleteBranches: true }, fill: [] },
    request: {
      method: 'DELETE',
      path: '/api/namespaces/shop/runs/r-1',
      query: [
        ['whole', 'true'],
        ['deleteBranches', 'true'],
      ],
      body: {},
    },
  },
  {
    name: 'an answer, whose key on the port takes another shape',
    act: { command: 'retry', args: { ...RETRY, answer: v(['1=a']) } },
    line: 'nemia retry r-1 implement --answer 1=a',
    call: null,
    request: null,
  },
  {
    name: 'a word the port leaves out',
    act: { command: 'inbox files', args: { name: v('c-1') } },
    line: 'nemia inbox files c-1',
    call: null,
    request: null,
  },
];

/** The arguments an act gives as values, those of an act with none left to fill. */
const given = (act: Act) => Object.fromEntries(Object.entries(act.args).map(([key, one]) => [key, 'value' in one ? one.value : undefined]));

/** The words a shell hands a command on `line`, after `nemia <command>`. */
const shellWords = (line: string, command: string) =>
  execFileSync('sh', ['-c', `printf '%s\\0' ${line.slice(`nemia ${command} `.length)}`], { encoding: 'utf8' })
    .split('\0')
    .slice(0, -1);

/** The spec of the command `name`. */
function specOf(name: string) {
  const words = ACT_WORDS.find((w) => w.name === name);
  assert.ok(words, name);
  return words.spec;
}

describe('an act', () => {
  for (const { name, act, line, call, request } of ACTS)
    test(`says its line, its call and its request: ${name}`, () => {
      assert.equal(actJudged(ACT_WORDS, act), null);
      assert.equal(actLine(ACT_WORDS, act), line);
      assert.deepEqual(actCall(ACT_WORDS, act, 'shop'), call);
      assert.deepEqual(actRequest(ACT_WORDS, act, 'shop'), request);
    });

  test('is read back from its line through a shell as its own arguments', () => {
    for (const { name, act, line } of ACTS) {
      const args = given(act);
      if (Object.values(args).includes(undefined)) continue;
      const read = parseArgv(specOf(act.command), shellWords(line, act.command));
      assert.deepEqual({ ...read, ...args }, read, name);
      assert.deepEqual(actArgv(ACT_WORDS, act), [...act.command.split(' '), ...shellWords(line, act.command)], name);
    }
  });
});

describe('an act offered to a person', () => {
  const label: Act = {
    command: 'label',
    args: { resource: v('runs/r-1'), labels: { choice: ['area=api', 'area=board'] }, overwrite: v(true) },
  };
  const raise: Act = { command: 'retry', args: { ...RETRY, budget: { open: 'amount' }, message: { open: 'what to fix' } } };

  test('says what is left to give, in order: a choice with its values, an open one with its word, an amount apart from a text', () => {
    assert.deepEqual(actBlanks(ACT_WORDS, label), [{ key: 'labels', choice: ['area=api', 'area=board'] }]);
    assert.deepEqual(actBlanks(ACT_WORDS, raise), [
      { key: 'budget', open: 'amount', amount: true },
      { key: 'message', open: 'what to fix', amount: false },
    ]);
  });

  test('says what is written ahead of an argument to give', () => {
    const set: Act = { command: 'factory upgrade', args: { factory: v('mill'), sets: { open: 'text', before: 'region=' } } };
    assert.deepEqual(actBlanks(ACT_WORDS, set), [{ key: 'sets', open: 'text', before: 'region=', amount: false }]);
    const choose: Act = { command: 'factory upgrade', args: { factory: v('mill'), sets: { choice: ['on'], before: 'gated=' } } };
    assert.deepEqual(actBlanks(ACT_WORDS, choose), [{ key: 'sets', choice: ['on'], before: 'gated=' }]);
  });

  test('takes what is given: an item of a list, an amount and a text, each in its line and its request', () => {
    const labelled = actWith(ACT_WORDS, label, { labels: 'area=board' });
    assert.equal(actLine(ACT_WORDS, labelled), 'nemia label runs/r-1 area=board --overwrite');
    assert.deepEqual(actRequest(ACT_WORDS, labelled, 'shop')?.body, { labels: ['area=board'], overwrite: true });
    const half = actWith(ACT_WORDS, raise, { budget: 12.5 });
    assert.deepEqual(
      actBlanks(ACT_WORDS, half).map((one) => one.key),
      ['message'],
    );
    assert.equal(actRequest(ACT_WORDS, half, 'shop'), null, 'nothing is sent while one is left');
    assert.equal(actArgv(ACT_WORDS, half), null, 'nor run');
    const raised = actWith(ACT_WORDS, half, { message: 'the lint' });
    assert.deepEqual(actRequest(ACT_WORDS, raised, 'shop')?.body, { budget: 12.5, message: 'the lint' });
    assert.deepEqual(actJudged(ACT_WORDS, actWith(ACT_WORDS, raise, { budget: 0 })), { reason: 'ArgumentInvalid', argument: 'budget' });
  });

  test('is asked about by the verb and the resource its call reaches, its choices made or not', () => {
    const run = { namespace: 'shop', name: 'r-1', resource: 'runs' };
    assert.deepEqual(actAsked(ACT_WORDS, label, 'shop'), { ...run, verb: 'create', subresource: 'labels' });
    assert.deepEqual(actAsked(ACT_WORDS, raise, 'shop'), { ...run, verb: 'create', subresource: 'retry' });
    const forgotten: Act = { command: 'delete', args: { resource: v('runs/r-1') } };
    assert.deepEqual(actAsked(ACT_WORDS, forgotten, 'shop'), { ...run, verb: 'delete' });
    assert.equal(actAsked(ACT_WORDS, { command: 'inbox files', args: { name: v('c-1') } }, 'shop'), null);
  });

  test('is confirmed where its command is asked of the person, whatever the words it is a read under', () => {
    const confirmed = (command: string) => actConfirmed(ACT_WORDS, { command, args: {} });
    const twoFaced = ACT_WORDS.find((w) => typeof w.class === 'object');
    assert.ok(twoFaced);
    assert.deepEqual([confirmed('delete'), confirmed(twoFaced.name), confirmed('label'), confirmed('retry')], [true, true, false, false]);
  });
});

describe('an act judged', () => {
  const judged = (args: Act['args'], command = 'retry') => actJudged(ACT_WORDS, { command, args });

  test('takes a key a flag only sets, with the values its flags set and no other', () => {
    assert.equal(judged({ ...RETRY, mode: v('fresh') }), null);
    assert.deepEqual(judged({ ...RETRY, mode: v('again') }), { reason: 'ArgumentInvalid', argument: 'mode' });
    assert.deepEqual(judged({ ...RETRY, mode: { open: 'mode' } }), { reason: 'ArgumentInvalid', argument: 'mode' });
  });

  test('takes an open amount through the check of its command', () => {
    assert.equal(judged({ ...RETRY, budget: { open: 'amount' } }), null);
    assert.deepEqual(judged({ ...RETRY, budget: v(0) }), { reason: 'ArgumentInvalid', argument: 'budget' });
  });

  test('refuses arguments whose line says others', () => {
    assert.deepEqual(judged({ ...RETRY, model: v('opus'), mode: v('continue') }), { reason: 'ArgumentsDisagree', argument: null });
  });

  test('refuses what the command itself refuses, a value of a choice included', () => {
    assert.deepEqual(judged({ ...RETRY, check: v('push') }), { reason: 'CheckRefused', argument: null });
    const written = { runId: v('r-1'), step: v('a'), condition: v('c'), status: v('True') };
    assert.equal(judged({ ...written, reason: { choice: ['Queued', 'Merged'] } }, 'condition'), null);
    assert.deepEqual(judged({ ...written, reason: { choice: ['Queued', 'not one'] } }, 'condition'), {
      reason: 'CheckRefused',
      argument: null,
    });
  });

  test('refuses a verb on one object that names none, or a label that says no edit, as the client does', () => {
    const refused = { reason: 'CheckRefused', argument: null };
    for (const [command, args] of [
      ['label', { resource: v('runs/r-1') }],
      ['label', { resource: v('runs'), labels: v(['a=b']) }],
      ['delete', { resource: v('runs') }],
      ['copy', { resource: v('skills') }],
      ['copy', { resource: v('skills/look'), name: v('other') }],
    ] as const)
      assert.deepEqual(judged(args, command), refused, JSON.stringify([command, args]));
  });

  test('takes a resource by its singular, its call and its request under the plural, and refuses one the verb does nothing to', () => {
    const act = { command: 'label', args: { resource: v('Run/r-1'), labels: v(['a=b']) } };
    assert.equal(actJudged(ACT_WORDS, act), null);
    assert.equal(actCall(ACT_WORDS, act, 'shop')?.arguments.resource, 'runs');
    assert.equal(actRequest(ACT_WORDS, act, 'shop')?.path, '/api/namespaces/shop/runs/r-1/labels');
    for (const resource of [v('volumes/v-1'), v('things/x'), { choice: ['runs/r-1', 'things/x'] }])
      assert.deepEqual(judged({ resource, labels: v(['a=b']) }, 'label'), { reason: 'ArgumentInvalid', argument: 'resource' });
  });

  test('refuses a machine command, which the table has not, and names the argument that is wrong', () => {
    assert.deepEqual(judged({}, 'service restart'), { reason: 'CommandUnknown', argument: null });
    assert.deepEqual(judged({ ...RETRY, label: v('x') }), { reason: 'ArgumentUnknown', argument: 'label' });
    assert.deepEqual(judged({ step: v('implement') }), { reason: 'ArgumentRequired', argument: 'runId' });
  });
});

test('a tool request encodes the names of its path and says each value of a list in its query', () => {
  const tool = { method: 'GET', path: '/api/things/:name', pathKeys: ['name'], queryKeys: ['tag', 'limit'] } as const;
  assert.deepEqual(toolRequestOf(tool, { name: 'a/b c', tag: ['x', 'y'], limit: 5 }), {
    method: 'GET',
    path: '/api/things/a%2Fb%20c',
    query: [
      ['tag', 'x'],
      ['tag', 'y'],
      ['limit', '5'],
    ],
    body: null,
  });
});
