import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from 'ui/stories/filesFrame';
import { atRest, standing } from 'ui/stories/play';
import { answersChanged } from '../../../.storybook/fixtures/runPage';
import { PICTURES } from '../../../.storybook/fixtures/changed';
import { CHANGED, ChangedPage, changedOn, gateSheetOpen, ON_GATE, WorkingPage } from '../../../.storybook/viewer';
import { ViewerSheet } from './ViewerSheet';

/** The sheet on the pictures a branch changed, over the run's page. What moves is the sheet's own (`Run/ViewerSheet`). */
const meta: Meta<typeof ViewerSheet> = {
  title: 'Run/ViewerSheetChanged',
  component: ViewerSheet,
  tags: ['overlay', 'network'],
  args: {},
  parameters: { at: changedOn(PICTURES.modified.path), msw: [answersChanged([CHANGED])] },
  render: () => <ChangedPage />,
};
export default meta;

type Story = StoryObj<typeof ViewerSheet>;

/** Where the story stands. */
const address = (canvasElement: HTMLElement) => decodeURIComponent(standing(canvasElement.querySelector('[data-story-ground]')!) ?? '');

/** Opened by its address: the picture before against after, beside the tree of the branch's pictures; an arrow goes on, the address too. */
export const Pair: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await holds(sheet);
    const tree = within(within(sheet).getByRole('treegrid', { name: 'Changed files' }));
    await expect(tree.getByText('Removed')).toBeVisible();
    await expect(tree.getByText('New')).toBeVisible();
    sheet.querySelector<HTMLElement>('[data-hears-keys]')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(address(canvasElement)).toContain(`view=.changed/${CHANGED.branch}:${PICTURES.added.path}`));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent(`01/03 ${PICTURES.modified.path}`));
    await compared(sheet);
    atRest();
  },
};

/** Opened by Open wide and closed by Escape: the page is as it was, the focus back on the press. */
export const FromThePress: Story = {
  parameters: { at: ON_GATE },
  play: async ({ canvasElement, userEvent }) => {
    await compared(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('link', { name: 'Open wide' }));
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await expect(address(canvasElement)).toContain(`view=.changed/${CHANGED.branch}:${PICTURES.modified.path}`);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Changed files' })).toBeNull());
    await waitFor(() => expect(within(canvasElement).getByRole('link', { name: 'Open wide' })).toHaveFocus());
    atRest();
  },
};

/** Opened by its address while the run works: the pictures its branch changed so far, read as at any other time. */
export const WhileWorking: Story = {
  render: () => <WorkingPage />,
  play: async () => {
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await expect(within(sheet).getByRole('treegrid', { name: 'Changed files' })).toBeVisible();
    atRest();
  },
};

/** A picture the branch does not list: said in place of the picture. */
export const NoLonger: Story = {
  parameters: { at: changedOn('board/gone.png') },
  play: async () => {
    const sheet = await gateSheetOpen();
    await waitFor(() => expect(sheet.querySelector('[data-viewer="missing"]')).toHaveTextContent('board/gone.png'));
  },
};
