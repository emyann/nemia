import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { WorkflowListing } from '@/lib/api/workflows';
import { StepHead } from './StepHead';
import { PLACE, REVIEW, StepGround, WORKFLOW } from '../../../../.storybook/fixtures/stepPage';

/** A step's head: its name, agent, the workflow's graph with the step marked, and the flow of what it takes, what follows and what it signs off. */
const meta: Meta<typeof StepHead> = {
  title: 'Pages/StepPage/StepHead',
  component: StepHead,
  args: { page: REVIEW, workflow: WORKFLOW as unknown as WorkflowListing, place: PLACE },
  render: (args) => (
    <StepGround width={1100}>
      <StepHead {...args} />
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof StepHead>;

/** The step's own node is pressed in the graph, and the flow line says what follows. */
export const Marked: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('button', { name: 'Inspect step review' })).toHaveAttribute('aria-pressed', 'true');
    await expect(canvasElement.querySelector('[data-flow="Then"]')?.textContent).toContain('land');
  },
};
