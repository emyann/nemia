import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { compared, lineOf } from '../../../.storybook/filesFrame';
import { atRest, standing } from '../../../.storybook/play';
import { saysReading, Unread } from '../../../.storybook/unread';
import { ON_RUN, openOn, sheetOpen, STEP, ViewerPage } from '../../../.storybook/viewer';
import { ViewerSheet } from './ViewerSheet';

/** The sheet over its step's panel. What moves: it grows out of its press and shrinks back (`test/e2e/motion.test.ts`). */
const meta: Meta<typeof ViewerSheet> = {
  title: 'Run/ViewerSheet',
  component: ViewerSheet,
  tags: ['overlay'],
  args: {},
  parameters: { at: openOn('page-at-rest-before.png') },
  render: () => <ViewerPage />,
};
export default meta;

type Story = StoryObj<typeof ViewerSheet>;

/** Where the story stands. */
const address = (canvasElement: HTMLElement) => decodeURIComponent(standing(canvasElement.querySelector('[data-artifacts]')!) ?? '');

/**
 * Opened by the address of a pair's before: the pair, at the window's width. An arrow, with no press before it, shows the next file and
 * the address follows.
 */
export const OpenedWide: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const sheet = await sheetOpen();
    await compared(sheet);
    await expect(lineOf(sheet)).toHaveTextContent('01/05 page-at-rest 1440 × 900');
    await expect(within(sheet).getByText('blink')).toBeVisible();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(address(canvasElement)).toContain(`view=${STEP.name}/inbox-narrow.png`));
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent('02/05 inbox-narrow.png'));
    await userEvent.keyboard('{ArrowLeft}');
    await compared(sheet);
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    atRest();
  },
};

/** At rest, closed: Open wide opens it, and Escape closes it, from the wipe's line and from the strip alike. */
export const FromItsPress: Story = {
  parameters: { at: ON_RUN },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await compared(canvasElement);
    for (const [role, name] of [
      ['slider', 'Wipe line'],
      ['button', 'page-at-rest, shown'],
    ] as const) {
      await userEvent.click(canvas.getByRole('link', { name: 'Open wide' }));
      const sheet = await sheetOpen();
      await compared(sheet);
      within(sheet).getByRole(role, { name }).focus();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await expect(address(canvasElement)).not.toContain('view=');
    }
    atRest();
  },
};

/** A markdown file, drawn to its last line at a reading width. */
export const Markdown: Story = {
  parameters: { at: openOn('notes.md') },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'The empty inbox' })).toBeVisible());
    await expect(lineOf(sheet)).toHaveTextContent('notes.md 214 lines');
    await expect(within(sheet).queryByText(/lines below/)).toBeNull();
    atRest();
  },
};

/** JSON, a chip in the panel: read here, laid out, the last of the files. */
export const Json: Story = {
  parameters: { at: openOn('findings.json') },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent('05/05 findings.json 4 lines'));
    atRest();
  },
};

/** A path the step has no file at: said in place of the file. */
export const Missing: Story = {
  parameters: { at: openOn('gone.txt') },
  play: async () => {
    await expect((await sheetOpen()).querySelector('[data-viewer="missing"]')).not.toBeNull();
  },
};

/** The run still read: the sheet over the page, the shape of the file's lines while it waits. */
export const ReadingTheRun: Story = {
  parameters: { at: '/?bar=run:r-1&view=design/plan.md' },
  render: () => (
    <Unread>
      <p className="text-body-medium">The run's page, under the sheet.</p>
      <ViewerSheet />
    </Unread>
  ),
  play: saysReading('Reading plan.md…'),
};
