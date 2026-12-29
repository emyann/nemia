import { useState, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { cardFileTextQuery } from '@/lib/cardFileText';
import { card, FILES, served, TEXTS } from '../../../.storybook/fixtures/cards';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { saysReading, Unread } from '../../../.storybook/unread';
import { settled } from 'ui/stories/play';
import { onlyWaits } from '../../../.storybook/waits';
import { CardFilesTab } from './CardFilesTab';

/**
 * The Files tab: a tree of the card's own file and its attached files, the drop zone under it
 * before the start, and the open file in the reader.
 */
const withFiles = card({ files: FILES });

/** The name of the picture among them. */
const PICTURE = 'shot-of-the-runs-page-heading.png';

const meta: Meta<typeof CardFilesTab> = {
  title: 'Pages/Card files',
  component: CardFilesTab,
  tags: ['network'],
  args: { card: withFiles, open: undefined, onOpen: fn() },
  parameters: { msw: { handlers: served } },
  render: (args) => (
    <QueryClientProvider client={seeded(TEXTS.map(([id, text]) => [cardFileTextQuery(args.card, id).queryKey, text] as const))}>
      <div className="@container/page" style={{ width: 1040 }}>
        <CardFilesTab {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The card's own file open, its attached files listed under a folder, each with its glyph and word. */
export const Tree: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-file-row]')).toHaveLength(7);
    await settled(canvasElement);
  },
};

/** A card with no file: the tree holds its own file alone, and the drop zone invites more. */
export const NoFiles: Story = {
  args: { card: card() },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-file-row]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[aria-label="Files to attach to the card"]')).toBeVisible();
    await settled(canvasElement);
  },
};

/** The card's page as wide as `width`, its picture named by its text. */
const pictured = (width: number) =>
  function Pictured(args: ComponentProps<typeof CardFilesTab>) {
    return (
      <QueryClientProvider client={seeded([])}>
        <div className="@container/page" style={{ width }}>
          <CardFilesTab {...args} />
        </div>
      </QueryClientProvider>
    );
  };

/** The picture the card's page draws, once it is read, and the link to it at its full size: `words` is the link's name. */
const drawnSmall = async (canvasElement: HTMLElement, words: string) => {
  const picture = await waitFor(() => {
    const img = canvasElement.querySelector<HTMLImageElement>('[data-file-view] img')!;
    if (!img.complete || img.naturalWidth === 0) throw new Error('the picture is not read yet');
    return img;
  });
  const link = await within(canvasElement).findByRole('link', { name: words });
  const original = `/api/namespaces/${FACTORY}/files/${FILES[1]?.file}/content`;
  await expect([picture.getAttribute('src'), link.getAttribute('href')]).toEqual([`${original}?as=preview`, original]);
  const view = canvasElement.querySelector<HTMLElement>('[data-file-view]')!;
  await expect(view.scrollWidth).toBeLessThanOrEqual(view.clientWidth);
  await settled(canvasElement);
};

/** An attached picture opened: its preview, and a link to it at its full size. */
export const OpenedPicture: Story = {
  args: { open: PICTURE },
  play: async ({ canvasElement }) => drawnSmall(canvasElement, 'Full size'),
};

/** The same in a narrow column. */
export const OpenedPictureNarrow: Story = { ...OpenedPicture, render: pictured(360) };

/** A picture the card's text shows: its preview, itself the link to it at its full size. */
export const PictureInText: Story = {
  args: { card: card({ files: FILES, body: `The heading says "Runs" twice.\n\n![The heading](${PICTURE})` }) },
  play: async ({ canvasElement }) => drawnSmall(canvasElement, 'The heading, full size'),
};

/** The same in a narrow column. */
export const PictureInTextNarrow: Story = { ...PictureInText, render: pictured(360) };

/** A text file stored as bytes, read as text and highlighted by its extension, with the note that says so. */
export const OpenedSource: Story = {
  args: { open: 'page.css' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('region', { name: 'Source of page.css' })).toHaveAttribute('data-language', 'css');
    await settled(canvasElement);
  },
};

/** A removal still out: Remove alone draws the wait, and Choose files is off with none. */
export const Removing: Story = {
  args: { open: 'page.css' },
  parameters: {
    msw: { handlers: [http.delete('/api/*', () => delay('infinite')), http.post('/api/*', () => delay('infinite')), ...served] },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove' }));
    await onlyWaits(canvasElement, 'Remove', ['Choose files']);
    await settled(canvasElement);
  },
};

/** The tab whose open file is the one last picked, as its page holds it. */
function Opening({ open, ...rest }: ComponentProps<typeof CardFilesTab>) {
  const [opened, setOpened] = useState(open);
  return (
    <div className="@container/page" style={{ width: 1040 }}>
      <CardFilesTab {...rest} open={opened} onOpen={setOpened} />
    </div>
  );
}

/** Another file opened while a removal is out: its own Remove is off, with no wait, since it is not the one being removed. */
export const RemovingAnother: Story = {
  ...Removing,
  render: (args) => (
    <QueryClientProvider client={seeded(TEXTS.map(([id, text]) => [cardFileTextQuery(args.card, id).queryKey, text] as const))}>
      <Opening {...args} />
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove' }));
    await onlyWaits(canvasElement, 'Remove', ['Choose files']);
    const other = canvasElement.querySelector<HTMLElement>(
      '[data-file-tree] [data-file-row^="file:"]:not([data-file-row="file:page.css"])',
    )!;
    await userEvent.click(other);
    const remove = canvas.getByRole('button', { name: 'Remove' });
    await expect(remove).toBeDisabled();
    await expect(remove.querySelector('[data-pending]')).toBeNull();
    await settled(canvasElement);
  },
};

/** A press on a file's row opens it by its name. */
export const PressARow: Story = {
  play: async ({ args, canvasElement }) => {
    const row = (id: string) => canvasElement.querySelector(`[data-file-tree] [data-file-row="${id}"]`) as HTMLElement;
    await userEvent.click(row('file:page.css'));
    await expect(args.onOpen).toHaveBeenLastCalledWith('page.css');
    await settled(canvasElement);
  },
};

/** An attached file opened, its text still read: the shape of its lines in the reader. */
export const Reading: Story = {
  args: { open: 'page.css' },
  render: (args) => (
    <Unread>
      <div className="@container/page" style={{ width: 1040 }}>
        <CardFilesTab {...args} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading page.css…'),
};

/** An attached file whose read is refused: said under its name, and never as a file that is not shown. */
export const Refused: Story = {
  args: { open: 'page.css' },
  parameters: { msw: { handlers: [http.get('/api/*', () => HttpResponse.json(refusal(404, 'no such file'), { status: 404 }))] } },
  render: (args) => (
    <QueryClientProvider client={seeded([])}>
      <div className="@container/page" style={{ width: 1040 }}>
        <CardFilesTab {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view] [data-read-trouble]')).toHaveTextContent('page.css'));
    await expect(within(canvasElement).queryByText(/not shown here/)).toBeNull();
    await settled(canvasElement);
  },
};
