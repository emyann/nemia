import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { TickedFrame } from './TickedFrame.tsx';
import { CARD, ON_CARD, PAGE_PICTURE, PHONE_PICTURE } from '../../stories/grounds.ts';

/** The frame a file is looked at in, cut at its top right with a tick at each other corner. */
const meta: Meta<typeof TickedFrame> = { title: 'Look/TickedFrame', component: TickedFrame };
export default meta;

type Story = StoryObj<typeof TickedFrame>;

/** A wide picture and a tall one, each whole inside the frame and clear of its cut. */
export const Pictures: Story = {
  args: { children: <img src={PAGE_PICTURE} alt="A wide page" className="absolute inset-0 m-auto h-full" /> },
  render: (args) => (
    <div style={{ ...ON_CARD, ...CARD, width: 480 }}>
      <TickedFrame {...args} />
      <TickedFrame>
        <img src={PHONE_PICTURE} alt="A tall page" className="absolute inset-0 m-auto h-full" />
      </TickedFrame>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const frame = canvasElement.querySelector('[data-ticked-frame]')!.getBoundingClientRect();
    const held = canvasElement.querySelector('[data-ticked-frame] > div')!.getBoundingClientRect();
    await expect([held.left - frame.left, held.top - frame.top, frame.right - held.right, frame.bottom - held.bottom]).toEqual([
      8, 8, 8, 8,
    ]);
  },
};
