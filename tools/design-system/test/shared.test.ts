/**
 * What the script holds of a library a story reaches: a shared package's namespace holds the names the stories import from it, and a
 * story that takes one whole is refused; React Aria's own words are bundled in English alone, the shapes of `objects` without the
 * descriptions and the modules no card reads, Effect by the modules a source takes, the grammars without Java's and the fences no card
 * colours, and the kit's phone field with the flags its cards draw; and the script still runs once it is minified twice.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import type { Plugin } from 'esbuild';
import { scratch } from 'test-kit/scratch';
import { bundleOf } from '../src/bundle/bundle.ts';
import { asLiteral, plainGrammars } from '../src/bundle/grammars.ts';
import { direct, drawnFlags, englishStrings, esbuildBase, plainSources, undescribed } from '../src/bundle/page.ts';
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

test('a description of a schema or an endpoint goes, its call with it where it says nothing else, and every other word is kept', () => {
  for (const [given, kept] of [
    ["Schema.String.annotate({ description: 'Its name, the run\\'s own.' })", 'Schema.String'],
    ['a.annotate({\n  description:\n    "The run\'s name.",\n})', 'a'],
    ['a.annotate({ description: `One line.` })', 'a'],
    ["a\n  .annotateEncoded({ description: 'Its form.' })\n  .check(b)", 'a\n  .check(b)'],
    ["a.pipe(Schema.annotate({ description: 'A run.' }))", "a.pipe(Schema.annotate({ description: '' }))"],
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

test('a module of Effect is taken from its own file, and a type or any other name of a barrel from the barrel', () => {
  for (const [given, kept] of [
    ["import { Schema } from 'effect';", "import * as Schema from 'effect/Schema';"],
    [
      "import { Schema as S, type Effect, pipe } from 'effect';",
      "import { type Effect, pipe } from 'effect'; import * as S from 'effect/Schema';",
    ],
    [
      "import {\n  HttpClient,\n  type HttpClientResponse,\n} from 'effect/http';",
      "import { type HttpClientResponse } from 'effect/http'; import * as HttpClient from 'effect/http/HttpClient';",
    ],
    ["import { OpenApi } from 'effect/http-api';", "import * as OpenApi from 'effect/http-api/OpenApi';"],
  ] as const)
    assert.equal(direct(given), kept);
  for (const same of [
    "import type { Schema } from 'effect';",
    "import { isObject } from 'effect/Predicate';",
    "import { Schema } from 'other';",
  ])
    assert.equal(direct(same), same);
});

/** What the bundle's plugins leave of a module that takes `contents`: its text and the files it holds something of. */
const heldOf = async (contents: string) => {
  const built = await esbuild.build({
    ...esbuildBase,
    stdin: { contents, resolveDir: SRC, loader: 'ts' },
    plugins: [plainSources, drawnFlags],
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

test('a schema brings none of Effect that it does not reach', async () => {
  const root = scratch('design-system-effect');
  const source = path.join(root, 'named.ts');
  fs.writeFileSync(source, "import { Schema } from 'effect';\nexport const Named = Schema.Struct({ name: Schema.String });\n");
  const { files } = await heldOf(`import { Named } from ${JSON.stringify(source)}; console.log(Named);`);
  assert.ok(files.some((file) => file.endsWith('effect/dist/Schema.js')));
  assert.deepEqual(
    files.filter((file) => file.includes('effect/dist/crypto')),
    [],
  );
});

test("the phone field's flags are those its cards draw, and no other country has one", async () => {
  const { text } = await heldOf("import flags from 'react-phone-number-input/flags'; console.log(Object.keys(flags));");
  assert.match(text, /=\{FR:\w+,US:\w+\}/);
});

/** The board's grammars of `languages` bundled through `plugins`: the script, the files it read, and how it colours `text` in the first. */
const highlighted = async (languages: readonly string[], text: string, plugins: Plugin[]) => {
  const contents = [
    "import { createHighlighterCore } from 'shiki/core';",
    "import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';",
    ...languages.map((language, i) => `import lang${i} from 'shiki/langs/${language}.mjs';`),
    "import dark from 'shiki/themes/one-dark-pro.mjs';",
    `const langs = [${languages.map((_, i) => `lang${i}`).join(', ')}];`,
    'const made = await createHighlighterCore({ themes: [dark], langs, engine: createJavaScriptRegexEngine() });',
    `export const tokens = made.codeToTokensBase(${JSON.stringify(text)}, { lang: '${languages[0]}', theme: 'one-dark-pro' }).flat();`,
  ].join('\n');
  const built = await esbuild.build({
    ...esbuildBase,
    target: 'es2022',
    stdin: { contents, resolveDir: REPO, loader: 'js' },
    plugins,
    metafile: true,
    format: 'esm',
  });
  const script = built.outputFiles[0]?.text ?? '';
  const { tokens } = (await import(`data:text/javascript;base64,${Buffer.from(script).toString('base64')}`)) as {
    tokens: { content: string; color?: string }[];
  };
  return { script, inputs: built.metafile.inputs, tokens };
};

test("the XML grammar is bundled without Java's, and still draws a tag and its attribute", async () => {
  const { inputs, tokens } = await highlighted(['xml'], '<a href="b">c</a>', [plainGrammars]);
  const java = Object.entries(inputs).find(([input]) => input.endsWith('/java.mjs'));
  assert.ok(java && java[1].bytes < 200, 'the Java grammar is named and empty');
  const colourOf = (word: string) => tokens.find((token) => token.content.trim() === word)?.color;
  assert.ok(colourOf('a') && colourOf('href') && colourOf('a') !== colourOf('href'), `each has its colour: ${JSON.stringify(tokens)}`);
});

test('markdown loses the fences of languages the script holds no grammar of, and draws every fence as before', async () => {
  const text = ['python', 'ts', 'java', 'css', 'unheard-of'].map((language) => `\`\`\`${language}\na { color: red }\n\`\`\`\n`).join('\n');
  const [before, after] = [await highlighted(['markdown', 'css'], text, []), await highlighted(['markdown', 'css'], text, [plainGrammars])];
  assert.deepEqual(after.tokens, before.tokens);
  assert.ok(after.script.includes('fenced_code_block_css') && after.script.includes('fenced_code_block_unknown'));
  assert.ok(!after.script.includes('fenced_code_block_python'));
});

test('REFUSED: a file of shiki whose data is written in a form the script cannot read', () => {
  const held = new Set<string>();
  for (const text of ['export default { name: "a" };', 'export default Object.freeze(JSON.parse(data))'])
    assert.throws(() => asLiteral(text, 'a.mjs', held), Error);
  const alias = "/* Alias ts for typescript */\nexport { default } from './typescript.mjs'\n";
  assert.equal(asLiteral(alias, 'ts.mjs', held), alias);
});

test('the script, minified twice, still sets its one global with every name it exports', async () => {
  const entry = path.join(scratch('design-system-script'), 'entry.ts');
  fs.writeFileSync(entry, 'export const greet = (name: string) => `Hello ${name} <!-- é`;\nexport class Kept {}\n');
  const { body, exported } = await bundleOf(entry);
  assert.deepEqual(exported, ['Kept', 'greet']);
  assert.ok(!body.includes('<!--'));
  const page = vm.createContext({});
  vm.runInContext(`${body}\nglobalThis.said = Nemia.greet('you'); globalThis.names = Object.keys(Nemia).sort().join();`, page);
  assert.deepEqual({ said: page.said, names: page.names }, { said: 'Hello you <!-- é', names: 'Kept,greet' });
});
