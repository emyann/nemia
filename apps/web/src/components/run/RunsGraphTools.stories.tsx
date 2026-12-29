import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReactFlowProvider } from '@xyflow/react';
import { expect, fn, within } from 'storybook/test';
import { RunsGraphTools } from './RunsGraphTools';

/** The counts of the graph and its zoom, in a column that wraps them where it is narrow. */
const meta: Meta<typeof RunsGraphTools> = {
  title: 'Run/RunsGraphTools',
  component: RunsGraphTools,
  args: {
    counts: { yours: 2, alive: 3, failure: 1, waits: 4, lone: 2, toCome: 9 },
    whole: { x: 0, y: 0, zoom: 1 },
    atWhole: false,
    onMove: fn(),
  },
  decorators: [
    (Story) => (
      <ReactFlowProvider>
        <div className="@container/page p-4">
          <Story />
        </div>
      </ReactFlowProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof RunsGraphTools>;

/** Placed by hand: Fit is lit, and gives the view back to the room; a step of the zoom takes it. */
export const Moved: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const root = within(canvasElement);
    await userEvent.click(root.getByRole('button', { name: 'Zoom in' }));
    await expect(args.onMove).toHaveBeenLastCalledWith(true);
    await userEvent.click(root.getByRole('button', { name: 'Fit' }));
    await expect(args.onMove).toHaveBeenLastCalledWith(false);
  },
};

/** The whole graph shown: Fit is dim, reached by the keyboard still, and does nothing. A state with no run is not said. */
export const AtWhole: Story = {
  args: { atWhole: true, counts: { yours: 0, alive: 3, failure: 0, waits: 0, lone: 0, toCome: 0 } },
  play: async ({ canvasElement, args, userEvent }) => {
    const fit = within(canvasElement).getByRole('button', { name: 'Fit' });
    await userEvent.click(fit);
    await expect(fit).toHaveFocus();
    await expect(args.onMove).not.toHaveBeenCalled();
    await expect([...canvasElement.querySelectorAll('[data-figure]')].map((one) => one.getAttribute('data-figure'))).toEqual(['alive']);
  },
};
