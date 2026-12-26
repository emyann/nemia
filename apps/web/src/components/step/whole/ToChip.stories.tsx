import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { settled } from '../../../../.storybook/play';
import { stepAt } from '../../../../.storybook/stepWhole';
import { Body } from '@/components/ui/ds';
import { linksOf, ToChip, type ChipWay } from './ToChip';

/** What a press answers with, in the story of a press. */
const show = fn();

/** The way to one view of a step, as a text. */
const meta: Meta<{ way: ChipWay }> = {
  title: 'Run/StepToChip',
  parameters: { at: `${stepAt('design')}?try=design:1` },
  render: ({ way }) => (
    <Body size="medium" component="div">
      <ToChip way={way} chip="report" current className="underline">
        Its full report
      </ToChip>
    </Body>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Where a view has an address: a link to it, the chosen try taken back. */
export const Link: Story = {
  args: { way: linksOf('design') },
  play: async ({ canvas }) =>
    expect(canvas.getByRole('link', { name: 'Its full report' })).toHaveAttribute('href', expect.stringMatching(/\?chip=report$/)),
};

/** Where it has none: a press, which its caller answers. */
export const Press: Story = {
  args: { way: { show } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Its full report' }));
    await expect(show).toHaveBeenCalledWith('report', true);
    await settled(canvasElement);
  },
};
