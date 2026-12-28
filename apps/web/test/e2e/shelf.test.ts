/**
 * What Storybook's sidebar shows, read off the index of its static build (`stories/built.ts`): the shared parts' and the look's stories
 * alone, by the `dev` tag `.storybook/main.ts` leaves on them and takes off every other (`shelved`, `.storybook/ladder.ts`), and every
 * other story still in the index, where the stories' run and a story's own address find it. Only a build shows that the tags reached the
 * index. `npm run e2e -- --look` runs this; it opens no browser.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { scratch } from 'test-kit/scratch';
import { WAITED } from '../waits.ts';
import { builtShown, storybookFor } from './stories/built.ts';

/** Whether the story file at `file`, as the index names it from the board's folder, is a shared part's or the look's. */
const ofTheLook = (file: string) => file.startsWith('./src/components/look/') || file.startsWith('../../packages/ui/src/parts/');

test(
  "REFUSED: a story of a shared part or of the look out of Storybook's sidebar, or any other in it; every other is still in the index",
  WAITED,
  async () => {
    const { shown, hidden } = builtShown(await storybookFor(scratch('nemia-shelf-storybook-')));
    assert.ok(shown.length > 0, "the sidebar shows the look's stories");
    assert.ok(hidden.length > 0, "the index holds the features' and the pages' stories");
    assert.deepEqual(
      shown.filter((file) => !ofTheLook(file)),
      [],
      'the sidebar shows the building blocks alone',
    );
    assert.deepEqual(hidden.filter(ofTheLook), [], 'the sidebar shows every part of the look');
  },
);
