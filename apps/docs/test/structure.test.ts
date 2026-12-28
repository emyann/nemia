/**
 * The docs import `ui`, by its entries, to draw what the board draws, and no other workspace package: their manifest names no other, and
 * their code and their sheets reach none, by its name, by a path into `ui` it does not export, or by a relative path out of `apps/docs`.
 * What a page says of the rest is read as the repository's text at build, by path from its root.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const APP = path.join(import.meta.dirname, '..');
const ROOT = path.join(APP, '..', '..');

/** The names of the workspace's packages and apps, the docs' own but. */
const workspaceNames = () =>
  ['packages', 'apps']
    .flatMap((top) => fs.readdirSync(path.join(ROOT, top)).map((dir) => path.join(ROOT, top, dir, 'package.json')))
    .filter((file) => fs.existsSync(file) && path.dirname(file) !== APP)
    .map((file) => (JSON.parse(fs.readFileSync(file, 'utf8')) as { name: string }).name);

type Manifest = { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };

/** What the docs may import: the package, and the entries it exports, but its stories'. */
const DRAWN = 'ui';
const ENTRIES = Object.keys(
  (JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', DRAWN, 'package.json'), 'utf8')) as { exports: Record<string, string> }).exports,
).filter((entry) => !entry.startsWith('./stories/'));

const FIX = `the docs import ${DRAWN}, by its entries, and no other package: read its docs as text at build`;

/** Whether `spec` is an entry of what the docs may import, a `*` of one standing for a name. */
const isEntry = (spec: string) => ENTRIES.some((entry) => path.matchesGlob(spec, path.posix.join(DRAWN, entry)));

/** Each workspace package a manifest depends on and may not, worded with the fix. */
const dependedOn = (manifest: Manifest, names: string[]) =>
  [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]
    .filter((dep) => dep !== DRAWN && names.includes(dep))
    .map((dep) => `apps/docs/package.json depends on ${dep}: ${FIX}`);

/**
 * Each module or sheet a piece of code names that is a workspace package and no entry the docs may import, or a relative path out of
 * `apps/docs`, with its file. A picture is no module: a page shows the board's approved ones by their path, in Markdown and in Astro alike.
 */
const reachedFrom = (file: string, text: string, names: string[]) =>
  [...text.matchAll(/(?:\b(?:from|import)|@import|@reference|@source)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map((m) => m[1] ?? '')
    .filter((spec) => !spec.endsWith('.png'))
    .filter((spec) =>
      spec.startsWith('.')
        ? path.relative(APP, path.resolve(path.dirname(path.join(APP, file)), spec)).startsWith('..')
        : names.some((name) => spec === name || spec.startsWith(`${name}/`)) && !isEntry(spec),
    )
    .map((spec) => `${file} imports ${spec}: ${FIX}`);

/** The docs' own code, by path from `apps/docs`: its configs at the root and every source and sheet under `src/`. */
const docsCode = () => [
  ...fs.readdirSync(APP).filter((f) => /\.(?:mjs|js|ts)$/.test(f)),
  ...(fs.readdirSync(path.join(APP, 'src'), { recursive: true }) as string[])
    .filter((f) => /\.(?:mjs|js|ts|tsx|astro|mdx|css)$/.test(f))
    .map((f) => path.join('src', f)),
];

test('REFUSED: a dependency on, or an import of, a workspace package that is not ui by one of its entries', () => {
  const names = ['agent-orchestrator', 'agent-runtime', 'objects', 'ui', 'web'];
  const refusedDeps = (manifest: Manifest) => dependedOn(manifest, names).length;
  assert.equal(refusedDeps({ dependencies: { astro: '7.3.7', ui: '*' } }), 0);
  assert.equal(refusedDeps({ dependencies: { ui: '*', objects: '*', 'agent-orchestrator': '*' } }), 2);
  assert.equal(refusedDeps({ devDependencies: { 'agent-runtime': '*' } }), 1, 'a dev dependency too');
  const taken = [
    "import { WholeView } from 'ui/parts';",
    "import { writtenViewOf } from 'ui/facts/writtenView';",
    "import { draftOf } from 'ui/facts/question-draft/questionDraft';",
    "@import 'ui/styles.css';",
    "import { mermaid } from './mermaid.ts';",
    "import starlight from '@astrojs/starlight';",
    "import { agentRuntimeLike } from 'agent-runtimes';",
    "import board from '../../web/test/approved/board.png';",
  ];
  assert.deepEqual(reachedFrom('src/x.ts', taken.join('\n'), names), []);
  for (const spec of [
    'agent-runtime',
    'agent-runtime/vocabulary',
    'objects',
    'web',
    'ui',
    'ui/src/parts/WholeView.tsx',
    'ui/parts/Questions',
    'ui/stories/shaped',
    '../../packages/agent-runtime/src/index.ts',
    '../../../packages/ui/src/parts/index.ts',
  ])
    for (const line of [`import { x } from '${spec}';`, `const x = await import('${spec}');`, `@import '${spec}';`]) {
      const said = reachedFrom('src/x.ts', line, names);
      assert.equal(said.length, 1, line);
      assert.ok(said[0]?.includes(spec), line);
    }
  assert.equal(reachedFrom('src/x.css', "@import '../../../packages/ui/theme/theme.css';", names).length, 1, 'a sheet by its path');
  assert.equal(reachedFrom('src/x.css', "@import 'ui/theme/theme.css';", names).length, 1, 'a sheet ui does not export');
  assert.equal(reachedFrom('src/x.css', "@source '../../../packages/ui/src';", names).length, 1, 'a source a sheet scans');
});

test('the docs depend on ui alone of the workspace, and import it by its entries', () => {
  const names = workspaceNames();
  assert.ok(
    ['agent-runtime', 'web', 'ui'].every((name) => names.includes(name)),
    `the names were read from nothing: ${names.join(', ')}`,
  );
  const manifest = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')) as Manifest;
  assert.deepEqual(dependedOn(manifest, names), []);
  const files = docsCode();
  for (const file of ['astro.config.mjs', 'src/mermaid.ts', 'src/views/views.css', 'src/views/Answers.tsx'])
    assert.ok(files.includes(path.normalize(file)), `the scan does not read ${file}`);
  assert.deepEqual(
    files.flatMap((f) => reachedFrom(f, fs.readFileSync(path.join(APP, f), 'utf8'), names)),
    [],
  );
});
