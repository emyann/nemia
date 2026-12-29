import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReactFlowProvider } from '@xyflow/react';
import { expect, fn, within } from 'storybook/test';
import { RunsGraphTools } from './RunsGraphTools';

/** The counts of the graph and its zoom, in a column that wraps them where it is narrow. */
const meta: Meta<typeof RunsGraphTools> = {
  title: 'Run/RunsGraphTools',
  component: RunsGraphTools,
  args: {
    counts: { yours: ['a', 'b'], alive: ['c', 'd', 'e'], failure: ['b'], waits: ['f', 'g', 'h', 'i'], lone: ['a', 'c'], toCome: 9 },
    light: null,
    onLight: fn(),
    unfolded: false,
    onUnfold: fn(),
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

/** A count lit over the whole graph: it alone is pressed, Fit is lit though the view is the whole, and a press says which count it is. */
export const CountLit: Story = {
  args: { atWhole: true, light: { kind: 'count', count: 'alive' } },
  play: async ({ canvasElement, args, userEvent }) => {
    const root = within(canvasElement);
    const pressed = root.getAllByRole('button', { pressed: true });
    await expect(pressed.map((one) => one.textContent)).toEqual(['3At work']);
    await userEvent.click(root.getByRole('button', { name: /Waiting/ }));
    await expect(args.onLight).toHaveBeenLastCalledWith({ kind: 'count', count: 'waits', ids: ['f', 'g', 'h', 'i'] });
    await userEvent.click(root.getByRole('button', { name: /To come/ }));
    await expect(args.onUnfold).toHaveBeenCalledOnce();
    await userEvent.click(root.getByRole('button', { name: 'Fit' }));
    await expect(args.onLight).toHaveBeenLastCalledWith({ kind: 'out' });
  },
};

/** The whole graph shown: Fit is dim, reached by the keyboard still, and does nothing; so does a count of none, which keeps its place. */
export const AtWhole: Story = {
  args: { atWhole: true, counts: { yours: [], alive: ['c', 'd', 'e'], failure: [], waits: [], lone: [], toCome: 0 } },
  play: async ({ canvasElement, args, userEvent }) => {
    const fit = within(canvasElement).getByRole('button', { name: 'Fit' });
    await userEvent.click(fit);
    await expect(fit).toHaveFocus();
    await expect(args.onMove).not.toHaveBeenCalled();
    const none = within(canvasElement).getByRole('button', { name: /On you/ });
    await userEvent.click(none);
    await expect(none).toHaveAttribute('aria-disabled', 'true');
    await expect(none).toHaveFocus();
    await expect(args.onLight).not.toHaveBeenCalled();
    await userEvent.click(fit);
  },
};
