import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { LONG, LOST } from '../../../.storybook/fixtures/products';
import { FileRow } from './FileRow';

/** The row at `width` pixels, as the list holds it. */
const at = (width: number) => {
  const Row: NonNullable<Story['render']> = (args) => {
    return (
      <div className="@container/files" style={{ width }}>
        <FileRow {...args} />
      </div>
    );
  };
  return Row;
};

/** One file of the Files page. */
const meta: Meta<typeof FileRow> = {
  title: 'Store/FileRow',
  component: FileRow,
  args: { file: LONG, onFactory: fn(), onRemoved: fn() },
};
export default meta;

type Story = StoryObj<typeof FileRow>;

/** Kept from a deleted factory, in columns: a press on the factory narrows the list to it. */
export const Kept: Story = {
  render: at(1100),
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: `${LONG.spec.factory} (deleted)` }));
    await expect(args.onFactory).toHaveBeenCalledOnce();
    await expect(within(canvasElement).getByRole('link', { name: `Download ${LONG.spec.path}` })).toBeVisible();
    await settled(canvasElement);
  },
};

/** The same at 360 px: stacked, its name cut in the middle. */
export const KeptNarrow: Story = { render: at(360) };

/** The same just past the width its columns need, of a longer factory: its name is cut in the middle, `(deleted)` whole, over nothing. */
export const KeptTight: Story = {
  args: { file: { ...LONG, spec: { ...LONG.spec, factory: 'bakery-orders-of-the-north' } } },
  render: at(900),
  play: async ({ canvasElement }) => {
    const press = canvasElement.querySelector('[data-file-factory]')!;
    await expect(press.scrollWidth).toBeLessThanOrEqual(press.clientWidth);
    const origin = canvasElement.querySelector('[data-file-origin]')!.getBoundingClientRect();
    for (const part of press.querySelectorAll('span')) {
      if (!part.classList.contains('sr-only')) await expect(part.getBoundingClientRect().left).toBeGreaterThanOrEqual(origin.right);
    }
  },
};

/** Its bytes are gone while its run is there: it neither opens, downloads nor is removed. */
export const Lost: Story = {
  args: { file: LOST },
  render: at(1100),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-state="lost"]')).toHaveTextContent('Lost');
    await expect(canvasElement.querySelector('[data-file-away], [download]')).toBeNull();
  },
};
