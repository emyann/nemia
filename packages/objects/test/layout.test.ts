/**
 * The layout of the objects' package's source, held by path: the folder rule written once in `docs/architecture.md`, *Folders, in every
 * package*, and judged by `test-kit/layout`. A folder is a concept at most `src/<concept>/<part>/` deep, with no count of its files; no
 * folder or file is named `utils`, `helpers`, `common`, `shared` or `misc`; and no two source files need each other's values.
 *
 * Each rule is made to refuse a planted tree first: a rule that reads nothing passes too.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withoutComments } from 'test-kit/imports';
import { cycles, depthBreaks, namelessBreaks, starExports, valueGraph } from 'test-kit/layout';

const PKG = path.join(import.meta.dirname, '..');

const DOOR_LINE = /^export \* from '\.\/door-[a-z]+(?:-[a-z]+)*\.ts';$/;

/** The lines of an entry's text that are not a door's star re-export, comments left out. */
const entryBreaks = (text: string) =>
  withoutComments(text)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !DOOR_LINE.test(l));

/** The package's source under `src/`, tests beside the code left out, by path from the package. */
const sourceFiles = () =>
  fs
    .readdirSync(path.join(PKG, 'src'), { recursive: true, encoding: 'utf8' })
    .map((f) => `src/${f.split(path.sep).join('/')}`)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

test('REFUSED: a file a third folder under src, a folder or a file named for no concept, and a cycle of value imports', () => {
  assert.equal(depthBreaks(['src/a/b/c/d.ts'], 'src').length, 1);
  assert.deepEqual(depthBreaks(['src/a/b/c.ts', 'src/a.ts'], 'src'), []);
  assert.equal(namelessBreaks(['src/utils/x.ts', 'src/a/helpers.ts'], 'src').length, 2);
  const planted = new Map([
    ['src/a.ts', "import { b } from './b.ts';"],
    ['src/b.ts', "import { a } from './a.ts';"],
    ['src/c.ts', "import type { A } from './d.ts';"],
    ['src/d.ts', "import { c } from './c.ts';"],
  ]);
  assert.deepEqual(cycles(valueGraph(planted)), [['src/a.ts', 'src/b.ts']], 'a type-only cycle is erased and let through');
});

test('every file sits at most at src/<concept>/<part>/, every name says a concept, and no two files need each other’s values', () => {
  const files = sourceFiles();
  assert.ok(files.includes('src/run.ts'), 'the scan reads the source');
  assert.deepEqual([...depthBreaks(files, 'src'), ...namelessBreaks(files, 'src')], []);
  assert.deepEqual(cycles(valueGraph(new Map(files.map((f) => [f, fs.readFileSync(path.join(PKG, f), 'utf8')])))), []);
});

test("REFUSED: a door that re-exports whole, and an entry that holds anything but its doors' star lines", () => {
  assert.equal(starExports('src/door-runs.ts', "export * from './run.ts';").length, 1);
  assert.equal(entryBreaks("export * from './words.ts';").length, 1);
  assert.equal(entryBreaks("export { Run } from './run.ts';").length, 1);
  assert.deepEqual(entryBreaks("/** doc */\nexport * from './door-runs.ts';"), []);
});

test('the entry re-exports its door files whole and alone, and every other file re-exports by name', () => {
  const files = sourceFiles();
  const read = (f: string) => fs.readFileSync(path.join(PKG, f), 'utf8');
  assert.deepEqual(
    files.filter((f) => f !== 'src/index.ts').flatMap((f) => starExports(f, read(f))),
    [],
  );
  const entry = read('src/index.ts');
  assert.deepEqual(entryBreaks(entry), []);
  const doors = files.filter((f) => /^src\/door-[^/]+\.ts$/.test(f));
  assert.ok(doors.length > 0, 'the scan reads the doors');
  for (const door of doors)
    assert.ok(entry.includes(`export * from './${path.basename(door)}';`), `${door} is not re-exported by src/index.ts`);
});
