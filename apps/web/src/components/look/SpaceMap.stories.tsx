import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { SpaceLegend, SpaceMap } from './SpaceMap';

/** A map in a box `width` pixels wide. */
const at = (width: number) => [
  (Story: () => React.JSX.Element) => (
    <div style={{ width }}>
      <Story />
    </div>
  ),
];

/** A map of space: each block as large as what it holds, its look what becomes of it. Nothing of it moves but the fold under it. */
const meta: Meta<typeof SpaceMap> = {
  title: 'Look/SpaceMap',
  component: SpaceMap,
  args: {
    label: 'The shelf',
    blocks: [
      { id: 'a', name: 'Crates', line: 'As they come', more: '3 days after they empty', size: '27 GB', weight: 270, tone: 'leaves' },
      { id: 'b', name: 'Barrels', line: 'In use', size: '18 GB', weight: 180, tone: 'kept' },
      { id: 'c', name: 'Sacks', size: '8.7 GB', weight: 87, tone: 'kept' },
      { id: 'd', name: 'Found here', line: 'Nobody’s', size: '4.8 GB', weight: 48, tone: 'yours' },
      { id: 'e', name: 'an/old/folder/with-a-long-name-of-2019', size: '3.8 GB', weight: 38, tone: 'yours' },
    ],
  },
  decorators: at(720),
};
export default meta;

type Story = StoryObj<typeof SpaceMap>;

/** No word of a block but its name is cut. */
const uncut = async (canvasElement: HTMLElement) => {
  for (const block of canvasElement.querySelectorAll('[data-space-block]')) {
    await expect(block.scrollWidth).toBeLessThanOrEqual(block.clientWidth);
    await expect(block.scrollHeight).toBeLessThanOrEqual(block.clientHeight);
  }
};

/** The three looks, with the legend that names them. */
export const Tones: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <SpaceLegend />
      <SpaceMap {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('img', { name: 'Crates, 27 GB, Leaving, As they come, 3 days after they empty' }),
    ).toBeVisible();
    const crates = [...canvasElement.querySelectorAll<HTMLElement>('[data-space-block="leaves"] span')];
    await expect(
      crates.filter((text) => text.childElementCount === 0 && text.textContent === '27 GB' && text.checkVisibility()),
    ).toHaveLength(1);
    await expect(canvasElement.querySelectorAll('[data-space-block]')).toHaveLength(5);
    await uncut(canvasElement);
  },
};

/** A block too small for its words beside one that shows its name alone: its tooltip says all of it to the keyboard. */
export const TooSmall: Story = {
  args: {
    blocks: [
      { id: 'a', name: 'Crates', size: '27 GB', weight: 1000, tone: 'kept' },
      { id: 'b', name: 'Barrels', size: '380 MB', weight: 80, tone: 'leaves' },
      { id: 'c', name: 'Tins', line: 'Nobody’s', size: '90 MB', weight: 12, tone: 'yours' },
      { id: 'd', name: 'Jars', line: 'In use', size: '60 MB', weight: 6, tone: 'kept' },
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    const jars = within(canvasElement).getByRole('img', { name: 'Jars, 60 MB, Kept, In use' });
    while (document.activeElement !== jars) await userEvent.tab();
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Jars · 60 MB · KeptIn use'));
    atRest();
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  },
};

/** One block, which fills the map. */
export const One: Story = { args: { blocks: [{ id: 'a', name: 'Crates', size: '27 GB', weight: 27, tone: 'kept' }] } };

/** Nothing to draw: an empty ground. */
export const None: Story = {
  args: { blocks: [] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('img', { name: 'The shelf: nothing' })).toBeVisible();
  },
};

/** The list under the map, opened. */
export const Listed: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'As a list' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-fold="space-list"] [data-space-bars]')).toBeVisible());
    atRest();
  },
};

/** In a narrow box, the bars alone. */
export const Narrow: Story = {
  decorators: at(328),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-space-block]')).not.toBeVisible();
    const bars = [...canvasElement.querySelectorAll('[data-space-bars]')];
    await expect(bars).toHaveLength(1);
    await expect(bars[0].scrollWidth).toBeLessThanOrEqual(bars[0].clientWidth);
  },
};
