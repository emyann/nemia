import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { Picture } from './Picture';
import { ON_CARD } from './stories.fixture';

/** A picture the browser holds: a plain rectangle. */
const HELD =
  'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%22240%22%20height=%22150%22%3E%3Crect%20width=%22240%22%20height=%22150%22%20opacity=%220.4%22/%3E%3C/svg%3E';

/** The classes of a thumbnail, which give it its size. */
const THUMBNAIL = 'aspect-[4/3] w-full border border-outline-variant object-cover';

/** A picture whose place is held while it is read. */
const meta: Meta<typeof Picture> = {
  title: 'Look/Picture',
  component: Picture,
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/pictures/out.png', async () => delay('infinite')),
      http.get('/api/pictures/gone.png', () => new Response(null, { status: 404 })),
    ],
  },
  render: (args) => (
    <div style={{ ...ON_CARD, width: args.label === undefined ? 192 : 420 }}>
      <Picture {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Picture>;

/** The picture's block, while it holds its place. */
const block = (canvasElement: HTMLElement) => canvasElement.querySelector('[data-slot="skeleton"]');

/** The one picture of a view, still read: a block holds its place and a screen reader is told. */
export const BeingRead: Story = {
  args: { src: '/api/pictures/out.png', alt: 'The plan', label: 'Reading plan.png…', className: 'max-w-full' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent('Reading plan.png…');
    await expect(block(canvasElement)).not.toBeNull();
  },
};

/** A thumbnail still read: its block, and nothing said. */
export const ThumbnailBeingRead: Story = {
  args: { src: '/api/pictures/out.png', alt: '', className: THUMBNAIL },
  play: async ({ canvasElement }) => {
    await expect(block(canvasElement)).not.toBeNull();
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
  },
};

/** Loaded: the picture alone. */
export const Loaded: Story = {
  args: { src: HELD, alt: 'The plan', label: 'Reading plan.png…', className: 'max-w-full' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(block(canvasElement)).toBeNull());
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
  },
};

/** One that cannot be read ends its block, and its words are left. */
export const Failed: Story = {
  args: { src: '/api/pictures/gone.png', alt: 'The plan', label: 'Reading plan.png…', className: 'max-w-full' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(block(canvasElement)).toBeNull());
    await expect(within(canvasElement).getByRole('img', { name: 'The plan' })).toBeInTheDocument();
  },
};
