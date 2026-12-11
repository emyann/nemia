/**
 * A workflow's parameters at load (`parametersWritten`, `loadWorkflows`): each `\${{ workflow.parameters.<name> }}` of a step is written as
 * the factory's value or the page's default, and one naming no parameter refuses the load. Which value wins and what is refused is
 * `contracts/workflow-parameters.contract.ts`'s, proved there; this holds the text rewrite and the wiring of a load. Refusals are
 * asserted by the fact, never by their words.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { parametersWritten } from './parameters.ts';
import { loadWorkflows } from '../workflows/workflows.store.ts';

describe('parametersWritten: an expression naming a parameter is replaced by its value, any other is left', () => {
  const values = { n: 5, who: 'ada' };
  const rows: Array<[string, string, string | undefined]> = [
    ['an expression', 'go ${{ workflow.parameters.n }} now', 'go 5 now'],
    ['an expression with no spaces', 'go ${{workflow.parameters.n}}', 'go 5'],
    ['two expressions', '${{ workflow.parameters.who }} ${{ workflow.parameters.n }}', 'ada 5'],
    ['a template parameter, left as it is', 'go ${{ parameters.n }}', 'go ${{ parameters.n }}'],
    ['another expression, left as it is', 'in ${{ workspace }}', 'in ${{ workspace }}'],
    ['REFUSED: a parameter no value is given for', 'go ${{ workflow.parameters.nope }}', undefined],
  ];
  for (const [what, text, want] of rows)
    test(what, () => {
      const written = parametersWritten('work.md', text, values);
      assert.equal(written.text, want);
      assert.equal(written.error === undefined, want !== undefined);
    });
});

describe('a workflow that declares a parameter loads with its default where its factory sets none, and with its factory value where it sets one', () => {
  const dir = path.join(scratch('wf-parameters-'), 'alpha');
  fs.mkdirSync(dir);
  fs.writeFileSync(
    path.join(dir, 'work.md'),
    '---\nplace: folder\ncheck: echo ${{ workflow.parameters.days }}\n---\nLook back ${{ workflow.parameters.days }} days.\n',
  );
  const page = (extra: string) =>
    fs.writeFileSync(
      path.join(dir, 'WORKFLOW.md'),
      `---\ndescription: Does the work.\nparameters:\n  days:\n    type: number\n    description: The window.\n    default: 30\n${extra}---\n# alpha\n`,
    );
  const fills = (parameters: Record<string, string | number | boolean>) => ({ factory: 'acme', workflow: 'alpha', agents: {}, parameters });
  const loaded = (parameters?: Record<string, string | number | boolean>) =>
    JSON.stringify(loadWorkflows(dir, {}, parameters === undefined ? undefined : fills(parameters)));
  test('the default, with no factory and with a factory that sets none', () => {
    page('');
    assert.match(loaded(), /echo 30/);
    assert.match(loaded(), /Look back 30 days/);
    assert.match(loaded({}), /echo 30/);
  });
  test("the factory's value, in the check and the body", () => {
    page('');
    assert.match(loaded({ days: 5 }), /echo 5/);
    assert.match(loaded({ days: 5 }), /Look back 5 days/);
  });
  test('REFUSED: a value for a parameter it does not declare, one of another type, and a step using one it does not declare', () => {
    page('');
    assert.throws(() => loaded({ nope: 1 }));
    assert.throws(() => loaded({ days: 'five' }));
    fs.writeFileSync(path.join(dir, 'other.md'), '---\nplace: folder\nafter: [work]\n---\nUse ${{ workflow.parameters.nope }}.\n');
    assert.throws(() => loaded());
    fs.rmSync(path.join(dir, 'other.md'));
  });
  test('REFUSED: a default of another type than its parameter, in the page', () => {
    fs.writeFileSync(
      path.join(dir, 'WORKFLOW.md'),
      '---\ndescription: Does the work.\nparameters:\n  days:\n    type: number\n    description: The window.\n    default: many\n---\n',
    );
    assert.throws(() => loaded());
  });
});
