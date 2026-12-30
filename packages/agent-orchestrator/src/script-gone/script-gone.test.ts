/**
 * The files a shell line names in its step's two frozen folders (`scriptsNamed`), a table over the spellings workflows use. A test and no
 * contract: the reading is a regular expression, which tsverify does not model. What a person reads when one is missing is held on the
 * real shell in `command-node.verb.boundary.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { scriptsNamed } from './script-gone.ts';

const ROWS: readonly (readonly [name: string, line: string, named: readonly string[]])[] = [
  ['quoted', 'node "$WF_CARRIED_FILES/x.ts" check', ['WF_CARRIED_FILES x.ts']],
  ['unquoted, a command after it', 'node $WF_CARRIED_FILES/x.ts; echo done', ['WF_CARRIED_FILES x.ts']],
  ['in braces', 'node "${WF_CARRIED_FILES}/x.ts"', ['WF_CARRIED_FILES x.ts']],
  ['in braces with words for an unset one', 'node "${WF_CARRIED_FILES:?run this in a run}/x.ts"', ['WF_CARRIED_FILES x.ts']],
  ['the quote closed before the path', 'node "$WF_CARRIED_FILES"/x.ts', ['WF_CARRIED_FILES x.ts']],
  ["the workflow's own folder", 'node "${WF_WORKFLOW_FILES:?set by a run}/x.ts"', ['WF_WORKFLOW_FILES x.ts']],
  ['in a subfolder', 'sh "$WF_WORKFLOW_FILES/deep/er/x-1.sh"', ['WF_WORKFLOW_FILES deep/er/x-1.sh']],
  [
    'two, one named twice',
    'node "$WF_CARRIED_FILES/x.ts" && node "$WF_WORKFLOW_FILES/x.ts" && node "$WF_CARRIED_FILES/x.ts"',
    ['WF_CARRIED_FILES x.ts', 'WF_WORKFLOW_FILES x.ts'],
  ],
  ['one the line tests with -f', 'if [ -f "$WF_CARRIED_FILES/x.ts" ]; then node "$WF_CARRIED_FILES/x.ts"; fi', []],
  [
    'one the line tests with -e, beside one it does not',
    'test -e $WF_CARRIED_FILES/x.ts || node "$WF_CARRIED_FILES/y.ts"',
    ['WF_CARRIED_FILES y.ts'],
  ],
  ['a path that holds a variable', 'node "$WF_CARRIED_FILES/$name.ts"', []],
  ['a variable of a longer name', 'node "$WF_CARRIED_FILES_OLD/x.ts"', []],
  ['the folder alone', 'ls "$WF_CARRIED_FILES"', []],
  ['none', 'npm test', []],
];

describe('scriptsNamed: the files a line names in the folders its run froze', () => {
  for (const [name, line, named] of ROWS)
    test(name, () => {
      assert.deepEqual(
        scriptsNamed(line).map((one) => `${one.variable} ${one.file}`),
        named,
      );
    });
});
