/** The two folders a local server's texts may name, filled in: a folder given, its default where it is not, and nothing else touched. */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { filledIn } from '../src/server-placeholders.ts';

describe('the two folders put into a text', () => {
  const folders = { WF_STEP_FILES: '/files', WF_WORKSPACE: undefined };
  const FILLED = [
    ['--out=${WF_STEP_FILES}/a ${WF_STEP_FILES}', '--out=/files/a /files'],
    ['${WF_STEP_FILES:-/other}', '/files'],
    ['${WF_WORKSPACE:-/other}', '/other'],
    ['${WF_WORKSPACE}', ''],
    ['$HOME', '$HOME'],
  ] as const;
  for (const [text, filled] of FILLED) test(text, () => assert.equal(filledIn(text, folders), filled));
  test('a folder whose path reads as a replacement pattern is put in as it is', () => {
    assert.equal(filledIn('${WF_STEP_FILES}', { ...folders, WF_STEP_FILES: '/a$&b' }), '/a$&b');
  });
});
