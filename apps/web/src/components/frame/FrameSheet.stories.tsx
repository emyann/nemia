import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { barValue } from '@/lib/bar';
import { Unread } from '../../../.storybook/unread';
import { FrameSheet } from './FrameSheet';
import { FrameSidebarProvider, HerSheetProvider } from './HerSheet';

/**
 * The frame's side sheet, docked at the right of the page on a screen wider than a tablet, on the page's ground: here it shows the
 * gauges the address names (`?bar=gauges`), their reads still out. It stands the window's whole height, and opens over the whole
 * window at a phone's width, so the story is tagged `overlay`.
 */
const meta: Meta<typeof FrameSheet> = {
  title: 'Frame/FrameSheet',
  component: FrameSheet,
  args: { path: '/', feed: 'open' },
  parameters: { at: `/?bar=${barValue({ kind: 'gauges' })}` },
  tags: ['overlay'],
  render: (args) => (
    <Unread>
      <HerSheetProvider>
        <FrameSidebarProvider>
          <div style={{ display: 'flex', justifyContent: 'flex-end', height: 640 }}>
            <FrameSheet {...args} />
          </div>
        </FrameSidebarProvider>
      </HerSheetProvider>
    </Unread>
  ),
};
export default meta;

/**
 * Docked, showing the gauges: the sheet stands on the page's ground, the floor's rung, as the sidebar beside the page does.
 * The gauges' code, which the sheet loads as it opens, is loaded before the story draws.
 */
export const Docked: StoryObj<typeof meta> = {
  loaders: [() => import('./GaugesBar')],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-frame-sheet="docked"]')).not.toBeNull();
    const [row, sheet] = [
      canvasElement.querySelector('[data-frame-sheet]')!.parentElement!,
      canvasElement.querySelector('[data-slot="side-sheet"]')!,
    ];
    await expect(sheet.getBoundingClientRect().height).toBe(row.getBoundingClientRect().height);
    await within(canvasElement).findByText('This machine');
  },
};
