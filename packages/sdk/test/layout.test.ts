/**
 * The layout of the package's source: the folder rule (`docs/architecture.md`, *Folders, in every package*), `objects` taken by its
 * types alone, which leaves nothing of it in a bundle, and `fetch` called in `src/api.ts` alone. Each refuses a planted breach first.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withoutComments } from 'test-kit/imports';
import { cycles, depthBreaks, namelessBreaks, starExports, valueGraph } from 'test-kit/layout';

const PKG = path.join(import.meta.dirname, '..');
const API = 'src/api.ts';

/** The source of the package, each file's text by its path from it. */
const sources = () =>
  new Map(
    fs
      .readdirSync(path.join(PKG, 'src'), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => [`src/${file.split(path.sep).join('/')}`, fs.readFileSync(path.join(PKG, 'src', file), 'utf8')]),
  );

/** What a source file breaks: a value taken of `objects` or a contract, or a `fetch` outside the one file that calls it. */
const breaks = (file: string, text: string) => {
  const code = withoutComments(text);
  const values = [...code.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+'(objects|effect|[^']*\/contracts\/[^']*)[^']*'/gm)];
  return [
    ...values.map((found) => `${file} takes a value of ${found[1]}`),
    ...(file !== API && /\bfetch\s*\(/.test(code) ? [`${file} calls fetch`] : []),
  ];
};

test('REFUSED: a value of objects, of effect or of a contract, and a fetch outside src/api.ts', () => {
  assert.equal(breaks('src/x.ts', "import { Run } from 'objects';").length, 1);
  assert.equal(breaks('src/x.ts', "import { type Run, Api } from 'objects';").length, 1);
  assert.equal(breaks('src/x.ts', "import { Effect } from 'effect';").length, 1);
  assert.equal(breaks('src/x.ts', "import { x } from '../contracts/asks.contract.ts';").length, 1);
  assert.equal(breaks('src/x.ts', "const a = await fetch('x');").length, 1);
  assert.deepEqual(
    breaks('src/x.ts', "import type { Run } from 'objects';\nexport type { Said } from '../contracts/asks.contract.ts';"),
    [],
  );
  assert.deepEqual(breaks(API, "const a = await fetch('x');"), []);
});

test('the source keeps the folder rule, takes objects by its types alone, and calls fetch in one file', () => {
  const read = sources();
  const files = [...read.keys()];
  assert.ok(files.includes(API), 'the scan reads the source');
  assert.deepEqual([...depthBreaks(files, 'src'), ...namelessBreaks(files, 'src')], []);
  assert.deepEqual(cycles(valueGraph(read)), []);
  assert.deepEqual(
    [...read].flatMap(([file, text]) => [...starExports(file, text), ...breaks(file, text)]),
    [],
  );
});
