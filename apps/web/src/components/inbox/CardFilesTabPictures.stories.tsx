import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, fn, waitFor, within } from 'storybook/test';
import { card, FILES, served } from '../../../.storybook/fixtures/cards';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { settled } from 'ui/stories/play';
import { CardFilesTab } from './CardFilesTab';

/** The name of the picture among the card's files, and where it is read at its full size. */
const PICTURE = 'shot-of-the-runs-page-heading.png';
const ORIGINAL = `/api/namespaces/${FACTORY}/files/${FILES.find(({ name }) => name === PICTURE)?.file}/content`;

type Args = { open: string | undefined; width: number };

/** A picture of a card, in the Files tab: drawn from its preview, its full size one press away. */
const meta: Meta<Args> = {
  title: 'Pages/Card pictures',
  tags: ['network'],
  args: { open: undefined, width: 1040 },
  parameters: { msw: { handlers: served } },
  render: ({ open, width }) => (
    <QueryClientProvider client={seeded([])}>
      <div className="@container/page" style={{ width }}>
        <CardFilesTab card={card({ files: FILES, body: `![The heading](${PICTURE})` })} open={open} onOpen={fn()} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<Args>;

/** The picture drawn is the preview, the link named `words` leads to the original, and nothing is wider than its place. */
const drawnSmall = async (canvasElement: HTMLElement, words: string) => {
  const picture = await waitFor(() => {
    const img = canvasElement.querySelector<HTMLImageElement>('[data-file-view] img');
    if (!img?.complete || img.naturalWidth === 0) throw new Error('the picture is not read yet');
    return img;
  });
  const link = await within(canvasElement).findByRole('link', { name: words });
  await expect([picture.getAttribute('src'), link.getAttribute('href')]).toEqual([`${ORIGINAL}?as=preview`, ORIGINAL]);
  const view = canvasElement.querySelector<HTMLElement>('[data-file-view]')!;
  await expect(view.scrollWidth).toBeLessThanOrEqual(view.clientWidth);
  await settled(canvasElement);
};

/** The picture opened in the reader, a link to its full size under it. */
export const Opened: Story = {
  args: { open: PICTURE },
  play: async ({ canvasElement }) => drawnSmall(canvasElement, 'Full size'),
};

/** The same in a narrow column. */
export const OpenedNarrow: Story = { ...Opened, args: { open: PICTURE, width: 360 } };

/** The picture where the card's text shows it, itself the link to its full size. */
export const InText: Story = { play: async ({ canvasElement }) => drawnSmall(canvasElement, 'The heading, full size') };

/** The same in a narrow column. */
export const InTextNarrow: Story = { ...InText, args: { width: 360 } };
