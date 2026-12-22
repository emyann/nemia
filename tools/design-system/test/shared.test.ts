/**
 * What the script holds of a library a story reaches: a shared package's namespace holds the names the stories import from it, and a
 * story that takes one whole is refused; React Aria's own words are bundled in English alone, the XML grammar without Java's, the shapes
 * of `objects` without the descriptions and the modules no card reads, and the kit's phone field with the flags its cards draw.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { drawnFlags, englishStrings, esbuildBase, noJava, plainSchemas, undescribed } from '../src/bundle/page.ts';
import { sharedNamesIn } from '../src/bundle/seams.ts';
import { REPO, SRC } from '../src/paths.ts';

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

test('a description of a schema or an endpoint is emptied, and every other word is kept', () => {
  for (const [given, kept] of [
    ["Schema.String.annotate({ description: 'Its name, the run\\'s own.' })", "Schema.String.annotate({ description: '' })"],
    ['a.annotate({\n  description:\n    "The run\'s name.",\n})', "a.annotate({\n  description:\n    '',\n})"],
    ['a.annotate({ description: `One line.` })', "a.annotate({ description: '' })"],
    ["a.annotate({ identifier: 'Run', description: 'A run.' })", "a.annotate({ identifier: 'Run', description: '' })"],
    ["e.annotate(OpenApi.Description, 'Reads one run.'),", "e.annotate(OpenApi.Description, ''),"],
  ] as const)
    assert.equal(undescribed(given), kept);
  for (const same of [
    "a.annotate({ expected: 'a name' })",
    "const row = { description: 'What a person reads.' };",
    'a.annotate({ description: `A list of ${kind}.` })',
    "a.annotate({ description: 'One, ' + two })",
  ])
    assert.equal(undescribed(same), same);
});

/** What the bundle's plugins leave of a module that takes `contents`: its text and the files it holds something of. */
const heldOf = async (contents: string) => {
  const built = await esbuild.build({
    ...esbuildBase,
    stdin: { contents, resolveDir: SRC, loader: 'ts' },
    plugins: [plainSchemas, drawnFlags],
    metafile: true,
    format: 'esm',
    outfile: 'held.js',
  });
  const [output] = Object.values(built.metafile.outputs);
  const files = Object.entries(output?.inputs ?? {}).filter(([, { bytesInOutput }]) => bytesInOutput > 0);
  return { text: built.outputFiles[0]?.text ?? '', files: files.map(([file]) => file) };
};

test('a name taken from objects brings its own shapes, with no description and no command', async () => {
  const { text, files } = await heldOf("import { ObjectMeta } from 'objects'; console.log(ObjectMeta);");
  assert.ok(files.some((file) => file.endsWith('packages/objects/src/meta.ts')));
  assert.deepEqual(
    files.filter((file) => file.includes('packages/objects/src/commands')),
    [],
  );
  assert.ok(text.includes('creationTimestamp'));
  assert.ok(!text.includes('unique in its namespace'));
});

test("the phone field's flags are those its cards draw, and no other country has one", async () => {
  const { text } = await heldOf("import flags from 'react-phone-number-input/flags'; console.log(Object.keys(flags));");
  assert.match(text, /=\{FR:\w+,US:\w+\}/);
});

test("the XML grammar is bundled without Java's, and still draws a tag and its attribute", async () => {
  const contents = [
    "import { createHighlighterCore } from 'shiki/core';",
    "import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';",
    "import xml from 'shiki/langs/xml.mjs';",
    "import dark from 'shiki/themes/one-dark-pro.mjs';",
    'const made = await createHighlighterCore({ themes: [dark], langs: [xml], engine: createJavaScriptRegexEngine() });',
    "export const tokens = made.codeToTokensBase('<a href=\"b\">c</a>', { lang: 'xml', theme: 'one-dark-pro' }).flat();",
  ].join('\n');
  const built = await esbuild.build({
    ...esbuildBase,
    target: 'es2022',
    stdin: { contents, resolveDir: REPO, loader: 'js' },
    plugins: [noJava],
    metafile: true,
    format: 'esm',
  });
  const java = Object.entries(built.metafile.inputs).find(([input]) => input.endsWith('/java.mjs'));
  assert.ok(java && java[1].bytes < 200, 'the Java grammar is named and empty');
  const script = Buffer.from(built.outputFiles[0].text).toString('base64');
  const { tokens } = (await import(`data:text/javascript;base64,${script}`)) as { tokens: { content: string; color?: string }[] };
  const colourOf = (word: string) => tokens.find((token) => token.content.trim() === word)?.color;
  assert.ok(colourOf('a') && colourOf('href') && colourOf('a') !== colourOf('href'), `each has its colour: ${JSON.stringify(tokens)}`);
});
