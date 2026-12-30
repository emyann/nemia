import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { GraphMark, type GraphRun } from './GraphMark';
import { CODES } from './stories.fixture';
import { ON_CARD } from 'ui/stories/grounds';

const SIDE_BY_SIDE = ['north', 'east', 'south'];

/** A run at work on what finished: three steps side by side, the middle one omitted, and the one after them running. */
const RUN = {
  graph: {
    roots: SIDE_BY_SIDE,
    nodes: [...SIDE_BY_SIDE, 'gather'].map((name) => ({ name, kind: 'step' })),
    edges: SIDE_BY_SIDE.map((from) => ({ from, to: 'gather', kind: 'after' })),
  },
  steps: [
    { ...CODES.done, name: 'north' },
    { ...CODES.omitted, name: 'east' },
    { ...CODES.done, name: 'south' },
    { ...CODES.alive, name: 'gather' },
  ],
  gates: [],
  cancelledAt: null,
  holding: null,
} as unknown as GraphRun;

/** GraphMark where the run went on without a step: it is drawn as one passed by, beside those the next step runs on. */
const meta: Meta<{ width: number }> = {
  title: 'Look/GraphMarkOmitted',
  args: { width: 640 },
  render: ({ width }) => (
    <div style={{ ...ON_CARD, width }}>
      <GraphMark size="m" run={RUN} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step="east"]')?.getAttribute('data-mark')).toBe('off');
    await expect(canvasElement.querySelector('[data-step="gather"]')?.getAttribute('data-mark')).toBe('alive');
  },
};
export default meta;
type Story = StoryObj<typeof meta>;

/** In a wide box. */
export const Wide: Story = {};

/** In a 360 pixel column: the same words, whole. */
export const Narrow: Story = { args: { width: 360 } };
