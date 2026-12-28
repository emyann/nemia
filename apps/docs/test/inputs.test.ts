/**
 * Every picture and every file of the repository a page shows, the home page included, is named where the site is built again for it:
 * in the paths that publish the site (`.github/workflows/pages.yml`), and in turbo's inputs of `docs#build` and `docs#test`
 * (`turbo.json`), and so is the source of each package of the workspace the pages are drawn with. One left out would leave the site as it
 * was after the board, the file or the package changed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { snippetsIn } from '../src/snippet.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const PAGES = 'apps/docs/src/content/docs/docs';
const HOME = 'apps/docs/src/pages/index.astro';

/** What a page shows of the repository, each by its path from the root: its pictures, then the files of its `snippet` fences. */
const shownBy = (text: string) => [
  ...[...text.matchAll(/!\[[^\]]*\]\((\.[^)\s]+)\)/g)].map((m) => path.posix.join(PAGES, m[1] ?? '')),
  ...snippetsIn(text),
];

/** The pictures the home page imports, each by its path from the root. */
const importedBy = (text: string) =>
  [...text.matchAll(/^import \w+ from '(\.[^']+\.png)';$/gm)].map((m) => path.posix.join(path.posix.dirname(HOME), m[1] ?? ''));

/** Each file of `shown` that a list of globs names nowhere, or takes out again. */
const unnamed = (shown: string[], globs: string[]) => {
  const named = (file: string, glob: string) => path.matchesGlob(file, glob);
  return shown.filter(
    (file) => !globs.some((glob) => named(file, glob)) || globs.some((glob) => glob.startsWith('!') && named(file, glob.slice(1))),
  );
};

/** The three lists that name what the site reads, each by where it is written, turbo's from the repository's root. */
const lists = () => {
  const turbo = JSON.parse(fs.readFileSync(path.join(ROOT, 'turbo.json'), 'utf8')) as { tasks: Record<string, { inputs?: string[] }> };
  const inputs = (task: string) => (turbo.tasks[task]?.inputs ?? []).map((glob) => glob.replace('$TURBO_ROOT$/', ''));
  const pages = parse(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')) as {
    on: { push: { paths: string[] } };
  };
  return {
    'paths of .github/workflows/pages.yml': pages.on.push.paths,
    'inputs of docs#build in turbo.json': inputs('docs#build'),
    'inputs of docs#test in turbo.json': inputs('docs#test'),
  };
};

test('REFUSED: a picture or a file a page shows that a list does not name, or takes out again', () => {
  const page =
    '![the board](../../../../../web/test/approved/a.png)\n\n![away](https://example.org/b.png)\n\n```snippet\npackages/templates/t/s.md\n```\n';
  const shown = shownBy(page);
  assert.deepEqual(shown, ['apps/web/test/approved/a.png', 'packages/templates/t/s.md']);
  assert.deepEqual(unnamed(shown, ['apps/web/test/approved/a.png', 'packages/templates/**']), []);
  assert.deepEqual(unnamed(shown, ['packages/templates/**']), ['apps/web/test/approved/a.png']);
  assert.deepEqual(unnamed(shown, ['apps/web/**', 'packages/templates/*.md']), ['packages/templates/t/s.md']);
  assert.deepEqual(unnamed(shown, ['**', '!packages/templates/t/**']), ['packages/templates/t/s.md']);
});

test('what the pages show is named in the paths that publish the site and in the inputs of its build and its tests', () => {
  const dir = path.join(ROOT, PAGES);
  const imported = importedBy(fs.readFileSync(path.join(ROOT, HOME), 'utf8'));
  assert.ok(imported.includes('apps/web/test/approved/pages-runs--every-state.png'), `the home page's scan read ${imported.join(', ')}`);
  const shown = [
    ...new Set([...fs.readdirSync(dir).flatMap((page) => shownBy(fs.readFileSync(path.join(dir, page), 'utf8'))), ...imported]),
  ];
  assert.ok(shown.includes('apps/web/test/approved/pages-runs--one-waits-on-you.png'), `the scan read ${shown.join(', ')}`);
  for (const [list, globs] of Object.entries(lists())) assert.deepEqual(unnamed(shown, globs), [], `add each to the ${list}`);
});

/** The folders of the workspace's packages by name, each with the names it depends on when it is installed. */
const packages = () =>
  new Map(
    fs
      .readdirSync(path.join(ROOT, 'packages'))
      .filter((dir) => fs.existsSync(path.join(ROOT, 'packages', dir, 'package.json')))
      .map((dir) => {
        const read = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', dir, 'package.json'), 'utf8')) as Manifest & { name: string };
        return [read.name, { dir: path.posix.join('packages', dir), needs: Object.keys(read.dependencies ?? {}) }] as const;
      }),
  );

type Manifest = { dependencies?: Record<string, string> };

/** The folders of the packages `needs` names, and of those they need in turn. */
const drawnWith = (needs: string[], held: ReturnType<typeof packages>) => {
  const found = new Map<string, string>();
  for (const queue = [...needs]; queue.length > 0;) {
    const name = queue.pop() ?? '';
    const pack = held.get(name);
    if (pack === undefined || found.has(name)) continue;
    found.set(name, pack.dir);
    queue.push(...pack.needs);
  }
  return [...found.values()].sort();
};

/** The files of a package a surface is built from, by path from the root: its manifest, and all under the folders its exports name. */
const sourcesOf = (dir: string) =>
  ['package.json', 'src', 'styles', 'theme'].flatMap((held) => {
    const at = path.join(ROOT, dir, held);
    if (!fs.existsSync(at)) return [];
    if (!fs.statSync(at).isDirectory()) return [path.posix.join(dir, held)];
    return fs
      .readdirSync(at, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(ROOT, path.join(entry.parentPath, entry.name)));
  });

test('REFUSED: the source of a package the pages are drawn with that a list leaves out, one that package needs among them', () => {
  const planted = new Map([
    ['a', { dir: 'packages/a', needs: ['b', 'react'] }],
    ['b', { dir: 'packages/b', needs: ['a'] }],
    ['c', { dir: 'packages/c', needs: [] }],
  ]);
  assert.deepEqual(drawnWith(['a', 'astro'], planted), ['packages/a', 'packages/b']);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', 'docs', 'package.json'), 'utf8')) as Manifest;
  const dirs = drawnWith(Object.keys(manifest.dependencies ?? {}), packages());
  assert.deepEqual(dirs, ['packages/objects', 'packages/ui'], 'the packages the docs are drawn with');
  const sources = dirs.flatMap(sourcesOf);
  assert.ok(sources.includes('packages/ui/src/parts/index.ts') && sources.includes('packages/ui/styles/styles.css'));
  for (const [list, globs] of Object.entries(lists())) assert.deepEqual(unnamed(sources, globs), [], `add each to the ${list}`);
});
