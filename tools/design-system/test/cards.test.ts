/**
 * Which story files make a card (`cardsOf`, `src/cards/previews.ts`): one of the look or of the shared parts does, and one under a
 * feature's folder, a page's among them, does not, while the build still reads it for what the script exports (`boardStories`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { cardsOf } from '../src/cards/previews.ts';
import type { KitCard } from '../src/kit/cards.ts';
import { REPO } from '../src/paths.ts';
import { boardStories } from '../src/stories/stories.ts';

/** A story file of the repository, as the bundle takes it. */
const part = (file: string, group: string) => ({
  file: path.join(REPO, file),
  base: path.basename(file, '.stories.tsx'),
  title: `${group}/${path.basename(file, '.stories.tsx')}`,
  group,
  stories: ['Plain'],
  component: true,
  from: file.replace('.stories.tsx', '.tsx'),
  door: false,
});

test('a story file of the look or of the shared parts is a card, one of a feature or a page is none, and the kit keeps its own', () => {
  const kit: KitCard = { name: 'Button', group: 'Actions', guide: ['', '', ''], files: [] };
  const cards = cardsOf(
    [
      part('apps/web/src/components/look/CutFrame.stories.tsx', 'Look'),
      part('apps/web/src/components/run/RunRow.stories.tsx', 'Run'),
      part('apps/web/src/components/run/RunsPage.stories.tsx', 'Pages'),
      part('packages/ui/src/parts/Budgets.stories.tsx', 'Run'),
    ],
    [kit],
  );
  assert.deepEqual(
    cards.map(({ name, rooted }) => [name, rooted]),
    [
      ['CutFrame', true],
      ['Budgets', true],
      ['Button', false],
    ],
  );
});

test("the checkout's own story files: the look's and the shared parts' alone are cards, and the features' are still read", () => {
  const stories = boardStories();
  const cards = cardsOf(
    stories.map((story) => ({ ...story, component: true, from: null, door: false })),
    [],
  );
  const folders = new Set(cards.flatMap((card) => card.files.map(({ file }) => path.relative(REPO, path.dirname(file)))));
  assert.deepEqual([...folders].toSorted(), ['apps/web/src/components/look', 'packages/ui/src/parts']);
  assert.ok(stories.length > cards.length);
});
