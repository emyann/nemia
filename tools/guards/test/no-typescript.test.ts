/**
 * The repository has one TypeScript compiler, tsrs. No file git lists imports the old compiler's package (statically, by `import()` or by
 * `require`), and no `package.json` lists it, so a read of source goes through `tsrs/ast`, `tsrs/sync` or the test kit's
 * `test-kit/compiler`. A lint rule would not hold: each layer's block of `.oxlintrc.json` replaces a top-level one, and the linter reads
 * neither a manifest nor an `.mdx` or `.astro` file.
 *
 * The test reads files outside this package: after a change elsewhere, `npx turbo run test --force`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { files, textOf } from 'test-kit/repo';

/** The old compiler's package, by its npm name, built in two so this file names no import of it. */
const OLD = ['type', 'script'].join('');

/** The fields of a manifest that list a package. */
const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;

/** The extensions of a file that can import: code, and the pages that hold code. */
const CODE = /\.(?:[cm]?[jt]sx?|mdx|astro)$/;

type Manifest = { readonly [field: string]: unknown };

/** An import, export-from, dynamic import or require of the package or a subpath of it, across line breaks. */
const IMPORT = new RegExp(`(?:\\bfrom|\\bimport|\\brequire)\\s*\\(?\\s*['"\`]${OLD}(?:/[^'"\`]*)?['"\`]`);

/**
 * Whether `text` imports the old compiler's package.
 * @param text the file's text
 */
const importsOldCompiler = (text: string) => IMPORT.test(text);

/**
 * Each field of `manifest`, read at `file`, that lists the old compiler's package, as a sentence naming the fix.
 * @param file the manifest's path from the root
 * @param manifest the manifest's parsed JSON
 */
const listedIn = (file: string, manifest: Manifest) =>
  FIELDS.filter((field) => {
    const deps = manifest[field];
    return typeof deps === 'object' && deps !== null && Object.hasOwn(deps, OLD);
  }).map((field) => `${file} lists ${OLD} in its ${field}: remove it, tsrs is the one compiler`);

/** What a refused import says to do. */
const FIX = "read source through 'tsrs/ast' or 'tsrs/sync', or the test kit's 'test-kit/compiler'";

const tracked = files().filter((file) => !file.split('/').includes('node_modules'));

test('REFUSED: a file that imports the old compiler, in every form', () => {
  const lines = [
    `import ts from '${OLD}';`,
    `import type { Node } from "${OLD}";`,
    `export { SyntaxKind } from '${OLD}';`,
    `import '${OLD}';`,
    `import x from '${OLD}/lib/tsserverlibrary';`,
    `const ts = await import('${OLD}');`,
    `const ts = require('${OLD}');`,
    `import ts = require('${OLD}');`,
    `import {\n  a,\n} from '${OLD}';`,
  ];
  for (const line of lines) assert.equal(importsOldCompiler(line), true, line);
});

test('let through: tsrs, a package that starts with the name, a rule name, a language map and a comment', () => {
  const lines = [
    "import { createScanner } from 'tsrs/ast';",
    `import x from '${OLD}-eslint';`,
    `const RULE = '${OLD}/no-non-null-assertion';`,
    `const LANGS = ['ts', '${OLD}'];`,
    `// ${OLD} is gone`,
  ];
  for (const line of lines) assert.equal(importsOldCompiler(line), false, line);
});

test('REFUSED: a manifest that lists the old compiler in dependencies, devDependencies or peerDependencies', () => {
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    assert.equal(listedIn('apps/api/package.json', { [field]: { [OLD]: '^6.0.3' } }).length, 1, field);
  }
  assert.equal(listedIn('apps/api/package.json', { devDependencies: { tsrs: '0.20.1-ts7.1.0-beta' } }).length, 0);
  assert.equal(listedIn('apps/api/package.json', { dependencies: { [`${OLD}-eslint`]: '*' } }).length, 0);
});

test('no file of the repository imports the old compiler', () => {
  const code = tracked.filter((file) => CODE.test(file));
  assert.ok(code.length > 1000, `read ${code.length} files, far fewer than the repository has`);
  const importing = code.filter((file) => importsOldCompiler(textOf(file) ?? ''));
  assert.deepEqual(importing, [], FIX);
});

test('no package.json lists the old compiler', () => {
  const manifests = tracked.filter((file) => path.basename(file) === 'package.json');
  assert.ok(manifests.length >= 10, `read ${manifests.length} manifests, fewer than the repository has`);
  const refused = manifests.flatMap((file) => listedIn(file, JSON.parse(textOf(file) ?? '{}') as Manifest));
  assert.deepEqual(refused, []);
});
