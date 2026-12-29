/** What the servers form sends of what a person typed, and a recorded server put back into its fields and sent as it was. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { HEADER_MASK } from 'objects';
import type { BuiltinServer } from '../src/lib/api/factories.ts';
import { draftOf, EMPTY_DRAFT, writeOf } from '../src/lib/serverDraft.ts';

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
  headers: { 'X-A': HEADER_MASK, 'X-B': 'c=d' },
  oauth: { clientId: 'x', callbackPort: 8791 },
};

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
  const both = { ...draftOf(LOCAL), url: 'https://e.example/mcp', header: 'X=1' };
  assert.deepEqual(Object.keys(writeOf(both) ?? {}).sort(), ['args', 'command', 'env', 'package', 'type']);
  assert.deepEqual(writeOf({ ...both, kind: 'remote' }), { type: 'http', url: 'https://e.example/mcp', headers: { X: '1' } });
});

test('nothing is sent while a field it needs is missing or an environment line is no NAME=value', () => {
  assert.equal(writeOf(EMPTY_DRAFT), null);
  const local = draftOf(LOCAL);
  for (const part of [{ identifier: ' ' }, { version: '' }, { env: 'LOG' }, { env: 'A=1\n=2' }])
    assert.equal(writeOf({ ...local, ...part }), null);
  assert.equal(writeOf({ ...draftOf(REMOTE), transport: 'stdio' }), null);
  assert.deepEqual(writeOf({ ...local, args: '\n--one\r\n\n', env: '', command: '' }), {
    type: 'stdio',
    package: LOCAL.package,
    args: ['--one'],
  });
});
