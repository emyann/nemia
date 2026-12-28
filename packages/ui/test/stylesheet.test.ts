/**
 * The stylesheet a surface imports (`ui/styles.css`) brings the classes the kit writes. Tailwind reads no package under `node_modules`,
 * so without the sheet naming the package's source a control outside the board is drawn with no ring on focus, and nothing says so.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { scratch } from 'test-kit/scratch';

const home = path.resolve(import.meta.dirname, '..');
const tailwind = path.dirname(createRequire(import.meta.url).resolve('tailwindcss/package.json'));

/** The ring's class, which the kit's `focusRing` writes and the surface below does not. */
const RING = '.focus-visible\\:outline-solid';

/** The CSS Tailwind builds from `sheet` for a surface outside the repository that has the package installed and writes no class. */
async function built(sheet: string) {
  const surface = scratch('ui-stylesheet-');
  fs.mkdirSync(path.join(surface, 'node_modules'));
  fs.symlinkSync(home, path.join(surface, 'node_modules', 'ui'));
  fs.symlinkSync(tailwind, path.join(surface, 'node_modules', 'tailwindcss'));
  const compiler = await compile(`@import 'tailwindcss' source(none);\n${sheet}`, { base: surface, onDependency: () => {} });
  return compiler.build(new Scanner({ sources: compiler.sources }).scan());
}

test('a surface that imports the sheet has the ring the kit draws on focus, the roles and the meanings', async () => {
  const css = await built("@import 'ui/styles.css';");
  assert.ok(css.includes(RING), 'the ring');
  assert.ok(css.includes('--md-sys-color-primary:'), "the theme's roles");
  const meanings = fs.readFileSync(path.join(home, 'styles', 'meanings.css'), 'utf8');
  const [meaning = ''] = /--[\w-]+(?=:)/.exec(meanings) ?? [];
  assert.ok(meaning !== '' && css.includes(`${meaning}:`), 'a colour beside the theme');
});

test('REFUSED: the same sheet without its own source named has no ring', async () => {
  const sheet = fs.readFileSync(path.join(home, 'styles', 'styles.css'), 'utf8');
  const unnamed = sheet
    .replace(/^@source .*$/m, '')
    .replace(/@import '(\.[^']+)'/g, (_, at: string) => `@import '${path.resolve(home, 'styles', at)}'`);
  assert.notEqual(unnamed, sheet);
  const css = await built(unnamed);
  assert.ok(css.includes('--md-sys-color-primary:'), 'it is read');
  assert.ok(!css.includes(RING));
});
