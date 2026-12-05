/**
 * The board writes no focus ring by hand: a box that takes the focus takes the kit's `focusRing()`. Every board source file is read,
 * except shadcn's own components and the vendored kit.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(import.meta.dirname, '..', 'src');

/** A focus ring written by hand: a ring or an outline class behind a focus state, with variants between (`focus-visible:after:ring-2`). */
const handRings = (text: string) =>
  text.match(/(?<![\w-])(?:data-)?focus(?:-visible|-within)?:(?:[\w-]+:)*(?:ring|outline)-(?!none\b)[\w-]+/g) ?? [];

/** The files whose hand ring is the point: a story's fixture that a part takes off. */
const KEPT = ['components/look/CutTag.stories.tsx'];

/** The parts that take the focus as a box, each ringed by the kit. */
const RINGED = [
  'components/look/StatTile.tsx',
  'components/look/Pager.tsx',
  'components/look/TextLink.tsx',
  'components/step/CheckOutput.tsx',
  'components/run/WaitingBar.tsx',
  'components/step/StepHire.tsx',
  'components/step/StepRows.tsx',
  'components/workflow/WorkflowsPage.tsx',
  'components/step/StepNode.tsx',
  'components/agent/AgentCard.tsx',
];

/** Each `.ts` and `.tsx` file of the board's source, from `src`, but shadcn's components and the kit's. */
const sources = fs
  .readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => path.relative(SRC, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter((rel) => !rel.startsWith('components/ui/'));

test("REFUSED: a focus ring written by hand in the board: a box that takes the focus takes the kit's ring", () => {
  for (const file of sources.filter((f) => !KEPT.includes(f)))
    assert.deepEqual(handRings(fs.readFileSync(path.join(SRC, file), 'utf8')), [], `${file} writes a ring of its own: use focusRing()`);
  for (const file of KEPT)
    assert.notDeepEqual(
      handRings(fs.readFileSync(path.join(SRC, file), 'utf8')),
      [],
      `${file} no longer holds a hand ring: take it off KEPT`,
    );
  for (const file of RINGED)
    assert.match(fs.readFileSync(path.join(SRC, file), 'utf8'), /\bfocusRing\(/, `${file} takes the focus, and rings as the kit does`);
  assert.deepEqual(handRings('className="outline-none focus-visible:ring-2 focus-visible:ring-ring data-focus-visible:ring-offset-2"'), [
    'focus-visible:ring-2',
    'focus-visible:ring-ring',
    'data-focus-visible:ring-offset-2',
  ]);
  assert.deepEqual(handRings('after:absolute focus-visible:after:ring-2 focus:outline-2'), [
    'focus-visible:after:ring-2',
    'focus:outline-2',
  ]);
  assert.deepEqual(handRings('focus-visible:outline-none'), []);
  assert.deepEqual(
    handRings(
      "cn('x', 'in-focus-visible:outline-solid group-data-focus-visible/cut:block has-[[data-card-link]:focus-visible]:outline-solid', focusRing())",
    ),
    [],
  );
});
