import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ownChip } from '@/lib/chipAddress';
import { outChipsOf } from '@/lib/stepChips';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { Region, stepAt } from '../../../../.storybook/stepWhole';
import { WholeChip } from './WholeChip';

/** What a story draws: the place the step stands in, the width of the region, and the chip. */
type Args = { place: keyof typeof PAGES; width: number; of: 'replies' | 'files' | 'values' };

/** What each chip a closeout adds after its view's own draws: its replies, its files and its values. */
const meta: Meta<Args> = {
  title: 'Run/StepChip',
  args: { place: 'rounds', width: 784, of: 'replies' },
  parameters: { at: stepAt('implement') },
  render: (args) => (
    <Region
      place={args.place}
      width={args.width}
      draw={({ run, step, part }) =>
        outChipsOf(step, part.gave)
          .filter((chip) => chip.key === ownChip(args.of))
          .map((chip) => <WholeChip key={chip.key} run={run} step={step} chip={chip} readAll={null} />)
      }
    />
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What the round replied to each finding of the one before. */
export const Replied: Story = {
  play: async ({ canvasElement }) => expect(canvasElement.querySelectorAll('[data-answer]')).toHaveLength(2),
};

/** The files it handed on, in their frame. */
export const Handed: Story = { args: { of: 'files' } };

/** The values it handed on. */
export const HandedValues: Story = { args: { of: 'values' } };

/** Its files in a phone's column. */
export const HandedNarrow: Story = { args: { of: 'files', width: 336 } };
