/**
 * A step's and a check's `env:` read from its file and written back from a draft. Which variable is refused is proved
 * (`contracts/variable-refusal.contract.ts`); this holds that each place that may name one asks that judge, and that the others refuse the
 * key.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { parseWorkflow } from './step-file.ts';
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

  for (const [what, lines, kind] of [
    ['a variable the harness block gives too', `place: git\nclaude: { env: { TOKEN: plain } }\n${WRITTEN}`],
    ['a variable of Nemia', 'place: git\nenv: { WF_ROOT: /else }'],
    ['a value that is neither a text nor a reference', 'place: git\nenv: { TOKEN: { secret: github } }'],
    ['a remote agent, which has no process here', `place: git\nharness: a2a:reviewer\n${WRITTEN}`],
    [
      'a check that waits on a condition, which runs nothing',
      `place: git\nchecks:\n  - name: ci\n    condition: ci\n    ${WRITTEN.replaceAll('\n', '\n    ')}`,
    ],
    ['a node that starts nothing', `after: verify\nwaitsFor: [ready]\n${WRITTEN}`, 'wait'],
  ] as const)
    test(`REFUSED: ${what}`, () => {
      assert.throws(() => step(lines, kind), /env|TOKEN|WF_ROOT/);
    });
});

test('a draft gives the map its file holds, as a map or as the text of one, and none for an empty one', () => {
  assert.deepEqual(envDrafted('see', HELD), HELD);
  assert.deepEqual(envDrafted('see', JSON.stringify(HELD)), HELD);
  for (const none of [null, '', {}]) assert.equal(envDrafted('see', none), undefined);
});
