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

/** What the stories' first side holds. */
const SHELF = {
  id: 'shelf',
  label: 'The shelf',
  blocks: [
    { id: 'a', name: 'Crates', line: 'As they come', more: '3 days after they empty', size: '27 GB', weight: 270, tone: 'leaves' },
    { id: 'b', name: 'Barrels', line: 'In use', size: '18 GB', weight: 180, tone: 'kept' },
    { id: 'c', name: 'Sacks', size: '8.7 GB', weight: 87, tone: 'kept' },
    { id: 'd', name: 'Found here', line: 'Nobody’s', size: '4.8 GB', weight: 48, tone: 'yours' },
    { id: 'e', name: 'an/old/folder/with-a-long-name-of-2019', given: true, size: '3.8 GB', weight: 38, tone: 'yours' },
  ],
} as const;

/** What its second side holds. */
const YARD = {
  id: 'yard',
  label: 'The yard',
  blocks: [
    {
      id: 'f',
      name: 'Old carts of Ines',
      given: true,
      line: 'Lent',
      notes: ['Behind the gate'],
      size: '12 GB',
      weight: 120,
      tone: 'yours',
    },
    { id: 'g', name: 'Timber', size: '6.4 GB', weight: 64, tone: 'kept' },
    { id: 'h', name: 'Rope', size: '4.3 GB', weight: 43, tone: 'kept' },
  ],
} as const;

/** A second side far lighter than the first. */
const SHED = {
  id: 'shed',
  label: 'The shed',
  blocks: [
    { id: 'i', name: 'Tar', line: 'In use', size: '1.2 GB', weight: 12, tone: 'kept' },
    { id: 'j', name: 'Nails', size: '600 MB', weight: 6, tone: 'kept' },
  ],
} as const;

/** A map of space: each block as large as what it holds, its look what becomes of it. Nothing of it moves but the fold under it. */
const meta: Meta<typeof SpaceMap> = {
  title: 'Look/SpaceMap',
  component: SpaceMap,
  args: { sides: [SHELF] },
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
    sides: [
      {
        id: 'shelf',
        label: 'The shelf',
        blocks: [
          { id: 'a', name: 'Crates', size: '27 GB', weight: 1000, tone: 'kept' },
          { id: 'b', name: 'Barrels', size: '380 MB', weight: 80, tone: 'leaves' },
          { id: 'c', name: 'Tins', line: 'Nobody’s', size: '90 MB', weight: 12, tone: 'yours' },
          { id: 'd', name: 'Jars', line: 'In use', size: '60 MB', weight: 6, tone: 'kept' },
        ],
      },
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
export const One: Story = {
  args: { sides: [{ id: 'shelf', label: 'The shelf', blocks: [{ id: 'a', name: 'Crates', size: '27 GB', weight: 27, tone: 'kept' }] }] },
};

/** Nothing to draw: an empty ground. */
export const None: Story = {
  args: { sides: [{ id: 'shelf', label: 'The shelf', blocks: [] }] },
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

/** The box of each block of a side, by what it weighs: its area in pixels, and how far a pixel on each edge moves it. */
const areasOf = (canvasElement: HTMLElement, side: typeof SHELF | typeof YARD | typeof SHED) =>
  [...canvasElement.querySelectorAll(`[data-space-side="${side.id}"] [data-space-block]`)].map((block, at) => {
    const { width, height } = block.parentElement!.getBoundingClientRect();
    return { weight: side.blocks[at].weight, area: width * height, slack: 2 * (width + height) };
  });

/** Two sides on one scale: a block of one is as large as what it holds against a block of the other. */
export const TwoSides: Story = {
  args: { sides: [SHELF, YARD] },
  play: async ({ canvasElement }) => {
    const [shelf, yard] = [areasOf(canvasElement, SHELF), areasOf(canvasElement, YARD)];
    await expect([shelf.length, yard.length]).toEqual([5, 3]);
    const perWeight = shelf.reduce((sum, one) => sum + one.area, 0) / shelf.reduce((sum, one) => sum + one.weight, 0);
    for (const { weight, area, slack } of [...shelf, ...yard]) await expect(Math.abs(area - weight * perWeight)).toBeLessThanOrEqual(slack);
    await expect(within(canvasElement).getByRole('img', { name: 'Old carts of Ines, 12 GB, Yours, Lent, Behind the gate' })).toBeVisible();
    const name = canvasElement.querySelector('[data-space-side="yard"] [data-space-block="yours"] [data-slot="typography"]')!;
    await expect(name).toHaveTextContent('Old carts o');
    await expect(getComputedStyle(name).textTransform, 'a name a person gave keeps its own case').toBe('none');
    await expect(getComputedStyle(name).fontSize).toBe('13px');
  },
};

/** One side far lighter than the other: a quarter wide and shorter, on the same scale, its list open under it. */
export const FarLighter: Story = {
  args: { sides: [SHELF, SHED] },
  play: async ({ canvasElement }) => {
    const shed = canvasElement.querySelector('[data-space-side="shed"]')!;
    await expect(shed.querySelector('[data-fold]')).toBeNull();
    await expect(shed.querySelector('[data-space-bars]')).toBeVisible();
    const [heavy, light] = [areasOf(canvasElement, SHELF), areasOf(canvasElement, SHED)];
    await expect(light).toHaveLength(2);
    const perWeight = heavy.reduce((sum, one) => sum + one.area, 0) / heavy.reduce((sum, one) => sum + one.weight, 0);
    for (const { weight, area, slack } of light) await expect(Math.abs(area - weight * perWeight)).toBeLessThanOrEqual(slack);
  },
};

/** A side with no map: what stands there instead, as tall as the map beside it, and the legend's word for it. */
export const Instead: Story = {
  args: { sides: [SHELF, { id: 'yard', instead: <div className="border border-dashed border-outline p-4">Nobody has looked.</div> }] },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <SpaceLegend dashed="Not looked at" />
      <SpaceMap {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Not looked at')).toBeVisible();
    await expect(within(canvasElement).getByText('Nobody has looked.').getBoundingClientRect().height).toBe(480);
  },
};

/** Two sides in a narrow box: the second under the first, every bar against the heaviest of both. */
export const NarrowPair: Story = {
  args: { sides: [SHELF, YARD] },
  decorators: at(328),
  play: async ({ canvasElement }) => {
    const [shelf, yard] = ['shelf', 'yard'].map((id) => canvasElement.querySelector(`[data-space-side="${id}"]`)!);
    await expect(yard.getBoundingClientRect().top).toBeGreaterThanOrEqual(shelf.getBoundingClientRect().bottom);
    const widest = (side: Element) => side.querySelector('[data-space-bars] li > [aria-hidden]')!.getBoundingClientRect().width;
    await expect(Math.abs(widest(yard) / widest(shelf) - 120 / 270)).toBeLessThan(0.01);
  },
};
