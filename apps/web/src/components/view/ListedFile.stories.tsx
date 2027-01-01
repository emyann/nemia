import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { CHART, type Held, LONG, LOST, NOTES, productHandlers, PRODUCTS } from '../../../.storybook/fixtures/products';
import { ViewerSheet } from './ViewerSheet';

/** What the story's api holds: no read of a run is answered, so a story that asked one would fail. */
const held: Held = { files: [], asked: [] };

/** The address that opens `file` of the list. */
const openOn = ({ metadata }: { metadata: { name: string } }) => `/files?view=.product/${metadata.name}`;

/** A file of the list in the viewer's sheet, by its name there, on a page of no run. */
const meta: Meta<typeof ViewerSheet> = {
  title: 'Run/ListedFile',
  component: ViewerSheet,
  tags: ['network', 'overlay'],
  args: {},
  parameters: { msw: productHandlers(held), at: openOn(NOTES) },
  beforeEach: () => {
    held.files = [...PRODUCTS];
  },
  render: () => (
    <>
      <div style={{ minHeight: 'calc(100dvh - 3rem)' }} />
      <ViewerSheet />
    </>
  ),
};
export default meta;

type Story = StoryObj<typeof ViewerSheet>;

const sheetOpen = () => screen.findByRole('dialog', { name: 'File' });

/** A text, read, under the run and the step it came from. */
export const Text: Story = {
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'What each order weighs' })).toBeVisible());
    await expect(within(sheet).getByRole('link', { name: NOTES.spec.run })).toBeVisible();
    await expect(within(sheet).getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'notes.md');
    atRest();
  },
};

/** A picture, in the frame. */
export const Picture: Story = {
  parameters: { at: openOn(CHART) },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelector<HTMLImageElement>('[data-files-frame] img')?.naturalWidth).toBeGreaterThan(0));
    atRest();
  },
};

/** A file of a deleted run: read all the same, its run no link; removed, the sheet closes. */
export const RunGone: Story = {
  parameters: { at: openOn(LONG) },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelector('[data-file-view]')).not.toBeNull());
    await expect(within(sheet).queryByRole('link', { name: LONG.spec.run })).toBeNull();
    await expect(within(sheet).getByRole('button', { name: `Remove ${LONG.spec.path}` })).toBeVisible();
    atRest();
  },
};

/** A file whose bytes are gone, its run still there: said, with nothing to download or remove. */
export const Lost: Story = {
  parameters: { at: openOn(LOST) },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelector('[data-viewer-listed="lost"]')).not.toBeNull());
    await expect(within(sheet).queryByRole('button', { name: /^(Remove|Clear)/ })).toBeNull();
    atRest();
  },
};

/** A name the list has no more. */
export const NoLongerListed: Story = {
  parameters: { at: openOn({ metadata: { name: 'gone.1.0000000000000000' } }) },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelector('[data-viewer="missing"]')).not.toBeNull());
    atRest();
  },
};
