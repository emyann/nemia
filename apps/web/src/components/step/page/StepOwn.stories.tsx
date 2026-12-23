import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { StepMcp, StepSkills } from './StepOwn';
import { ROOT_FOLDER } from '../../../../.storybook/fixtures/reviewer';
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

/** Two of the repository's, one named with its folder: each name is a link to its page. */
const OF_THE_REPOSITORY = [
  { name: 'look', from: 'repo', foundIn: `${ROOT_FOLDER}/look`, description: 'How to look at a page.' },
  {
    name: 'apps/site:set-type',
    from: 'repo',
    foundIn: `apps/site/${ROOT_FOLDER}/set-type`,
    description: 'Sets a page in its faces, their sizes and their line heights.',
  },
] satisfies typeof REVIEW.shares.step.skills;

/** A skill named with its folder is a link to its page, as the others are. */
export const NamedWithFolder: Story = {
  args: { skills: OF_THE_REPOSITORY },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'apps/site:set-type' });
    await expect(link).toHaveAttribute('href', expect.stringMatching(/\/skills\/apps%2Fsite(:|%3A)set-type\?/));
    await expect(within(canvasElement).getAllByRole('link')).toHaveLength(2);
  },
};

/** The same in a narrow column (360 px): each description goes under its name, and nothing scrolls sideways. */
export const NamedWithFolderNarrow: Story = {
  args: { skills: OF_THE_REPOSITORY },
  render: (args) => (
    <StepGround width={360}>
      <StepSkills {...args} />
    </StepGround>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole('link')).toHaveLength(2);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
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
