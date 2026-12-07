import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { OutcomeTag } from './OutcomeTag';
import { ON_CARD } from './stories.fixture';

/** A proposal's phase as a cut tag: applied in sage with ✓, declined a dashed outline with ✕, failed in the failure hue with !. */
const meta: Meta<typeof OutcomeTag> = {
  title: 'Look/OutcomeTag',
  component: OutcomeTag,
  render: (args) => (
    <div style={ON_CARD}>
      <OutcomeTag {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof OutcomeTag>;

/** The mark a phase's tag draws, and its word. */
const read = (canvas: HTMLElement, phase: string) => canvas.querySelector<HTMLElement>(`[data-outcome="${phase}"]`)!;

/** Applied: filled in sage, with ✓. */
export const Applied: Story = {
  args: { phase: 'applied' },
  play: async ({ canvasElement }) => {
    const tag = read(canvasElement, 'applied');
    await expect(tag.textContent).toBe('✓applied');
    await expect(tag).toHaveAttribute('data-meaning', 'sage');
  },
};

/** Declined: no ground, an outline of dashes along the whole cut, drawn outside the clip, with ✕. */
export const Declined: Story = {
  args: { phase: 'declined' },
  play: async ({ canvasElement }) => {
    const tag = read(canvasElement, 'declined');
    await expect(tag.textContent).toBe('✕declined');
    const edge = canvasElement.querySelector('[data-cut-edge="dashed"]');
    await expect(edge).not.toBeNull();
    await expect(edge!.closest('[data-cut-shape]')).toBeNull();
  },
};

/** Failed: filled in the failure hue, with !. */
export const Failed: Story = {
  args: { phase: 'failed' },
  play: async ({ canvasElement }) => {
    const tag = read(canvasElement, 'failed');
    await expect(tag.textContent).toBe('!failed');
    await expect(tag).toHaveAttribute('data-meaning', 'failure');
  },
};

/** Waiting: filled in yellow, with no mark. */
export const Waiting: Story = {
  args: { phase: 'waiting' },
  play: async ({ canvasElement }) => {
    const tag = read(canvasElement, 'waiting');
    await expect(tag.textContent).toBe('waiting');
    await expect(tag).toHaveAttribute('data-meaning', 'yours');
  },
};

/** Stale: filled in grey, with no mark. */
export const Stale: Story = {
  args: { phase: 'stale' },
  play: async ({ canvasElement }) => {
    const tag = read(canvasElement, 'stale');
    await expect(tag.textContent).toBe('stale');
    await expect(tag).toHaveAttribute('data-meaning', 'grey');
  },
};
