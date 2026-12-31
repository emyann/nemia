/**
 * A step's and a check's `env:` read from its file and written back from a draft. Which variable is refused is proved
 * (`contracts/step-variable.contract.ts`); this holds that each place that may name one asks that judge, and that the others refuse the
 * key.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { parseWorkflow } from './step-file.ts';
import { WorkflowError } from '../step/step.ts';
import { envDrafted } from './step-env.ts';

const REF = { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } };
const WRITTEN = 'env:\n  LEVEL: info\n  TOKEN: { valueFrom: { secretKeyRef: { name: github, key: token } } }';
const HELD = { LEVEL: 'info', TOKEN: REF };
const step = (lines: string, kind = 'step') => parseWorkflow('see', `---\nkind: ${kind}\n${lines}\n---\nLook.\n`);

describe('env: in a file', () => {
  test('a step, a command node and a check each hold their own', () => {
    assert.deepEqual(step(`place: git\n${WRITTEN}`).env, HELD);
    assert.deepEqual(step(`place: git\nafter: work\nrun: npm test\n${WRITTEN}`, 'command').env, HELD);
    const checked = step(
      `place: git\nchecks:\n  - name: lint\n    run: npm run lint\n    ${WRITTEN.replaceAll('\n', '\n    ')}\n  - name: more\n    run: npm test`,
    );
    assert.equal(checked.env, undefined, "not the step's");
    assert.deepEqual(
      checked.checks?.map(({ env }) => env),
      [HELD, undefined],
      "nor its neighbour's",
    );
  });

  for (const [field, what, lines, kind] of [
    ['env.TOKEN', 'a variable the harness block gives too', `place: git\nclaude: { env: { TOKEN: plain } }\n${WRITTEN}`],
    ['env.WF_ROOT', 'a variable of Nemia', 'place: git\nenv: { WF_ROOT: /else }'],
    ['env.TOKEN', 'a value that is neither a text nor a reference', 'place: git\nenv: { TOKEN: { secret: github } }'],
    ['env', 'a remote agent, which has no process here', `place: git\nharness: a2a:reviewer\n${WRITTEN}`],
    [
      'checks.ci.env',
      'a check that waits on a condition, which runs nothing',
      `place: git\nchecks:\n  - name: ci\n    condition: ci\n    ${WRITTEN.replaceAll('\n', '\n    ')}`,
    ],
    ['env.LD_PRELOAD', "a variable the system's loader reads, on a session", 'place: git\nenv: { LD_PRELOAD: /tmp/a.so }'],
    ['env.LD_LIBRARY_PATH', 'one on a command node', 'place: git\nafter: work\nrun: npm test\nenv: { LD_LIBRARY_PATH: /tmp }', 'command'],
    [
      'checks.lint.env.DYLD_INSERT_LIBRARIES',
      'one on a check',
      'place: git\nchecks:\n  - name: lint\n    run: npm run lint\n    env: { DYLD_INSERT_LIBRARIES: /tmp/a.so }',
    ],
    ['env', 'a node that starts nothing', `after: verify\nwaitsFor: [ready]\n${WRITTEN}`, 'wait'],
  ] as const)
    test(`REFUSED: ${what}`, () => {
      assert.throws(
        () => step(lines, kind),
        (e: WorkflowError) => e.causes.some((cause) => cause.field === field),
      );
    });
});

test('a draft gives the map its file holds, as a map or as the text of one, and none for an empty one', () => {
  assert.deepEqual(envDrafted('see', HELD), HELD);
  assert.deepEqual(envDrafted('see', JSON.stringify(HELD)), HELD);
  for (const none of [null, '', {}]) assert.equal(envDrafted('see', none), undefined);
});
