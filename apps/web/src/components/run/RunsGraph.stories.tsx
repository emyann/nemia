import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import { linkedRuns, nothingLinked } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, graphIn, GraphInRoom, mappedIn, reachedIn, resting, zoomOf } from '../../../.storybook/runsGraph';

/**
 * The runs in flight as a graph, over a made-up library's runs answered by MSW, in a room of a known size: a run a row, its card once the
 * zoom has the room, the runs they need, their links and the tools.
 */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraph',
  component: GraphInRoom,
  tags: ['network'],
  args: { width: 1152, height: 520 },
  parameters: { msw: linkedRuns },
};
export default meta;

type Story = StoryObj<typeof GraphInRoom>;

/**
 * The whole graph shown, each run a row. A plain wheel leaves the zoom alone and says how to zoom; Fit is dim and no minimap is drawn;
 * each run is one button and nothing else in the graph takes the focus or carries a tooltip.
 */
export const AtRest: Story = {
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    const root = within(canvasElement);
    const was = zoomOf(graph);
    await fireEvent.wheel(graph.querySelector('[data-graph-run]')!, { deltaY: 240 });
    await expect(graph.querySelector('[data-zoom-hint]')).toHaveAttribute('data-shown', 'true');
    await expect(zoomOf(graph), 'a plain wheel leaves the zoom alone').toBe(was);
    await expect(root.getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-disabled', 'true');
    await expect(mappedIn(graph)).toBe(false);
    await expect(reachedIn(graph).map((one) => one.getAttribute('data-graph-run')!.slice(-4))).toEqual([
      '3n28',
      'vce8',
      'csan',
      '4ewu',
      'hui5',
      'yobs',
      'gc6p',
      'f821',
      'kuru',
    ]);
    await expect(root.getByRole('button', { name: /^csan: .*, write, .*3 behind it$/ })).toHaveAttribute('aria-pressed', 'false');
    await expect([...graph.querySelectorAll('[title], title')].filter((one) => !one.closest('[inert]'))).toEqual([]);
    await expect(farthestEnd(graph), 'every link ends on its run').toBeLessThan(1);
    await waitFor(() => expect(graph.querySelector('[data-zoom-hint]')).toHaveAttribute('data-shown', 'false'), { timeout: 3000 });
    await resting(graph);
  },
};

/** Runs that name no other, in one column. */
export const NothingLinked: Story = {
  parameters: { msw: nothingLinked },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByText('3 not linked')).toBeVisible();
    await expect(graph.querySelectorAll('[data-link]')).toHaveLength(0);
  },
};

/** A column of 360 pixels: the counts over the zoom, the legend and the minimap under the graph, over no run; nothing past its sides. */
export const Narrow: Story = {
  args: { width: 360, height: 720 },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    const room = graph.parentElement!;
    await expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
    const legend = within(canvasElement).getByRole('list', { name: 'Links' }).getBoundingClientRect();
    const map = graph.querySelector('[data-minimap] svg')!.getBoundingClientRect();
    const foot = graph.querySelector('.react-flow')!.getBoundingClientRect().bottom;
    await expect(legend.top).toBeGreaterThan(foot);
    await expect(map.top, 'the minimap covers no run').toBeGreaterThan(foot);
    await expect(map.left, 'nor the legend').toBeGreaterThan(legend.right);
  },
};
