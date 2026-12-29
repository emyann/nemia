import type { Meta, StoryObj } from '@storybook/react-vite';
import { page } from 'vitest/browser';
import { expect, waitFor, within } from 'storybook/test';
import { linkedRuns, nothingLinked } from '../../../.storybook/fixtures/runsGraph';
import { farthestEnd, framesOf, graphIn, GraphInRoom, mappedIn, zoomOf } from '../../../.storybook/runsGraph';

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
  }
  await expect(graph.querySelector('[data-card="true"]'), 'the runs are cards').not.toBeNull();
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
    await expect(mappedIn(graph)).toBe(true);
    const fit = root.getByRole('button', { name: 'Fit' });
    await expect(fit).not.toHaveAttribute('aria-disabled');
    await expect(buttons(), 'no control moved').toEqual(stood);
    await userEvent.click(fit);
    await waitFor(() => expect(fit).toHaveAttribute('aria-disabled', 'true'));
    await expect(fit).toHaveFocus();
    await expect(mappedIn(graph)).toBe(false);
    await expect(farthestEnd(graph), 'on the rows again').toBeLessThan(1);
    await toCards(graph, canvasElement, (el) => userEvent.click(el));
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
