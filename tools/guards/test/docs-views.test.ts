/**
 * The views the docs draw (`EXAMPLES`, `apps/docs/src/views/examples.ts`, and the builtin skill's worked step, `worked.ts` beside it) are
 * ones Nemia loads: a reader copies them. Each is written as a step's, its schema beside it, and loaded as a workflow is, so a part the
 * catalog does not name, or a prop a part does not take, is refused here, naming each page that draws it. It is held here because the docs
 * import no layer, and a change to a page of the docs runs the guards already.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkflows } from 'agent-orchestrator';
import { REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';
import { EXAMPLES } from '../../../apps/docs/src/views/examples.ts';
import { partsListed } from '../../../apps/docs/src/views/parts.ts';
import { WORKED, workedOf } from '../../../apps/docs/src/views/worked.ts';

/** Where the pages are, and where the examples are written. */
const PAGES = path.join(REPO, 'apps/docs/src/content/docs/docs');
const FILE = 'apps/docs/src/views/examples.ts';

type Written = { schema: object; view: object | null; gate?: true };

/** The pages of the docs, each by its name with its text. */
const pagesRead = () =>
  new Map(fs.readdirSync(PAGES).map((page) => [path.parse(page).name, fs.readFileSync(path.join(PAGES, page), 'utf8')]));

/** The pages that draw the view `name`: by its name, or, for a part of the catalog, by the catalog's fence. */
const drawnOn = (name: string, pages: ReadonlyMap<string, string>) => {
  const catalog = partsListed(REPO).includes(name);
  return [...pages]
    .filter(([, text]) => text.includes(`<Drawn view="${name}"`) || (catalog && /^```generated\n.+\ndrawn\n```$/m.test(text)))
    .map(([page]) => page);
};

/** What Nemia refuses of `examples`, each by its name, the pages that draw it, what is wrong and where to change it. */
const refusedOf = (examples: Record<string, Written>, pages: ReadonlyMap<string, string>, file: string) => {
  const root = scratch('docs-views-');
  return Object.entries(examples).flatMap(([name, { schema, view, gate }]) => {
    const dir = path.join(root, name.toLowerCase());
    fs.mkdirSync(dir);
    const viewed = view === null ? '' : `${gate ? 'gateView' : 'view'}: outline.view.json\n`;
    for (const [file, text] of Object.entries({
      'WORKFLOW.md': '---\ndescription: One closeout.\n---\n',
      'outline.md': `---\nkind: step\nplace: git\noutput: outline.schema.json\n${viewed}---\nWrite the outline.\n`,
      'outline.schema.json': JSON.stringify(schema),
      ...(view !== null && { 'outline.view.json': JSON.stringify(view) }),
    }))
      fs.writeFileSync(path.join(dir, file), text);
    try {
      loadWorkflows(dir);
      return [];
    } catch (error) {
      const on = drawnOn(name, pages).join(', ') || 'no page';
      return [`the view "${name}", drawn on ${on} of the docs, is refused: ${(error as Error).message} Change it in ${file}`];
    }
  });
};

test('REFUSED: a view of a part the catalog does not name, and one that gives a part a prop it does not take, by each page that draws it', () => {
  const { schema } = EXAMPLES.Prose;
  const view = (type: string, props: object) => ({
    root: 'root',
    elements: { root: { type: 'Stack', props: {}, children: ['a'] }, a: { type, props, children: [] } },
  });
  const mistyped = { schema, view: view('Prose', { text: 'Ready.', words: 'Ready.' }) };
  const pages = new Map([
    ['first-page', 'One.\n\n<Drawn view="Unknown" />\n'],
    ['second-page', '<Drawn view="Mistyped" />\n'],
    ['third-page', '<Drawn view="Mistyped" />\n'],
    ['list-page', '```generated\npackages/a/docs/b.md\ndrawn\n```\n'],
    ['table-page', '```generated\npackages/a/docs/b.md\n```\n'],
  ]);
  const examples = {
    Unknown: { schema, view: view('Chart', {}) },
    Mistyped: mistyped,
    Prose: mistyped,
    Fine: { schema, view: view('Prose', { text: 'Ready.' }) },
    Default: { schema, view: null },
  };
  const refused = refusedOf(examples, pages, FILE);
  assert.equal(refused.length, 3, refused.join('\n'));
  for (const [at, names] of [
    ['Unknown', 'Chart', 'on first-page of'],
    ['Mistyped', 'words', 'on second-page, third-page of'],
    ['Prose', 'words', 'on list-page of'],
  ].entries())
    for (const word of [...names, FILE]) assert.ok(refused[at]?.includes(word), `${word} is not named: ${refused[at]}`);
});

test('every view the docs draw is one Nemia loads, and each is drawn on a page', () => {
  const pages = pagesRead();
  const worked = workedOf(REPO);
  assert.ok(Object.keys(EXAMPLES).length > 20);
  assert.deepEqual([...refusedOf(EXAMPLES, pages, FILE), ...refusedOf(worked, pages, WORKED)], []);
  assert.deepEqual(
    Object.keys({ ...EXAMPLES, ...worked }).filter((name) => drawnOn(name, pages).length === 0),
    [],
    'an example no page draws: draw it, or take it out',
  );
});
