/**
 * What an install says of the keys of Secrets it gives (`installedBy`), read off the files of two trees, and that a stranger's code given
 * one is a person's to approve (`runsOrGiven`), though it runs no new command; and which roles and bindings set them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { givesSecretsWrite, installedBy, runsOrGiven } from './installed.ts';

const given = (key: string, as: string) => `${as}: { valueFrom: { secretKeyRef: { name: github, key: ${key} } } }`;
const step = (env: string, check: string) =>
  `---\nkind: step\nplace: git\nenv: { ${env} }\nchecks: [{ name: lint, run: npm test, env: { ${check} } }]\n---\nDo it.\n`;
const tree = (text: string) => [{ path: 'workflows/print/draw.md', bytes: Buffer.from(text) }];
const installed = (before: string, now: string) =>
  installedBy(tree(before), tree(now), {}, { before: {}, now: {} }, { before: new Map(), now: new Map() });

test('a key newly given to a step or a check is a line of its own, one it had is none, and a person approves it', () => {
  const before = step(given('old', 'OLD'), 'LEVEL: info');
  const now = installed(before, step(`${given('old', 'OLD')}, ${given('new', 'NEW')}`, given('read', 'READ')));
  assert.deepEqual(now.secrets, ['print/draw: secret github/new as NEW', 'print/draw: check lint: secret github/read as READ']);
  assert.equal(runsOrGiven({ ...now, runs: [] }), true);
  const same = installed(before, before);
  assert.deepEqual(same.secrets, []);
  assert.equal(runsOrGiven(same), false);
});

test('a key a program newly names is a line of its own, and one it already named is none', () => {
  const ref = (key: string) => ({ valueFrom: { secretKeyRef: { name: 'vault', key } } });
  const program = (env: Record<string, unknown>) => new Map([['sync', JSON.stringify({ run: 'node sync.mjs', writes: [], env })]]);
  const programs = { before: program({ OLD: ref('old') }), now: program({ OLD: ref('old'), NEW: ref('new'), LEVEL: 'info' }) };
  assert.deepEqual(installedBy([], [], {}, { before: {}, now: {} }, programs).secrets, ['program sync: secret vault/new as NEW']);
});

const role = (resource: string, verb: string) => [
  'roles/r/role.yaml',
  `spec: { rules: [{ resources: [${resource}], verbs: [${verb}] }] }\n`,
];
const binding = (kind: string, name: string, holder = 'rolebinding') => [
  `${holder}s/b/${holder}.yaml`,
  `spec: { roleRef: { kind: ${kind}, name: ${name} }, subjects: [{ kind: Program, name: sync }] }\n`,
];
const WRITER = role('secrets/keys', 'update');
const READER = role('secrets', 'get, list');

for (const [what, before, now, roles, sets] of [
  ['a role that sets a key', [], [WRITER], ['role r: sets Secrets'], true],
  ['a role that removes a Secret', [], [role('secrets', 'delete')], ['role r: sets Secrets'], true],
  ['a role that only reads which are set', [], [READER], ['role r'], false],
  ['a role that comes to set them', [READER, binding('Role', 'r')], [WRITER, binding('Role', 'r')], ['role r: sets Secrets'], true],
  ['one newly bound to the role the factory had', [WRITER], [WRITER, binding('Role', 'r')], ['rolebinding b: sets Secrets'], true],
  ['one bound to a role that only reads', [READER], [READER, binding('Role', 'r')], ['rolebinding b'], false],
  ['one bound to a built-in role that sets them', [], [binding('ClusterRole', 'admin')], ['rolebinding b: sets Secrets'], true],
  ['one bound to a built-in role that does not', [], [binding('ClusterRole', 'view')], ['rolebinding b'], false],
  [
    'one bound in every factory to a role this tree does not hold',
    [],
    [binding('ClusterRole', 'keeper', 'clusterrolebinding')],
    ['clusterrolebinding b: sets Secrets'],
    true,
  ],
  ['a role that sets them, unchanged', [WRITER], [WRITER], [], false],
] as const)
  test(`${what}: ${sets ? 'only a person files it' : 'said as any role is'}`, () => {
    const files = (all: readonly (readonly string[])[]) => all.map(([path = '', text = '']) => ({ path, bytes: Buffer.from(text) }));
    const installs = installedBy(files(before), files(now), {}, { before: {}, now: {} }, { before: new Map(), now: new Map() });
    assert.deepEqual([installs.roles, givesSecretsWrite(installs)], [roles, sets]);
  });
