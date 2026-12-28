import type { Meta, StoryObj } from '@storybook/react-vite';
import { http } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { holds, lineOf } from '../../stories/filesFrame.ts';
import { holding } from '../../stories/held.ts';
import type { FrameFile } from './FileStrip.tsx';
import { FilesFrame } from './FilesFrame.tsx';
import { PAGE_PICTURE } from '../../stories/grounds.ts';

/** The pictures still read. */
const out = holding();

/** Three changes whose pictures stay out, at addresses of a story's own: the page asks once for each. */
const filesAt = (place: string) =>
  ['home', 'runs', 'inbox'].map(
    (id) =>
      ({
        id,
        kind: 'pair',
        name: `${id}.png`,
        before: `/api/pictures/out/${place}-${id}-before.png`,
        after: `/api/pictures/out/${place}-${id}-after.png`,
        thumb: PAGE_PICTURE,
        full: { before: `/full/${id}-before.png`, after: `/full/${id}-after.png` },
        says: null,
      }) satisfies FrameFile,
  );

/** The files frame while the picture it shows is still read: it says so, and asks for no other picture than the plates' own. */
const meta: Meta<typeof FilesFrame> = {
  title: 'Look/FilesFrameWaiting',
  component: FilesFrame,
  tags: ['network'],
  beforeEach: out.beforeEach,
  parameters: {
    msw: [
      http.get('/api/pictures/out/:name', async () => {
        await out.wait();
        return new Response(null, { status: 404 });
      }),
    ],
  },
  args: {
    files: filesAt('wide'),
    shown: 'home',
    onShow: () => undefined,
    read: null,
    markdown: (source) => source,
    others: [],
  },
};
export default meta;

type Story = StoryObj<typeof FilesFrame>;

/** The story's frame at `width` pixels. */
const at = (width: number) =>
  ((args) => (
    <div style={{ width }} data-place>
      <FilesFrame {...args} />
    </div>
  )) satisfies Story['render'];

/**
 * The frame says it is reading in the middle of its block; a screen reader hears which file; no picture is offered at its full size; and
 * the next file is not asked for yet.
 */
export const Waiting: Story = {
  render: at(540),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('Reading home.png…');
    await waitFor(() => expect(canvas.getByText('Reading picture…')).toBeVisible());
    await expect(lineOf(canvasElement)).toHaveTextContent('01/03 home.png');
    await expect(lineOf(canvasElement).querySelector('a')).toBeNull();
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-plate] img')).toHaveLength(3));
    await expect(canvasElement.querySelector('[data-ahead]')).toBeNull();
    await out.reached();
  },
};

/** The same in a 360 px column. */
export const WaitingNarrow: Story = {
  args: { files: filesAt('narrow') },
  render: at(360),
  play: async (context) => {
    await Waiting.play?.(context);
    await holds(context.canvasElement.querySelector('[data-place]')!);
  },
};
