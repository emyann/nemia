import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CardsDone } from './CardsDone';

/** What a card node did to its cards, on the run's page: the count, then each card and what became of it. */
const meta: Meta<typeof CardsDone> = { title: 'Run/CardsDone', component: CardsDone };
export default meta;

const CARDS = [
  { card: 'cache-the-views', act: 'patch' as const },
  { card: 'a-card-with-a-name-long-enough-to-need-cutting-short-in-a-narrow-column', act: 'written' as const },
  { card: 'index-the-runs', act: 'filed' as const },
];

/** Three cards, one changed, one already in place and one skipped, in a column of the page's width. */
export const Counted: StoryObj<typeof CardsDone> = {
  args: { cards: CARDS },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('1 changed, 1 already in place, 1 skipped');
  },
};

/** The same in a narrow column (360 px): a long name is cut, its whole on hover, the act wraps below, and nothing scrolls sideways. */
export const Narrow: StoryObj<typeof CardsDone> = {
  args: { cards: CARDS },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same in a very wide window (1200 px): one line for each card. */
export const Wide: StoryObj<typeof CardsDone> = {
  args: { cards: CARDS },
  decorators: [
    (Story) => (
      <div style={{ width: 1200 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('skipped: edited since the step read it');
  },
};

/** A card its factory did not take, beside one filed: counted apart, in a narrow column (360 px), with why on hover. */
export const Refused: StoryObj<typeof CardsDone> = {
  args: {
    cards: [
      { card: 'cache-the-views', act: 'create' },
      { card: 'index-the-runs', act: 'refused', message: 'work=chore: the factory takes work=feature|fix.' },
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement, canvas }) => {
    await expect(canvasElement.textContent).toContain('1 changed, 1 refused');
    await expect(canvas.getByTitle(/work=chore/)).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
