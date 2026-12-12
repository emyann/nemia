import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateWorkflowView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A workflow: its steps, who does each, a YOURS tag where the factory hired another agent, and its gate. */
export const Workflow: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'workflow:ship'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('workflow'));
    await expect(canvasElement.querySelector('[data-step="load"] [data-yours-tag]'), 'the hire that differs is YOURS').not.toBeNull();
    await expect(canvasElement.querySelector('[data-step="send"] [data-yours-tag]')).toBeNull();
  },
};

/** The same at 360 pixels: the table scrolls inside its own box. */
export const WorkflowNarrow: Story = {
  args: { width: 360 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'workflow:cast'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('workflow'));
    await expect(canvasElement.querySelector('[data-step="pack"]')?.textContent).toContain('Gate');
    await noSideways();
  },
};

/** A step picked in the tree: its workflow, its row marked. */
export const Step: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'step:cast/pack'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-step="pack"]')?.hasAttribute('data-current')).toBe(true));
    await expect(canvasElement.querySelector('[data-template-node="step:cast/pack"]'), 'its ancestors are open').not.toBeNull();
  },
};
