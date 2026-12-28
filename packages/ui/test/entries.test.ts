/**
 * The ways into this package: each entry its `package.json` exports resolves, from outside it, to a file of its own that is there, and a
 * file no entry names is not reached by its path.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';

const home = path.resolve(import.meta.dirname, '..');

/** What `spec` resolves to for a folder outside the repository that has the package installed, by its path from the package. */
const reached = (() => {
  const surface = scratch('ui-entries-');
  fs.mkdirSync(path.join(surface, 'node_modules'));
  fs.symlinkSync(home, path.join(surface, 'node_modules', 'ui'));
  const from = createRequire(path.join(surface, 'page.js'));
  return (spec: string) => path.relative(home, from.resolve(spec));
})();

test('each entry resolves to a file of the package, and a part of the kit by its name', () => {
  assert.equal(reached('ui/ds'), 'src/ds/index.ts');
  assert.equal(reached('ui/ds/utils'), 'src/ds/utils.ts');
  assert.equal(reached('ui/ds/icons'), 'src/ds/icons.tsx');
  assert.equal(reached('ui/parts'), 'src/parts/index.ts');
  assert.equal(reached('ui/facts/money'), 'src/facts/money.ts');
  assert.equal(reached('ui/stories/play'), 'stories/play.ts');
  assert.equal(reached('ui/styles.css'), 'styles/styles.css');
  const parts = fs.readdirSync(path.join(home, 'src', 'ds', 'components')).filter((file) => file.endsWith('.tsx'));
  assert.ok(parts.includes('Button.tsx'), 'the scan reads the parts');
  for (const part of parts) assert.equal(reached(`ui/ds/components/${part.replace(/\.tsx$/, '')}`), `src/ds/components/${part}`);
});

test('REFUSED: a file of the package that no entry names', () => {
  for (const spec of [
    'ui',
    'ui/ds/recipe',
    'ui/src/ds/index.ts',
    'ui/theme/theme.css',
    'ui/ds/components/field-recipe',
    'ui/parts/Questions',
    'ui/src/parts/Questions.tsx',
  ])
    assert.throws(() => reached(spec), spec);
});
