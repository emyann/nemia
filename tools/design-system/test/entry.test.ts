/**
 * The names a door exports (`doorNames`, `src/bundle/entry.ts`), which say where the board's door and the kit's both export a name: the
 * entry then names the board's, since two `export *` of one name export neither.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { doorNames } from '../src/bundle/entry.ts';

test("a door's names are those it gives, a default's and a renamed one's included, over several lines, its types left out", () => {
  const door = [
    "export { Tag, type TagProps } from './Tag';",
    "export { default as Dialog, type DialogProps } from './Dialog';",
    'export {',
    '  Form,',
    '  FormFields as Fields,',
    '  type FormProps,',
    "} from './Form';",
    "export type { Recipes } from './recipes';",
  ].join('\n');
  assert.deepEqual(doorNames(door), ['Tag', 'Dialog', 'Form', 'Fields']);
});
