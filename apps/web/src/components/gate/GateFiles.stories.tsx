import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { fits, gateIn, Placed, QUESTIONS_ASKS, type GateArgs } from '../../../.storybook/gate';
import { compared, holds } from '../../../.storybook/filesFrame';
import { gateHandlers, handing, viewedCloseout } from '../../../.storybook/fixtures/gate';
import { CHANGES, HANDED_BY } from '../../../.storybook/fixtures/handed';
import { barValue } from '@/lib/bar';

/** A gate whose step handed on files: seen before anything is answered. Nothing moves but what the frame moves. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateFiles',
  tags: ['network'],
  parameters: { msw: gateHandlers(), at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  args: { ...QUESTIONS_ASKS, closeout: handing(CHANGES), place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** The gate's sections, in the order they are drawn. */
const sectionsOf = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-gate-section]')].map((section) => section.getAttribute('data-gate-section'));

/** Four changes in one frame, right after the head and before the questions. */
export const Pairs: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(sectionsOf(canvasElement)).toEqual(['files', 'decide', 'hands-on', 'budgets', 'word']);
    await expect(gateIn(canvasElement).getByRole('link', { name: 'Open wide' })).not.toHaveAttribute('target');
  },
};

export const PairsNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await fits(canvasElement);
    await holds(canvasElement.querySelector<HTMLElement>('[data-gate]')!);
  },
};

/** In her chat, on a page that is not the run's: the frame opens wide on the run's own page, in a new tab, so the answer is kept. */
export const InTheChat: Story = {
  args: { place: 'chat', width: 440 },
  parameters: { at: '/' },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await fits(canvasElement);
    const open = within(canvasElement).getByRole('link', { name: 'Open wide' });
    await expect(open).toHaveAttribute('href', '/runs/r-1?view=design%2Fpage-at-rest-after.png');
    await expect(open).toHaveAttribute('target', '_blank');
  },
};

/** A step whose author wrote a view for its gate: the view shows what it places, and no file beside it. */
export const PlacedByAView: Story = {
  args: { closeout: { ...viewedCloseout(), artifacts: CHANGES } },
  play: async ({ canvasElement }) => {
    await expect(sectionsOf(canvasElement)).toEqual(['decide', 'hands-on', 'budgets', 'word']);
  },
};
