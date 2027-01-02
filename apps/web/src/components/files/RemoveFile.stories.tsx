import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { phone } from 'ui/stories/phone';
import { settled } from 'ui/stories/play';
import * as dialog from '../../../.storybook/dialog';
import { type Held, LONG, productHandlers } from '../../../.storybook/fixtures/products';
import { RemoveFile } from './RemoveFile';

/** What the story's api holds. */
const held: Held = { files: [], asked: [] };

/** The line of a deleted run's file whose bytes are gone. */
const LINE = { ...LONG, status: { ...LONG.status, state: 'lost' as const } };

/** The file's name, without its folders. */
const NAME = LONG.spec.path.slice(LONG.spec.path.lastIndexOf('/') + 1);

/** Taking a file away, asked where it is pressed. */
const meta: Meta<typeof RemoveFile> = {
  title: 'Store/RemoveFile',
  component: RemoveFile,
  tags: ['network'],
  args: { file: LONG, drawn: 'word', onRemoved: fn() },
  parameters: { msw: productHandlers(held) },
  beforeEach: () => {
    held.files = [LONG];
  },
  render: (args) => (
    <div className="flex justify-end" style={{ width: 420, minHeight: 240 }}>
      <RemoveFile {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof RemoveFile>;

/** Asked, in red: Cancel first and Remove last, which Enter does not press at once. */
export const Asked: Story = {
  tags: ['overlay'],
  render: (args) => (
    <div className="flex justify-end" style={{ maxWidth: 420, minHeight: 'calc(100dvh - 3rem)' }}>
      <RemoveFile {...args} />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Remove ${LONG.spec.path}` }));
    const surface = await within(document.body).findByRole('alertdialog', { name: `Remove ${NAME} for good?` });
    await dialog.wears('meaning-failure', ['Cancel', 'Remove']);
    await dialog.fits();
    await expect(within(surface).getByRole('button', { name: 'Remove' })).not.toHaveFocus();
    await expect(args.onRemoved).not.toHaveBeenCalled();
  },
};

/** The same in a phone's window: the file's long name breaks. */
export const AskedNarrow: Story = { ...Asked, beforeEach: phone };

/** A line with nothing behind it is cleared, not removed: the question says so, and answered it tells the file as it is after. */
export const Cleared: Story = {
  args: { file: LINE, drawn: 'glyph' },
  play: async ({ canvasElement, args }) => {
    held.files = [LINE];
    const clear = within(canvasElement).getByRole('button', { name: `Clear ${LINE.spec.path}` });
    await userEvent.click(clear);
    const surface = await within(document.body).findByRole('alertdialog', { name: `Clear ${NAME} for good?` });
    await userEvent.click(within(surface).getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(args.onRemoved).toHaveBeenCalledOnce());
    await waitFor(() => expect(clear).toHaveFocus());
    await settled(canvasElement);
  },
};
