import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { RungScale } from 'ui/facts/rank';
import { RankTag } from './RankTag';
import { ON_CARD } from 'ui/stories/grounds';
import { ROW } from './stories.fixture';

/** A scale drawn whole: each level's word, the highest first. */
type Scale = { words: readonly string[] };

/** A ranked value as a tag, by fill and tone and never by a hue: more ink is more of what the scale names. Nothing in it moves. */
const meta: Meta<Scale> = {
  title: 'Look/RankTag',
  render: ({ words }) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'inline-flex' }}>
      {words.map((word, i) => (
        <RankTag key={word} level={words.length - i} of={words.length as RungScale}>
          {word}
        </RankTag>
      ))}
    </div>
  ),
};
export default meta;

/** Each tag's rung, its edge (null for none), whether it has a ground, and what is read. */
const drawn = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll<HTMLElement>('[data-rung]')].map((tag) => [
    tag.dataset.rung,
    tag.closest('[data-cut-tag]')?.querySelector('[data-cut-edge]')?.getAttribute('data-cut-edge') ?? null,
    /[1-9]/.test(getComputedStyle(tag).backgroundColor),
    tag.textContent,
  ]);

/** Four levels: every rung, from filled to dashed. */
export const OfFour: StoryObj<Scale> = {
  args: { words: ['Most', 'More', 'Some', 'Least'] },
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement)).toEqual([
      ['filled', null, true, 'Most, 4 of 4'],
      ['tonal', null, true, 'More, 3 of 4'],
      ['outlined', 'solid', false, 'Some, 2 of 4'],
      ['dashed', 'dashed', false, 'Least, 1 of 4'],
    ]);
    const [filled, tonal, outlined] = [...canvasElement.querySelectorAll('[data-rung]')].map((tag) => getComputedStyle(tag));
    await expect(filled.backgroundColor, 'two rungs never share a ground').not.toBe(tonal.backgroundColor);
    await expect(filled.backgroundColor, "the filled rung is the look's ink, as the outlined rung's word is").toBe(outlined.color);
  },
};

/** Three levels: the outlined rung is skipped, so the lowest is always dashed. */
export const OfThree: StoryObj<Scale> = {
  args: { words: ['Most', 'More', 'Least'] },
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement)).toEqual([
      ['filled', null, true, 'Most, 3 of 3'],
      ['tonal', null, true, 'More, 2 of 3'],
      ['dashed', 'dashed', false, 'Least, 1 of 3'],
    ]);
  },
};

/** Two levels: the two ends of the ladder. */
export const OfTwo: StoryObj<Scale> = {
  args: { words: ['Most', 'Least'] },
  play: async ({ canvasElement }) => {
    await expect(drawn(canvasElement)).toEqual([
      ['filled', null, true, 'Most, 2 of 2'],
      ['dashed', 'dashed', false, 'Least, 1 of 2'],
    ]);
  },
};
