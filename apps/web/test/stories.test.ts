/**
 * The board's stories, held by the rules of `stories.ts`: each is first made to refuse on a fixture that breaks it, then run on the
 * tree against the baseline, `test/baseline/` (`baseline.ts`), whose lists only shrink. A file that breaks a rule and is not listed is
 * refused, and so is a listed one that no longer breaks it, so the list is cut in the change that mends it: its line, or its file
 * where it is the last. The categories rule and the one against our team's names have no list. The baseline's folder is held to its
 * layout: each entry in its source file's file, no file empty, and nothing else there.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { files, REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';
import { FOLDER, LISTS, misfiled, readBaseline, shardOf } from './baseline.ts';
import { against, heldTo } from './held.ts';
import { rungOf } from '../.storybook/ladder.ts';
import { composesOnly } from './composes.ts';
import { DESTINATIONS, EXEMPT, OWN_FORMS } from './destinations.ts';
import {
  a11yTodos,
  argless,
  composed,
  crowdedStories,
  handDrawn,
  mapGaps,
  offCategory,
  ownForms,
  secondSystem,
  seenOnceFound,
  storyless,
  storyModuleOf,
  strayFields,
  teamNamed,
} from './stories.ts';

/** The board's files that are there, from the workspace root. */
const board = () =>
  files().filter((file) => /^(?:apps\/web|packages\/ui\/src\/parts)\//.test(file) && fs.existsSync(path.join(REPO, file)));

/** The text of `file`, from the workspace root. */
const textOf = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8');

/** Each story file of the board but the vendored folders', with what `storyModuleOf` reads of it. */
const storyModules = (all: readonly string[]) =>
  all
    .filter(
      (file) =>
        /^(?:apps\/web\/src\/components|packages\/ui\/src\/parts)\/.+\.stories\.tsx$/.test(file) &&
        !/\/components\/(ui|ai-elements)\//.test(file),
    )
    .map((file) => ({ file, module: storyModuleOf(textOf(file)) }));

/** Writes each of `planted` under `root`, by its path from the workspace root, with its text. */
const plant = (root: string, planted: Readonly<Record<string, string>>) => {
  for (const [file, text] of Object.entries(planted)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
};

/** Our team's template, whose folders name its agents, its workflows and their steps. */
const TEAM = 'packages/templates/sdlc/';

/** Our team's names that no file of its template is called by: a step written in its workflow's own file, and a workflow of our factory. */
const TEAM_BESIDE = ['land', 'janitor'];

/** The steps called by a plain English word, which a story may be named by with no thought of the team. */
const PLAIN_WORDS = ['answer', 'next', 'backlog', 'measure'];

/** Our team's names, read off `all`: each agent's folder, each workflow's, and each of its steps' files, less the plain words. */
const teamNames = (all: readonly string[]) => {
  const found = all.flatMap((file) => {
    const [folder, name, step] = file.startsWith(TEAM) ? file.slice(TEAM.length).split('/') : [];
    if ((folder !== 'agents' && folder !== 'workflows') || name === undefined || step === undefined) return [];
    return folder === 'workflows' && step.endsWith('.md') && step !== 'WORKFLOW.md' ? [name, step.slice(0, -'.md'.length)] : [name];
  });
  return [...new Set([...found, ...TEAM_BESIDE])].filter((name) => !PLAIN_WORDS.includes(name));
};

const STORY = (body: string) => `import type { Meta, StoryObj } from '@storybook/react-vite';\n${body}`;

test('REFUSED: a component with no story beside it; the vendored folders, a story and a feature that only composes owe none', () => {
  const files = [
    'apps/web/src/components/run/Foo.tsx',
    'apps/web/src/components/run/Bar.tsx',
    'apps/web/src/components/run/Bar.stories.tsx',
    'apps/web/src/components/run/Row.tsx',
    'apps/web/src/components/look/Row.tsx',
    'packages/ui/src/ds/components/Button.tsx',
    'apps/web/src/components/ai-elements/Message.tsx',
  ];
  assert.deepEqual(storyless(files, ['apps/web/src/components/run/Row.tsx', 'apps/web/src/components/look/Row.tsx']), [
    'apps/web/src/components/run/Foo.tsx',
    'apps/web/src/components/look/Row.tsx',
  ]);
});

test('REFUSED: a story beside a feature that only composes parts; one in the look is owed', () => {
  const row = 'apps/web/src/components/run/Row.tsx';
  const lookRow = 'apps/web/src/components/look/Row.tsx';
  const files = [row, 'apps/web/src/components/run/Row.stories.tsx', lookRow, 'apps/web/src/components/look/Row.stories.tsx'];
  assert.deepEqual(composed(files, [row, lookRow]), ['apps/web/src/components/run/Row.stories.tsx']);
  assert.deepEqual(composed(files, []), [], 'a feature with states of its own keeps its story');
});

test('a component only composes where it calls no hook that holds state and never chooses what to draw', () => {
  const draws = (body: string) => composesOnly(`export function X({ on, xs }) { ${body} }`);
  assert.equal(draws('return <Row><Tag>{xs.map((x) => <Item key={x} />)}</Tag></Row>;'), true, 'parts alone');
  assert.equal(
    draws("const id = useId(); return <Row id={id} className={on ? 'a' : 'b'}>{on ? 'on' : 'off'}</Row>;"),
    true,
    'a chosen word',
  );
  assert.equal(draws('const [n] = useState(0); return <Row n={n} />;'), false, 'a state');
  assert.equal(draws('const run = useRun(); return <Row run={run} />;'), false, "a hook of the board's own");
  assert.equal(draws('const [n] = React.useState(0); return <Row n={n} />;'), false, 'a hook taken off its module');
  assert.equal(draws('if (on) return null; return <Row />;'), false, 'an if');
  assert.equal(draws('return <Row>{on && <Tag />}</Row>;'), false, 'a part drawn or not');
  assert.equal(draws('return on ? <Row /> : <Tag />;'), false, 'one part or another');
  assert.equal(draws('switch (on) { case 1: return <Row />; default: return <Tag />; }'), false, 'a part a case');
});

test('REFUSED: every story of a file that holds more than ten; ten pass', () => {
  const holding = (count: number) =>
    storyModuleOf(
      STORY(`export default { title: 'Run/X' };\n${Array.from({ length: count }, (_, i) => `export const S${i} = {};`).join('\n')}`),
    );
  assert.deepEqual(
    crowdedStories('x.stories.tsx', holding(11)),
    Array.from({ length: 11 }, (_, i) => `x.stories.tsx#S${i}`),
  );
  assert.deepEqual(crowdedStories('x.stories.tsx', holding(10)), []);
});

test("REFUSED: a story named by a team's workflow, step or agent, whole in its name", () => {
  const module = storyModuleOf(
    STORY(`export default { title: 'Run/X' };\nexport const ShipperM = {};\nexport const BackDoorS = {};\nexport const Shipped = {};`),
  );
  assert.deepEqual(teamNamed('x.stories.tsx', module, ['shipper', 'back-door', 'ship']), [
    'x.stories.tsx#ShipperM',
    'x.stories.tsx#BackDoorS',
  ]);
});

test('REFUSED: a story given no args, by its meta or itself', () => {
  const none = storyModuleOf(
    STORY(`const meta: Meta = { title: 'Run/X' };\nexport default meta;\nexport const A: StoryObj = { render: () => null };`),
  );
  assert.deepEqual(argless('x.stories.tsx', none), ['x.stories.tsx#A']);
  const own = storyModuleOf(STORY(`export default { title: 'Run/X' };\nexport const A: StoryObj = { args: { n: 1 } };`));
  assert.deepEqual(argless('x.stories.tsx', own), []);
  const meta = storyModuleOf(
    STORY(`const meta = { title: 'Run/X', args: { n: 1 } } satisfies Meta;\nexport default meta;\nexport const A = {};`),
  );
  assert.deepEqual(argless('x.stories.tsx', meta), []);
});

test("REFUSED: a title outside the board's categories, or none", () => {
  assert.equal(offCategory(storyModuleOf(STORY(`export default { title: 'Board/X' };`))), true);
  assert.equal(offCategory(storyModuleOf(STORY(`export default {};`))), true);
  assert.equal(offCategory(storyModuleOf(STORY(`export default { title: 'Run/X' };`))), false);
});

test("REFUSED: a part of shadcn's ui/ or React Aria imported outside the kit and the look, by each name it takes", () => {
  const file = 'apps/web/src/components/step/X.tsx';
  const source = [
    `import { Button as AriaButton, Dialog } from 'react-aria-components';`,
    `import type { TraceStatus } from '../ui/trace';`,
    `import Sheet from '@/components/ui/sheet';`,
    `import * as Tabs from '@/components/ui/tabs.tsx';`,
    `import { Card } from 'ui/ds';`,
    `import { Badge } from '../ui/badge';`,
    `import { Badge as Tag } from '@/components/ui/badge';`,
    `const later = () => import('@/components/ui/alert');`,
    `export { Label as FieldLabel } from '../ui/label';`,
    `export * from '@/components/ui/switch';`,
  ].join('\n');
  assert.deepEqual(
    secondSystem(file, source).map(({ module, name }) => `${module}:${name}`),
    [
      'react-aria-components:Button',
      'react-aria-components:Dialog',
      '@/components/ui/trace:TraceStatus',
      '@/components/ui/sheet:default',
      '@/components/ui/tabs:*',
      '@/components/ui/badge:Badge',
      '@/components/ui/alert:*',
      '@/components/ui/label:Label',
      '@/components/ui/switch:*',
    ],
  );
  assert.equal(secondSystem('apps/web/src/components/look/X.tsx', source).length, 0, 'the look draws on React Aria');
  assert.equal(secondSystem('packages/ui/src/ds/components/X.tsx', source).length, 0, 'so does the kit');
});

test('REFUSED: a control drawn by hand, by its element, or a class string of lib/classes.ts, once each', () => {
  const file = 'apps/web/src/components/gate/X.tsx';
  const source = [
    `import { BUTTON, FLOOR_BOX } from '../../lib/classes';`,
    `import { Button } from 'ui/ds';`,
    `export const X = () => (<div className={FLOOR_BOX}><button className={BUTTON} /><input type="checkbox"/>`,
    `<input value="x" /><input type="radio" /><input type={'radio'} /><input {...props} />`,
    `<select><option /></select><select></select><Button>ok</Button></div>);`,
  ].join('\n');
  assert.deepEqual([...handDrawn(file, source)].sort(), [
    '<button>',
    '<input type="checkbox">',
    '<input type="radio">',
    '<input>',
    '<select>',
    '@/lib/classes:BUTTON',
  ]);
  assert.equal(handDrawn('apps/web/src/components/look/X.tsx', source).length, 0, 'the look draws its own');
  assert.equal(handDrawn('packages/ui/src/ds/components/X.tsx', source).length, 0, 'so does the kit');
});

test("REFUSED: a form's field taken past the board's one family: the kit's own outside the look, React Aria's in it", () => {
  const taken = [
    `import { Button, TextField, Select as Pick, DatePicker } from 'ui/ds';`,
    `import ComboBox, { ComboBoxItem } from 'ui/ds/components/ComboBox';`,
    `import { TextArea, ComboBox as Bar, Select } from 'react-aria-components';`,
    `import { FormField } from '@/components/look';`,
  ].join('\n');
  assert.deepEqual(strayFields('apps/web/src/components/gate/X.tsx', taken), [
    'ui/ds:TextField',
    'ui/ds:Select',
    'ui/ds/components/ComboBox:ComboBox',
    'ui/ds/components/ComboBox:ComboBoxItem',
  ]);
  assert.deepEqual(strayFields('apps/web/src/components/look/X.tsx', taken), [
    'react-aria-components:TextArea',
    'react-aria-components:Select',
  ]);
  assert.deepEqual(strayFields('packages/ui/src/parts/X.tsx', taken), [], "the package's parts draw the kit's");
});

test("REFUSED: a feature that draws a form of its own; the look's Form, and a form the look or a vendored part draws, pass", () => {
  const own = "// @ts-nocheck\nconst X = () => (<div><form aria-label='X'><b /></form></div>);";
  const theirs =
    "import { Form } from '@/components/look';\nconst say = 'a <form> of its own';\nconst X = () => <Form label='X'>{say}</Form>;";
  const feature = 'apps/web/src/components/run/X.tsx';
  assert.equal(ownForms(feature, own), true);
  assert.equal(ownForms(feature, theirs), false, "the look's Form, and the word in a text");
  assert.equal(ownForms('apps/web/src/components/look/X.tsx', own), false, 'the look draws its own');
  assert.equal(ownForms('apps/web/src/components/ai-elements/X.tsx', own), false, 'a vendored part');
});

test('REFUSED: a story whose axe is todo, by its meta or itself', () => {
  const own = storyModuleOf(
    STORY(
      `export default { title: 'Run/X' };\nexport const A: StoryObj = { parameters: { a11y: { test: 'todo' } } };\nexport const B = {};`,
    ),
  );
  assert.deepEqual(a11yTodos('x.stories.tsx', own), ['x.stories.tsx#A']);
  const meta = storyModuleOf(STORY(`export default { title: 'Run/X', parameters: { a11y: { test: 'todo' } } };\nexport const A = {};`));
  assert.deepEqual(a11yTodos('x.stories.tsx', meta), ['x.stories.tsx#A']);
});

test('REFUSED: a play that reads a part visible the moment a find answers; a wait for it to show passes', () => {
  const source = [
    `await expect(await screen.findByRole('option', { name: 'Auto' })).toBeVisible();`,
    `await expect(await within(page).findByText('x')).not.toBeVisible();`,
    `await expect(await findAllByText('x')).toBeVisible();`,
    `await waitFor(() => expect(screen.getByRole('option')).toBeVisible());`,
    `await expect(await page.findByRole('switch')).not.toBeChecked();`,
    `const found = await page.findByText('x');`,
    `await expect(found).toBeVisible();`,
  ].join('\n');
  assert.deepEqual(seenOnceFound(source), [1, 2, 3]);
});

test('REFUSED: a baseline that grows, and one that keeps an entry since mended', () => {
  assert.deepEqual(against(['a', 'b'], ['a']).added, ['b']);
  assert.deepEqual(against(['a'], ['a', 'b']).stale, ['b']);
});

test("REFUSED: a baseline entry filed in another source file's file, an empty file, and a file of no list", () => {
  const root = scratch('web-baseline-');
  const home = `${FOLDER}storyless/components/run/Bar.tsx.txt`;
  const other = `${FOLDER}storyless/components/run/Foo.tsx.txt`;
  const keyed = `${FOLDER}secondSystem/components/run/Bar.tsx.txt`;
  plant(root, {
    [home]: 'apps/web/src/components/run/Bar.tsx\n',
    [other]: 'apps/web/src/components/run/Foo.tsx\napps/web/src/components/run/Bar.tsx\n',
    [`${FOLDER}storyless/components/run/Baz.tsx.txt`]: '',
    [keyed]:
      'apps/web/src/components/run/Bar.tsx#@/components/ui/badge:Badge\napps/web/src/components/run/Foo.tsx#react-aria-components:Dialog\n',
    [`${FOLDER}storyless/components/run/Qux.tsx.ts`]: 'apps/web/src/components/run/Qux.tsx\n',
    [`${FOLDER}nowhere/components/run/Qux.tsx.txt`]: 'apps/web/src/components/run/Qux.tsx\n',
    [`${FOLDER}README.md`]: 'x\n',
  });
  const read = readBaseline(root);
  assert.deepEqual(misfiled('storyless', read.lists.storyless), {
    astray: [{ file: other, entry: 'apps/web/src/components/run/Bar.tsx' }],
    empty: [`${FOLDER}storyless/components/run/Baz.tsx.txt`],
  });
  assert.deepEqual(misfiled('secondSystem', read.lists.secondSystem), {
    astray: [{ file: keyed, entry: 'apps/web/src/components/run/Foo.tsx#react-aria-components:Dialog' }],
    empty: [],
  });
  assert.deepEqual(misfiled('argless', read.lists.storyless).astray.length, 3, "a file of one list read as another's is astray whole");
  assert.deepEqual(
    [...read.strays].sort(),
    [`${FOLDER}README.md`, `${FOLDER}nowhere/components/run/Qux.tsx.txt`, `${FOLDER}storyless/components/run/Qux.tsx.ts`].sort(),
  );
  assert.deepEqual(read.lists.storyless.find(({ file }) => file === other)?.entries, [
    'apps/web/src/components/run/Foo.tsx',
    'apps/web/src/components/run/Bar.tsx',
  ]);
});

test("the baseline's folder: each entry in its source file's file, no file empty, nothing else there, and no one-file baseline left", () => {
  const { lists, strays } = readBaseline(REPO);
  for (const list of LISTS) {
    const { astray, empty } = misfiled(list, lists[list]);
    assert.deepEqual(
      astray.map(({ file, entry }) => `${file}: ${entry} belongs in ${shardOf(list, entry)}`),
      [],
      'move each of these lines to the file named',
    );
    assert.deepEqual([...empty], [], 'delete each of these files: a mended file is deleted, never left empty (git rm <file>)');
  }
  assert.deepEqual([...strays], [], `only ${FOLDER}<list>/<path under apps/web/src>.txt belongs here: move or delete each of these`);
  assert.equal(
    fs.existsSync(path.join(REPO, 'apps/web/test/stories.baseline.ts')),
    false,
    'the baseline moved to test/baseline/: git rm apps/web/test/stories.baseline.ts, run npx vitest run --project=node test/stories.test.ts from apps/web, and cut from test/baseline/ what it names',
  );
});

test("the board's stories: every story titled in a category, and each other rule held to its baseline", () => {
  const all = board();
  const modules = storyModules(all);
  assert.ok(modules.length > 0, 'the board has stories');
  assert.deepEqual(
    modules.filter(({ module }) => offCategory(module)).map(({ file, module }) => `${file}: ${module.title}`),
    [],
    'title each story under Look/, Frame/, Store/, Factory/, Run/ or Pages/, by where its part sits',
  );
  const composing = all.filter((file) => rungOf(file) === 'feature' && composesOnly(textOf(file)));
  heldTo(storyless(all, composing), 'storyless');
  heldTo(
    composed(all, composing),
    'composed',
    'its part only composes others: prove what it does in their stories or a page, and delete it',
  );
  heldTo(
    modules.flatMap(({ file, module }) => crowdedStories(file, module)),
    'crowded',
    'keep a story a state, size or variant, and put data examples in a test',
  );
  const names = teamNames(files());
  assert.ok(
    files().some((file) => file.startsWith(`${TEAM}agents/`)),
    "the team's agents are read",
  );
  for (const known of ['build', 'design']) assert.ok(names.includes(known), `the team's workflows and steps are read: ${known}`);
  assert.deepEqual(
    modules.flatMap(({ file, module }) => teamNamed(file, module, names)),
    [],
    'name each of these by the state it shows, and draw it on a made-up workflow',
  );
  heldTo(
    modules.flatMap(({ file, module }) => argless(file, module)),
    'argless',
  );
  const sources = all.filter((file) => /\.tsx?$/.test(file)).map((file) => ({ file, source: textOf(file) }));
  const imported = sources.flatMap(({ file, source }) =>
    secondSystem(file, source).map(({ module, name }) => ({ file, key: `${module}:${name}` })),
  );
  const drawn = sources.flatMap(({ file, source }) => handDrawn(file, source).map((key) => ({ file, key })));
  heldTo(
    imported.filter(({ key }) => !EXEMPT.includes(key)).map(({ file, key }) => `${file}#${key}`),
    'secondSystem',
  );
  heldTo(
    drawn.map(({ file, key }) => `${file}#${key}`),
    'handDrawn',
  );
  assert.deepEqual(
    sources.flatMap(({ file, source }) => (ownForms(file, source) ? [file.replace('apps/web/src/components/', '')] : [])).sort(),
    Object.keys(OWN_FORMS).sort(),
    "build a form of fields and one action on the look's Form; one that is neither is in OWN_FORMS (test/destinations.ts), with why",
  );
  assert.deepEqual(
    sources.flatMap(({ file, source }) => strayFields(file, source).map((key) => `${file}#${key}`)),
    [],
    "take a form's field from the look (FormField, SelectField, SuggestField) or ui/parts (AmountField)",
  );
  const { unmapped, unused } = mapGaps([...new Set([...imported, ...drawn].map(({ key }) => key))], Object.keys(DESTINATIONS));
  assert.deepEqual([...unmapped], [], 'give each of these its destination in test/destinations.ts');
  assert.deepEqual([...unused], [], 'nothing takes these any more: cut each from test/destinations.ts');
  assert.deepEqual(
    modules.flatMap(({ file }) => seenOnceFound(textOf(file)).map((line) => `${file}:${line}`)),
    [],
    'wait for each part to show, waitFor(() => expect(<…>.getBy…(…)).toBeVisible()), never on the find alone',
  );
  heldTo(
    modules.flatMap(({ file, module }) => a11yTodos(file, module)),
    'a11yTodo',
  );
});
