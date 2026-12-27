import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { barValue } from '@/lib/bar';
import { compared, holds, lineOf } from '../../../.storybook/filesFrame';
import { CHANGES, EVERY_KIND, HANDED_BY, HANDED_TEXTS, LONG_NAMED } from '../../../.storybook/fixtures/handed';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { atRest, standing } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { Artifacts, FileChips, FolderLine } from './Artifacts';

type Args = Parameters<typeof Artifacts>[0] & { width: number };

/** The part's files in a column `width` pixels wide, on a page whose address names their run. */
const meta: Meta<Args> = {
  title: 'Run/Artifacts',
  component: Artifacts,
  args: { artifacts: EVERY_KIND, ...HANDED_BY, width: 540 },
  parameters: { at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  render: ({ width, ...args }) => (
    <QueryClientProvider client={seeded(HANDED_TEXTS)}>
      <div style={{ width, maxWidth: '100%', padding: 16 }} data-place>
        <Artifacts {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The column the part stands in. */
const placeOf = (canvasElement: HTMLElement) => canvasElement.querySelector<HTMLElement>('[data-place]')!;

/** Four changes in the step's panel: counted, compared, each a plate, and the one shown opened wide by the address. */
export const Pairs: Story = {
  args: { artifacts: CHANGES, width: 480 },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await compared(canvasElement);
    await expect(canvas.getByText('4 changes · 8 pictures')).toBeVisible();
    await expect(lineOf(canvasElement)).toHaveTextContent('01/04 page-at-rest');
    await expect(canvasElement.querySelectorAll('[data-plate]')).toHaveLength(4);
    await userEvent.click(canvas.getByRole('button', { name: 'page-open' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('02/04 page-open'));
    await userEvent.click(canvas.getByRole('link', { name: 'Open wide' }));
    await waitFor(() =>
      expect(standing(canvasElement.querySelector('[data-place]')!)).toBe('/?bar=run%3Ar-1&view=design%2Fpage-open-after.png'),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'page-at-rest' }));
    await compared(canvasElement);
    atRest();
  },
};

/** Every kind of file: pictures before texts whatever their order, JSON a chip that opens the viewer, an archive the file itself. */
export const EveryKind: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await compared(canvasElement);
    await expect(canvas.getByText('1 change · 3 pictures · 2 texts')).toBeVisible();
    const strip = within(canvas.getByRole('region', { name: 'All files' }));
    await expect(strip.getAllByRole('button').map((plate) => plate.getAttribute('aria-label'))).toEqual([
      'page-at-rest, shown',
      'inbox-narrow.png',
      'notes.md',
      'check.log',
    ]);
    const json = canvas.getByRole('link', { name: 'findings.json · 48 B' });
    await expect(json).toHaveAttribute('href', '/?bar=run%3Ar-1&view=design%2Ffindings.json');
    await expect(json).not.toHaveAttribute('target');
    await expect(canvas.getByRole('link', { name: 'trace.zip · 2.3 MB' })).toHaveAttribute('target', '_blank');
    await expect(canvasElement.querySelector('[data-artifact="pruned"]')).toHaveTextContent('old/shot.png — pruned');
    await expect(canvasElement.querySelector('[data-artifact="path"]')).toHaveTextContent('RESPONSE.md');
  },
};

/** The files a step did not name: each a chip with its name and its size that opens the viewer, a picture among them. */
export const Chips: Story = {
  args: { width: 360 },
  render: ({ width, artifacts, ...of }) => (
    <div style={{ width, padding: 16 }} data-place>
      <FileChips files={artifacts} {...of} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'notes.md · 8.9 KB' })).toHaveAttribute('href', '/?bar=run%3Ar-1&view=design%2Fnotes.md');
    await expect(canvas.getAllByRole('link')).toHaveLength(EVERY_KIND.length - 2);
    await holds(placeOf(canvasElement));
  },
};

/** A name longer than its chip, cut in its middle: its ending and its size stand whole. */
export const LongChip: Story = {
  args: { width: 360, artifacts: [LONG_NAMED] },
  render: Chips.render!,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: `${LONG_NAMED.name} · 178.2 KB` })).toHaveTextContent(
      /s-dark\.png · 178\.2 KB$/,
    );
    await holds(placeOf(canvasElement));
  },
};

/** A step's folder on one line: how many files it has and their size, with Open, which opens the viewer; and an empty one, said so. */
export const Folder: Story = {
  args: { width: 360 },
  render: ({ width, artifacts, ...of }) => (
    <Body size="medium" component="div" style={{ width, padding: 16 }} data-place className="space-y-4">
      <div data-folder="files">
        <FolderLine files={artifacts} {...of} />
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

export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await holds(placeOf(canvasElement));
  },
};

/** Very wide, drawn at 7 tenths so the whole of it is seen. */
export const VeryWide: Story = {
  args: { width: 1600 },
  render: ({ width, ...args }) => (
    <QueryClientProvider client={seeded(HANDED_TEXTS)}>
      <div style={{ zoom: 0.7 }}>
        <div style={{ width, padding: 16 }} data-place>
          <Artifacts {...args} />
        </div>
      </div>
    </QueryClientProvider>
  ),
  play: Narrow.play!,
};
