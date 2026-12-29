import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { unreadRuns, withParts } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, framesOf, graphIn, GraphInRoom } from '../../../.storybook/runsGraph';

/** What stands in a place besides a run that was read: the parts a run has still to start, and a run that could not be read. */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraphPlace',
  component: GraphInRoom,
  tags: ['network'],
  args: { width: 1152, height: 520 },
  parameters: { msw: withParts },
};
export default meta;

type Story = StoryObj<typeof GraphInRoom>;

/** A run with nine parts still to start: one dashed box under it with their number, which nothing presses. */
export const WithParts: Story = {
  args: { height: 640 },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByText('9 parts to come')).toBeVisible();
    await expect(within(canvasElement).getByText('To come', { selector: '[data-figure] *' }).closest('li')).toHaveTextContent('9');
    await expect(graph.querySelector('[data-shape$="/to-come"] a')).toBeNull();
    await expect(farthestEnd(graph)).toBeLessThan(1);
  },
};

/** A run it needs that cannot be read is a row that says why; one that is gone is not drawn. */
export const Unreadable: Story = {
  parameters: { msw: unreadRuns },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByRole('link', { name: /^4ewu: could not be read, / })).toBeInTheDocument();
    await expect(Object.keys(framesOf(graph)).sort()).toEqual(['4ewu', 'csan', 'yobs']);
    const figures = [...canvasElement.querySelectorAll('[data-figure]')].map((one) => [one.getAttribute('data-figure'), one.textContent]);
    await expect(figures, 'it is counted as nothing').toEqual([
      ['yours', expect.stringMatching(/^1/)],
      ['waits', expect.stringMatching(/^1/)],
    ]);
    await expect(graph.querySelector('[data-link*="4ewu>"]')).toHaveAttribute('data-says', 'unknown');
  },
};
