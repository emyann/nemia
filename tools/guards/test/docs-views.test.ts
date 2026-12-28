/**
 * The views the docs draw (`EXAMPLES`, `apps/docs/src/views/examples.ts`) are ones Nemia loads: a reader copies them. Each is written as a
 * step's, its schema beside it, and loaded as a workflow is, so a part the catalog does not name, or a prop a part does not take, is
 * refused here. It is held here because the docs import no layer, and a change to a page of the docs runs the guards already.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkflows } from 'agent-orchestrator';
import { scratch } from 'test-kit/scratch';
import { EXAMPLES } from '../../../apps/docs/src/views/examples.ts';

/** Where the examples are drawn, and where they are written. */
const PAGE = 'closeout-views';
const FILE = 'apps/docs/src/views/examples.ts';

type Written = { schema: object; view: object; gate?: true };

/** What Nemia refuses of `examples`, each by its name, the page that draws it, what is wrong and where to change it. */
const refusedOf = (examples: Record<string, Written>) => {
  const root = scratch('docs-views-');
  return Object.entries(examples).flatMap(([name, { schema, view, gate }]) => {
    const dir = path.join(root, name.toLowerCase());
    fs.mkdirSync(dir);
    for (const [file, text] of Object.entries({
      'WORKFLOW.md': '---\ndescription: One closeout.\n---\n',
      'outline.md': `---\nkind: step\nplace: git\noutput: outline.schema.json\n${gate ? 'gateView' : 'view'}: outline.view.json\n---\nWrite the outline.\n`,
      'outline.schema.json': JSON.stringify(schema),
      'outline.view.json': JSON.stringify(view),
    }))
      fs.writeFileSync(path.join(dir, file), text);
    try {
      loadWorkflows(dir);
      return [];
    } catch (error) {
      return [`the view "${name}" of the docs page ${PAGE} is refused: ${(error as Error).message} Change it in ${FILE}`];
    }
  });
};

test('REFUSED: a view of a part the catalog does not name, and one that gives a part a prop it does not take', () => {
  const { schema } = EXAMPLES.Prose;
  const view = (type: string, props: object) => ({
    root: 'root',
    elements: { root: { type: 'Stack', props: {}, children: ['a'] }, a: { type, props, children: [] } },
  });
  const refused = refusedOf({
    Unknown: { schema, view: view('Chart', {}) },
    Mistyped: { schema, view: view('Prose', { text: 'Ready.', words: 'Ready.' }) },
    Fine: { schema, view: view('Prose', { text: 'Ready.' }) },
  });
  assert.equal(refused.length, 2, refused.join('\n'));
  for (const [at, names] of [
    ['Unknown', 'Chart'],
    ['Mistyped', 'words'],
  ].entries())
    for (const word of [...names, PAGE, FILE]) assert.ok(refused[at]?.includes(word), `${word} is not named: ${refused[at]}`);
});

test('every view the docs draw is one Nemia loads', () => {
  assert.ok(Object.keys(EXAMPLES).length > 20);
  assert.deepEqual(refusedOf(EXAMPLES), []);
});
