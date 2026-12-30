import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { Region, stepAt } from '../../../../.storybook/stepWhole';
import { linksOf } from '@/components/look';
import { WholeTitle } from './WholeTitle';

/** What a story draws: the place the step stands in, whether it said something, and the width of the region. */
type Args = { place: keyof typeof PAGES; said: boolean; width: number };

/** The title of a step drawn whole: what it signed off with, its rounds or tries, and the way to its full report. */
const meta: Meta<Args> = {
  title: 'Run/StepTitle',
  args: { place: 'rounds', said: true, width: 336 },
  parameters: { at: stepAt('implement') },
  render: ({ place, said, width }) => (
    <Region
      place={place}
      width={width}
      draw={({ step }) => (
        <div className="flex min-w-0 flex-col gap-3">
          <WholeTitle step={step} title={step.closeout?.summary ?? null} said={said} fields={false} way={linksOf(step.name)} level="h1" />
        </div>
      )}
    />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Several rounds in a phone's column: the title at its smaller size, its rounds under it. */
export const Rounds: Story = {
  play: async ({ canvas }) => expect(canvas.getByRole('radio', { name: 'Round 3' })).toBeChecked(),
};

/** One try that said nothing: the title alone. */
export const NoReport: Story = {
  args: { place: 'closeout', said: false },
  parameters: { at: stepAt('design') },
  play: async ({ canvas }) => expect(canvas.queryByRole('link')).toBeNull(),
};
