import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { LIBRARY, linkedRuns } from '../../../.storybook/fixtures/runsGraph';
import { framesOf, graphIn, pickedIn, resting, runIn, zoomOf } from '../../../.storybook/runsGraph';
import { loaded, RunsAtPlace } from '../../../.storybook/runsPage';
import { readRunsView } from '@/lib/runsView';
import { RunsPage } from './RunsPage';

/** A factory's runs page read as a graph, the choice kept for that factory in this browser. */
const meta: Meta<typeof RunsPage> = {
  title: 'Pages/RunsGraph',
  component: RunsPage,
  tags: ['network'],
  args: { at: { factory: LIBRARY }, onMove: fn() },
  parameters: { msw: linkedRuns, layout: 'fullscreen' },
  beforeEach: () => {
    localStorage.setItem(`nemia:runs-view:${LIBRARY}`, 'graph');
    return () => localStorage.clear();
  },
  render: (args) => (
    <main className="@container/page flex h-[1000px] flex-col overflow-y-auto">
      <RunsAtPlace {...args} />
    </main>
  ),
};
export default meta;

type Story = StoryObj<typeof RunsPage>;

/** The page's place while one label is picked. */
const OF_A_LABEL = { factory: LIBRARY, l: 'initiative=the-summer-guides' };

/** The switch's choice named `name`. */
const choice = (canvas: HTMLElement, name: string) => within(canvas).getByRole('radio', { name });

/**
 * The graph under the tabs, filling the page. A label's going moves neither the tabs, the switch nor the tools. The list
 * is one press away and is what the browser then keeps; the switch goes with the Finished tab, and the
 * graph is back with In flight once it is picked again.
 */
export const AtRest: Story = {
  args: { at: OF_A_LABEL },
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    await graphIn(canvasElement);
    const stands = () =>
      [...page.querySelectorAll('[role="tab"], [role="radio"], [data-graph-tools]')].map((one) => {
        const { x, y } = one.getBoundingClientRect();
        return [x, y];
      });
    const stood = stands();
    await userEvent.click(within(page).getByRole('button', { name: 'Clear the label filter' }));
    await waitFor(() => expect(page.querySelector('[data-labelled]')).toBeNull());
    await graphIn(canvasElement);
    await expect(stands(), 'no control moved').toEqual(stood);
    await userEvent.click(choice(canvasElement, 'List'));
    await waitFor(() => expect(page.querySelector('[data-runs-graph]')).toBeNull());
    await expect(within(page).getByLabelText('Runs in flight')).toBeVisible();
    await expect(readRunsView(LIBRARY)).toBe('list');
    await userEvent.click(choice(canvasElement, 'Graph'));
    await graphIn(canvasElement);
    await expect(readRunsView(LIBRARY)).toBe('graph');
    await expect(readRunsView('another')).toBe('list');
    await userEvent.click(within(page).getByRole('tab', { name: /Finished/ }));
    await waitFor(() => expect(page.querySelector('[data-section="finished"]')).not.toBeNull());
    await expect(within(page).queryByRole('radiogroup', { name: 'View' })).toBeNull();
    await userEvent.click(within(page).getByRole('tab', { name: /In flight/ }));
    await graphIn(canvasElement);
  },
};

/** What waits on the person folded: the graph takes the height it leaves, and is seen whole in it again. */
export const WaitingFolded: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    const graph = await graphIn(canvasElement);
    const [height, zoom] = [graph.clientHeight, zoomOf(graph)];
    await userEvent.click(within(page).getByRole('button', { name: 'Collapse' }));
    await waitFor(() => expect(graph.clientHeight, 'the graph takes the height').toBeGreaterThan(height));
    await waitFor(() => expect(page.querySelector('[data-waiting-list="cards"]')).toBeNull());
    await waitFor(() =>
      expect(within(page).getByRole('button', { name: 'Fit' }), 'the view is the whole again').toHaveAttribute('aria-disabled', 'true'),
    );
    const room = graph.getBoundingClientRect();
    const cut = Object.entries(framesOf(graph)).filter(([, frame]) => frame.top < room.top || frame.bottom > room.bottom);
    await expect(cut, 'no run is cut off').toEqual([]);
    await expect(zoomOf(graph)).toBeGreaterThanOrEqual(zoom);
  },
};

/** What waits on the person folded, and its run picked on the graph under it: its card, its gate one press away, its chain lit. */
export const RunPicked: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = await loaded(canvasElement);
    const graph = await graphIn(canvasElement);
    await userEvent.click(within(page).getByRole('button', { name: 'Collapse' }));
    await waitFor(() => expect(page.querySelector('[data-waiting-list="cards"]')).toBeNull());
    await resting(graph);
    await userEvent.click(runIn(graph, 'csan'));
    await expect(pickedIn(graph)).toBe('csan');
    await expect(within(graph).getByRole('button', { name: 'Approve write' })).toBeVisible();
    await resting(graph);
  },
};

/** The runs of one label: its tag, on one line, before the tools. */
export const Labelled: Story = {
  args: { at: OF_A_LABEL },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await graphIn(canvasElement);
    const labelled = page.querySelector('[data-labelled]')!;
    const room = labelled.closest('.overflow-hidden')!.getBoundingClientRect();
    const clear = within(page).getByRole('button', { name: 'Clear the label filter' }).getBoundingClientRect();
    await expect(clear.right, 'the cross is not cut off').toBeLessThanOrEqual(room.right);
    const said = within(labelled as HTMLElement).getByTitle('initiative=the-summer-guides');
    await expect(said.getBoundingClientRect().right, 'the tag ends before it').toBeLessThanOrEqual(clear.left);
  },
};

/** The page in a column of 360 pixels: the tabs, the switch, the counts and the zoom each on their line, the graph under them. */
export const Narrow: Story = {
  render: (args) => (
    <main className="@container/page flex h-[1260px] w-[360px] flex-col overflow-y-auto">
      <RunsAtPlace {...args} />
    </main>
  ),
  play: async ({ canvasElement }) => {
    await graphIn(canvasElement);
    const main = canvasElement.querySelector('main')!;
    await expect(main.scrollWidth, 'nothing past its side').toBeLessThanOrEqual(main.clientWidth);
  },
};
