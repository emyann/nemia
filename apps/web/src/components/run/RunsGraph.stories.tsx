import type { Meta, StoryObj } from '@storybook/react-vite';
import { page } from 'vitest/browser';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import { failedRuns, linkedRuns, nothingLinked, unreadRuns, withParts } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, framesOf, graphIn, GraphInRoom, reachedIn, zoomOf } from '../../../.storybook/runsGraph';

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

/** Presses Zoom in until the runs are cards. */
const toCards = async (graph: HTMLElement, canvas: HTMLElement, press: (el: Element) => Promise<void>) => {
  const zoomIn = within(canvas).getByRole('button', { name: 'Zoom in' });
  for (let presses = 0; presses < 9 && graph.querySelector('[data-card="true"]') === null; presses += 1) {
    const was = zoomOf(graph);
    await press(zoomIn);
    await waitFor(() => expect(zoomOf(graph)).toBeGreaterThan(was * 1.15));
  }
  await expect(graph.querySelector('[data-card="true"]'), 'the runs are cards').not.toBeNull();
};

/** Whether the minimap is seen. */
const mapped = (graph: HTMLElement) => graph.querySelector('[data-minimap]')!.getAttribute('data-shown') === 'true';

/**
 * The whole graph shown, each run a row. A plain wheel leaves the zoom alone and says how to zoom; Fit is dim and no minimap is drawn;
 * each run is one link and nothing else in the graph takes the focus or carries a tooltip.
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
    await expect(mapped(graph)).toBe(false);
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
    await expect(root.getByRole('link', { name: /^csan: .*, write, .*3 behind it$/ })).toHaveAttribute(
      'href',
      '/runs/guides-the-coast-trails-csan',
    );
    await expect([...graph.querySelectorAll('[title], title')].filter((one) => !one.closest('[inert]'))).toEqual([]);
    await expect(farthestEnd(graph), 'every link ends on its run').toBeLessThan(1);
    await waitFor(() => expect(graph.querySelector('[data-zoom-hint]')).toHaveAttribute('data-shown', 'false'), { timeout: 3000 });
  },
};

/**
 * Zoomed in until the runs are cards, each filling its place and none cut by it, and back: at every zoom each link's ends are on the
 * edges drawn. The minimap comes and Fit lights with no other control moved; Fit shows the whole again and keeps the focus.
 */
export const CardsNear: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const root = within(canvasElement);
    const buttons = () =>
      root.getAllByRole('button').map((one) => Math.round(one.getBoundingClientRect().left - graph.getBoundingClientRect().left));
    const [rows, stood] = [framesOf(graph), buttons()];
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
    await expect(framesOf(graph)['csan'].height).toBeGreaterThan(rows['csan'].height * 2);
    await expect(farthestEnd(graph), 'on the cards').toBeLessThan(1);
    for (const card of graph.querySelectorAll<HTMLElement>('[data-size="md"]')) {
      const [over, foot] = [...card.children].slice(-2).map((line) => line.getBoundingClientRect());
      await expect(foot.top, `${card.dataset['run']} fits its place`).toBeGreaterThanOrEqual(over.bottom);
      await expect(foot.bottom).toBeLessThanOrEqual(card.getBoundingClientRect().bottom);
    }
    await expect(mapped(graph)).toBe(true);
    const fit = root.getByRole('button', { name: 'Fit' });
    await expect(fit).not.toHaveAttribute('aria-disabled');
    await expect(buttons(), 'no control moved').toEqual(stood);
    await userEvent.click(fit);
    await waitFor(() => expect(fit).toHaveAttribute('aria-disabled', 'true'));
    await expect(fit).toHaveFocus();
    await expect(mapped(graph)).toBe(false);
    await expect(farthestEnd(graph), 'on the rows again').toBeLessThan(1);
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
  },
};

/** A run with nine parts still to start: one dashed box under it with their number, which nothing presses. */
export const WithParts: Story = {
  args: { height: 640 },
  parameters: { msw: withParts },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByText('9 parts to come')).toBeVisible();
    await expect(within(canvasElement).getByText('to come', { selector: '[data-figure] *' }).closest('li')).toHaveTextContent('9');
    await expect(graph.querySelector('[data-shape$="/to-come"] a')).toBeNull();
    await expect(farthestEnd(graph)).toBeLessThan(1);
  },
};

/** A finished run that failed, whose link is red, and an open one whose check failed, which waits on a person as its row says. */
export const FailedRun: Story = {
  parameters: { msw: failedRuns },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    const says = [...graph.querySelectorAll('[data-link]')].map((link) => [
      link.getAttribute('data-link')!.split('>')[0].slice(-4),
      link.getAttribute('data-says'),
    ]);
    await expect(Object.fromEntries(says)).toEqual({ '3n28': 'done', csan: 'yours', yobs: 'yours', gc6p: 'failed' });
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

/** A run it needs that cannot be read is a row that says why; one that is gone is not drawn. */
export const Unreadable: Story = {
  parameters: { msw: unreadRuns },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(within(graph).getByRole('link', { name: /^4ewu: could not be read, / })).toBeInTheDocument();
    await expect(Object.keys(framesOf(graph)).sort()).toEqual(['4ewu', 'csan', 'yobs']);
  },
};

/** A column of 360 pixels: the counts over the zoom, the legend under the graph, nothing past its sides. */
export const Narrow: Story = {
  args: { width: 360, height: 720 },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    const room = graph.parentElement!;
    await expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
    const legend = within(canvasElement).getByRole('list', { name: 'Links' }).getBoundingClientRect();
    await expect(legend.top).toBeGreaterThan(graph.querySelector('.react-flow')!.getBoundingClientRect().bottom);
  },
};

/** A room 2200 pixels wide, in a window that holds it: the whole graph as large as it gets, 125%, in the middle. */
export const VeryWide: Story = {
  args: { width: 2200, height: 1500 },
  parameters: { msw: nothingLinked },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2300, 1560);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(zoomOf(graph)).toBe(1.25);
    const frames = Object.values(framesOf(graph));
    const room = graph.querySelector('.react-flow')!.getBoundingClientRect();
    const [left, right] = [Math.min(...frames.map((one) => one.left)), Math.max(...frames.map((one) => one.right))];
    await expect(Math.abs(left - room.left - (room.right - right)), 'in the middle').toBeLessThan(2);
  },
};

/** A taller room, where the whole graph is drawn larger. */
export const Taller: Story = {
  args: { height: 760 },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    await expect(farthestEnd(graph)).toBeLessThan(1);
  },
};
