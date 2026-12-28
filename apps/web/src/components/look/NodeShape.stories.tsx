import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { RunView } from '@/lib/api/judged';
import { GraphMark, type GraphRun } from './GraphMark';
import { MarkDiamond } from './NodeShape';
import { ON_CARD } from 'ui/stories/grounds';
import { CODES } from './stories.fixture';

/** One node's shape and its mark: in a graph at each of its sizes, and alone at 12 pixels. */
const meta: Meta<typeof MarkDiamond> = { title: 'Look/NodeShape', component: MarkDiamond };
export default meta;

/** A step that sends a card on to one run for each part, then waits for them all. */
const SENDS = {
  roots: ['outline'],
  nodes: [
    { name: 'outline', kind: 'step' },
    { name: 'letters', kind: 'workflow', workflow: 'letters' },
    { name: 'parts', kind: 'join' },
    { name: 'proof', kind: 'step' },
  ],
  edges: [
    { from: 'outline', to: 'letters', kind: 'after' },
    { from: 'letters', to: 'parts', kind: 'after' },
    { from: 'parts', to: 'proof', kind: 'after' },
  ],
} satisfies RunView['graph'];

/** A run of it whose every step's check waits on a condition. */
const WAITING = {
  steps: SENDS.nodes.map((node) => ({ name: node.name, ...CODES.half })),
  graph: SENDS,
  gates: [],
  cancelledAt: null,
  holding: null,
} as unknown as GraphRun;

/**
 * Steps whose checks wait on a condition, at xs, s and m, then the mark alone at 12 pixels: outlined in sage with the left half filled,
 * the left of two chevrons drawn full, and none of them ringed, since nothing of them runs here.
 */
export const WaitsOnACondition: StoryObj<typeof MarkDiamond> = {
  args: { mark: 'half' },
  render: (args) => (
    <div style={{ ...ON_CARD, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {(['xs', 's', 'm'] as const).map((size) => (
        <GraphMark key={size} size={size} run={WAITING} />
      ))}
      <span data-alone>
        <MarkDiamond {...args} />
      </span>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-step][data-mark="half"] [data-half]').length, 'four steps at three sizes').toBe(12);
    await expect(canvasElement.querySelectorAll('[data-step-pulse]').length, 'nothing of it runs, so nothing is ringed').toBe(0);
    await expect(canvasElement.querySelector('[data-alone] [data-half]')).not.toBeNull();
  },
};
