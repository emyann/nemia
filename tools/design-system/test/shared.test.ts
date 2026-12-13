/**
 * What the script holds of a library a story reaches: a shared package's namespace holds the names the stories import from it, and a
 * story that takes one whole is refused; React Aria's own words are bundled in English alone.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { englishStrings, esbuildBase } from '../src/bundle/page.ts';
import { sharedNamesIn } from '../src/bundle/seams.ts';
import { REPO } from '../src/paths.ts';

test('a shared package is taken by the names a file imports, its types and other packages left out', () => {
  const text = [
    "import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';",
    "import type { RunObject } from 'objects';",
    "import {\n  DEFAULT_NAMESPACE,\n  FILE_LIMIT as LIMIT,\n} from 'objects';",
    "import { useState } from 'react';",
    "export { Button } from 'react-aria-components';",
  ].join('\n');
  assert.deepEqual(sharedNamesIn(text, 'a.stories.tsx'), [
    ['@tanstack/react-query', 'QueryClientProvider'],
    ['objects', 'DEFAULT_NAMESPACE'],
    ['objects', 'FILE_LIMIT'],
    ['react-aria-components', 'Button'],
  ]);
});

test('REFUSED: a shared package taken whole, by a namespace, a default or a re-export of everything', () => {
  for (const text of [
    "import * as Objects from 'objects';",
    "import Aria, { Button } from 'react-aria-components';",
    "export * from '@tanstack/react-router';",
  ])
    assert.throws(() => sharedNamesIn(text, 'a.stories.tsx'), Error);
});

test("React Aria's strings are bundled for en-US alone, every other locale reading them", async () => {
  const dictionary = path.join(REPO, 'node_modules', 'react-aria', 'dist', 'private', 'dnd', 'intlStrings.mjs');
  const built = await esbuild.build({
    ...esbuildBase,
    entryPoints: [dictionary],
    plugins: [englishStrings],
    metafile: true,
    format: 'esm',
  });
  const locales = Object.keys(built.metafile.inputs).filter((input) => input.includes('/intl/'));
  assert.deepEqual(
    locales.map((input) => path.basename(input)),
    ['en-US.mjs'],
  );
});
