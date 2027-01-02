import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { compared, lineOf } from 'ui/stories/filesFrame';
import { pressOutside } from '../../../.storybook/dialog';
import { gateHandlers } from '../../../.storybook/fixtures/gate';
import { OWED, owed } from 'ui/stories/asked';
import { atRest, grown, standing } from 'ui/stories/play';
import { AnsweredPage, GatePage, gateOn, gateSheetOpen, GateWindow, ON_GATE } from '../../../.storybook/viewer';
import { ViewerSheet } from './ViewerSheet';

/** The sheet on the files a gate asks a yes for, over the gate. What moves is the sheet's own (`Run/ViewerSheet`). */
const meta: Meta<typeof ViewerSheet> = {
  title: 'Run/ViewerSheetGate',
  component: ViewerSheet,
  tags: ['overlay', 'network'],
  args: {},
  parameters: { at: gateOn(OWED.runs.path), msw: gateHandlers() },
  render: () => <GatePage />,
};
export default meta;

type Story = StoryObj<typeof ViewerSheet>;

/** Where the story stands. */
const address = (canvasElement: HTMLElement) => decodeURIComponent(standing(canvasElement.querySelector('[data-story-ground]')!) ?? '');

/** What a person has answered in the gate drawn in `root`: one accepted, and the words of a no begun on the next. */
const WORDS = 'The action is under the fold.';
const answered = async (root: HTMLElement) => {
  await expect(root.querySelector('[data-files-left]')).toHaveAttribute('data-files-left', '4');
  await expect(within(root).getByRole('button', { name: `${OWED.home.path}, accepted` })).toBeVisible();
  await expect(within(root).getByRole('textbox', { name: 'What is wrong' })).toHaveValue(WORDS);
};

/**
 * Accepts the first file, begins a no on the second, opens it wide, closes it with Escape and finds both answers as they were, the focus
 * back on Open wide.
 */
const opensAndCloses = async (
  root: HTMLElement,
  canvasElement: HTMLElement,
  userEvent: Parameters<NonNullable<Story['play']>>[0]['userEvent'],
) => {
  await compared(root);
  await userEvent.click(within(root).getByRole('radio', { name: 'Accept' }));
  await waitFor(() => expect(lineOf(root)).toHaveTextContent(OWED.runs.path));
  await userEvent.click(within(root).getByRole('radio', { name: 'Decline' }));
  const box = await within(root).findByRole('textbox', { name: 'What is wrong' });
  await waitFor(() => expect(box).toHaveFocus());
  await userEvent.type(box, WORDS);
  await userEvent.click(within(root).getByRole('link', { name: 'Open wide' }));
  const sheet = await gateSheetOpen();
  await compared(sheet);
  await expect(lineOf(sheet)).toHaveTextContent(`02/04 ${OWED.runs.path}`);
  const { left, top, width, height } = sheet.getBoundingClientRect();
  await expect(sheet).toContainElement(document.elementFromPoint(left + width / 2, top + height / 2) as HTMLElement);
  await expect(address(canvasElement)).toContain(`view=.gate/design/${OWED.runs.path}`);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Changed files' })).toBeNull());
  await expect(address(canvasElement)).not.toContain('view=');
  await answered(root);
  await waitFor(() => expect(within(root).getByRole('link', { name: 'Open wide' })).toHaveFocus());
  atRest();
};

/**
 * Opened by the address of the second of the gate's files: its before against its after, beside the tree of them all, which says what was
 * removed and what is new. Side and Blink compare it, and an arrow goes on to the next, the address following, still a gate's.
 */
export const Pair: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await expect(lineOf(sheet)).toHaveTextContent(`02/04 ${OWED.runs.path}`);
    const tree = within(within(sheet).getByRole('treegrid', { name: 'Changed files' }));
    await expect(tree.getByText('Removed')).toBeVisible();
    await expect(tree.getByText('New')).toBeVisible();
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Side' }));
    await waitFor(() => expect(within(sheet).getByRole('radio', { name: 'Side' })).toBeChecked());
    await userEvent.keyboard('b');
    await waitFor(() => expect(within(sheet).getByRole('radio', { name: 'Blink' })).toBeChecked());
    sheet.querySelector<HTMLElement>('[data-hears-keys]')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(address(canvasElement)).toContain(`view=.gate/design/${OWED.removed.path}`));
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent(`03/04 ${OWED.removed.path}`));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(address(canvasElement)).toContain(`view=.gate/design/${OWED.runs.path}`));
    await compared(sheet);
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    atRest();
  },
};

/** One file accepted and the words of a no begun, then Open wide and Escape: the gate is as it was left, its words still in the box. */
export const AnswersKept: Story = {
  parameters: { at: ON_GATE },
  play: async ({ canvasElement, userEvent }) => opensAndCloses(canvasElement, canvasElement, userEvent),
};

/** The same in the window a waiting card opens, on a page with the same run in its side sheet: the sheet opens over the window. */
export const OverTheWindow: Story = {
  parameters: { at: ON_GATE },
  render: () => <GateWindow />,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Approve design' }));
    const shown = await grown('Approve design');
    await opensAndCloses(shown, canvasElement, userEvent);
    within(shown).getByRole('textbox', { name: 'What is wrong' }).focus();
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  },
};

/** In that window, one of two files alike accepted and the other framed, unanswered: a press outside leaves the window and the answer. */
export const AnswerInTheWindow: Story = {
  parameters: { at: ON_GATE },
  render: () => <GateWindow files={owed(OWED.removed, OWED.added)} />,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Approve design' }));
    const shown = await grown('Approve design');
    await waitFor(() => expect(lineOf(shown)).toHaveTextContent(OWED.removed.path));
    await userEvent.click(within(shown).getByRole('radio', { name: 'Accept' }));
    await waitFor(() => expect(lineOf(shown)).toHaveTextContent(OWED.added.path));
    await pressOutside();
    await expect(shown).toBeVisible();
    await expect(within(shown).getByRole('button', { name: `${OWED.removed.path}, accepted` })).toBeVisible();
  },
};

/** A file of a gate already answered, by the same address: its pair, among the files answered, each saying its answer. */
export const Answered: Story = {
  render: () => <AnsweredPage />,
  play: async () => {
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await expect(lineOf(sheet)).toHaveTextContent(`02/02 ${OWED.runs.path}`);
    const tree = within(within(sheet).getByRole('treegrid', { name: 'Changed files' }));
    await expect(tree.getAllByText('Accepted')).toHaveLength(2);
    atRest();
  },
};

/** A file the gate does not list: said in place of the file. */
export const NoLonger: Story = {
  parameters: { at: gateOn('board/gone.png') },
  play: async () => {
    await expect((await gateSheetOpen()).querySelector('[data-viewer="missing"]')).toHaveTextContent('board/gone.png');
  },
};
