/**
 * What the board's build leaves out (`trimmed.ts`): the words a served field's schema says of itself, and React Aria's strings in every
 * language but English. That the build is wired to both is `home-files`' to hold, on the built scripts.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from '@babel/core';
import { englishOnly, undescribed } from '../trimmed.ts';

/** `code` as the plugin leaves it, on one line. */
const trimmedOf = (code: string) =>
  transformSync(code, { plugins: [undescribed], babelrc: false, configFile: false, compact: true })?.code ?? '';

test("a schema's description goes, by each method that annotates one, and what stands beside it stays", () => {
  for (const method of ['annotate', 'annotateKey', 'annotateEncoded'])
    assert.equal(
      trimmedOf(`const a = S.String.${method}({ identifier: 'Name', description: 'The name.' });`),
      `const a=S.String.${method}({identifier:'Name'});`,
    );
  assert.equal(trimmedOf("S.String.annotate({ 'description': 'The name.' });"), 'S.String.annotate({});');
  assert.equal(trimmedOf("describedNumber('How many.');"), 'describedNumber();');
  assert.equal(trimmedOf("describedOne(S.Unknown, 'What it holds.');"), 'describedOne(S.Unknown);');
  assert.equal(trimmedOf("const count = describedNumber;count('How many.');"), 'const count=describedNumber;count();');
  assert.equal(
    trimmedOf("const orNull = (s, description) => S.NullOr(s).annotate({ description });orNull(S.String, 'Its end; null where none.');"),
    'const orNull=(s,description)=>S.NullOr(s).annotate({});orNull(S.String);',
  );
});

test('what an endpoint says of itself stays, and so does a description no schema is annotated with', () => {
  for (const kept of [
    "get('run').annotate(OpenApi.Description,'Reads one run.');",
    "const row={description:'A workflow.'};",
    'S.Struct({description:S.String});',
    'S.String.annotate(words);',
    "const row=(name,text)=>[name,text];row('run','A run.');",
  ])
    assert.equal(trimmedOf(kept), kept);
});

/** The folder of React Aria's strings for a menu, one file a language, as installed. */
const MENU = path.join(path.dirname(createRequire(import.meta.url).resolve('react-aria/package.json')), 'dist', 'private', 'intl', 'menu');

test("React Aria's strings are left out in every language but English, on the files as installed, and no other file is touched", () => {
  const { load } = englishOnly();
  const files = fs.readdirSync(MENU).filter((file) => file.endsWith('.mjs'));
  const kept = files.filter((file) => load(path.join(MENU, file)) === undefined);
  assert.deepEqual(kept, ['en-US.mjs']);
  assert.ok(files.length > 30, 'the folder holds a file a language');
  assert.equal(load('/work/node_modules/date-fns/locale/fr-FR.mjs'), undefined);
  assert.equal(load('/work/apps/web/src/lib/fr-FR.mjs'), undefined);
});
