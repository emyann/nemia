/**
 * A factory's harness settings: which keys a factory may set (`harnessSettingsRefusal`), and what a Claude Code step is filed with
 * (`filedSettings`), one table each, a row per input.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { filedSettings, harnessSettingsRefusal } from './harness-settings.ts';
import { HarnessSettings } from './harness-settings.model.ts';
import { WorkflowError } from '../step/step.ts';

describe('a factory sets the allowed Claude Code settings alone, each of its type', () => {
  const rows: { name: string; settings: unknown; refused: string | false }[] = [
    { name: 'permissions widen the fence', settings: { claude: { permissions: { allow: ['Bash(*)'] } } }, refused: 'permissions' },
    { name: 'hooks run programs', settings: { claude: { hooks: {} } }, refused: 'hooks' },
    { name: 'the sandbox is the harness’s', settings: { claude: { sandbox: { enabled: false } } }, refused: 'sandbox' },
    { name: 'MCP servers are the agent’s', settings: { claude: { enabledMcpjsonServers: ['x'] } }, refused: 'enabledMcpjsonServers' },
    { name: 'env is the step’s environment', settings: { claude: { env: { A: '1' } } }, refused: 'env' },
    { name: 'a helper runs a program', settings: { claude: { apiKeyHelper: 'x' } }, refused: 'apiKeyHelper' },
    { name: 'an output style is the agent’s', settings: { claude: { outputStyle: 'p:s' } }, refused: 'outputStyle' },
    { name: 'a key nobody owns is refused too', settings: { claude: { somethingNew: 1 } }, refused: 'somethingNew' },
    { name: 'another harness', settings: { codex: { model: 'x' } }, refused: 'codex' },
    { name: 'an attribution mark of the wrong type', settings: { claude: { attribution: { commit: 1 } } }, refused: 'commit' },
    { name: 'an attribution mark it does not take', settings: { claude: { attribution: { co: '' } } }, refused: 'co' },
    { name: 'a language that is no string', settings: { claude: { language: 3 } }, refused: 'language' },
    { name: 'no object', settings: [], refused: 'f' },
    { name: 'attribution off by its marks', settings: { claude: { attribution: { commit: '', pr: '' } } }, refused: false },
    { name: 'attribution off', settings: { claude: { attribution: false } }, refused: false },
    { name: 'no session URL', settings: { claude: { attribution: { sessionUrl: false } } }, refused: false },
    { name: 'a language', settings: { claude: { language: 'french' } }, refused: false },
    { name: 'no git instructions', settings: { claude: { includeGitInstructions: false } }, refused: false },
    { name: 'auto mode that is no object', settings: { claude: { autoMode: 'Tests are routine' } }, refused: 'autoMode' },
    { name: 'auto mode that says nothing', settings: { claude: { autoMode: {} } }, refused: 'allow' },
    { name: 'auto mode’s soft blocks', settings: { claude: { autoMode: { soft_deny: ['x'] } } }, refused: 'soft_deny' },
    { name: 'auto mode’s hard blocks', settings: { claude: { autoMode: { allow: ['x'], hard_deny: ['x'] } } }, refused: 'hard_deny' },
    { name: 'which commands it judges', settings: { claude: { autoMode: { classifyAllShell: false } } }, refused: 'classifyAllShell' },
    { name: 'a list that is one line', settings: { claude: { autoMode: { allow: 'Tests are routine' } } }, refused: 'allow' },
    { name: 'an empty list', settings: { claude: { autoMode: { allow: [] } } }, refused: 'allow' },
    { name: 'an empty line', settings: { claude: { autoMode: { environment: ['A sandbox', ' '] } } }, refused: 'environment' },
    { name: 'the harness’s own rules alone', settings: { claude: { autoMode: { allow: ['$defaults'] } } }, refused: 'allow' },
    { name: 'what is routine', settings: { claude: { autoMode: { allow: ['Tests are routine'] } } }, refused: false },
    { name: 'its environment', settings: { claude: { autoMode: { environment: ['$defaults', 'A sandbox'] } } }, refused: false },
    { name: 'both', settings: { claude: { autoMode: { allow: ['Tests are routine'], environment: ['A sandbox'] } } }, refused: false },
    { name: 'none', settings: undefined, refused: false },
  ];
  for (const row of rows)
    test(row.name, () => {
      const refusal = harnessSettingsRefusal(row.settings, 'f');
      if (row.refused === false) assert.equal(refusal, undefined);
      else assert.match(refusal ?? '', new RegExp(row.refused));
      if (row.settings !== undefined)
        assert.equal(Schema.is(HarnessSettings)(row.settings), row.refused === false, 'the model refuses it too, never strips it');
    });
});

describe('a Claude Code step is filed the allowed settings, its own laid over them', () => {
  const off = { attribution: { commit: '', pr: '' } };
  test('beside an agent’s output style', () =>
    assert.deepEqual(JSON.parse(filedSettings(off, '{"outputStyle":"p:s"}') ?? ''), { ...off, outputStyle: 'p:s' }));
  test('with no settings of its own', () => assert.deepEqual(JSON.parse(filedSettings(off, undefined) ?? ''), off));
  test('the step’s own wins a key both name', () =>
    assert.deepEqual(JSON.parse(filedSettings({ language: 'french' }, '{"language":"german"}') ?? ''), { language: 'german' }));
  test('none frozen leaves the step’s as they were', () => {
    assert.equal(filedSettings(undefined, undefined), undefined);
    assert.equal(filedSettings(undefined, '{"a":1}'), '{"a":1}');
  });
  test('auto mode’s lines beside an agent’s output style, the harness’s own rules kept in each list', () =>
    assert.deepEqual(
      JSON.parse(
        filedSettings({ autoMode: { allow: ['Tests are routine'], environment: ['A', '$defaults'] } }, '{"outputStyle":"p:s"}') ?? '',
      ),
      { autoMode: { allow: ['$defaults', 'Tests are routine'], environment: ['A', '$defaults'] }, outputStyle: 'p:s' },
    ));
  test('REFUSED: the step’s own settings are a file’s path, under which the factory’s would be lost', () => {
    for (const own of ['/a/settings.json', '[]', '"x"'])
      assert.throws(
        () => filedSettings(off, own),
        (e) => e instanceof WorkflowError && e.causes[0].field === 'settings',
        own,
      );
    assert.equal(filedSettings(undefined, '/a/settings.json'), '/a/settings.json', 'handed on as it is where the factory sets none');
  });
  test('a hand-edited record’s widening key is never filed', () =>
    assert.deepEqual(JSON.parse(filedSettings({ ...off, permissions: { allow: ['Bash(*)'] } }, undefined) ?? ''), off));
});
