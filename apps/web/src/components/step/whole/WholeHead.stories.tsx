import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { Region, stepAt } from '../../../../.storybook/stepWhole';
import { linksOf } from '@/components/look';
import { WholeHead } from './WholeHead';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** The head of a step's page: its run, its state, its title, its rounds or tries, and the ways to its own words. */
const meta: Meta<Args> = {
  title: 'Run/StepHead',
  args: { place: 'older', width: 1104 },
  parameters: { at: stepAt('implement') },
  render: (args) => (
    <Region
      {...args}
      draw={({ run, step, part }) => (
        <WholeHead
          run={run}
          step={step}
          head={part.head}
          title={step.closeout?.summary ?? null}
          told
          fields={false}
          said={part.said !== 'none'}
          way={linksOf(step.name)}
        />
      )}
    />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** An earlier round shown: its own title, and its round among the three. */
export const Superseded: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: 'Round 2' })).toBeChecked();
    await expect(canvas.getByRole('link', { name: 'Its full report' })).toBeVisible();
  },
};

/** A step that has said nothing yet, in a phone's column: its name and its state are its title. */
export const NameAndState: Story = { args: { place: 'running', width: 336 } };
