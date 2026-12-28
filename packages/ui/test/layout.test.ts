/**
 * The layout of this package's own source, by the folder rule every package keeps (`docs/architecture.md`, *Folders, in every package*),
 * judged by `test-kit/layout`. The kit (`src/ds`) is another repository's folder, held whole and as shipped, so its shape is its
 * release's and is not read here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cycles, depthBreaks, namelessBreaks, valueGraph } from 'test-kit/layout';

const home = path.resolve(import.meta.dirname, '..');

/** What breaks the rule among `files`, each a path from the package and its text: the kit's left out. */
function breaks(files: ReadonlyMap<string, string>) {
  const own = new Map([...files].filter(([file]) => !file.startsWith('src/ds/')));
  const paths = [...own.keys()];
  return [...depthBreaks(paths, 'src'), ...namelessBreaks(paths, 'src'), ...cycles(valueGraph(own)).map((cycle) => cycle.join(' and '))];
}

test('REFUSED: a file beside the kit three folders deep, one named for no concept, and two that need each other; the kit is not read', () => {
  assert.equal(breaks(new Map([['src/a/b/c/d.ts', '']])).length, 1);
  assert.equal(breaks(new Map([['src/utils.ts', '']])).length, 1);
  const turning = new Map([
    ['src/a.ts', "import { b } from './b.ts';"],
    ['src/b.ts', "import { a } from './a.ts';"],
  ]);
  assert.equal(breaks(turning).length, 1);
  assert.deepEqual(breaks(new Map([['src/ds/a/b/c/utils.ts', '']])), []);
});

test("every file of the package's source that is not the kit's keeps the folder rule", () => {
  const files = fs
    .readdirSync(path.join(home, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
  const read = new Map(files.map((file) => [path.relative(home, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8')]));
  assert.ok(read.has('src/ds/index.ts'), 'the scan reads the source');
  assert.deepEqual(breaks(read), []);
});
