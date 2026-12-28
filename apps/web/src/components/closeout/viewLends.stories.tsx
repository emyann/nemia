import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { Asks } from 'ui/parts';
import { ASKS } from 'ui/stories/asked';
import { fits, PartAt, type PartArgs } from 'ui/stories/partAt';
import { VIEW_LENDS } from './viewLends';

/** What the board lends a view's parts: a wait's title leads to its run or its card, and a thing to do is ticked through the api. */
const meta: Meta<PartArgs> = {
  title: 'Run/ViewLends',
  args: { answers: true, width: 560, onWrite: fn() },
  render: (args) => (
    <QueryClientProvider client={seeded([])}>
      <PartAt {...args} data={{ asks: [ASKS.open, ASKS.notStarted, ASKS.toDo] }} lends={VIEW_LENDS}>
        {(context) => <Asks context={context} />}
      </PartAt>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<PartArgs>;

export const Lent: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/runs/quick-7c2f',
      '/inbox/say-what-is-kept',
    ]);
    await expect(canvas.getByRole('checkbox')).not.toBeChecked();
    await fits(canvasElement);
  },
};

/** In a phone's column. */
export const LentNarrow: Story = { ...Lent, args: { width: 360 } };
