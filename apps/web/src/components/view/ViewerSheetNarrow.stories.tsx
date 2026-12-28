import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { compared, holds } from 'ui/stories/filesFrame';
import { gateHandlers } from '../../../.storybook/fixtures/gate';
import { OWED } from 'ui/stories/asked';
import { phone } from 'ui/stories/phone';
import { atRest } from 'ui/stories/play';
import { GatePage, gateOn, gateSheetOpen, openOn, sheetOpen, ViewerPage } from '../../../.storybook/viewer';
import { ViewerSheet } from './ViewerSheet';

/** The viewer's sheet in a phone's window, apart from its other stories: the window's size is Vitest's to set, and Storybook has it not. */
const meta: Meta<typeof ViewerSheet> = {
  title: 'Run/ViewerSheetNarrow',
  component: ViewerSheet,
  tags: ['overlay'],
  args: {},
  parameters: { at: openOn('page-at-rest-before.png') },
  render: () => <ViewerPage />,
  beforeEach: phone,
};
export default meta;

/** The sheet is the window's whole width, with nothing past its sides. */
export const Pair: StoryObj<typeof ViewerSheet> = {
  play: async () => {
    const sheet = await sheetOpen();
    await compared(sheet);
    await holds(sheet);
    await expect(sheet.getBoundingClientRect().width).toBe(360);
    await expect(sheet.querySelector('[data-file-picker]')).toBeVisible();
    await expect(sheet.querySelector('[data-file-tree]')).not.toBeVisible();
    atRest();
  },
};

/** A file a gate asks about, its before against its after under the picker of the gate's files. */
export const GatePair: StoryObj<typeof ViewerSheet> = {
  tags: ['network'],
  parameters: { at: gateOn(OWED.runs.path), msw: gateHandlers() },
  render: () => <GatePage />,
  play: async () => {
    const sheet = await gateSheetOpen();
    await compared(sheet);
    await holds(sheet);
    await expect(sheet.getBoundingClientRect().width).toBe(360);
    await expect(sheet.querySelector('[data-file-picker]')).toBeVisible();
    await expect(sheet.querySelector('[data-file-tree]')).not.toBeVisible();
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    atRest();
  },
};

/** A text under the picker of the step's files. */
export const Text: StoryObj<typeof ViewerSheet> = {
  parameters: { at: openOn('notes.md') },
  play: async () => {
    const sheet = await sheetOpen();
    await waitFor(() => expect(sheet.querySelector('[data-markdown]')).toBeVisible());
    await expect(sheet.querySelector('[data-file-picker]')).toBeVisible();
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    atRest();
  },
};
