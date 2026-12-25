import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { compared, holds } from '../../../.storybook/filesFrame';
import { phone } from '../../../.storybook/phone';
import { atRest } from '../../../.storybook/play';
import { openOn, sheetOpen, ViewerPage } from '../../../.storybook/viewer';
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
    atRest();
  },
};
