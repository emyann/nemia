import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { StepMcp, StepSkills } from './StepOwn';
import { PLACE, REVIEW, StepGround } from '../../../../.storybook/fixtures/stepPage';

/** The step's own skills and servers, never its agent's. */
const meta: Meta<typeof StepSkills> = {
  title: 'Pages/StepPage/StepOwn',
  component: StepSkills,
  args: { skills: REVIEW.shares.step.skills, place: PLACE },
  render: (args) => (
    <StepGround width={1100}>
      <StepSkills {...args} />
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof StepSkills>;

/** Eight skills, each named as found. */
export const Skills: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-skill]').length).toBe(8);
  },
};

/** None added says so. */
export const NoSkills: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Its file adds none.');
  },
};

/** The servers the step loads. */
export const Servers: Story = {
  render: () => (
    <StepGround width={1100}>
      <StepMcp servers={REVIEW.shares.step.mcp} />
    </StepGround>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-mcp]').length).toBe(2);
  },
};
