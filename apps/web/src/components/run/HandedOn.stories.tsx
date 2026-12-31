import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { barValue } from '@/lib/bar';
import { holds } from 'ui/stories/filesFrame';
import { EVERY_KIND, HANDED_BY, LONG_NAMED } from 'ui/stories/handed';
import { atRest } from 'ui/stories/play';
import { Body } from 'ui/ds';
import { FileChips, FolderLine } from './HandedOn';

type Args = Parameters<typeof FileChips>[0] & { width: number };

/** What a step handed on and did not name, in a column `width` pixels wide, on a page whose address names its run. */
const meta: Meta<Args> = {
  title: 'Run/HandedOn',
  args: { files: EVERY_KIND, ...HANDED_BY, width: 360 },
  parameters: { at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  render: ({ width, ...of }) => (
    <div style={{ width, padding: 16 }} data-place>
      <FileChips {...of} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The column the part stands in. */
const placeOf = (canvasElement: HTMLElement) => canvasElement.querySelector<HTMLElement>('[data-place]')!;

/** The files a step did not name: each a chip with its name and its size that opens the viewer, a picture among them. */
export const Chips: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'notes.md · 8.9 KB' })).toHaveAttribute('href', '/?bar=run%3Ar-1&view=design%2Fnotes.md');
    await expect(canvas.getAllByRole('link')).toHaveLength(EVERY_KIND.filter((file) => 'url' in file).length);
    await holds(placeOf(canvasElement));
  },
};

/** A name longer than its chip, cut in its middle: its ending and its size stand whole. */
export const LongChip: Story = {
  args: { files: [LONG_NAMED] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: `${LONG_NAMED.name} · 178.2 KB` })).toHaveTextContent(
      /s-dark\.png · 178\.2 KB$/,
    );
    await holds(placeOf(canvasElement));
  },
};

/** A step's folder on one line: how many files it has and their size, with Open, which opens the viewer; and an empty one, said so. */
export const Folder: Story = {
  render: ({ width, files, ...of }) => (
    <Body size="medium" component="div" style={{ width, padding: 16 }} data-place className="space-y-4">
      <div data-folder="files">
        <FolderLine files={files} {...of} />
      </div>
      <div data-folder="empty">
        <FolderLine files={[]} {...of} />
      </div>
    </Body>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-folder="files"]')).toHaveTextContent(`Its folder: ${EVERY_KIND.length} files`);
    await expect(within(canvasElement).getByRole('link', { name: 'Open' })).toHaveAttribute('href', expect.stringContaining('view=design'));
    await expect(canvasElement.querySelector('[data-folder="empty"]')).toHaveTextContent('Its folder is empty.');
    atRest();
  },
};
