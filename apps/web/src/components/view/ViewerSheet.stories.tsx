import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { compared, lineOf } from 'ui/stories/filesFrame';
import { atRest, standing } from 'ui/stories/play';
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
 * Opened by the address of a pair's before: the pair beside the tree of the step's files. An arrow, with no press before it, shows the
 * next picture and the address follows.
 */
export const OpenedWide: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const sheet = await sheetOpen();
    await compared(sheet);
    await expect(lineOf(sheet)).toHaveTextContent('01/04 page-at-rest 1440 × 900');
    await expect(within(sheet).getByText('blink')).toBeVisible();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(address(canvasElement)).toContain(`view=${STEP.name}/inbox-narrow.png`));
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent('02/04 inbox-narrow.png'));
    await userEvent.keyboard('{ArrowLeft}');
    await compared(sheet);
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    atRest();
  },
};

/**
 * A file chosen in the tree: the address follows, and the tree marks it. A picture or a pair takes the focus into its frame, so the
 * arrows and B work at once, and the keys are said only while it has it; a text takes the picture's place in the reader.
 */
export const Chosen: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const sheet = await sheetOpen();
    await compared(sheet);
    await userEvent.click(within(sheet).getByRole('row', { name: /^inbox-narrow\.png/ }));
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent('02/04 inbox-narrow.png'));
    await waitFor(() => expect(sheet.querySelector('[data-files-frame]')).toContainElement(document.activeElement as HTMLElement));
    await expect(within(sheet).getByText('change')).toBeVisible();
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(lineOf(sheet)).toHaveTextContent('01/04 page-at-rest'));
    await userEvent.click(within(sheet).getByRole('row', { name: /^page-at-rest-after\.png/ }));
    await waitFor(() => expect(address(canvasElement)).toContain('page-at-rest-after.png'));
    await compared(sheet);
    await waitFor(() => expect(sheet.querySelector('[data-files-frame]')).toContainElement(document.activeElement as HTMLElement));
    await userEvent.keyboard('b');
    await waitFor(() => expect(within(sheet).getByRole('radio', { name: 'Blink' })).toBeChecked());
    within(sheet)
      .getByRole('row', { name: /^page-at-rest-after\.png/ })
      .focus();
    await waitFor(() => expect(within(sheet).getByText('change')).not.toBeVisible());
    await userEvent.click(within(sheet).getByRole('row', { name: /^notes\.md/ }));
    await waitFor(() => expect(within(sheet).getByRole('region', { name: 'notes.md' })).toBeVisible());
    await waitFor(() => expect(address(canvasElement)).toContain(`view=${STEP.name}/notes.md`));
    await expect(sheet.querySelector('[data-files-frame]')).toBeNull();
    await expect(sheet.querySelector('[data-file-row="notes.md"]')).toHaveAttribute('aria-selected', 'true');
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
      const press = canvas.getByRole('link', { name: 'Open wide' });
      await userEvent.click(press);
      const sheet = await sheetOpen();
      await compared(sheet);
      within(sheet).getByRole(role, { name }).focus();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await expect(address(canvasElement)).not.toContain('view=');
      await waitFor(() => expect(press).toHaveFocus());
    }
    atRest();
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  },
};

/** A markdown file in the reader: read at a reading width, or as written. */
export const Markdown: Story = {
  parameters: { at: openOn('notes.md') },
  play: async ({ userEvent }) => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'The empty inbox' })).toBeVisible());
    await expect(sheet.querySelector('[data-file-view] header')).toHaveTextContent('8.9 KB · 214 lines');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Source' }));
    await expect(within(sheet).getByRole('region', { name: 'Source of notes.md' })).toBeVisible();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Read' }));
    atRest();
  },
};

/** A long log, whole, its lines numbered. */
export const Log: Story = {
  parameters: { at: openOn('check.log') },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelectorAll('[data-line]')).toHaveLength(1208));
    atRest();
  },
};

/** JSON: read here, laid out. */
export const Json: Story = {
  parameters: { at: openOn('findings.json') },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelectorAll('[data-line]')).toHaveLength(4));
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
