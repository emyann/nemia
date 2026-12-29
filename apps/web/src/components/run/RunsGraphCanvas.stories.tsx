import type { Meta, StoryObj } from '@storybook/react-vite';
import { page, userEvent as real } from 'vitest/browser';
import { expect, waitFor, within } from 'storybook/test';
import { linkedRuns, nothingLinked, tallestRuns } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, framesOf, graphIn, GraphInRoom, mappedIn, resting, zoomOf } from '../../../.storybook/runsGraph';

/** The graph as its room and its zoom change: rows, cards once the zoom has the room, and the whole of it as large as it gets. */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraphCanvas',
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
    await expect(farthestEnd(graph), 'every link ends on its run').toBeLessThan(1);
  }
  await expect(graph.querySelector('[data-card="true"]'), 'the runs are cards').not.toBeNull();
};

/**
 * Zoomed in until the runs are cards, each filling its place and none cut by it, and back: at every zoom each link's ends are on the
 * edges drawn. The tallest card a run has fits its place, and a run the Tab key reaches out of the room is brought into it. The minimap
 * comes and Fit lights with no other control moved; Fit shows the whole again and keeps the focus.
 */
export const CardsNear: Story = {
  parameters: { msw: tallestRuns },
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const root = within(canvasElement);
    const buttons = () =>
      root
        .getAllByRole('button')
        .filter((one) => !graph.contains(one))
        .map((one) => Math.round(one.getBoundingClientRect().left - graph.getBoundingClientRect().left));
    const [rows, stood] = [framesOf(graph), buttons()];
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
    await expect(framesOf(graph)['csan'].height).toBeGreaterThan(rows['csan'].height * 2);
    await expect(farthestEnd(graph), 'on the cards').toBeLessThan(1);
    for (const card of graph.querySelectorAll<HTMLElement>('[data-size="md"]')) {
      await expect(card.offsetHeight, `${card.dataset['run']} fits its place`).toBeLessThanOrEqual(card.parentElement!.offsetHeight);
    }
    const tallest = graph.querySelector('[data-run$="f821"][data-size="md"]')!;
    await expect(within(tallest as HTMLElement).getByText('proofs'), 'a condition').toBeInTheDocument();
    await expect(mappedIn(graph)).toBe(true);
    const room = graph.querySelector('.react-flow')!.getBoundingClientRect();
    const seen = (link: Element) => {
      const { left, top, right, bottom } = link.getBoundingClientRect();
      return left >= room.left - 2 && top >= room.top - 2 && right <= room.right + 2 && bottom <= room.bottom + 2;
    };
    const runs = [...graph.querySelectorAll<HTMLElement>('[data-graph-run]')];
    const last = runs.filter((link) => !seen(link)).at(-1)!;
    const before = runs[runs.indexOf(last) - 1];
    before.focus({ preventScroll: true });
    await real.tab();
    await expect(last).toHaveFocus();
    await waitFor(() => expect(seen(last), 'the run the keyboard reaches is in the room').toBe(true));
    const fit = root.getByRole('button', { name: 'Fit' });
    await expect(fit).not.toHaveAttribute('aria-disabled');
    await expect(buttons(), 'no control moved').toEqual(stood);
    await userEvent.click(fit);
    await waitFor(() => expect(fit).toHaveAttribute('aria-disabled', 'true'));
    await expect(fit).toHaveFocus();
    await expect(mappedIn(graph)).toBe(false);
    await expect(farthestEnd(graph), 'on the rows again').toBeLessThan(1);
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
    await resting(graph);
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

/** The narrowest room whose foot holds the legend beside the minimap; one pixel less, and the legend stands under the graph. */
export const LegendBeside: Story = {
  args: { width: 951 },
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const legend = () => within(canvasElement).getByRole('list', { name: 'Links' }).getBoundingClientRect();
    const map = () => graph.querySelector('[data-minimap] svg')!.getBoundingClientRect();
    await expect(legend().top, 'under the graph').toBeGreaterThan(graph.querySelector('.react-flow')!.getBoundingClientRect().bottom);
    const under = zoomOf(graph);
    graph.parentElement!.style.width = '952px';
    await waitFor(() => expect(legend().bottom).toBeLessThan(graph.querySelector('.react-flow')!.getBoundingClientRect().bottom));
    await waitFor(() => expect(zoomOf(graph), 'the whole of it over the legend').not.toBe(under));
    const whole = zoomOf(graph);
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
    await expect(zoomOf(graph), 'measured once: every step is from there').toBeCloseTo(whole * 1.2 ** 6, 4);
    await waitFor(() => expect(mappedIn(graph)).toBe(true));
    await expect(legend().right, 'the two stand apart').toBeLessThan(map().left);
    await resting(graph);
  },
};
