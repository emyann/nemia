import type { Meta, StoryObj } from '@storybook/react-vite';
import { page, userEvent as real } from 'vitest/browser';
import { expect, waitFor, within } from 'storybook/test';
import { takenForGood } from 'ui/stories/play';
import { crowdedRuns, linkedRuns, partsUnread, tallestRuns, withParts } from '../../../.storybook/fixtures/runsGraph';
import {
  farthestEnd,
  framesOf,
  graphIn,
  GraphInRoom,
  groundIn,
  litIn,
  pickedIn,
  resting,
  runIn,
  textIn,
  viewIn,
  wholeIn,
} from '../../../.storybook/runsGraph';
import { scaled } from '../../../.storybook/scales';

/** What a press lights on the graph and opens on it: a run picked with its one action, a count, and the parts to come. */
const meta: Meta<typeof GraphInRoom> = {
  title: 'Run/RunsGraphLight',
  component: GraphInRoom,
  tags: ['network'],
  args: { width: 1152, height: 640 },
  parameters: { msw: withParts },
};
export default meta;

type Story = StoryObj<typeof GraphInRoom>;

/** The action under the picked run. */
const actionIn = (graph: HTMLElement) => graph.querySelector<HTMLElement>('[data-graph-action]')!;

/**
 * A run picked: its card opens where it stands, its chain stays lit, the rest dims, and its one action stands under it. Each link ends on
 * the shapes drawn from the frame the card opens in to the one it closes in; a second press and a press on the ground let it go, and
 * leave the view.
 */
export const RunPicked: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const row = framesOf(graph)['csan'].height;
    await userEvent.click(runIn(graph, 'csan'));
    await expect(farthestEnd(graph), 'as the card opens').toBeLessThan(1);
    await expect(pickedIn(graph)).toBe('csan');
    await expect(litIn(graph)).toEqual(['3n28', 'come', 'csan', 'f821', 'kuru', 'yobs']);
    await expect(litIn(graph, true)).toEqual(['4ewu', 'gc6p', 'hui5', 'vce8']);
    await resting(graph);
    await expect(framesOf(graph)['csan'].height, 'it is its card').toBeGreaterThan(row * 2);
    await expect(farthestEnd(graph), 'once the view is still').toBeLessThan(1);
    const view = viewIn(graph);
    await userEvent.click(runIn(graph, 'csan'));
    await expect(farthestEnd(graph), 'as it closes').toBeLessThan(1);
    await expect(pickedIn(graph)).toBeNull();
    await expect(actionIn(graph)).toBeNull();
    await resting(graph);
    await expect(viewIn(graph), 'letting go moves nothing').toBe(view);
    await userEvent.click(runIn(graph, 'gc6p'));
    await expect(within(actionIn(graph)).getByRole('link', { name: 'Open the run' })).toHaveAttribute(
      'href',
      '/runs/maps-the-new-legend-gc6p',
    );
    await userEvent.click(groundIn(graph));
    await expect(pickedIn(graph), 'the ground lets go').toBeNull();
    await userEvent.click(runIn(graph, 'csan'));
    await resting(graph);
    await expect(pickedIn(graph), 'and it is picked again').toBe('csan');
  },
};

/**
 * A count lit: a press frames every run of it as rows and dims the rest, and five presses end on the view of one with the runs as large. No
 * control moves. A count of one picks its run, and Fit puts any light out.
 */
export const CountLit: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const root = within(canvasElement);
    const count = (name: RegExp) => root.getByRole('button', { name });
    const controls = () => [...canvasElement.querySelectorAll('[data-graph-tools] button')].map((one) => one.getBoundingClientRect().x);
    const stood = controls();
    await userEvent.click(count(/At work/));
    await resting(graph);
    await expect(count(/At work/)).toHaveAttribute('aria-pressed', 'true');
    await expect(litIn(graph)).toEqual(['f821', 'hui5', 'vce8']);
    await expect(['f821', 'hui5', 'vce8'].every((id) => wholeIn(graph, runIn(graph, id)))).toBe(true);
    const chroma = [...graph.querySelectorAll('[data-graph-dim="true"] [data-slot="tag"]')].map((tag) => {
      const paint = document.createElement('canvas').getContext('2d')!;
      paint.fillStyle = getComputedStyle(tag).backgroundColor;
      paint.fillRect(0, 0, 1, 1);
      const [red, green, blue] = paint.getImageData(0, 0, 1, 1).data;
      return Math.max(red, green, blue) - Math.min(red, green, blue);
    });
    await expect(chroma.length).toBeGreaterThan(0);
    await expect(Math.max(...chroma), 'no tag that is dim keeps a colour').toBeLessThan(24);
    const [view, height] = [viewIn(graph), framesOf(graph)['f821'].height];
    for (let presses = 1; presses < 5; presses += 1) await userEvent.click(count(/At work/));
    await resting(graph);
    await expect(viewIn(graph), 'five presses end where one does').toBe(view);
    await expect(framesOf(graph)['f821'].height).toBeCloseTo(height, 1);
    await userEvent.click(count(/On you/));
    await expect(pickedIn(graph), 'a count of one picks its run').toBe('csan');
    await expect(count(/On you/)).toHaveAttribute('aria-pressed', 'true');
    const fit = root.getByRole('button', { name: 'Fit' });
    await userEvent.click(fit);
    await waitFor(() => expect(fit).toHaveAttribute('aria-disabled', 'true'));
    await expect(litIn(graph, true), 'Fit puts it out').toEqual([]);
    await userEvent.click(count(/At work/));
    await expect(controls(), 'no control moved').toEqual(stood);
    await resting(graph);
  },
};

/** The gate of a run that waits on the person, opened over the graph: Escape closes it alone, the run still picked and the view kept. */
export const GateOpen: Story = {
  tags: ['overlay'],
  decorators: [scaled],
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    await userEvent.click(runIn(graph, 'csan'));
    await resting(graph);
    const view = viewIn(graph);
    const open = async (byKey = false) => {
      const action = within(actionIn(graph)).getByRole('button', { name: 'Approve write' });
      if (byKey) {
        action.focus();
        await userEvent.keyboard('{Enter}');
      } else await userEvent.click(action);
      const dialog = await waitFor(() => within(document.body).getByRole('dialog', { name: 'Approve write' }));
      await waitFor(() => expect(dialog.querySelector('[data-gate-place="sheet"]')).not.toBeNull());
      return dialog;
    };
    await open(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
    await expect(pickedIn(graph), 'the run is still picked').toBe('csan');
    await expect(viewIn(graph)).toBe(view);
    const dialog = await open();
    await takenForGood(dialog);
    await resting(graph);
  },
};

/** The parts to come opened into nine titles in their order, each with those it comes after; every link ends on its box all the way. */
export const PartsOpened: Story = {
  args: { height: 900 },
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    const fold = within(graph).getByRole('button', { name: /9 parts to come of f821/ });
    const all = within(canvasElement).getByRole('button', { name: /To come/ });
    const closed = framesOf(graph)['come'].height;
    const travels = async () => {
      for (let frames = 0; frames < 12; frames += 1) {
        await new Promise(requestAnimationFrame);
        await expect(farthestEnd(graph), 'on its box as it travels').toBeLessThan(1);
      }
      await resting(graph);
      await expect(farthestEnd(graph)).toBeLessThan(1);
    };
    await userEvent.click(fold);
    await travels();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(all).toHaveAttribute('aria-expanded', 'true');
    const lines = graph.querySelectorAll('[data-part]');
    await expect(lines).toHaveLength(9);
    await expect(lines[0]).toHaveTextContent(/^1guides: The harbour town/);
    await expect(lines[4]).toHaveTextContent(/after 1, 2$/);
    await userEvent.click(all);
    await travels();
    await expect(framesOf(graph)['come'].height).toBeCloseTo(closed, 0);
    await expect(graph.querySelectorAll('[data-part]')).toHaveLength(0);
    const working = within(canvasElement).getByRole('button', { name: /At work/ });
    await userEvent.click(all);
    await userEvent.click(working);
    await resting(graph);
    const view = viewIn(graph);
    await userEvent.click(working);
    await userEvent.click(working);
    await resting(graph);
    await expect(viewIn(graph), 'a count pressed as a list opens frames where its runs end').toBe(view);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Fit' }));
    await userEvent.click(all);
    await travels();
    await userEvent.click(all);
    await travels();
  },
};

/** The parts to come opened where their titles cannot be read: the box says why, in their place. */
export const PartsUnread: Story = {
  args: { height: 900 },
  parameters: { msw: partsUnread },
  play: async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    await userEvent.click(within(graph).getByRole('button', { name: /9 parts to come of f821/ }));
    await waitFor(() => expect(graph.querySelector('[data-parts-trouble]')).toHaveTextContent('its tries could not be read'));
    await resting(graph);
  },
};

/** By the keyboard alone: Enter picks the run Tab reached, the next stop is its action, and Escape lets go and gives the run the focus. */
export const ByKeyboard: Story = {
  parameters: { msw: linkedRuns },
  play: async ({ canvasElement }) => {
    const graph = await graphIn(canvasElement);
    within(canvasElement).getByRole('button', { name: 'Zoom in' }).focus();
    await real.tab();
    await real.tab();
    await expect(runIn(graph, '3n28')).toHaveFocus();
    await real.keyboard('{Enter}');
    await expect(pickedIn(graph)).toBe('3n28');
    await real.tab();
    await expect(within(actionIn(graph)).getByRole('link', { name: 'Open the run' })).toHaveFocus();
    await real.keyboard('{Escape}');
    await expect(pickedIn(graph)).toBeNull();
    await expect(runIn(graph, '3n28')).toHaveFocus();
    await real.keyboard('{Enter}');
    await resting(graph);
  },
};

/**
 * Picks a run, and checks its card and its action are whole in the room, its title is read, the words of its wait are whole on a line that
 * holds all it says, its steps do not scroll, and the card fits its place. A condition's name is cut by its own line's rule.
 */
const pickedWhole = (id: string) =>
  (async ({ canvasElement, userEvent }) => {
    const graph = await graphIn(canvasElement);
    await userEvent.click(runIn(graph, id));
    await resting(graph);
    await expect(wholeIn(graph, runIn(graph, id)), 'its card').toBe(true);
    await expect(wholeIn(graph, actionIn(graph).querySelector('a, button')!), 'its action').toBe(true);
    const card = graph.querySelector<HTMLElement>(`[data-run$="${id}"][data-size="md"]`)!;
    await expect(textIn(card.querySelector('[data-run-says~="title"] a > *')!), 'its title, in pixels').toBeGreaterThanOrEqual(12);
    const words = card.querySelector('[data-now-words]')?.parentElement;
    for (const one of words ? [words, words.parentElement!] : [])
      await expect(one.scrollWidth, 'the words of its wait, and their line').toBeLessThanOrEqual(one.clientWidth);
    await expect(card.offsetHeight, 'it fits its place').toBeLessThanOrEqual(card.parentElement!.offsetHeight);
    await expect(card.querySelector('[data-scrolls]'), 'its steps are whole').toBeNull();
    await expect(farthestEnd(graph)).toBeLessThan(1);
    const room = graph.parentElement!;
    await expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
  }) satisfies Story['play'];

/**
 * A run picked in a column of 360 pixels: its card is as wide as the room and drawn at its own size, its step named beside its words. Let
 * go by the keyboard, the view stays.
 */
export const PickedNarrow: Story = {
  args: { width: 360, height: 720 },
  play: async (context) => {
    const { canvasElement, userEvent } = context;
    const graph = await graphIn(canvasElement);
    await userEvent.click(runIn(graph, 'csan'));
    await resting(graph);
    const view = viewIn(graph);
    await real.tab();
    await expect(within(actionIn(graph)).getByRole('button')).toHaveFocus();
    await real.keyboard('{Escape}');
    await expect(runIn(graph, 'csan')).toHaveFocus();
    await resting(graph);
    await expect(viewIn(graph), 'letting go moves nothing').toBe(view);
    runIn(graph, 'csan').blur();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Fit' }));
    await resting(graph);
    await pickedWhole('csan')(context);
  },
};

/** The tallest card a run has, picked in the same column: a title on two lines, a condition it waits on, and steps on two lanes. */
export const TallestNarrow: Story = {
  args: { width: 360, height: 720 },
  parameters: { msw: tallestRuns },
  play: pickedWhole('f821'),
};

/** A run past its budget at a step with a long name, picked in the same column: what its line does not hold goes to the next, uncut. */
export const CrowdedNarrow: Story = {
  args: { width: 360, height: 720 },
  parameters: { msw: crowdedRuns },
  play: pickedWhole('csan'),
};

/** A run picked in a room 2200 pixels wide. */
export const PickedWide: Story = {
  args: { width: 2200, height: 1100 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2300, 1160);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: pickedWhole('csan'),
};
