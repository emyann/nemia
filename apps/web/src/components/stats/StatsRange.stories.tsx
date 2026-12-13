import { useRouterState } from '@tanstack/react-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { statsSearch } from '@/lib/routeLoads';
import { RangeButtons } from './StatsRange';

/** The buttons over the range the story's address holds. */
function Routed({ width }: { width: number }) {
  const { range } = statsSearch(useRouterState({ select: (state) => state.location.search }));
  return (
    <div style={{ width }}>
      <RangeButtons range={range ?? 7} />
    </div>
  );
}

/**
 * The Week / 2 weeks / Month buttons the Stats page and an agent's and a skill's page share: a press writes `range` in the address (left
 * out for a week) and keeps every other key of it.
 */
const meta: Meta<typeof Routed> = {
  title: 'Pages/StatsRange',
  component: Routed,
  args: { width: 360 },
  parameters: { at: '/factories/acme/stats?tab=agents&row=interviewer' },
};
export default meta;

type Story = StoryObj<typeof Routed>;

/** The address the story's router stands on. */
const at = (canvas: HTMLElement) => canvas.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at') ?? '';

/** A press on Month writes `range=30` beside the tab and the row; a press on Week leaves it out again. */
export const Pressed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('radio', { name: 'Month' }));
    await waitFor(() => expect(at(canvasElement)).toContain('range=30'));
    await expect(at(canvasElement)).toContain('row=interviewer');
    await userEvent.click(canvas.getByRole('radio', { name: 'Week' }));
    await waitFor(() => expect(at(canvasElement)).not.toContain('range='));
    await expect(at(canvasElement)).toContain('tab=agents');
  },
};
