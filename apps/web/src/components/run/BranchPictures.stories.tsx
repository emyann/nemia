import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from 'ui/stories/filesFrame';
import { changedBranch, PICTURES } from '../../../.storybook/fixtures/changed';
import { ON_GATE } from '../../../.storybook/viewer';
import { BranchPictures } from './BranchPictures';

/** The pictures a branch of a run changed, under its counts on the run's page. Nothing moves: another picture takes the place at once. */
const meta: Meta<Parameters<typeof BranchPictures>[0] & { width: number }> = {
  title: 'Run/BranchPictures',
  parameters: { at: ON_GATE },
  args: { run: 'r-1', change: changedBranch(), named: false, width: 360 },
  render: ({ width, ...props }) => (
    <div style={{ width, maxWidth: '100%' }}>
      <BranchPictures {...props} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The one picture drawn whole, with the word `mark` and nothing to compare. */
const whole = async (canvasElement: HTMLElement, mark: string) => {
  await waitFor(() => expect(canvasElement.querySelector('[data-file-mark]')).toHaveTextContent(mark));
  await expect(within(canvasElement).queryByRole('radio')).toBeNull();
  await holds(canvasElement);
};

/** A modified picture compared with what it was, by Wipe first; Open wide leads to it in the viewer's sheet, by its branch and its path. */
export const Modified: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('region', { name: 'Changed pictures, one at a time' })).toBeVisible();
    await expect(canvas.getByRole('radio', { name: 'Wipe' })).toBeChecked();
    const opens = new URL(canvas.getByRole('link', { name: 'Open wide' }).getAttribute('href')!, window.location.href);
    await expect(opens.searchParams.get('view')).toBe(`.changed/wf/r-1/draw:${PICTURES.modified.path}`);
    await holds(canvasElement);
  },
};

/** The same in a wide column. */
export const ModifiedWide: Story = { ...Modified, args: { width: 960 } };

/** A picture the branch added, whole. */
export const Added: Story = {
  args: { change: changedBranch(PICTURES.added) },
  play: ({ canvasElement }) => whole(canvasElement, 'New'),
};

/** A picture the branch removed, as it was. */
export const Removed: Story = {
  args: { change: changedBranch(PICTURES.removed) },
  play: ({ canvasElement }) => whole(canvasElement, 'Removed'),
};

/** Several, one at a time beside a strip of them all: an arrow goes on to the next. */
export const Several: Story = {
  args: { change: changedBranch(PICTURES.modified, PICTURES.added, PICTURES.removed), named: true },
  play: async ({ canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(within(canvasElement).getByRole('region', { name: 'Changed pictures of wf/r-1/draw, one at a time' })).toBeVisible();
    await expect(lineOf(canvasElement)).toHaveTextContent(`01/03 ${PICTURES.modified.path}`);
    within(canvasElement).getByRole('link', { name: 'Open wide' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent(`02/03 ${PICTURES.added.path}`));
    await expect(canvasElement.querySelector('[data-file-mark]')).toHaveTextContent('New');
    await userEvent.keyboard('{ArrowLeft}');
    await compared(canvasElement);
    await holds(canvasElement);
  },
};
