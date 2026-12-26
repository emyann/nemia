import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { NOW } from '../../../../.storybook/fixtures/steps';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { Region, stepAt } from '../../../../.storybook/stepWhole';
import { linksOf } from './ToChip';
import { WholeAside } from './WholeAside';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** The side section of a step's page: its session's figures, its gate and what comes next. */
const meta: Meta<Args> = {
  title: 'Run/StepAside',
  args: { place: 'approved', width: 280 },
  parameters: { at: stepAt('design') },
  render: (args) => (
    <Region {...args} draw={(at) => <WholeAside {...at} asked={false} chipOf={() => undefined} way={linksOf(at.step.name)} now={NOW} />} />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A gate passed: the approval it was given, in place of the press. */
export const ApprovedBefore: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-aside="gate"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-gate-press]')).toBeNull();
  },
};

/** A session near the memory it may hold: its figure in the failure's ink, and what happens past it. */
export const NearItsLimit: Story = { args: { place: 'heavy' }, parameters: { at: stepAt('implement') } };

/** An earlier round shown: the model it ran on, and nothing known of the current one alone. */
export const EarlierRound: Story = {
  args: { place: 'older' },
  parameters: { at: stepAt('implement') },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fact="Model"]')).toHaveTextContent('sonnet');
    await expect(canvasElement.querySelector('[data-fact="Effort"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-tile="memory"]')).toBeNull();
  },
};
