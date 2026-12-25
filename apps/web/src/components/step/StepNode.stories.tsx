import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReactFlowProvider } from '@xyflow/react';
import { expect } from 'storybook/test';
import type { WorkflowStepSpec } from '@/lib/api/library';
import { UNSET } from '@/lib/builder';
import { SpecNode } from './StepNode';
import { scaled } from '../../../.storybook/scales';

/** A step of a workflow no run has started, in its spec mode: the frame, the head and what the step is set to do. */
const meta: Meta<{ spec: WorkflowStepSpec }> = {
  title: 'Factory/SpecNode',
  decorators: [scaled],
  render: ({ spec }) => (
    <ReactFlowProvider>
      <SpecNode
        id="review"
        type="spec"
        data={{ name: 'review', index: 1, spec }}
        selected={false}
        dragging={false}
        zIndex={0}
        isConnectable={false}
        positionAbsoluteX={0}
        positionAbsoluteY={0}
        selectable={false}
        deletable={false}
        draggable={false}
      />
    </ReactFlowProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A step that sets nothing: it runs with its harness's own effort and tools. */
export const Unset: Story = {
  args: { spec: UNSET },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-spec]')).not.toBeNull();
  },
};

/** A step that sets a check, an effort, a window and a loop. */
export const Set: Story = {
  args: { spec: { ...UNSET, check: 'npm test', effort: 'high', loop: 'implement', rounds: 3 } },
};
