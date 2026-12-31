/** What the servers form sends of what a person typed, and a recorded server put back into its fields and sent as it was. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { BuiltinServer } from '../src/lib/api/factories.ts';
import { draftOf, EMPTY_DRAFT, envLines, envTyped, writeOf } from '../src/lib/serverDraft.ts';

const LOCAL: BuiltinServer = {
  name: 'files',
  type: 'stdio',
  package: { registryType: 'npm', identifier: '@acme/files', version: '1.2.3' },
  command: 'files',
  args: ['--out', '${WF_STEP_FILES}/a b'],
  env: { LOG: 'a=b' },
};
const REMOTE: BuiltinServer = {
  name: 'docs',
  type: 'sse',
  url: 'https://docs.example/mcp',
  headers: { 'X-A': 'one, two', 'X-B': 'c=d', Authorization: { valueFrom: { secretKeyRef: { name: 'docs', key: 'token' } } } },
  oauth: { clientId: 'x', callbackPort: 8791 },
};

/** A local server given a key of a Secret beside a plain value. */
const SECRETIVE: BuiltinServer = {
  ...LOCAL,
  name: 'secretive',
  env: { LOG: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
};

test('a variable given from a Secret is put back into a row of its own, and sent as it was', () => {
  const draft = draftOf(SECRETIVE);
  assert.deepEqual([draft.env, draft.secrets], ['LOG=info', [{ as: 'TOKEN', name: 'github', key: 'token' }]]);
  assert.deepEqual((writeOf(draft) as BuiltinServer | null)?.env, SECRETIVE.env);
});

test('a header given from a Secret is a row of its own, and its line says the key it is read from', () => {
  const { headers } = draftOf(REMOTE);
  assert.deepEqual(headers, { env: 'X-A=one, two\nX-B=c=d', secrets: [{ as: 'Authorization', name: 'docs', key: 'token' }] });
  assert.deepEqual(envLines(REMOTE.headers, ': '), ['X-A: one, two', 'X-B: c=d', 'Authorization from docs/token']);
});

test('a variable given from a Secret is sent once it is whole, and not twice; a blank row is not counted', () => {
  const whole = { as: 'TOKEN', name: 'github', key: 'token' };
  const blank = { as: '', name: '', key: '' };
  const sent = (secrets: readonly (typeof whole)[]) => writeOf({ ...draftOf(LOCAL), secrets }) !== null;
  assert.deepEqual(
    [[whole, blank], [{ ...whole, key: '' }], [{ ...whole, name: 'a/b' }], [whole, whole], [{ ...whole, as: 'LOG' }]].map(sent),
    [true, false, false, false, false],
  );
});

/** What a line cannot say as it is: an empty argument, a blank one, one of two lines, one that reads as quoted, and the same as values. */
const UNPLAIN: BuiltinServer = {
  ...LOCAL,
  name: 'unplain',
  args: ['--prefix', '', '--pad', '  ', 'one\ntwo', '"quoted"', '"open', ' led', '{"a": 1}'],
  env: { EMPTY: '', LINES: 'a\r\nb=c', QUOTED: '"x"', JSON: '{"a": "b"}' },
};

for (const server of [LOCAL, UNPLAIN, REMOTE])
  test(`the recorded ${server.type} server ${server.name} put back into the form is sent as it was`, () => {
    const { name, ...spec } = server;
    assert.equal(draftOf(server).name, name);
    assert.deepEqual(writeOf(draftOf(server)), spec);
  });

test('only the fields of the kind chosen are sent', () => {
  const both = { ...draftOf(LOCAL), url: 'https://e.example/mcp', headers: { env: 'X=1', secrets: [] } };
  assert.deepEqual(Object.keys(writeOf(both) ?? {}).sort(), ['args', 'command', 'env', 'package', 'type']);
  assert.deepEqual(writeOf({ ...both, kind: 'remote' }), { type: 'http', url: 'https://e.example/mcp', headers: { X: '1' } });
});

test('nothing is sent while a field it needs is missing or an environment line is no NAME=value', () => {
  assert.equal(writeOf(EMPTY_DRAFT), null);
  const local = draftOf(LOCAL);
  for (const part of [{ identifier: ' ' }, { version: '' }, { env: 'LOG' }, { env: 'A=1\n=2' }])
    assert.equal(writeOf({ ...local, ...part }), null);
  assert.equal(writeOf({ ...draftOf(REMOTE), transport: 'stdio' }), null);
  assert.equal(writeOf({ ...draftOf(REMOTE), headers: { env: 'X-Team', secrets: [] } }), null);
  assert.equal(writeOf({ ...draftOf(REMOTE), headers: { env: '', secrets: [{ as: 'X-Key', name: 'docs', key: '' }] } }), null);
  assert.deepEqual(writeOf({ ...local, args: '\n--one\r\n\n', env: '', command: '' }), {
    type: 'stdio',
    package: LOCAL.package,
    args: ['--one'],
  });
});

test("a step's environment typed in part keeps what reads, and sends what no check takes for the rest", () => {
  const unread = { valueFrom: { secretKeyRef: { name: '', key: '' } } };
  const given = (key: string) => ({ valueFrom: { secretKeyRef: { name: 'github', key } } });
  const row = (as: string, key: string) => ({ as, name: 'github', key });
  assert.deepEqual(envTyped({ env: 'REGION=eu\nSTAGE', secrets: [] }), { REGION: 'eu', STAGE: unread });
  assert.deepEqual(envTyped({ env: 'REGION=eu', secrets: [row('TOKEN', 'read')] }), { REGION: 'eu', TOKEN: given('read') });
  assert.deepEqual(envTyped({ env: '', secrets: [row('TOKEN', 'read'), row('TOKEN', 'write')] }), { TOKEN: unread });
  assert.deepEqual(envTyped({ env: 'TOKEN=a\nREGION=eu', secrets: [row('TOKEN', 'read')] }), { TOKEN: unread, REGION: 'eu' });
});
