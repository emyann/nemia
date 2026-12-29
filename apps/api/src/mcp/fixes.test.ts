/**
 * The ways out of a refused call as the port says them (`fixesText`): a refused `factory_upgrade` called again, its add-ons the objects
 * that tool takes, a list each given under one key, what
 * the call sent kept beside it, a setting's field with what is written ahead of it, and what a cause suggests writing. The tool is the
 * real table's.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CLI_VERBS, TABLE } from 'agent-orchestrator';
import { API_VERSION, Api, type StatusCause } from 'objects';
import { fixesText } from './fixes.ts';
import { portTools } from './tools.ts';

const tool = portTools(TABLE, CLI_VERBS, Api).find((one) => one.name === 'factory_upgrade');
const DRY = { dryRun: { value: 'All' } };

/** What the port says of one fix that calls the upgrade of `acme` again with `args`, the call sent with `sent`. */
const said = (args: Readonly<Record<string, unknown>>, sent: Readonly<Record<string, unknown>> = { factory: 'acme', to: '0.2.0' }) => {
  assert.ok(tool !== undefined && 'fileKeys' in tool);
  const again = { command: 'factory upgrade', args: { factory: { value: 'acme' }, ...args }, line: 'nemia factory upgrade acme' };
  return fixesText(tool, sent, {
    kind: 'Status',
    apiVersion: API_VERSION,
    status: 'Failure',
    message: 'refused',
    reason: 'Invalid',
    code: 422,
    details: { remedies: [{ name: 'Try', acts: [], again }] },
  });
};

const ROWS: readonly (readonly [name: string, words: string, holds: string])[] = [
  [
    'an add-on by its path, and one a catalog lists, in one list',
    said({ addOns: { value: ['/srv/audit'] }, blocks: { value: ['agent/writer@shelf'] } }),
    'addOns [{"path":"/srv/audit"},{"name":"agent/writer@shelf"}],',
  ],
  ['a detach, as the words it takes', said({ detach: { value: ['lint'] } }), 'detach ["lint"],'],
  ['a preview, by the key of the tool', said(DRY), 'dryRun "All",'],
  ['a setting, after its name', said({ sets: { open: 'text', before: 'region=' } }), 'sets region=<text>,'],
  [
    'a setting to choose, after its name',
    said({ sets: { choice: ['true', 'false'], before: 'gated=' } }),
    'sets one of "gated=true", "gated=false",',
  ],
  [
    'an add-on beside those sent, the list whole',
    said({ addOns: { value: ['/srv/audit'] } }, { factory: 'acme', addOns: [{ name: 'inspect' }] }),
    'addOns [{"name":"inspect"},{"path":"/srv/audit"}],',
  ],
  [
    'a setting to give beside those sent',
    said({ sets: { open: 'text', before: 'region=' } }, { factory: 'acme', sets: ['tone=dry'] }),
    'sets region=<text> added to those sent,',
  ],
  ['nothing sent already is said again', said(DRY, { factory: 'acme', dryRun: 'All' }), 'again as it was'],
];

for (const [name, words, holds] of ROWS)
  test(name, () => {
    assert.ok(words.includes(holds), words);
    assert.ok(!words.includes('acme'), words);
  });

test('what a cause suggests is a line of its own, with its key and place; one that suggests nothing adds none', () => {
  assert.ok(tool !== undefined && 'fileKeys' in tool);
  const refused = (causes: readonly StatusCause[]) =>
    fixesText(
      tool,
      {},
      {
        kind: 'Status',
        apiVersion: API_VERSION,
        status: 'Failure',
        message: 'refused',
        reason: 'Invalid',
        code: 422,
        details: { causes },
      },
    );
  const cause = { reason: 'FieldValueNotSupported', field: 'steps[plan].retry', line: 4, column: 1 } as const;
  const said = refused([{ ...cause, fix: 'retries' }, cause])
    .split('\n')
    .filter(Boolean);
  assert.equal(said.length, 1);
  for (const part of ['steps[plan].retry', 'line 4', '`retries`']) assert.ok(said[0]?.includes(part), said[0]);
  assert.equal(refused([cause]), '');
});
