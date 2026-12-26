import type { Meta, StoryObj } from '@storybook/react-vite';
import { CutFrame } from './CutFrame';
import { ScanLines } from './ScanLines';

/** The look's ground under a page: a glow from its top left corner, and scan lines over it. */
const meta: Meta = { title: 'Look/ScanLines' };
export default meta;

const ROOM = { width: 480, height: 200, padding: 16 };

/** The ground with its scan lines. */
export const Lined: StoryObj = {
  render: () => (
    <ScanLines>
      <div style={ROOM}>A page stands on this ground.</div>
    </ScanLines>
  ),
};

/** The ground with its glow alone. */
export const GlowAlone: StoryObj = {
  render: () => (
    <ScanLines lines={false}>
      <div style={ROOM}>A page stands on this ground.</div>
    </ScanLines>
  ),
};

/** The scan lines on a cut frame, in place of its grain (`lines`): the plate a page is read from. */
export const OnAFrame: StoryObj<{ lines: boolean }> = {
  args: { lines: true },
  render: ({ lines }) => (
    <CutFrame lines={lines}>
      <div style={ROOM}>A plate stands on this ground.</div>
    </CutFrame>
  ),
};
