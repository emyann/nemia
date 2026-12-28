/**
 * What an agent's and a step's harness block passes through to its harness (`<harness>: { env, options }`): a variable and a flag no
 * word of Nemia's code names are read, merged one name at a time with the step over its agent, written back as read, and filed on the
 * harness's own key; what the runtime owns (`passRefusal`) and what Nemia sets itself are refused at load, each by name; and nothing
 * passed through widens a step's fence. The refusal's rule is the runtime's (`contracts/harness-pass.contract.ts`); this file holds
 * its wiring.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { HARNESS_KNOBS } from 'agent-runtime/vocabulary';
import { agentDraftOf, parseAgent, parseWorkflow, renderAgent, renderStep, WorkflowError } from '../workflow.ts';
import { ownOf } from '../tick/told.verb.ts';

const AGENT = [
  '---',
  'harness: claude',
  'claude:',
  '  env:',
  "    SOME_HARNESS_SWITCH: '1'",
  '  options:',
  '    fallbackModel: sonnet',
  '---',
  'You write.',
  '',
].join('\n');

/** A step on the agent `writer`, with `lines` after its place. */
const stepOn = (lines: string, agent = AGENT) =>
  parseWorkflow(
    'write',
    `---\nkind: step\nplace: git\nagent: writer\n${lines}---\n`,
    undefined,
    new Map([['writer', parseAgent('writer', agent)]]),
  );

/** The reason of the one cause of the refusal `run` throws, its type and exit code held, at `field`: the harness's block. */
const refusal = (run: () => unknown, field = 'claude') => {
  try {
    run();
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    assert.equal(e.exitCode, 2);
    assert.deepEqual(
      e.causes.map((cause) => cause.field),
      [field],
    );
    return e.causes[0].reason;
  }
  return assert.fail('refused nothing');
};

describe('a harness block passes its variables and flags through, with no word of them in Nemia', () => {
  test('an agent file with a variable and a flag Nemia has never heard of loads, and renders back to the same file', () => {
    const agent = parseAgent('writer', AGENT);
    assert.deepEqual(agent.passed, { env: { SOME_HARNESS_SWITCH: '1' }, options: { fallbackModel: 'sonnet' } });
    assert.deepEqual(parseAgent('writer', renderAgent(agentDraftOf('writer', AGENT))).passed, agent.passed);
  });

  test("a step's variables lie over its agent's one name at a time, and its flags the same", () => {
    const step = stepOn("claude:\n  env:\n    SOME_HARNESS_SWITCH: '2'\n    OTHER: '3'\n  options:\n    maxTurns: '4'\n");
    assert.deepEqual(step.passed, {
      env: { SOME_HARNESS_SWITCH: '2', OTHER: '3' },
      options: { fallbackModel: 'sonnet', maxTurns: '4' },
    });
    assert.deepEqual(stepOn('').passed, parseAgent('writer', AGENT).passed);
  });

  test("a step that runs on another harness than the agent's block passes to is refused, naming the agent's file", () => {
    assert.equal(
      refusal(() => stepOn('harness: codex\n'), 'env'),
      'FieldValueInvalid',
    );
  });

  test('a step on its agent writes back only what it passed itself', () => {
    const text = renderStep(stepOn("claude:\n  env:\n    OTHER: '3'\n"));
    assert.ok(text.includes('OTHER'), text);
    assert.equal(text.includes('SOME_HARNESS_SWITCH'), false, text);
  });

  test("the harness's own arguments carry the variables in claude.env, the flags beside them, and tracing off", () => {
    const own = ownOf(stepOn('tracing: false\n'), undefined, () => undefined);
    assert.deepEqual(own.claude, { fallbackModel: 'sonnet', env: { SOME_HARNESS_SWITCH: '1' }, tracing: false });
    assert.equal('env' in own, false);
  });

  test('a step that passes and asks for nothing carries no passed key, and its own arguments are as today', () => {
    const plain = parseWorkflow('write', '---\nkind: step\nplace: git\n---\nDo it.\n');
    assert.equal('passed' in plain, false);
    assert.equal(ownOf(plain, undefined, () => undefined).claude, undefined);
  });

  test("a codex step's variables are the task's own environment, and no flag reaches codex", () => {
    const step = parseWorkflow(
      'write',
      "---\nkind: step\nplace: git\nharness: codex\ncodex:\n  env:\n    SOME_HARNESS_SWITCH: '1'\n---\nDo it.\n",
    );
    const own = ownOf(step, undefined, () => undefined);
    assert.deepEqual(own.env, { SOME_HARNESS_SWITCH: '1' });
    assert.equal(own.claude, undefined);
  });
});

describe('what the runtime owns, what Nemia sets and what widens the fence are refused at load, each by name', () => {
  const inAgent = (block: string) => () => parseAgent('writer', `---\nharness: claude\nclaude:\n${block}---\nYou write.\n`);
  const claude = HARNESS_KNOBS.claude;

  for (const name of [...claude.env.owned, 'OTEL_SOMETHING', 'WF_SESSION_TOKEN', 'WF_MEMORY_LIMIT', 'NEMIA_BIND'])
    test(`env ${name}`, () => assert.equal(refusal(inAgent(`  env:\n    ${name}: '1'\n`)), 'FieldValueInvalid'));

  for (const name of [
    ...claude.flags.owned,
    ...claude.flags.fenced,
    'appendSystemPromptFile',
    'systemPromptFile',
    'codeMode',
    'tracing',
    'env',
  ])
    test(`option ${name}`, () => assert.match(refusal(inAgent(`  options:\n    ${name}: x\n`)), /^FieldValue/));

  test('a flag that is false, or a map, is no flag', () => {
    assert.match(refusal(inAgent('  options:\n    fallbackModel: false\n')), /^FieldValue/);
    assert.match(refusal(inAgent('  options:\n    fallbackModel:\n      a: b\n')), /^FieldValue/);
  });

  test('a name no shell takes, a variable that is a list, a flag in no camelCase, and an `env` that is no map', () => {
    assert.equal(refusal(inAgent("  env:\n    a-b: '1'\n")), 'FieldValueInvalid');
    assert.equal(refusal(inAgent('  env:\n    SOME_HARNESS_SWITCH: [a, b]\n')), 'FieldValueInvalid');
    assert.equal(refusal(inAgent('  options:\n    fallback-model: x\n')), 'FieldValueNotSupported');
    assert.equal(refusal(inAgent('  env: none\n')), 'FieldValueInvalid');
  });

  test('codex reads no option at all, trustFrom included', () => {
    for (const name of ['trustFrom', 'anything'])
      assert.equal(
        refusal(() => parseAgent('writer', `---\nharness: codex\ncodex:\n  options:\n    ${name}: x\n---\nYou write.\n`), 'codex'),
        'FieldValueInvalid',
      );
  });
});

describe('nothing passed through widens a step', () => {
  const DENYING = ['---', 'harness: claude', 'claude:', '  fence:', '    disallowedTools: Bash(git push *)', '---', 'You write.', ''].join(
    '\n',
  );
  const withOption = (line: string) => DENYING.replace('claude:\n', `claude:\n  options:\n    ${line}\n`);
  const widening = [
    'settings: \'{"permissions":{"allow":["Bash(git push *)"]}}\'',
    "allowedTools: 'Bash(git push *)'",
    'permissionMode: bypassPermissions',
    'pluginDir: x',
    "agents: '{}'",
  ];
  for (const line of widening) {
    const key = line.split(':')[0] ?? '';
    test(`${key} in options is refused for an agent that denies a push`, () =>
      assert.equal(
        refusal(() => parseAgent('writer', withOption(line))),
        'FieldValueInvalid',
      ));
  }

  test('a harmless flag loads, and the agent keeps its fence and its denies exactly', () => {
    const plain = parseAgent('writer', DENYING);
    const passing = parseAgent('writer', withOption('fallbackModel: sonnet'));
    assert.deepEqual(passing.keys, plain.keys);
    assert.deepEqual(stepOn('', withOption('fallbackModel: sonnet')).disallowedTools, ['Bash(git push *)']);
  });
});
